// Dusk Derby: pitch, teams and match settings.
// One place for every number the world and the renderer share, so a tweak
// here moves the whole game at once and no magic number hides in a module.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The cage pitch: walls on all four sides, the ball bounces and never
// leaves play, so there are no throw-ins and the match never stalls.
export const PITCH = {
  x0: 130,
  y0: 130,
  x1: 1150,
  y1: 590,
};
export const GOAL_HALF = 78; // half the width of a goal mouth, in pixels
export const GOAL_DEPTH = 26; // how far the net sticks out past the line
export const MATCH_SECONDS = 120; // one match: two minutes on the clock
export const GOAL_CELEBRATION_SECONDS = 3;

export const TEAMS = {
  har: {
    key: 'har',
    name: 'Harbour Lights',
    short: 'HAR',
    shirt: '#12b5a5',
    shorts: '#f4f6f6',
    socks: '#0e8a7e',
    attackX: 1, // Harbour Lights attack the right-hand goal
  },
  emb: {
    key: 'emb',
    name: 'Ember Rovers',
    short: 'EMB',
    shirt: '#ff7a1a',
    shorts: '#26221f',
    socks: '#c85a10',
    attackX: -1, // Ember Rovers attack the left-hand goal
  },
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 205,
  sprintSpeed: 305,
  accel: 1500,
  friction: 900,
  staminaMax: 100,
  sprintDrain: 34, // per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  tackleRange: 26,
  trapRange: 26,
};

export const BALL = {
  radius: 9,
  friction: 150, // ground friction, px/s^2
  wallBounce: 0.62,
  passSpeed: 560,
  shootMin: 640,
  shootMax: 1010,
  gravity: 520, // pulls a rising shot back down, px/s^2
  maxLift: 46, // highest a full-power shot climbs, in pixels
  dribbleGap: 20, // ball sits this far ahead of its carrier
};

export const AI = {
  pressSpeed: 0.94, // pressing defender runs at 94% of walk speed
  carrierShootRange: 300, // carrier shoots once this close to the goal
  keeperLine: 34, // keeper stands this far off their goal line
  keeperSpeed: 250,
  diveSpeed: 460,
  tackleChancePerSecond: 1.15, // while touching the carrier
  supportSpread: 150, // how far teammates fan out from the ball
};

// Kickoff / formation spots, in pitch fractions (0..1 across, 0..1 down),
// written from the attacking team's side: x 0 is their own goal.
export const FORMATION = {
  gk: [0.05, 0.5],
  df: [0.24, 0.24],
  df2: [0.24, 0.76],
  mf: [0.46, 0.5],
  fw: [0.62, 0.5],
};
