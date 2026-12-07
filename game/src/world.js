// Dusk Derby: the match itself — players, the ball, the clock and the rules.
// Everything that happens on the pitch lives here; render.js only draws
// this state and input.js only feeds it orders. No DOM, no canvas here, so
// the headless self-test can run the whole match in plain Node.
import {
  AI,
  BALL,
  FORMATION,
  GOAL_CELEBRATION_SECONDS,
  GOAL_DEPTH,
  GOAL_HALF,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  TEAMS,
} from './config.js';
import { mulberry32, rangeRandom } from './random.js';

const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;
const HAR_LINE = PITCH.x0; // Harbour Lights defend the left goal
const EMB_LINE = PITCH.x1; // Ember Rovers defend the right goal

const NAMES = {
  har: ['Bayu', 'Dimas', 'Raka', 'Fajar', 'Gilang'],
  emb: ['Arka', 'Bimo', 'Cakra', 'Deni', 'Eko'],
};
const NUMBERS = {
  har: [1, 2, 3, 7, 9],
  emb: [1, 2, 3, 8, 10],
};
const ROLES = ['gk', 'df', 'df2', 'mf', 'fw'];

const CROWD_COLORS = ['#ffd166', '#ef476f', '#8ecae6', '#f4f6f6', '#ffb703', '#90be6d'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function makePlayer(teamKey, index, formationX, formationY) {
  return {
    id: `${teamKey}-${index}`,
    team: teamKey,
    role: ROLES[index],
    num: NUMBERS[teamKey][index],
    name: NAMES[teamKey][index],
    x: formationX,
    y: formationY,
    homeX: formationX,
    homeY: formationY,
    vx: 0,
    vy: 0,
    face: teamKey === 'har' ? 0 : Math.PI, // Harbour face right, Ember face left
    stamina: PLAYER.staminaMax,
    sprinting: false,
    diving: 0,
    diveX: 0,
    diveY: 0,
  };
}

function makeCrowd(rng) {
  const dots = [];
  const pushStrip = (x0, x1, y0, y1, step) => {
    for (let x = x0; x <= x1; x += step) {
      for (let y = y0; y <= y1; y += step) {
        if (rng() < 0.82) {
          dots.push({
            x: x + rangeRandom(rng, -3, 3),
            y: y + rangeRandom(rng, -3, 3),
            color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
            phase: rng() * Math.PI * 2,
            size: rangeRandom(rng, 2.2, 3.6),
          });
        }
      }
    }
  };
  // Stands on all four sides of the cage, outside the walls.
  pushStrip(150, 1130, 62, 104, 13); // top stand
  pushStrip(150, 1130, 616, 658, 13); // bottom stand
  pushStrip(62, 100, 150, 570, 13); // left stand
  pushStrip(1180, 1218, 150, 570, 13); // right stand
  return dots;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng,
    phase: 'title', // title | play | goal | fulltime | paused
    phaseBeforePause: 'play',
    timeLeft: MATCH_SECONDS,
    score: { har: 0, emb: 0 },
    players: [],
    ball: {
      x: (PITCH.x0 + PITCH.x1) / 2,
      y: CENTRE_Y,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      owner: null,
      passTarget: null,
      shot: false,
      lastTouch: null,
    },
    controlledId: null,
    goalTimer: 0,
    goalScorer: null,
    crowdExcite: 0.15,
    crowd: makeCrowd(rng),
    confetti: [],
    scorers: [],
    events: [],
    whistleBlasts: 0,
  };
  placeKickoff(world, 'har');
  return world;
}

export function goalLineX(teamKey) {
  return teamKey === 'har' ? HAR_LINE : EMB_LINE;
}

export function attackGoalX(teamKey) {
  // The goal this team attacks: Harbour shoot right, Ember shoot left.
  return teamKey === 'har' ? EMB_LINE : HAR_LINE;
}

function formationSpot(teamKey, role, fractionX, fractionY) {
  const attack = TEAMS[teamKey].attackX;
  const x = attack === 1
    ? PITCH.x0 + fractionX * (PITCH.x1 - PITCH.x0)
    : PITCH.x1 - fractionX * (PITCH.x1 - PITCH.x0);
  const y = PITCH.y0 + fractionY * (PITCH.y1 - PITCH.y0);
  return { x, y };
}

