// Maze generation and route-finding for Tidebound.
// Grid cells: 1 = wall, 0 = corridor. The keeper starts bottom-left,
// the lighthouse stands top-right, and the flood spreads from the start.
import { shuffled } from './random.js';

export const DIRS = [
  { x: 1, y: 0, name: 'right' },
  { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'down' },
  { x: 0, y: -1, name: 'up' },
];

export function key(x, y) { return x + ',' + y; }
export function inBounds(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}
export function isOpen(grid, x, y) {
  return inBounds(grid, x, y) && grid[y][x] === 0;
}

/** Recursive-backtracker maze on odd coordinates, then a few loop walls knocked out. */
export function generateMaze(cols, rows, loops, rng) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(1));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = 0;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const next = shuffled(DIRS, rng)
      .map((d) => ({ x: cur.x + d.x * 2, y: cur.y + d.y * 2, wx: cur.x + d.x, wy: cur.y + d.y }))
      .filter((c) => inBounds(grid, c.x, c.y) && grid[c.y][c.x] === 1);
    if (!next.length) { stack.pop(); continue; }
    const pick = next[0];
    grid[pick.wy][pick.wx] = 0;
    grid[pick.y][pick.x] = 0;
    stack.push({ x: pick.x, y: pick.y });
  }
  // Knock out a few walls so a flooded route is not always a death sentence.
  let knocked = 0, guard = 0;
  while (knocked < loops && guard++ < 400) {
    const x = 1 + Math.floor(rng() * (cols - 2));
    const y = 1 + Math.floor(rng() * (rows - 2));
    if (grid[y][x] !== 1) continue;
    const horiz = isOpen(grid, x - 1, y) && isOpen(grid, x + 1, y);
    const vert = isOpen(grid, x, y - 1) && isOpen(grid, x, y + 1);
    if (horiz !== vert) { grid[y][x] = 0; knocked++; }
  }
  return grid;
}

/** Breadth-first distances over corridors; blocked cells (sandbags) are walls. */
export function floodDistances(grid, from, blocked = new Set()) {
  const dist = new Map([[key(from.x, from.y), 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(key(cur.x, cur.y));
    for (const dir of DIRS) {
      const nx = cur.x + dir.x, ny = cur.y + dir.y, k = key(nx, ny);
      if (!isOpen(grid, nx, ny) || dist.has(k) || blocked.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** Shortest corridor path from -> to, preferring dry cells when avoid is given. */
export function shortestPath(grid, from, to, avoid = new Set()) {
  const search = (penalise) => {
    const prev = new Map([[key(from.x, from.y), null]]);
    const cost = new Map([[key(from.x, from.y), 0]]);
    const queue = [{ ...from, c: 0 }];
    while (queue.length) {
      queue.sort((a, b) => a.c - b.c);
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) break;
      for (const dir of DIRS) {
        const nx = cur.x + dir.x, ny = cur.y + dir.y, k = key(nx, ny);
        if (!isOpen(grid, nx, ny)) continue;
        const step = 1 + (penalise && avoid.has(k) ? 40 : 0);
        const c = cur.c + step;
        if (cost.has(k) && cost.get(k) <= c) continue;
        cost.set(k, c);
        prev.set(k, cur);
        queue.push({ x: nx, y: ny, c });
      }
    }
    if (!prev.has(key(to.x, to.y))) return null;
    const path = [];
    let cur = { x: to.x, y: to.y };
    while (cur && !(cur.x === from.x && cur.y === from.y)) {
      path.unshift({ x: cur.x, y: cur.y });
      cur = prev.get(key(cur.x, cur.y));
    }
    return path;
  };
  return search(true) || search(false);
}

export function openCells(grid) {
  const cells = [];
  for (let y = 0; y < grid.length; y++)
    for (let x = 0; x < grid[0].length; x++)
      if (grid[y][x] === 0) cells.push({ x, y });
  return cells;
}
