// Emberlight — The Lantern Maze: the keeper, the oil, the wisps and the
// run itself. Movement is continuous with wall sliding; a click pathfinds
// a route through charted stone; the map, the timer and the step counter
// never stop counting. Depths deepen without end: bigger mazes, more
// brass keys, hungrier dark.

import { TILE, PLAYER_RADIUS, PLAYER_SPEED, PLAYER_ACCEL, WISP_SPEED, DIFFICULTIES, SCORE } from './config.js';
import { buildLevel, findPath, DIRS } from './maze.js';
import { render, formatTime } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const runSeed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9) + 1;
const shotName = params.get('shot');

const cellKey = (x, y) => `${x},${y}`;
const cellCenter = (c) => ({ x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE });

const game = {
  mode: 'title',
  now: 0,
  level: 1,
  score: 0,
  difficulty: 'standard',
  difficulties: DIFFICULTIES,
  run: null,
  player: { x: 0, y: 0, vx: 0, vy: 0, facingX: 1, walkPhase: 0, invulnT: 0, stepAcc: 0 },
  playerCell: { x: 0, y: 0 },
  wisps: [],
  camera: { x: 0, y: 0, zoom: 1.22 },
  lightCells: DIFFICULTIES.standard.light,
  walkPath: null,
  walkIndex: 0,
  particles: [],
  floaters: [],
  lastResult: null,
  lockedMsgAt: -9,
  lowOilWarned: false,
};

const view = { w: 1280, h: 720 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ------------------------------------------------------------ run setup

function startDepth(level, { keepScore = true } = {}) {
  const built = buildLevel(runSeed, level);
  game.level = level;
  if (!keepScore) game.score = 0;
  game.run = {
    ...built,
    keys: built.keys.map((c) => ({ ...c, taken: false })),
    gems: built.gems.map((c) => ({ ...c, taken: false })),
    flasks: built.flasks.map((c) => ({ ...c, taken: false })),
    explored: new Set(),
    time: 0,
    steps: 0,
    gemsGot: 0,
    keysGot: 0,
    oil: 100,
    score: 0,
    message: '',
    messageT: 0,
  };
  const startPos = cellCenter(built.start);
  Object.assign(game.player, {
    x: startPos.x, y: startPos.y, vx: 0, vy: 0, facingX: 1, invulnT: 0,
  });
  game.playerCell = { x: built.start.x, y: built.start.y };
  game.wisps = built.wispHomes.map((home, i) => {
    const pos = cellCenter(home);
    return { x: pos.x, y: pos.y, path: null, pathIndex: 0, phase: i * 1.93, lookX: 0, repathT: i * 0.3 };
  });
  game.walkPath = null;
  game.cameraHold = false;
  game.particles = [];
  game.floaters = [];
  game.lowOilWarned = false;
  revealAround(game.playerCell, currentLight());
  snapCamera();
  announceObjective();
}

function currentLight() {
  const diff = DIFFICULTIES[game.difficulty];
  const frac = game.run ? Math.max(0, Math.min(1, game.run.oil / 100)) : 1;
  return diff.light * (0.52 + 0.48 * frac);
}

function revealAround(cell, radius) {
  const { spec } = game.run;
  const r = Math.ceil(radius);
  for (let y = cell.y - r; y <= cell.y + r; y += 1) {
    for (let x = cell.x - r; x <= cell.x + r; x += 1) {
      if (x < 0 || y < 0 || x >= spec.cols || y >= spec.rows) continue;
      if (Math.hypot(x - cell.x, y - cell.y) <= radius + 0.35) {
        game.run.explored.add(cellKey(x, y));
      }
    }
  }
}

function say(message, seconds = 3.2) {
  game.run.message = message;
  game.run.messageT = seconds;
  statusEl.textContent = message;
}

function announceObjective() {
  const need = game.run.keys.length - game.run.keysGot;
  statusEl.textContent = need > 0
    ? `Depth ${game.level}. Find ${need} brass key${need > 1 ? 's' : ''}, then reach the green exit gate.`
    : 'The gate is open. Reach the green exit.';
}

// ------------------------------------------------------------- movement

function wallRectsNear(px, py) {
  const { maze, spec } = game.run;
  const cx = Math.floor(px / TILE);
  const cy = Math.floor(py / TILE);
  const rects = [];
  const T = 11;
  for (let y = cy - 1; y <= cy + 1; y += 1) {
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      if (x < 0 || y < 0 || x >= spec.cols || y >= spec.rows) continue;
      const cell = maze.at(x, y);
      if (cell.walls.n) rects.push([x * TILE - T / 2, y * TILE - T / 2, TILE + T, T]);
      if (cell.walls.s) rects.push([x * TILE - T / 2, (y + 1) * TILE - T / 2, TILE + T, T]);
      if (cell.walls.w) rects.push([x * TILE - T / 2, y * TILE - T / 2, T, TILE + T]);
      if (cell.walls.e) rects.push([(x + 1) * TILE - T / 2, y * TILE - T / 2, T, TILE + T]);
    }
  }
  return rects;
}