export function placeKickoff(world, kickingTeam) {
  world.players = [];
  for (const teamKey of ['har', 'emb']) {
    ROLES.forEach((role, index) => {
      const [fx, fy] = FORMATION[role];
      const spot = formationSpot(teamKey, role, fx, fy);
      world.players.push(makePlayer(teamKey, index, spot.x, spot.y));
    });
  }
  // The kicking team's forward takes the ball at the centre spot.
  const kicker = world.players.find((p) => p.team === kickingTeam && p.role === 'fw');
  kicker.x = (PITCH.x0 + PITCH.x1) / 2;
  kicker.y = CENTRE_Y + 26;
  const mate = world.players.find((p) => p.team === kickingTeam && p.role === 'mf');
  mate.x = (PITCH.x0 + PITCH.x1) / 2;
  mate.y = CENTRE_Y - 26;
  world.ball.x = (PITCH.x0 + PITCH.x1) / 2;
  world.ball.y = CENTRE_Y;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = kicker;
  world.ball.passTarget = null;
  world.ball.shot = false;
  world.ball.lastTouch = kicker;
  world.controlledId = kickingTeam === 'har' ? kicker.id : nearestTeammateToBall(world, 'har').id;
  world.goalTimer = 0;
  world.goalScorer = null;
}

export function resetMatch(world) {
  world.score = { har: 0, emb: 0 };
  world.timeLeft = MATCH_SECONDS;
  world.scorers = [];
  world.events = [];
  world.confetti = [];
  world.crowdExcite = 0.15;
  world.phase = 'title';
  placeKickoff(world, 'har');
}

export function startMatch(world) {
  if (world.phase === 'title' || world.phase === 'fulltime') {
    if (world.phase === 'fulltime') resetMatch(world);
    placeKickoff(world, 'har');
    world.phase = 'play';
    logEvent(world, 'Kick off — Harbour Lights start the derby');
  }
}

export function playerById(world, id) {
  return world.players.find((p) => p.id === id) || null;
}

export function controlledPlayer(world) {
  return playerById(world, world.controlledId);
}

export function ballCarrier(world) {
  return world.ball.owner;
}

function nearestTeammateToBall(world, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== teamKey || p.role === 'gk') continue;
    const d = distance(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || world.players.find((p) => p.team === teamKey);
}

