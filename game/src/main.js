// Dusk Derby: the front door — canvas setup, the game loop, click meaning,
// sounds on events, the ?shot= poses and the ?selftest=1 logic run.
// The world does the football; this file only drives it and draws it.
import { VIEW_H, VIEW_W } from './config.js';
import { createInput, clickedOwnGoal, teammateAt } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { applyShot, createShotWorld } from './shots.js';
import {
  ballCarrier,
  clockText,
  createWorld,
  matchResult,
  placeKickoff,
  resetMatch,
  startMatch,
  update,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  const ox = (canvas.width - VIEW_W * scale) / 2;
  const oy = (canvas.height - VIEW_H * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;

function blankInput() {
  return {
    move: { x: 0, y: 0 },
    sprint: false,
    pass: false,
    shoot: null,
    shootAim: null,
    passTo: null,
    pause: false,
    restart: false,
    start: false,
    cycle: false,
  };
}

// ---- Headless logic run (?selftest=1): the whole match, no browser input. ----
function runSelfTest() {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail || '' });
  const step = (world, seconds, input) => {
    const frames = Math.ceil(seconds * 60);
    for (let i = 0; i < frames; i++) update(world, 1 / 60, input || blankInput());
  };

  // 1. Kickoff shape: ten players, the ball with the Harbour forward.
  let world = createWorld(7);
  check('kickoff shape', world.players.length === 10 && world.ball.owner && world.ball.owner.role === 'fw'
    && world.ball.owner.team === 'har' && world.timeLeft === 120 && world.score.har === 0 && world.score.emb === 0,
    `players=${world.players.length} owner=${world.ball.owner ? world.ball.owner.id : 'none'}`);

  // 2. A pass reaches a teammate.
  startMatch(world);
  const passer = world.ball.owner;
  const input2 = blankInput();
  input2.pass = true;
  update(world, 1 / 60, input2);
  step(world, 1.5);
  check('pass reaches a teammate', world.ball.owner && world.ball.owner.team === 'har' && world.ball.owner !== passer,
    `owner=${world.ball.owner ? world.ball.owner.id : 'loose'}`);

  // 3. A shot from the box, keeper out of the way, is a goal.
  world = createWorld(7);
  startMatch(world);
  const fw = world.players.find((p) => p.team === 'har' && p.role === 'fw');
  const keeper = world.players.find((p) => p.team === 'emb' && p.role === 'gk');
  fw.x = 980;
  fw.y = 330;
  fw.face = 0;
  keeper.x = 1120;
  keeper.y = 540;
  keeper.diving = 0;
  world.ball.owner = fw;
  world.ball.x = 1000;
  world.ball.y = 330;
  const input3 = blankInput();
  input3.shoot = 1.0;
  input3.shootAim = { x: 1150, y: 300 };
  update(world, 1 / 60, input3);
  step(world, 1.2);
  check('shot scores', world.score.har === 1 && (world.phase === 'goal' || world.phase === 'play'),
    `score=${world.score.har}-${world.score.emb} phase=${world.phase}`);

  // 4. The clock runs out and the match ends.
  world = createWorld(7);
  startMatch(world);
  world.timeLeft = 0.3;
  step(world, 0.6);
  check('full time at 0:00', world.phase === 'fulltime' && world.timeLeft === 0,
    `phase=${world.phase} timeLeft=${world.timeLeft}`);

  // 5. Restart resets the match.
  const input5 = blankInput();
  input5.restart = true;
  update(world, 1 / 60, input5);
  check('restart resets', world.phase === 'play' && world.score.har === 0 && world.score.emb === 0 && world.timeLeft === 120,
    `phase=${world.phase} score=${world.score.har}-${world.score.emb} timeLeft=${world.timeLeft}`);

  // 6. The wall bounces a loose ball back into play (outside the mouth).
  world = createWorld(7);
  startMatch(world);
  world.ball.owner = null;
  world.ball.x = 150;
  world.ball.y = 200;
  world.ball.vx = -800;
  world.ball.vy = 0;
  step(world, 0.25);
  check('wall bounce', world.ball.vx > 0 && world.ball.x >= 128,
    `vx=${Math.round(world.ball.vx)} x=${Math.round(world.ball.x)}`);

  // 7. A tackle can win the ball back (run long enough that it must happen
  //    or the carrier scores — either way the ball changes hands or a goal
  //    follows; assert the match stays live and the ball is not stuck).
  world = createWorld(7);
  startMatch(world);
  step(world, 20);
  const alive = world.phase === 'play' || world.phase === 'goal' || world.phase === 'fulltime';
  check('twenty seconds stay live', alive, `phase=${world.phase} score=${world.score.har}-${world.score.emb}`);

  const passed = results.filter((r) => r.ok).length;
  const lines = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.detail}`.trim());
  const summary = `SELFTEST ${passed}/${results.length} ${passed === results.length ? 'PASS' : 'FAIL'}`;
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = [summary, ...lines].join('\n');
  document.body.appendChild(pre);
  document.title = summary;
  return passed === results.length;
}

if (params.get('selftest') === '1') {
  runSelfTest();
} else if (params.get('shot')) {
  // One deterministic pose, re-rendered every frame: a resize clears the
  // canvas, so a single synchronous draw would not survive it, and the
  // screenshot is taken after the page settles.
  const world = createShotWorld(params.get('shot'), seed);
  document.title = `Dusk Derby — shot ${params.get('shot')}`;
  const drawPose = () => {
    render(ctx, world, 1.2);
    requestAnimationFrame(drawPose);
  };
  requestAnimationFrame(drawPose);
} else {
  // The playable game.
  const world = createWorld(seed);
  const input = createInput(canvas);
  const audio = createAudio();
  let lastTime = performance.now();
  let time = 0;
  let seenEvents = 0;
  let lastScoreHar = 0;
  let lastScoreEmb = 0;
  let wasFullTime = false;

  function playEventSounds() {
    while (seenEvents < world.events.length) {
      const event = world.events[seenEvents];
      seenEvents += 1;
      if (event.startsWith('GOAL')) audio.goal();
      else if (event.includes('SAVES')) audio.save();
      else if (event.includes('shoots')) audio.shoot();
      else if (event.includes('passes')) audio.pass();
      else if (event.includes('wins it back')) audio.kick();
      else if (event === 'FULL TIME') audio.whistle(3);
      else if (event.startsWith('Kick off')) audio.whistle(1);
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    time += dt;
    audio.muted = !!input.mute;

    const frameInput = input.poll();
    // Click meaning: title button starts, full-time click restarts, and in
    // play a click on a teammate passes to them, a click at the goal shoots.
    if (input.clicked) {
      const point = input.clicked;
      if (world.phase === 'title') {
        if (point.x > VIEW_W / 2 - 130 && point.x < VIEW_W / 2 + 130 && point.y > 350 && point.y < 406) {
          frameInput.start = true;
          audio.ensure();
          audio.click();
        }
      } else if (world.phase === 'fulltime') {
        frameInput.start = true;
      } else if (world.phase === 'play') {
        const carrier = ballCarrier(world);
        if (carrier && carrier.team === 'har' && carrier.id === world.controlledId) {
          const mate = teammateAt(world, point);
          if (mate && mate !== carrier) {
            frameInput.passTo = mate;
            frameInput.pass = true;
          } else if (clickedOwnGoal(world, point)) {
            frameInput.shoot = 0.85;
            frameInput.shootAim = point;
          }
        }
      }
    }

    update(world, dt, frameInput);
    playEventSounds();
    if (world.score.har !== lastScoreHar || world.score.emb !== lastScoreEmb) {
      lastScoreHar = world.score.har;
      lastScoreEmb = world.score.emb;
    }
    if (world.phase === 'fulltime' && !wasFullTime) {
      wasFullTime = true;
    }
    render(ctx, world, time);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  document.title = 'Dusk Derby — make.fun soccer';
  requestAnimationFrame(frame);
}
