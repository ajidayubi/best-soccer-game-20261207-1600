// Dusk Derby: everything the eye sees — the floodlit cage, the crowd, the
// players, the rising ball, the scoreboard and the banners. It only reads
// the world; it never changes it.
import { BALL, GOAL_CELEBRATION_SECONDS, GOAL_DEPTH, GOAL_HALF, PITCH, PLAYER, TEAMS, VIEW_H, VIEW_W } from './config.js';
import { clockText, matchResult } from './world.js';

const CENTRE_X = (PITCH.x0 + PITCH.x1) / 2;
const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;
const SKY_TOP = '#1b1440';
const SKY_BOTTOM = '#3d2b63';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSkyAndStands(ctx, world, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(1, SKY_BOTTOM);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // The stands: dark terraces on all four sides.
  ctx.fillStyle = '#241d33';
  ctx.fillRect(40, 40, VIEW_W - 80, 84);
  ctx.fillRect(40, 596, VIEW_W - 80, 84);
  ctx.fillRect(40, 124, 64, 472);
  ctx.fillRect(1176, 124, 64, 472);

  // The crowd: hundreds of dots that bob, and jump when a goal goes in.
  const jump = world.crowdExcite;
  for (const dot of world.crowd) {
    const bob = Math.sin(time * 2.2 + dot.phase) * 1.2 + jump * Math.abs(Math.sin(time * 9 + dot.phase)) * 7;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - bob, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floodlight towers in the corners, washing the pitch warm.
  for (const [lx, ly] of [[70, 60], [1210, 60], [70, 660], [1210, 660]]) {
    const glow = ctx.createRadialGradient(lx, ly, 8, lx, ly, 260);
    glow.addColorStop(0, 'rgba(255, 236, 170, 0.20)');
    glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 260, ly - 260, 520, 520);
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(lx - 4, ly - 34, 8, 34);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(lx, ly - 36, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mowed stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#358a44';
    ctx.fillRect(PITCH.x0 + (i * (PITCH.x1 - PITCH.x0)) / 10, PITCH.y0, (PITCH.x1 - PITCH.x0) / 10 + 1, PITCH.y1 - PITCH.y0);
  }
  // Walls of the cage.
  ctx.strokeStyle = '#dfe6e9';
  ctx.lineWidth = 5;
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTRE_X, PITCH.y0);
  ctx.lineTo(CENTRE_X, PITCH.y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and arcs, both ends.
  for (const [gx, dir] of [[PITCH.x0, 1], [PITCH.x1, -1]]) {
    ctx.strokeRect(Math.min(gx, gx + dir * 132), CENTRE_Y - 128, 132, 256);
    ctx.strokeRect(Math.min(gx, gx + dir * 52), CENTRE_Y - 62, 52, 124);
    ctx.beginPath();
    ctx.arc(gx + dir * 132, CENTRE_Y, 58, dir === 1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, dir === 1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx + dir * 92, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x0, PITCH.y0, 0],
    [PITCH.x1, PITCH.y0, Math.PI / 2],
    [PITCH.x1, PITCH.y1, Math.PI],
    [PITCH.x0, PITCH.y1, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const [gx, dir] of [[PITCH.x0, -1], [PITCH.x1, 1]]) {
    const x = gx + dir * GOAL_DEPTH;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, x), CENTRE_Y - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const y = CENTRE_Y - GOAL_HALF + (i * GOAL_HALF * 2) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const nx = gx + (dir * GOAL_DEPTH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(nx, CENTRE_Y - GOAL_HALF);
      ctx.lineTo(nx, CENTRE_Y + GOAL_HALF);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#f4f6f6';
    ctx.fillRect(gx - 3, CENTRE_Y - GOAL_HALF - 3, 6, 8);
    ctx.fillRect(gx - 3, CENTRE_Y + GOAL_HALF - 5, 6, 8);
    ctx.fillRect(gx - 3, CENTRE_Y - GOAL_HALF - 3, 6, GOAL_HALF * 2 + 6);
  }
}

function drawPlayer(ctx, world, p, time) {
  const team = TEAMS[p.team];
  const isControlled = world.controlledId === p.id;
  const isCarrier = world.ball.owner === p;

  // Ring under the controlled player, and a smaller one under the carrier.
  if (isControlled) {
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 24, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isCarrier) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 19, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shadow, then the body: a kit-coloured disc with a darker rim.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 13, PLAYER.radius - 2, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = Math.hypot(p.vx, p.vy) > 30 ? Math.sin(time * 14 + p.num) * 1.5 : 0;
  const diving = p.diving > 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (diving) ctx.rotate(p.team === 'har' ? -0.9 : 0.9);
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick: the direction the player runs and passes.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(Math.cos(p.face) * 6, Math.sin(p.face) * 6);
  ctx.lineTo(Math.cos(p.face) * (PLAYER.radius + 4), Math.sin(p.face) * (PLAYER.radius + 4));
  ctx.stroke();
  // Shirt number, big enough to read at a glance.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 1);
  ctx.restore();

  // Stamina bar under the controlled player only.
  if (isControlled) {
    const w = 44;
    const x = p.x - w / 2;
    const y = p.y + 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 1, y - 1, w + 2, 8, 3);
    ctx.fill();
    ctx.fillStyle = p.stamina > 30 ? '#7CFC9A' : '#ffb703';
    roundRect(ctx, x, y, Math.max(0, (w * p.stamina) / 100), 6, 3);
    ctx.fill();
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // The shadow stays on the ground; a rising shot lifts the ball off it.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, BALL.radius, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const lift = ball.z;
  const by = ball.y - lift;
  const scale = 1 + lift / 220;
  ctx.save();
  ctx.translate(ball.x, by);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(0, 0, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Black patches, so the ball reads at speed.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(-2, -2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4, 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, -5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScoreboard(ctx, world) {
  // Scoreboard, laid out on fixed slots so nothing overlaps:
  // title | HAR | score | clock | score | EMB, all centred on the pitch.
  const w = 400;
  const x = (VIEW_W - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(12, 16, 38, 0.88)';
  roundRect(ctx, x, y, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#9be8de';
  ctx.textAlign = 'left';
  ctx.fillText('DUSK DERBY', x + 14, y + 24);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.har.shirt;
  ctx.textAlign = 'right';
  ctx.fillText('HAR', x + 160, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score.har}`, x + 188, y + 24);
  ctx.fillStyle = '#ffe66d';
  ctx.fillText(clockText(world), x + 260, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${world.score.emb}`, x + 332, y + 24);
  ctx.fillStyle = TEAMS.emb.shirt;
  ctx.textAlign = 'left';
  ctx.fillText('EMB', x + 360, y + 24);
}

function drawHint(ctx, world) {
  ctx.fillStyle = 'rgba(12, 16, 38, 0.72)';
  roundRect(ctx, 300, VIEW_H - 34, 680, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#dfe6e9';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move · Z pass · X shoot (hold for power) · SHIFT sprint · TAB switch · P pause · R restart · M mute', VIEW_W / 2, VIEW_H - 20);
}

function drawBanner(ctx, title, sub, color) {
  ctx.fillStyle = 'rgba(10, 12, 30, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 40);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(sub, VIEW_W / 2, VIEW_H / 2 + 26);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 12, 30, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DUSK DERBY', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText('Harbour Lights  vs  Ember Rovers  ·  5-a-side under the floodlights', VIEW_W / 2, 268);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#dfe6e9';
  ctx.fillText('Two minutes. Most goals wins. The walls keep the ball in — no throw-ins, no stopping.', VIEW_W / 2, 306);
  ctx.fillStyle = '#12b5a5';
  roundRect(ctx, VIEW_W / 2 - 130, 350, 260, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('KICK OFF  ⏎', VIEW_W / 2, 379);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#dfe6e9';
  ctx.fillText('WASD / arrows to move · Z pass · X shoot · SHIFT sprint · TAB switch player', VIEW_W / 2, 448);
}

function drawFullTime(ctx, world) {
  drawBanner(ctx, 'FULL TIME', null, '#ffe66d');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${TEAMS.har.short} ${world.score.har} – ${world.score.emb} ${TEAMS.emb.short}`, VIEW_W / 2, VIEW_H / 2 + 22);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(matchResult(world), VIEW_W / 2, VIEW_H / 2 + 62);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#dfe6e9';
  const scorers = world.scorers.length > 0
    ? world.scorers.map((s) => `${s.name} ${s.minute}`).join('   ·   ')
    : 'No goals — a goalless derby.';
  ctx.fillText(`Scorers: ${scorers}`, VIEW_W / 2, VIEW_H / 2 + 100);
  ctx.fillText('Press R to play again', VIEW_W / 2, VIEW_H / 2 + 140);
}

function drawGoalBanner(ctx, world) {
  const scorer = world.goalScorer;
  const title = 'GOAL!';
  ctx.save();
  ctx.globalAlpha = Math.min(1, (GOAL_CELEBRATION_SECONDS - world.goalTimer) * 4);
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, 200);
  ctx.fillStyle = '#ffffff';
  ctx.font = '28px system-ui, sans-serif';
  ctx.fillText(scorer ? `${scorer.name} scores for ${TEAMS[scorer.team].name}` : 'A goal at the death!', VIEW_W / 2, 258);
  ctx.restore();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
}

export function render(ctx, world, time) {
  drawSkyAndStands(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, sorted so lower ones draw over higher ones.
  const players = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, world, p, time);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  drawHint(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  else if (world.phase === 'goal') drawGoalBanner(ctx, world);
  else if (world.phase === 'fulltime') drawFullTime(ctx, world);
  else if (world.phase === 'paused') drawBanner(ctx, 'PAUSED', 'Press P to resume', '#ffffff');

  // The status line screen readers announce.
  const status = document.getElementById('status');
  if (status) {
    const carrier = world.ball.owner;
    status.textContent = `Dusk Derby, ${world.score.har} ${world.score.emb}, ${clockText(world)} remaining. ${
      carrier ? `${carrier.name} has the ball.` : 'The ball is loose.'
    }`;
  }
}