function collideCircle(p, radius) {
  let bumped = false;
  for (let pass = 0; pass < 3; pass += 1) {
    for (const [rx, ry, rw, rh] of wallRectsNear(p.x, p.y)) {
      const nearestX = Math.max(rx, Math.min(p.x, rx + rw));
      const nearestY = Math.max(ry, Math.min(p.y, ry + rh));
      const dx = p.x - nearestX;
      const dy = p.y - nearestY;
      const distSq = dx * dx + dy * dy;
      if (distSq >= radius * radius) continue;
      bumped = true;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        p.x = nearestX + (dx / dist) * radius;
        p.y = nearestY + (dy / dist) * radius;
      } else {
        // Centre inside the stone: leave by the shallowest face.
        const exits = [
          [p.x - rx, -1, 0], [rx + rw - p.x, 1, 0],
          [p.y - ry, 0, -1], [ry + rh - p.y, 0, 1],
        ].sort((a, b) => a[0] - b[0]);
        p.x += exits[0][1] * (exits[0][0] + radius);
        p.y += exits[0][2] * (exits[0][0] + radius);
      }
    }
  }
  return bumped;
}

function burst(x, y, color, count = 14, speed = 90) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 26,
      size: 2 + Math.random() * 3, color, life: 0.7, maxLife: 0.7,
    });
  }
}

function floater(x, y, str, color) {
  game.floaters.push({ x, y, str, color, life: 1.25 });
}

function updatePlayer(dt, input) {
  const p = game.player;
  let wantX = input.moveX;
  let wantY = input.moveY;
  if ((wantX || wantY) && game.walkPath) game.walkPath = null;

  if (!wantX && !wantY && game.walkPath) {
    const targetCell = game.walkPath[game.walkIndex];
    if (!targetCell) {
      game.walkPath = null;
    } else {
      const target = cellCenter(targetCell);
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 7) {
        game.walkIndex += 1;
        if (game.walkIndex >= game.walkPath.length) game.walkPath = null;
      } else {
        wantX = dx / dist;
        wantY = dy / dist;
      }
    }
  }

  const len = Math.hypot(wantX, wantY) || 1;
  const targetVx = (wantX / len) * PLAYER_SPEED * (wantX || wantY ? 1 : 0);
  const targetVy = (wantY / len) * PLAYER_SPEED * (wantX || wantY ? 1 : 0);
  const step = PLAYER_ACCEL * dt;
  p.vx += Math.max(-step, Math.min(step, targetVx - p.vx));
  p.vy += Math.max(-step, Math.min(step, targetVy - p.vy));
  const beforeX = p.x;
  const beforeY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const bumped = collideCircle(p, PLAYER_RADIUS);
  if (bumped && Math.hypot(p.vx, p.vy) > 150 && game.now - (p.lastBumpAt ?? -9) > 0.35) {
    p.lastBumpAt = game.now;
    sfx.bump();
  }
  const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
  if (Math.abs(p.vx) > 18) p.facingX = p.vx > 0 ? 1 : -1;
  if (moved > 0.4) {
    p.walkPhase += moved * 0.075;
    p.stepAcc += moved;
    if (p.stepAcc > 34) {
      p.stepAcc = 0;
      sfx.step();
      game.particles.push({
        x: p.x + (Math.random() - 0.5) * 10, y: p.y + 13,
        vx: (Math.random() - 0.5) * 14, vy: -8,
        size: 2.4, color: 'rgba(180,198,235,0.5)', life: 0.45, maxLife: 0.45,
      });
    }
  }
  p.invulnT = Math.max(0, p.invulnT - dt);

  const cell = { x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE) };
  if (cell.x !== game.playerCell.x || cell.y !== game.playerCell.y) {
    game.playerCell = cell;
    game.run.steps += 1;
  }
  revealAround(cell, game.lightCells);
  return moved;
}

