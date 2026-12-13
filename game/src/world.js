// One Tidebound run: keeper, pearls, sandbags and the flood that chases them.
// The flood is a wavefront: at each tick every corridor cell whose shortest
// distance from the harbour mouth is <= floodRadius is under water, unless a
// sandbag dams it. Wrong turns therefore cost ground you can watch disappear.
import { LEVELS, BAG_HOLD_MS } from './config.js';
import { generateMaze, floodDistances, openCells, key, isOpen } from './maze.js';
import { makeRng, shuffled } from './random.js';

export function createRun(levelIndex, seedText) {
  const level = LEVELS[levelIndex];
  const rng = makeRng(seedText + ':level:' + levelIndex);
  const grid = generateMaze(level.cols, level.rows, level.loops, rng);
  const start = { x: 1, y: level.rows - 2 };
  const exit = { x: level.cols - 2, y: 1 };
  grid[start.y][start.x] = 0;
  grid[exit.y][exit.x] = 0;
  const distFromStart = floodDistances(grid, start);
  const distToExit = floodDistances(grid, exit);
  const solution = distFromStart.get(key(exit.x, exit.y)) || 40;

  // Pearls sit off the direct route: near it enough to tempt, far enough to cost.
  const candidates = shuffled(openCells(grid).filter((c) => {
    const ds = distFromStart.get(key(c.x, c.y));
    const de = distToExit.get(key(c.x, c.y));
    if (ds === undefined || de === undefined) return false;
    const detour = ds + de - solution;
    return detour >= 4 && detour <= 16 && ds > solution * 0.22 && de > 4;
  }), rng);
  const pearls = [];
  for (const c of candidates) {
    if (pearls.length >= level.pearls) break;
    if (pearls.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < 7)) continue;
    pearls.push({ x: c.x, y: c.y, taken: false });
  }
  // Fallback if the maze offered too few detours: any far corridor will do.
  if (pearls.length < level.pearls) {
    for (const c of shuffled(openCells(grid), rng)) {
      if (pearls.length >= level.pearls) break;
      if ((distFromStart.get(key(c.x, c.y)) || 0) < 10) continue;
      if (pearls.some((p) => p.x === c.x && p.y === c.y)) continue;
      pearls.push({ x: c.x, y: c.y, taken: false });
    }
  }

  return {
    levelIndex, level, grid, start, exit, pearls, solution,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, face: 1 },
    prevCell: { ...start },
    explored: new Set([key(start.x, start.y)]),
    trail: [key(start.x, start.y)],
    bags: [],               // {x, y, until}
    bagsLeft: level.bags,
    floodRadius: -1,        // nothing flooded yet
    floodDist: distFromStart,
    moves: 0,
    elapsedMs: 0,
    state: 'ready',         // ready | playing | paused | won | drowned
    message: '',
    particles: [],
    shake: 0,
  };
}

export function bagCells(run) {
  return new Set(run.bags.map((b) => key(b.x, b.y)));
}

export function isFlooded(run, x, y) {
  if (bagCells(run).has(key(x, y))) return false;
  const d = run.floodDist.get(key(x, y));
  return d !== undefined && d <= run.floodRadius;
}

export function floodedSet(run) {
  const bags = bagCells(run);
  const out = new Set();
  for (const [k, d] of run.floodDist) {
    if (d <= run.floodRadius && !bags.has(k)) out.add(k);
  }
  return out;
}

/** Advance the wavefront one ring; returns true if it just caught the keeper. */
export function advanceFlood(run, nowMs) {
  run.bags = run.bags.filter((b) => b.until > nowMs);
  run.floodDist = floodDistances(run.grid, run.start, bagCells(run));
  run.floodRadius += 1;
  return isFlooded(run, run.player.x, run.player.y);
}

export function pearlsLeft(run) {
  return run.pearls.filter((p) => !p.taken).length;
}

export function tryMove(run, dx, dy) {
  const nx = run.player.x + dx, ny = run.player.y + dy;
  if (!isOpen(run.grid, nx, ny)) return 'wall';
  run.prevCell = { x: run.player.x, y: run.player.y };
  run.player.x = nx; run.player.y = ny;
  if (dx) run.player.face = dx;
  run.moves += 1;
  run.explored.add(key(nx, ny));
  // Chart what the lantern shows: corridors within three steps along the maze.
  const seen = new Map([[key(nx, ny), 0]]);
  const queue = [{ x: nx, y: ny }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = seen.get(key(cur.x, cur.y));
    run.explored.add(key(cur.x, cur.y));
    if (d >= 3) continue;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ax = cur.x + ox, ay = cur.y + oy;
      if (isOpen(run.grid, ax, ay) && !seen.has(key(ax, ay))) {
        seen.set(key(ax, ay), d + 1);
        queue.push({ x: ax, y: ay });
      }
    }
  }
  run.trail.push(key(nx, ny));
  if (run.trail.length > 90) run.trail.shift();
  const pearl = run.pearls.find((p) => !p.taken && p.x === nx && p.y === ny);
  if (pearl) { pearl.taken = true; return 'pearl'; }
  if (nx === run.exit.x && ny === run.exit.y) {
    return pearlsLeft(run) === 0 ? 'exit' : 'locked';
  }
  if (isFlooded(run, nx, ny)) return 'water';
  return 'moved';
}

/** Drop a sandbag on the cell behind the keeper, damming the flood there. */
export function dropSandbag(run, nowMs) {
  if (run.bagsLeft <= 0) return 'none';
  const cell = run.prevCell;
  if (cell.x === run.player.x && cell.y === run.player.y) return 'here';
  if (run.bags.some((b) => b.x === cell.x && b.y === cell.y)) return 'already';
  run.bags.push({ x: cell.x, y: cell.y, until: nowMs + BAG_HOLD_MS });
  run.bagsLeft -= 1;
  // Recompute at once so the dam visibly holds the water back.
  run.floodDist = floodDistances(run.grid, run.start, bagCells(run));
  return 'dropped';
}

export function chartPercent(run) {
  const total = openCells(run.grid).length;
  return Math.min(100, Math.round((run.explored.size / total) * 100));
}

export function starRating(run) {
  const par = run.solution + run.pearls.length * 9;
  if (run.moves <= par * 1.25) return 3;
  if (run.moves <= par * 1.7) return 2;
  return 1;
}