function nearestOpponentToBall(world, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team === teamKey) continue;
    const d = distance(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function logEvent(world, text) {
  world.events.push(text);
  if (world.events.length > 10) world.events.shift();
}

function spawnConfetti(world, count) {
  for (let i = 0; i < count; i++) {
    world.confetti.push({
      x: rangeRandom(world.rng, PITCH.x0, PITCH.x1),
      y: rangeRandom(world.rng, PITCH.y0, PITCH.y0 + 120),
      vx: rangeRandom(world.rng, -30, 30),
      vy: rangeRandom(world.rng, 40, 130),
      color: CROWD_COLORS[Math.floor(world.rng() * CROWD_COLORS.length)],
      rot: world.rng() * Math.PI * 2,
      vr: rangeRandom(world.rng, -4, 4),
      life: rangeRandom(world.rng, 1.6, 2.8),
    });
  }
}

function onGoal(world, scoringTeam, scorer) {
  world.score[scoringTeam] += 1;
  const elapsed = MATCH_SECONDS - world.timeLeft;
  const minute = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  world.scorers.push({ team: scoringTeam, name: scorer ? scorer.name : '—', num: scorer ? scorer.num : 0, minute });
  world.goalScorer = scorer;
  world.phase = 'goal';
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.crowdExcite = 1;
  world.ball.owner = null;
  world.ball.shot = false;
  world.ball.vx = 0;
  world.ball.vy = 0;
  spawnConfetti(world, 170);
  logEvent(world, `GOAL ${TEAMS[scoringTeam].short} — ${scorer ? scorer.name : ''} (${minute})`);
  // The scorer runs to the corner to celebrate.
  if (scorer) {
    scorer.x = clamp(scorer.x, PITCH.x0 + 40, PITCH.x1 - 40);
    scorer.y = scoringTeam === 'har' ? PITCH.y0 + 46 : PITCH.y1 - 46;
  }
}

function passBall(world, passer, target) {
  if (!target || target === passer) return false;
  const dx = target.x - world.ball.x;
  const dy = target.y - world.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  // Lead the target slightly so they run onto the pass.
  const lead = 0.25;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const tdx = tx - world.ball.x;
  const tdy = ty - world.ball.y;
  const td = Math.hypot(tdx, tdy) || 1;
  world.ball.vx = (tdx / td) * BALL.passSpeed;
  world.ball.vy = (tdy / td) * BALL.passSpeed;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
  world.ball.passTarget = target;
  world.ball.shot = false;
  world.ball.lastTouch = passer;
  passer.face = Math.atan2(dy, dx);
  logEvent(world, `${passer.name} passes to ${target.name}`);
  return true;
}

function bestPassTarget(world, passer) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'gk') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const angle = Math.atan2(dy, dx);
    let diff = Math.abs(angle - passer.face);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const ahead = Math.cos(diff); // 1 = straight ahead of where they face
    // Openness: how far the nearest opponent is from this mate.
    let nearestOpp = Infinity;
    for (const opp of world.players) {
      if (opp.team === passer.team) continue;
      nearestOpp = Math.min(nearestOpp, distance(opp.x, opp.y, mate.x, mate.y));
    }
    const forward = passer.team === 'har' ? mate.x - passer.x : passer.x - mate.x;
    const score = ahead * 2.2 + Math.min(nearestOpp, 220) / 220 + forward / 500 - d / 1400;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function shootBall(world, shooter, power, aim) {
  const goalX = attackGoalX(shooter.team);
  // Aim at the far corner by default; a mouse aim overrides it.
  let targetY = CENTRE_Y + (shooter.y < CENTRE_Y ? -GOAL_HALF * 0.62 : GOAL_HALF * 0.62);
  let targetX = goalX;
  if (aim) {
    targetX = goalX;
    targetY = clamp(aim.y, CENTRE_Y - GOAL_HALF + 12, CENTRE_Y + GOAL_HALF - 12);
  }
  const dx = targetX - world.ball.x;
  const dy = targetY - world.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.shootMin + (BALL.shootMax - BALL.shootMin) * power;
  world.ball.vx = (dx / d) * speed;
  world.ball.vy = (dy / d) * speed;
  // A hard shot rises off its shadow; a soft one stays on the ground.
  world.ball.z = 0;
  world.ball.vz = power > 0.7 ? ((power - 0.7) / 0.3) * 300 : 0;
  world.ball.owner = null;
  world.ball.passTarget = null;
  world.ball.shot = true;
  world.ball.lastTouch = shooter;
  shooter.face = Math.atan2(dy, dx);
  logEvent(world, `${shooter.name} shoots (${Math.round(power * 100)}% power)`);
  keeperDive(world, shooter.team === 'har' ? 'emb' : 'har');
}

function keeperDive(world, keeperTeam) {
  const keeper = world.players.find((p) => p.team === keeperTeam && p.role === 'gk');
  if (!keeper || keeper.diving > 0) return;
  // Dive at where the ball will cross the keeper's goal line.
  const lineX = goalLineX(keeperTeam);
  const ball = world.ball;
  if (Math.abs(ball.vx) < 50) return;
  const t = (lineX - ball.x) / ball.vx;
  if (t < 0 || t > 0.9) return;
  const yAtLine = ball.y + ball.vy * t;
  keeper.diving = 0.55;
  keeper.diveX = clamp(lineX + (keeperTeam === 'har' ? 26 : -26), PITCH.x0, PITCH.x1);
  keeper.diveY = clamp(yAtLine, CENTRE_Y - GOAL_HALF - 30, CENTRE_Y + GOAL_HALF + 30);
}