// --------------------------------------------------------------- pickups

function checkPickups() {
  const p = game.player;
  const near = (item) => {
    const c = cellCenter(item);
    return Math.hypot(c.x - p.x, c.y - p.y) < 27;
  };
  for (const gem of game.run.gems) {
    if (gem.taken || !near(gem)) continue;
    gem.taken = true;
    game.run.gemsGot += 1;
    game.run.score += SCORE.gem;
    const c = cellCenter(gem);
    burst(c.x, c.y, '#6ee7ff', 12, 80);
    floater(c.x, c.y - 22, `+${SCORE.gem} gem`, '#6ee7ff');
    sfx.gem();
  }
  for (const flask of game.run.flasks) {
    if (flask.taken || !near(flask)) continue;
    flask.taken = true;
    game.run.oil = Math.min(100, game.run.oil + 38);
    game.run.score += SCORE.flask;
    game.lowOilWarned = game.run.oil < 22;
    const c = cellCenter(flask);
    burst(c.x, c.y, '#ffb84d', 12, 70);
    floater(c.x, c.y - 22, 'Oil +38', '#ffb84d');
    say('Lamp oil. The flame stands taller.');
    sfx.flask();
  }
  for (const keyItem of game.run.keys) {
    if (keyItem.taken || !near(keyItem)) continue;
    keyItem.taken = true;
    game.run.keysGot += 1;
    game.run.score += SCORE.key;
    const c = cellCenter(keyItem);
    burst(c.x, c.y, '#ffd94d', 20, 110);
    floater(c.x, c.y - 24, `Brass key ${game.run.keysGot}/${game.run.keys.length}`, '#ffd94d');
    const need = game.run.keys.length - game.run.keysGot;
    say(need > 0
      ? `A brass key! ${need} more chain${need > 1 ? 's' : ''} the gate.`
      : 'The last key turns somewhere in the dark — the EXIT gate is open!', 4);
    announceObjective();
    sfx.key();
    if (need === 0) sfx.unlock();
  }
  // The gate itself.
  if (game.playerCell.x === game.run.exit.x && game.playerCell.y === game.run.exit.y) {
    if (game.run.keysGot >= game.run.keys.length) finishDepth();
    else if (game.now - game.lockedMsgAt > 2.4) {
      game.lockedMsgAt = game.now;
      const need = game.run.keys.length - game.run.keysGot;
      say(`Chained shut. ${need} brass key${need > 1 ? 's' : ''} still hide${need > 1 ? '' : 's'} in the deep.`);
      sfx.locked();
    }
  }
}

function finishDepth() {
  const run = game.run;
  const timeBonus = Math.max(0, Math.min(240, Math.round((run.parSeconds - run.time) * SCORE.parSecondBonus)));
  const wasted = Math.max(0, run.steps - run.parSteps * 2);
  const depthScore = run.score + SCORE.exitBase + timeBonus - wasted * SCORE.stepCost;
  game.score += depthScore;
  run.score = 0;
  const chartedPct = Math.round((run.explored.size / (run.spec.cols * run.spec.rows)) * 100);
  game.lastResult = {
    time: run.time,
    parSeconds: run.parSeconds,
    steps: run.steps,
    parSteps: run.parSteps,
    gemsGot: run.gemsGot,
    gemsTotal: run.gems.length,
    chartedPct,
    score: depthScore,
    stars: 1 + (run.time <= run.parSeconds ? 1 : 0) + (run.steps <= run.parSteps * 2.4 ? 1 : 0),
  };
  game.mode = 'levelDone';
  game.walkPath = null;
  const c = cellCenter(run.exit);
  burst(c.x, c.y, '#7dffb0', 42, 170);
  burst(c.x, c.y, '#ffd94d', 26, 130);
  statusEl.textContent = `Depth ${game.level} cleared in ${formatTime(run.time)}.`;
  sfx.win();
}

// ---------------------------------------------------------------- wisps

