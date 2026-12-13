// Emberlight — The Lantern Maze: every tunable number and colour in one place.
// The maze, the fog, the oil and the scoring all read from here, so a level
// is a row in LEVELS and a difficulty is a row in DIFFICULTIES.

export const TILE = 46;              // world pixels per maze cell
export const PLAYER_RADIUS = 13;     // collision circle, world pixels
export const PLAYER_SPEED = 215;     // world pixels per second at full tilt
export const PLAYER_ACCEL = 2600;    // how fast the keeper reaches that speed
export const WISP_SPEED = 92;        // shadow wisps drift slower than you run

export const DIFFICULTIES = {
  cozy:     { label: 'Cozy',     light: 5.6, oilDrain: 0.55, wispHarm: 10, blurb: 'A wide lantern glow and slow oil. Learn the deep.' },
  standard: { label: 'Standard', light: 4.6, oilDrain: 0.85, wispHarm: 16, blurb: 'The keeper\u2019s usual night: fair light, fair oil.' },
  gloom:    { label: 'Gloom',    light: 3.6, oilDrain: 1.25, wispHarm: 24, blurb: 'A pinched flame and hungry dark. For old keepers.' },
};

// One row per named depth; past the last row the maze keeps growing by formula
// (see levelSpec), so the run never truly ends, it only deepens.
export const LEVELS = [
  { name: 'The First Turning', cols: 15, rows: 11, keys: 1, gems: 6,  flasks: 2, wisps: 0, braid: 0.10 },
  { name: 'Candle Rows',       cols: 19, rows: 13, keys: 1, gems: 8,  flasks: 2, wisps: 1, braid: 0.12 },
  { name: 'The Salt Gallery',  cols: 23, rows: 15, keys: 2, gems: 10, flasks: 3, wisps: 2, braid: 0.14 },
  { name: 'Undertow Halls',    cols: 27, rows: 17, keys: 2, gems: 12, flasks: 3, wisps: 3, braid: 0.16 },
  { name: 'The Ember Vault',   cols: 31, rows: 19, keys: 3, gems: 14, flasks: 4, wisps: 4, braid: 0.18 },
  { name: 'Where Maps End',    cols: 35, rows: 21, keys: 3, gems: 16, flasks: 4, wisps: 5, braid: 0.20 },
];

export function levelSpec(level) {
  const base = LEVELS[Math.min(level - 1, LEVELS.length - 1)];
  const extra = Math.max(0, level - LEVELS.length);
  return {
    name: extra ? `The Deep, Turning ${extra + 1}` : base.name,
    cols: base.cols + extra * 4,
    rows: base.rows + extra * 2,
    keys: Math.min(4, base.keys + Math.floor(extra / 2)),
    gems: base.gems + extra * 2,
    flasks: base.flasks + Math.floor(extra / 2),
    wisps: base.wisps + extra,
    braid: Math.min(0.3, base.braid + extra * 0.02),
  };
}

// The palette: deep blue stone, warm lantern amber, one findable green-gold
// for the exit. Nothing else in the game is allowed to glow that colour.
export const PALETTE = {
  abyss: '#070b16',
  floorA: '#27365e',
  floorB: '#212f54',
  floorSeen: '#18264a',
  wallTop: '#5573ab',
  wallFace: '#3a5284',
  wallEdge: '#7d9cc9',
  wallSeen: '#2a3f6e',
  grout: 'rgba(6,10,22,0.55)',
  amber: '#ffb84d',
  amberSoft: '#ffd9a0',
  ember: '#ff7a3c',
  exit: '#7dffb0',
  exitDeep: '#1d7a4a',
  key: '#ffd94d',
  gem: '#6ee7ff',
  oil: '#ffb84d',
  wisp: '#b48cff',
  ink: '#eef3ff',
  inkDim: '#9db2d8',
  panel: 'rgba(10,16,34,0.88)',
  panelEdge: 'rgba(140,170,230,0.35)',
};

export const SCORE = {
  gem: 40,
  key: 120,
  flask: 15,
  exitBase: 300,
  parSecondBonus: 4,   // points per second under par, capped in main.js
  stepCost: 1,         // every cell entered past the shortest route costs 1
};
