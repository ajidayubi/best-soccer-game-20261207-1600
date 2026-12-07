// Dusk Derby: keyboard and mouse, turned into one small frame of orders
// for the world each tick. The world never touches the DOM; this module
// does, and hands the world only numbers and edges.
import { PITCH, VIEW_H, VIEW_W } from './config.js';

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    move: { x: 0, y: 0 },
    sprint: false,
    pass: false, // edge: pressed this frame
    shoot: null, // power 0..1 on the frame the shoot key is released
    shootAim: null,
    passTo: null,
    pause: false,
    restart: false,
    start: false,
    cycle: false,
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2 },
    clicked: null, // {x, y} in game coordinates, consumed by main
  };

  let shootHeldSince = null;
  let shootCharging = false;

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW_W,
      y: ((clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function keyDown(e) {
    if (KEYMAP[e.code]) {
      keys.add(KEYMAP[e.code]);
      e.preventDefault();
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = true;
    if (e.code === 'KeyZ' || e.code === 'Space') {
      if (!e.repeat) input.pass = true;
      e.preventDefault();
    }
    if (e.code === 'KeyX') {
      if (!e.repeat && !shootCharging) {
        shootCharging = true;
        shootHeldSince = performance.now();
      }
      e.preventDefault();
    }
    if (e.code === 'KeyP') input.pause = true;
    if (e.code === 'KeyR') input.restart = true;
    if (e.code === 'Enter') input.start = true;
    if (e.code === 'Tab' || e.code === 'KeyQ') {
      if (!e.repeat) input.cycle = true;
      e.preventDefault();
    }
    if (e.code === 'KeyM') input.mute = !input.mute;
  }

  function keyUp(e) {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = false;
    if (e.code === 'KeyX' && shootCharging) {
      shootCharging = false;
      const held = Math.min(0.6, (performance.now() - shootHeldSince) / 1000);
      input.shoot = 0.45 + (held / 0.6) * 0.55; // tap = soft, hold = full power
      input.shootAim = { ...input.mouse };
    }
  }

  function mouseMove(e) {
    input.mouse = canvasPoint(e.clientX, e.clientY);
  }

  function mouseDown(e) {
    const point = canvasPoint(e.clientX, e.clientY);
    input.mouse = point;
    input.clicked = point;
    e.preventDefault();
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);

  input.poll = function poll() {
    let x = 0;
    let y = 0;
    if (keys.has('left')) x -= 1;
    if (keys.has('right')) x += 1;
    if (keys.has('up')) y -= 1;
    if (keys.has('down')) y += 1;
    const len = Math.hypot(x, y);
    input.move.x = len > 0 ? x / len : 0;
    input.move.y = len > 0 ? y / len : 0;
    return input;
  };

  input.endFrame = function endFrame() {
    input.pass = false;
    input.shoot = null;
    input.shootAim = null;
    input.passTo = null;
    input.pause = false;
    input.restart = false;
    input.start = false;
    input.cycle = false;
    input.clicked = null;
  };

  return input;
}

// Click meaning, decided by main with the world in hand: a click on a
// teammate passes to them, a click near the goal you attack shoots at it,
// a click on the title screen's button starts the match.
export function teammateAt(world, point, maxD = 30) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'har') continue;
    const d = Math.hypot(p.x - point.x, p.y - point.y);
    if (d < maxD && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function clickedOwnGoal(world, point) {
  // The goal Harbour Lights attack: the right-hand mouth, plus its box.
  return point.x > PITCH.x1 - 90 && Math.abs(point.y - (PITCH.y0 + PITCH.y1) / 2) < 150;
}