function updateWisps(dt) {
  const { run } = game;
  for (const wisp of game.wisps) {
    wisp.repathT -= dt;
    const wispCell = { x: Math.floor(wisp.x / TILE), y: Math.floor(wisp.y / TILE) };
    const distCells = Math.hypot(wispCell.x - game.playerCell.x, wispCell.y - game.playerCell.y);
    const hunting = distCells <= 3.2 && game.mode === 'playing';
    if (wisp.repathT <= 0 || !wisp.path || wisp.pathIndex >= wisp.path.length) {
      wisp.repathT = hunting ? 0.55 : 2.4;
      let target;
      if (hunting) {
        target = game.playerCell;
      } else {
        // Patrol: wander to a far cell, preferring uncharted-feeling stone.
        const candidates = run.maze.cells.filter((c) =>
          Math.hypot(c.x - wispCell.x, c.y - wispCell.y) > 6);
        target = candidates[Math.floor(Math.random() * candidates.length)] ?? wispCell;
      }
      wisp.path = findPath(run.maze, wispCell, target) ?? [wispCell];
      wisp.pathIndex = 1;
    }
    const targetCell = wisp.path[wisp.pathIndex];
    if (targetCell) {
      const target = cellCenter(targetCell);
      const dx = target.x - wisp.x;
      const dy = target.y - wisp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        wisp.pathIndex += 1;
      } else {
        const speed = WISP_SPEED * (hunting ? 1.35 : 1);
        wisp.x += (dx / dist) * speed * dt;
        wisp.y += (dy / dist) * speed * dt;
        wisp.lookX = dx > 0 ? 1 : -1;
      }
    }
    if (game.mode === 'playing' && game.player.invulnT <= 0
        && Math.hypot(wisp.x - game.player.x, wisp.y - game.player.y) < 27) {
      const harm = DIFFICULTIES[game.difficulty].wispHarm;
      run.oil = Math.max(0, run.oil - harm);
      game.player.invulnT = 1.6;
      const angle = Math.atan2(game.player.y - wisp.y, game.player.x - wisp.x);
      game.player.vx = Math.cos(angle) * 300;
      game.player.vy = Math.sin(angle) * 300;
      game.walkPath = null;
      burst(game.player.x, game.player.y, '#b48cff', 18, 120);
      floater(game.player.x, game.player.y - 30, `Oil −${harm}!`, '#b48cff');
      say('A shadow wisp drinks your flame! Keep moving.');
      sfx.wispHit();
    }
  }
}

// ---------------------------------------------------------------- camera

function snapCamera() {
  const cam = game.camera;
  cam.x = game.player.x - view.w / cam.zoom / 2;
  cam.y = game.player.y - view.h / cam.zoom / 2;
  clampCamera();
}

function clampCamera() {
  const cam = game.camera;
  const worldW = game.run.spec.cols * TILE;
  const worldH = game.run.spec.rows * TILE;
  const viewW = view.w / cam.zoom;
  const viewH = view.h / cam.zoom;
  cam.x = worldW <= viewW ? (worldW - viewW) / 2 : Math.max(-30, Math.min(worldW - viewW + 30, cam.x));
  cam.y = worldH <= viewH ? (worldH - viewH) / 2 : Math.max(-30, Math.min(worldH - viewH + 30, cam.y));
}

function updateCamera(dt) {
  const cam = game.camera;
  const tx = game.player.x - view.w / cam.zoom / 2;
  const ty = game.player.y - view.h / cam.zoom / 2;
  const k = Math.min(1, dt * 5.5);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  clampCamera();
}

// ----------------------------------------------------------------- input

function primaryAction() {
  ensureAudio();
  if (game.mode === 'title') {
    game.score = 0;
    startDepth(1);
    game.mode = 'playing';
    say('Depth 1. Follow the gold KEY arrow; the green gate waits beyond it.', 4);
    sfx.click();
  } else if (game.mode === 'levelDone') {
    startDepth(game.level + 1);
    game.mode = 'playing';
    say(`Depth ${game.level}: ${game.run.spec.name}.`, 3.4);
    sfx.click();
  } else if (game.mode === 'lanternOut' || game.mode === 'paused') {
    if (game.mode === 'lanternOut') startDepth(game.level);
    game.mode = 'playing';
    sfx.click();
  }
}

