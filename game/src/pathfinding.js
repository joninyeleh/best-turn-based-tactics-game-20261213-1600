// Grid movement: Dijkstra reachability, A* paths, line of sight, attack tiles.

import { manhattan, tileKey } from './config.js';
import { effectiveRange, isAlive, statsOf, terrainAt, unitAt } from './units.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function enterCost(state, unit, x, y) {
  const terrain = terrainAt(state, x, y);
  if (!terrain || !terrain.passable) return Infinity;
  const occupant = unitAt(state, x, y);
  if (occupant && occupant.side !== unit.side) return Infinity; // enemies block
  return terrain.moveCost;
}

// Every tile the unit can end its move on, with the cheapest path to each.
// Allies may be passed through but not stopped on.
export function reachableTiles(state, unit, movePoints = statsOf(unit).move) {
  const start = tileKey(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    if (node.cost > (best.get(tileKey(node.x, node.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      const step = enterCost(state, unit, nx, ny);
      if (!Number.isFinite(step)) continue;
      const cost = node.cost + step;
      if (cost > movePoints) continue;
      const key = tileKey(nx, ny);
      if (cost >= (best.get(key)?.cost ?? Infinity)) continue;
      const entry = { x: nx, y: ny, cost, path: [...node.path, { x: nx, y: ny }] };
      best.set(key, entry);
      frontier.push(entry);
    }
  }
  const result = new Map();
  for (const [key, entry] of best) {
    if (key === start) continue;
    if (unitAt(state, entry.x, entry.y)) continue; // cannot stop on anyone
    result.set(key, entry);
  }
  return result;
}

// A* path for one destination (used by the AI and the hover path preview).
export function findPath(state, unit, tx, ty, movePoints = statsOf(unit).move) {
  const reach = reachableTiles(state, unit, movePoints);
  if (tx === unit.x && ty === unit.y) return [];
  return reach.get(tileKey(tx, ty))?.path || null;
}

// Bresenham line; crags block sight, forest and ruins do not.
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay)) {
      const terrain = terrainAt(state, x, y);
      if (terrain && terrain.blocksSight) return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

export function canAttackFrom(state, unit, fromX, fromY, target) {
  if (!isAlive(target) || target.side === unit.side) return false;
  const dist = manhattan(fromX, fromY, target.x, target.y);
  const [min, max] = effectiveRange(state, unit, fromX, fromY);
  if (dist < min || dist > max) return false;
  if (dist > 1 && !hasLineOfSight(state, fromX, fromY, target.x, target.y)) return false;
  return true;
}

// Tiles an attack from (fromX, fromY) could reach, for the red overlay.
export function attackTilesFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = effectiveRange(state, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const dist = manhattan(fromX, fromY, x, y);
      if (dist < min || dist > max) continue;
      if (dist > 1 && !hasLineOfSight(state, fromX, fromY, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function targetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  return state.units.filter((u) => canAttackFrom(state, unit, fromX, fromY, u));
}
