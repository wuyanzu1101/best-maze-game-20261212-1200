// Maze generation and route-finding for Emberlight.
//
// A maze is a grid of cells, each with four walls. Generation carves a
// perfect maze with an iterative recursive backtracker, then "braids" it:
// a share of dead ends get one extra wall knocked through, so the deep has
// loops to escape a wisp through instead of only cul-de-sacs to die in.
// Placement is distance-driven, never random scatter: the exit sits at the
// far end of the longest shortest-route, keys hide in far dead ends, and
// gems and oil flasks reward the detours a wrong turn already cost you.

import { makeRandom, levelSeed } from './random.js';
import { levelSpec } from './config.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

const keyOf = (x, y) => `${x},${y}`;

function carvePerfectMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter(({ next }) => next && !next.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = rng.pick(options);
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  return { cells, at };
}

function braidDeadEnds(maze, cols, rows, share, rng) {
  const deadEnds = maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
  for (const cell of rng.shuffle(deadEnds)) {
    if (!rng.chance(share)) continue;
    const sealed = DIRS
      .map((d) => ({ d, next: maze.at(cell.x + d.dx, cell.y + d.dy) }))
      .filter(({ d, next }) => next && cell.walls[d.wall]);
    if (!sealed.length) continue;
    const { d, next } = rng.pick(sealed);
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
  }
}

// Breadth-first distances over open passages; -1 where a wall seals a cell
// off (which a carved maze never does, but the route finder stays honest).
export function distancesFrom(maze, startAt) {
  const start = maze.at(startAt.x, startAt.y);
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const d0 = dist.get(keyOf(cell.x, cell.y));
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (!next || dist.has(keyOf(next.x, next.y))) continue;
      dist.set(keyOf(next.x, next.y), d0 + 1);
      queue.push(next);
    }
  }
  return dist;
}

// The shortest open route between two cells, as a list of cells including
// both ends, or null when no route exists. Click-to-walk rides on this.
export function findPath(maze, fromAt, to) {
  const from = maze.at(fromAt.x, fromAt.y);
  if (!from || !maze.at(to.x, to.y)) return null;
  const prev = new Map([[keyOf(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (!next || prev.has(keyOf(next.x, next.y))) continue;
      prev.set(keyOf(next.x, next.y), cell);
      queue.push(next);
    }
  }
  if (!prev.has(keyOf(to.x, to.y))) return null;
  const path = [];
  for (let cell = maze.at(to.x, to.y); cell; cell = prev.get(keyOf(cell.x, cell.y))) path.push(cell);
  return path.reverse();
}

function farthestCell(maze, dist, taken) {
  let best = null;
  let bestDist = -1;
  for (const cell of maze.cells) {
    if (taken.has(keyOf(cell.x, cell.y))) continue;
    const d = dist.get(keyOf(cell.x, cell.y)) ?? -1;
    if (d > bestDist) { bestDist = d; best = cell; }
  }
  return best;
}

// Build one depth of the deep: the carved, braided maze plus where the
// keeper starts, where the exit gate stands, and what waits in the dark.
export function buildLevel(runSeed, level) {
  const spec = levelSpec(level);
  const rng = makeRandom(levelSeed(runSeed, level));
  const maze = carvePerfectMaze(spec.cols, spec.rows, rng);
  braidDeadEnds(maze, spec.cols, spec.rows, spec.braid, rng);

  const start = maze.at(0, spec.rows - 1);
  const dist = distancesFrom(maze, start);
  const taken = new Set([keyOf(start.x, start.y)]);

  const exit = farthestCell(maze, dist, taken);
  taken.add(keyOf(exit.x, exit.y));
  const parSteps = dist.get(keyOf(exit.x, exit.y));

  // Keys: far dead ends first, so finding one is a deliberate expedition,
  // never something you trip over on the way to the gate.
  const deadEnds = maze.cells
    .filter((c) => !taken.has(keyOf(c.x, c.y)))
    .filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1)
    .sort((a, b) => (dist.get(keyOf(b.x, b.y)) ?? 0) - (dist.get(keyOf(a.x, a.y)) ?? 0));
  const keys = [];
  for (const cell of deadEnds) {
    if (keys.length >= spec.keys) break;
    if (keys.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 5)) continue;
    keys.push(cell);
    taken.add(keyOf(cell.x, cell.y));
  }
  while (keys.length < spec.keys) {
    const cell = farthestCell(maze, dist, taken);
    keys.push(cell);
    taken.add(keyOf(cell.x, cell.y));
  }

  // Gems and oil: spread through the middle distances, at least a few cells
  // from anything already placed, so the map fills with reasons to detour.
  const scatter = (count, minDist) => {
    const spots = [];
    const candidates = rng.shuffle(maze.cells.filter((c) =>
      !taken.has(keyOf(c.x, c.y)) && (dist.get(keyOf(c.x, c.y)) ?? 0) >= minDist));
    for (const cell of candidates) {
      if (spots.length >= count) break;
      if (spots.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 4)) continue;
      spots.push(cell);
      taken.add(keyOf(cell.x, cell.y));
    }
    return spots;
  };
  const gems = scatter(spec.gems, 4);
  const flasks = scatter(spec.flasks, 6);

  // Wisps start far from the keeper and patrol between distant cells.
  const wispHomes = [];
  for (let i = 0; i < spec.wisps; i += 1) {
    const home = farthestCell(maze, dist, taken);
    if (!home) break;
    wispHomes.push(home);
    taken.add(keyOf(home.x, home.y));
  }

  // Torches dress some corridor walls; purely light and landmark, chosen
  // from cells on long straight runs so they read as "you have been here".
  const torches = [];
  for (const cell of rng.shuffle(maze.cells)) {
    if (torches.length >= Math.floor(spec.cols * spec.rows / 14)) break;
    if (taken.has(keyOf(cell.x, cell.y))) continue;
    if (torches.some((t) => Math.abs(t.x - cell.x) + Math.abs(t.y - cell.y) < 5)) continue;
    torches.push(cell);
  }

  return {
    spec, level, rng, maze, start, exit, keys, gems, flasks, wispHomes, torches,
    parSteps,
    parSeconds: Math.round(parSteps * 1.15 + spec.keys * 22),
  };
}