const input = createInput(canvas, {
  onManualMove() { /* updatePlayer cancels the walk route itself */ },
  onKey(k) {
    ensureAudio();
    if (k === 'm') {
      say(toggleMute() ? 'Sound off.' : 'Sound on.', 1.6);
    } else if (k === 'p' || k === 'escape') {
      if (game.mode === 'playing') game.mode = 'paused';
      else if (game.mode === 'paused') game.mode = 'playing';
    } else if (k === 'r' && (game.mode === 'playing' || game.mode === 'paused')) {
      startDepth(game.level);
      game.mode = 'playing';
      say('The depth resets. Your map is yours to redraw.', 2.6);
    } else if (k === 'enter' || k === ' ') {
      primaryAction();
    } else if (game.mode === 'title' && ['1', '2', '3'].includes(k)) {
      game.difficulty = ['cozy', 'standard', 'gloom'][Number(k) - 1];
      startDepth(1);
    }
  },
  onPointerDown(x, y, buttons) {
    ensureAudio();
    const hit = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) {
      if (hit.id.startsWith('difficulty:')) {
        game.difficulty = hit.id.split(':')[1];
        startDepth(1);
        sfx.click();
      } else if (hit.id === 'start' || hit.id === 'next' || hit.id === 'retry' || hit.id === 'resume') {
        primaryAction();
      } else if (hit.id === 'restart') {
        startDepth(game.level);
        game.mode = 'playing';
      } else if (hit.id === 'title') {
        game.score = 0;
        startDepth(1);
        game.mode = 'title';
      }
      return;
    }
    if (game.mode !== 'playing') return;
    const worldX = game.camera.x + x / game.camera.zoom;
    const worldY = game.camera.y + y / game.camera.zoom;
    const cell = { x: Math.floor(worldX / TILE), y: Math.floor(worldY / TILE) };
    const { spec } = game.run;
    if (cell.x < 0 || cell.y < 0 || cell.x >= spec.cols || cell.y >= spec.rows) return;
    if (!game.run.explored.has(cellKey(cell.x, cell.y))) {
      say('That stone is still uncharted. Walk the lantern closer first.', 2.4);
      return;
    }
    const path = chartedPath(game.playerCell, cell);
    if (!path) {
      say('No charted route leads there yet. Explore toward it first.', 2.4);
    } else if (path.length > 1) {
      game.walkPath = path;
      game.walkIndex = 1;
      const c = cellCenter(cell);
      burst(c.x, c.y, '#ffb84d', 6, 46);
    }
  },
  onWheel(deltaY) {
    game.camera.zoom = Math.max(0.68, Math.min(1.55, game.camera.zoom * (deltaY < 0 ? 1.09 : 0.92)));
    clampCamera();
  },
});

// Click-to-walk routes only through charted stone: the dotted route must
// never leak the shape of corridors the lantern has not revealed yet.
function chartedPath(from, to) {
  const { maze, explored } = game.run;
  const prev = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [maze.at(from.x, from.y)];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (!next || prev.has(cellKey(next.x, next.y))) continue;
      if (!explored.has(cellKey(next.x, next.y))) continue;
      prev.set(cellKey(next.x, next.y), cell);
      queue.push(next);
    }
  }
  if (!prev.has(cellKey(to.x, to.y))) return null;
  const path = [];
  for (let cell = maze.at(to.x, to.y); cell; cell = prev.get(cellKey(cell.x, cell.y))) path.push(cell);
  return path.reverse();
}

// --------------------------------------------------------- shot staging
// ?shot=cover|play|deep|end&seed=N stages a real, playable state mid-run
// so the screenshots are honest renders of the game itself: a charted map,
// a key in reach, wisps in the corridor, a gate just cleared.

function revealPath(path, radius) {
  for (const cell of path) revealAround(cell, radius);
}