function movePlayer(world, p, dt, tx, ty, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= Math.max(0, 1 - PLAYER.friction * dt / 60);
    p.vy *= Math.max(0, 1 - PLAYER.friction * dt / 60);
    return;
  }
  const want = Math.min(speed, d * 6);
  p.vx += ((dx / d) * want - p.vx) * Math.min(1, 10 * dt);
  p.vy += ((dy / d) * want - p.vy) * Math.min(1, 10 * dt);
  if (Math.hypot(p.vx, p.vy) > 12) p.face = Math.atan2(p.vy, p.vx);
}

function integratePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x0 + PLAYER.radius, PITCH.x1 - PLAYER.radius);
  p.y = clamp(p.y, PITCH.y0 + PLAYER.radius, PITCH.y1 - PLAYER.radius);
}

function separatePlayers(world) {
  const list = world.players;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 + 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function runPlayerAI(world, p, dt) {
  const ball = world.ball;
  const myGoalX = goalLineX(p.team);
  const theirGoalX = attackGoalX(p.team);

  if (p.role === 'gk') {
    if (p.diving > 0) {
      p.diving -= dt;
      movePlayer(world, p, dt, p.diveX, p.diveY, AI.diveSpeed);
      return;
    }
    // Shuffle along the line, staying between the ball and the goal.
    const guardX = myGoalX + (p.team === 'har' ? AI.keeperLine : -AI.keeperLine);
    const guardY = clamp(ball.y, CENTRE_Y - GOAL_HALF - 26, CENTRE_Y + GOAL_HALF + 26);
    movePlayer(world, p, dt, guardX, guardY, AI.keeperSpeed);
    return;
  }

  if (ball.owner === p) {
    // I have the ball: dribble at their goal, shoot when in range.
    const distGoal = distance(p.x, p.y, theirGoalX, CENTRE_Y);
    if (distGoal < AI.carrierShootRange && Math.abs(p.y - CENTRE_Y) < 190) {
      shootBall(world, p, 0.55 + world.rng() * 0.35, null);
      return;
    }
    // Sometimes slip a pass when a defender is breathing down my neck.
    const presser = nearestOpponentToBall(world, p.team === 'har' ? 'emb' : 'har');
    if (presser && distance(presser.x, presser.y, p.x, p.y) < 46 && world.rng() < dt * 0.9) {
      const target = bestPassTarget(world, p);
      if (target) passBall(world, p, target);
      return;
    }
    const aimY = CENTRE_Y + (p.y > CENTRE_Y ? -46 : 46);
    movePlayer(world, p, dt, theirGoalX, aimY, PLAYER.walkSpeed * 0.96);
    return;
  }

  if (ball.owner && ball.owner.team === p.team) {
    // My team has it: spread out and offer a passing lane, pulled a little
    // toward the carrier so the shape follows the play.
    const carrier = ball.owner;
    const pull = 0.45;
    const tx = p.homeX + (carrier.x - p.homeX) * pull;
    const ty = p.homeY + (carrier.y - p.homeY) * pull;
    movePlayer(world, p, dt, tx, ty, PLAYER.walkSpeed * 0.85);
    return;
  }

  if (!ball.owner) {
    // Loose ball: the nearest outfielder on each side chases it.
    const nearest = nearestTeammateToBall(world, p.team);
    if (nearest === p) {
      movePlayer(world, p, dt, ball.x, ball.y, PLAYER.walkSpeed);
    } else {
      movePlayer(world, p, dt, p.homeX, p.homeY, PLAYER.walkSpeed * 0.7);
    }
    return;
  }

  // The other team has it: nearest presses, the rest drop goal-side.
  const carrier = ball.owner;
  const nearest = nearestTeammateToBall(world, p.team);
  if (nearest === p) {
    movePlayer(world, p, dt, carrier.x, carrier.y, PLAYER.walkSpeed * AI.pressSpeed);
  } else {
    const gx = p.homeX + (carrier.x - p.homeX) * 0.25;
    const gy = p.homeY + (carrier.y - p.homeY) * 0.25;
    movePlayer(world, p, dt, gx, gy, PLAYER.walkSpeed * 0.8);
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its carrier.
    const carrier = ball.owner;
    ball.x = carrier.x + Math.cos(carrier.face) * BALL.dribbleGap;
    ball.y = carrier.y + Math.sin(carrier.face) * BALL.dribbleGap;
    ball.z = 0;
    ball.vz = 0;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 0) {
    const next = Math.max(0, speed - BALL.friction * dt);
    ball.vx = (ball.vx / speed) * next;
    ball.vy = (ball.vy / speed) * next;
  }
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  // Goal or wall? A ball crossing a goal line inside the mouth is a goal.
  if (ball.x < HAR_LINE - 2) {
    if (Math.abs(ball.y - CENTRE_Y) < GOAL_HALF && ball.z < 60) {
      onGoal(world, 'emb', ball.lastTouch);
      return;
    }
    ball.x = HAR_LINE - 2;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
  }
  if (ball.x > EMB_LINE + 2) {
    if (Math.abs(ball.y - CENTRE_Y) < GOAL_HALF && ball.z < 60) {
      onGoal(world, 'har', ball.lastTouch);
      return;
    }
    ball.x = EMB_LINE + 2;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
  }
  if (ball.y < PITCH.y0 + BALL.radius) {
    ball.y = PITCH.y0 + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  }
  if (ball.y > PITCH.y1 - BALL.radius) {
    ball.y = PITCH.y1 - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }

  // Trapping: a player close to a slow, low ball takes it.
  if (ball.z < 14) {
    let best = null;
    let bestD = Infinity;
    for (const p of world.players) {
      const d = distance(p.x, p.y, ball.x, ball.y);
      const limit = ball.passTarget === p ? PLAYER.trapRange + 14 : PLAYER.trapRange;
      const speedOk = ball.passTarget === p ? speed < 720 : speed < 430;
      if (d < limit && speedOk && d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      ball.owner = best;
      ball.passTarget = null;
      ball.shot = false;
      ball.vx = 0;
      ball.vy = 0;
      if (best.team === 'har') {
        world.controlledId = best.id;
      }
      logEvent(world, `${best.name} takes the ball`);
    }
  }

  // A diving keeper smothers a shot inside the box.
  for (const keeper of world.players) {
    if (keeper.role !== 'gk' || keeper.diving <= 0) continue;
    const d = distance(keeper.x, keeper.y, ball.x, ball.y);
    if (d < 30 && ball.z < 34 && ball.shot) {
      ball.shot = false;
      ball.vx = -ball.vx * 0.45 + (keeper.team === 'har' ? 120 : -120);
      ball.vy = (world.rng() - 0.5) * 320;
      ball.vz = 120;
      ball.passTarget = null;
      logEvent(world, `${keeper.name} SAVES it!`);
    }
  }
}

function updateTackles(world, dt) {
  const carrier = world.ball.owner;
  if (!carrier) return;
  for (const opp of world.players) {
    if (opp.team === carrier.team) continue;
    if (distance(opp.x, opp.y, carrier.x, carrier.y) < PLAYER.tackleRange) {
      if (world.rng() < AI.tackleChancePerSecond * dt) {
        // The ball pops loose away from the tackler.
        const dx = carrier.x - opp.x;
        const dy = carrier.y - opp.y;
        const d = Math.hypot(dx, dy) || 1;
        world.ball.owner = null;
        world.ball.passTarget = null;
        world.ball.shot = false;
        world.ball.vx = (dx / d) * 260 + (world.rng() - 0.5) * 120;
        world.ball.vy = (dy / d) * 260 + (world.rng() - 0.5) * 120;
        world.ball.lastTouch = opp;
        logEvent(world, `${opp.name} wins it back!`);
        return;
      }
    }
  }
}

function switchControlToNearest(world) {
  const best = nearestTeammateToBall(world, 'har');
  if (best) world.controlledId = best.id;
}

export function update(world, dt, input) {
  dt = Math.min(dt, 0.05);
  world.crowdExcite = Math.max(0.12, world.crowdExcite - dt * 0.22);

  // Confetti always falls while it lives.
  for (let i = world.confetti.length - 1; i >= 0; i--) {
    const c = world.confetti[i];
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    if (c.life <= 0 || c.y > PITCH.y1 + 40) world.confetti.splice(i, 1);
  }

  if (input.restart) {
    resetMatch(world);
    world.phase = 'play';
    return;
  }

  if (world.phase === 'title') {
    if (input.start) startMatch(world);
    return;
  }
  if (world.phase === 'fulltime') {
    if (input.start) {
      resetMatch(world);
      world.phase = 'play';
    }
    return;
  }
  if (input.pause) {
    if (world.phase === 'play') {
      world.phaseBeforePause = 'play';
      world.phase = 'paused';
    } else if (world.phase === 'paused') {
      world.phase = world.phaseBeforePause;
    }
    return;
  }
  if (world.phase === 'paused') return;

  if (world.phase === 'goal') {
    world.goalTimer -= dt;
    for (const p of world.players) {
      // Everyone jogs back toward their half while the crowd cheers.
      movePlayer(world, p, dt, p.homeX, p.homeY, PLAYER.walkSpeed * 0.5);
      integratePlayer(p, dt);
    }
    if (world.goalTimer <= 0) {
      const conceding = world.goalScorer && world.goalScorer.team === 'har' ? 'emb' : 'har';
      placeKickoff(world, conceding);
      world.phase = 'play';
      logEvent(world, 'Play resumes from the centre');
    }
    return;
  }

  // Phase: play.
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.phase = 'fulltime';
    world.ball.owner = null;
    logEvent(world, 'FULL TIME');
    return;
  }

  const controlled = controlledPlayer(world);
  if (controlled) {
    if (input.cycle) {
      const mates = world.players.filter((p) => p.team === 'har' && p.role !== 'gk' && p !== controlled);
      mates.sort((a, b) => distance(a.x, a.y, world.ball.x, world.ball.y) - distance(b.x, b.y, world.ball.x, world.ball.y));
      if (mates.length > 0) world.controlledId = mates[0].id;
    }
    const sprinting = input.sprint && controlled.stamina > 1 && (input.move.x !== 0 || input.move.y !== 0);
    controlled.sprinting = sprinting;
    if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - PLAYER.sprintDrain * dt);
    else controlled.stamina = Math.min(PLAYER.staminaMax, controlled.stamina + PLAYER.staminaRegen * dt);
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const mx = input.move.x;
    const my = input.move.y;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      controlled.vx += ((mx / len) * speed - controlled.vx) * Math.min(1, 12 * dt);
      controlled.vy += ((my / len) * speed - controlled.vy) * Math.min(1, 12 * dt);
      controlled.face = Math.atan2(my, mx);
    } else {
      controlled.vx *= Math.max(0, 1 - PLAYER.friction * dt / 60);
      controlled.vy *= Math.max(0, 1 - PLAYER.friction * dt / 60);
    }

    if (world.ball.owner === controlled) {
      if (input.pass) {
        const target = input.passTo && input.passTo.team === 'har' ? input.passTo : bestPassTarget(world, controlled);
        if (target) {
          passBall(world, controlled, target);
          // Control follows the pass: you play as the receiver next.
          world.controlledId = target.id;
        }
      } else if (input.shoot !== null && input.shoot !== undefined) {
        shootBall(world, controlled, input.shoot, input.shootAim);
        switchControlToNearest(world);
      }
    }
  }

  // Everyone else plays their part.
  for (const p of world.players) {
    if (p === controlled) continue;
    runPlayerAI(world, p, dt);
  }
  for (const p of world.players) integratePlayer(p, dt);
  separatePlayers(world);
  updateTackles(world, dt);
  updateBall(world, dt);

  // If your team wins the ball, control jumps to the new carrier.
  if (world.ball.owner && world.ball.owner.team === 'har') {
    world.controlledId = world.ball.owner.id;
  }
}

export function matchResult(world) {
  if (world.score.har > world.score.emb) return 'Harbour Lights win the derby!';
  if (world.score.emb > world.score.har) return 'Ember Rovers take the derby.';
  return 'Honours even — a derby draw.';
}

export function clockText(world) {
  const total = Math.max(0, Math.ceil(world.timeLeft));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
