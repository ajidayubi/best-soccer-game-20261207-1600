// Dusk Derby: the four screenshot poses (?shot=start|play|shot|goal).
// Each pose builds the same match from a fixed seed and then places the
// players and the ball by hand, so the render is deterministic and the
// screenshots show the game at its best: kickoff, a pass, a rising shot,
// and a goal celebration.
import { GOAL_HALF, PITCH } from './config.js';
import { createWorld, placeKickoff } from './world.js';

const CENTRE_X = (PITCH.x0 + PITCH.x1) / 2;
const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;

function player(world, team, role) {
  return world.players.find((p) => p.team === team && p.role === role);
}

function setPlayer(p, x, y, face) {
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.face = face;
  p.stamina = 100;
}

export function applyShot(world, name) {
  if (name === 'start') {
    world.phase = 'title';
    world.timeLeft = 120;
    world.score = { har: 0, emb: 0 };
    placeKickoff(world, 'har');
    return;
  }

  if (name === 'play') {
    world.phase = 'play';
    world.timeLeft = 84;
    world.score = { har: 0, emb: 0 };
    placeKickoff(world, 'har');
    const harFw = player(world, 'har', 'fw');
    const harMf = player(world, 'har', 'mf');
    const harDf = player(world, 'har', 'df');
    const embDf = player(world, 'emb', 'df');
    const embMf = player(world, 'emb', 'mf');
    setPlayer(harFw, 700, 330, 0.3);
    setPlayer(harMf, 560, 420, 0);
    setPlayer(harDf, 420, 250, 0);
    setPlayer(embDf, 760, 380, Math.PI);
    setPlayer(embMf, 640, 300, Math.PI);
    setPlayer(player(world, 'emb', 'fw'), 480, 470, Math.PI);
    setPlayer(player(world, 'har', 'df2'), 430, 480, 0);
    // A pass is travelling from the forward to the wide midfielder.
    world.ball.owner = null;
    world.ball.x = 660;
    world.ball.y = 380;
    world.ball.z = 0;
    world.ball.vx = 420;
    world.ball.vy = 90;
    world.ball.passTarget = harMf;
    world.ball.shot = false;
    harFw.stamina = 62; // a visible, half-spent stamina bar
    world.controlledId = harFw.id;
    return;
  }

  if (name === 'shot') {
    world.phase = 'play';
    world.timeLeft = 61;
    world.score = { har: 0, emb: 0 };
    placeKickoff(world, 'har');
    const harFw = player(world, 'har', 'fw');
    const keeper = player(world, 'emb', 'gk');
    setPlayer(harFw, 950, 300, -0.35);
    setPlayer(keeper, PITCH.x1 - 40, 400, Math.PI);
    keeper.diving = 0.5;
    keeper.diveX = PITCH.x1 - 60;
    keeper.diveY = 320;
    setPlayer(player(world, 'har', 'mf'), 820, 420, 0);
    setPlayer(player(world, 'emb', 'df'), 900, 480, Math.PI);
    setPlayer(player(world, 'emb', 'mf'), 760, 260, Math.PI);
    // A hard rising shot, on its way to the top corner.
    world.ball.owner = null;
    world.ball.x = 1020;
    world.ball.y = 318;
    world.ball.z = 26;
    world.ball.vz = 60;
    world.ball.vx = 620;
    world.ball.vy = -70;
    world.ball.passTarget = null;
    world.ball.shot = true;
    world.ball.lastTouch = harFw;
    world.crowdExcite = 0.75;
    world.controlledId = harFw.id;
    return;
  }

  if (name === 'goal') {
    world.phase = 'goal';
    world.goalTimer = 2.2;
    world.timeLeft = 72;
    world.score = { har: 1, emb: 0 };
    placeKickoff(world, 'har');
    const scorer = player(world, 'har', 'fw');
    setPlayer(scorer, PITCH.x1 - 90, PITCH.y0 + 60, -Math.PI / 2);
    world.goalScorer = scorer;
    world.ball.owner = null;
    world.ball.x = PITCH.x1 - 10;
    world.ball.y = CENTRE_Y - GOAL_HALF + 20;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.crowdExcite = 1;
    // Confetti already falling over the pitch.
    for (let i = 0; i < 90; i++) {
      world.confetti.push({
        x: 200 + ((i * 97) % 900),
        y: 60 + ((i * 53) % 320),
        vx: -20 + ((i * 13) % 40),
        vy: 50 + ((i * 7) % 80),
        color: ['#ffd166', '#ef476f', '#8ecae6', '#f4f6f6', '#90be6d'][i % 5],
        rot: (i % 7) * 0.9,
        vr: 2,
        life: 2.5,
      });
    }
    world.scorers.push({ team: 'har', name: 'Gilang', num: 9, minute: '00:48' });
    world.controlledId = scorer.id;
    return;
  }

  // Unknown pose: plain kickoff.
  world.phase = 'title';
  placeKickoff(world, 'har');
}

export function createShotWorld(name, seed) {
  const world = createWorld(seed);
  applyShot(world, name);
  return world;
}