function stageShot(name) {
  if (name === 'cover') {
    game.difficulty = 'standard';
    startDepth(2);
    game.mode = 'title';
    const route = findPath(game.run.maze, game.run.start, game.run.keys[0]);
    const midway = route[Math.floor(route.length * 0.62)];
    revealPath(route.slice(0, Math.floor(route.length * 0.72)), 1.9);
    placePlayer(midway);
    game.run.time = 74;
    game.run.steps = 88;
    game.run.gemsGot = 3;
    game.run.gems.slice(0, 3).forEach((g) => { g.taken = true; });
    game.run.oil = 78;
    game.score = 460;
    game.cameraHold = true;
  } else if (name === 'play') {
    startDepth(2);
    game.mode = 'playing';
    const route = findPath(game.run.maze, game.run.start, game.run.keys[0]);
    revealPath(route, 1.8);
    const nearKey = route[Math.max(0, route.length - 3)];
    placePlayer(nearKey);
    game.walkPath = route;
    game.walkIndex = route.length - 2;
    game.run.time = 96;
    game.run.steps = 121;
    game.run.gemsGot = 4;
    game.run.gems.slice(0, 4).forEach((g) => { g.taken = true; });
    game.run.oil = 71;
    game.score = 620;
    say('A brass key glints at the end of this corridor…', 99);
  } else if (name === 'deep') {
    startDepth(4);
    game.mode = 'playing';
    const toKey = findPath(game.run.maze, game.run.start, game.run.keys[1]);
    revealPath(toKey.slice(0, Math.floor(toKey.length * 0.8)), 1.8);
    revealPath(findPath(game.run.maze, game.run.start, game.run.exit).slice(0, 14), 1.6);
    placePlayer(toKey[Math.floor(toKey.length * 0.66)]);
    game.run.keys[0].taken = true;
    game.run.keysGot = 1;
    game.run.time = 187;
    game.run.steps = 243;
    game.run.gemsGot = 7;
    game.run.gems.slice(0, 7).forEach((g) => { g.taken = true; });
    game.run.oil = 46;
    game.score = 1840;
    // A wisp in the same corridor, close enough to read as a threat.
    if (game.wisps[0]) {
      const ahead = toKey[Math.min(toKey.length - 1, Math.floor(toKey.length * 0.66) + 3)];
      const pos = cellCenter(ahead);
      game.wisps[0].x = pos.x;
      game.wisps[0].y = pos.y;
      revealAround(ahead, 1.8);
    }
    say('One key in hand. A wisp guards the way to the second.', 99);
  } else if (name === 'end') {
    startDepth(3);
    game.mode = 'playing';
    revealPath(findPath(game.run.maze, game.run.start, game.run.keys[0]), 2.0);
    revealPath(findPath(game.run.maze, game.run.keys[0], game.run.keys[1]), 2.0);
    revealPath(findPath(game.run.maze, game.run.keys[1], game.run.exit), 2.0);
    game.run.keys.forEach((k) => { k.taken = true; });
    game.run.keysGot = game.run.keys.length;
    placePlayer(game.run.exit);
    game.run.time = 118;
    game.run.steps = 176;
    game.run.gemsGot = 8;
    game.run.gems.slice(0, 8).forEach((g) => { g.taken = true; });
    game.run.oil = 58;
    game.score = 1290;
    finishDepth();
  }
  game.lightCells = currentLight();
  revealAround(game.playerCell, game.lightCells);
  snapCamera();
  if (name === 'cover') {
    // Shift the view so the keeper and its lantern show beside the panel.
    game.camera.x += 300;
    clampCamera();
  }
}

function placePlayer(cell) {
  const pos = cellCenter(cell);
  game.player.x = pos.x;
  game.player.y = pos.y;
  game.playerCell = { x: cell.x, y: cell.y };
}

// ------------------------------------------------------------------ loop

startDepth(1);
if (shotName) stageShot(shotName);

let lastTs = performance.now();
let shotFrames = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  game.now += dt;
  game.lightCells = currentLight();

  if (game.mode === 'playing') {
    game.run.time += dt;
    const moved = updatePlayer(dt, input);
    const diff = DIFFICULTIES[game.difficulty];
    game.run.oil = Math.max(0, game.run.oil - diff.oilDrain * dt * (moved > 0.4 ? 1 : 0.45));
    if (game.run.oil < 22 && !game.lowOilWarned) {
      game.lowOilWarned = true;
      say('The flame is pinching. Find an amber oil flask!', 3.6);
      sfx.lowOil();
    }
    if (game.run.oil <= 0) {
      game.mode = 'lanternOut';
      game.walkPath = null;
      sfx.lanternOut();
      statusEl.textContent = 'The lantern went out. Relight and retry the depth.';
    }
    checkPickups();
    updateWisps(dt);
  } else if (game.mode === 'title') {
    // A slow lantern sway over the demo depth behind the title panel.
    game.player.walkPhase += dt * 1.4;
    updateWisps(dt);
  }
  if (game.run.messageT > 0 && !shotName) game.run.messageT -= dt;

  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);

  if (!game.cameraHold) updateCamera(dt);
  render(ctx, game, view, input);

  if (shotName && ++shotFrames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A handle for play-testing: the whole state, readable from the console.
window.__game = game;
window.__seed = runSeed;
