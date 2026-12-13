// Unit construction and small unit queries shared by logic, AI and rendering.

import { BOARD_H, BOARD_W, CLASSES, GLYPH_TO_TERRAIN, TERRAIN } from './config.js';

let nextUnitId = 1;

export function createUnit(spec, side) {
  const cls = CLASSES[spec.cls];
  return {
    id: nextUnitId++,
    cls: spec.cls,
    className: cls.name,
    name: spec.name,
    side,
    x: spec.x,
    y: spec.y,
    hp: cls.hp,
    maxHp: cls.hp,
    moved: false,
    acted: false,
    shield: 0,
    cooldown: 0,
    venomReady: false,
    statuses: { burn: 0, poison: 0, stun: 0 },
    dead: false,
    facing: side === 'player' ? 1 : -1,
    // Render-only pixel position and animation offsets (tile units).
    px: spec.x,
    py: spec.y,
    flash: 0,
    lunge: 0,
    fade: 1,
  };
}

export function buildBattleState(mission, missionIndex) {
  const grid = mission.rows.map((row) =>
    [...row].map((glyph) => GLYPH_TO_TERRAIN[glyph] || 'plain'),
  );
  const units = [
    ...mission.players.map((s) => createUnit(s, 'player')),
    ...mission.enemies.map((s) => createUnit(s, 'enemy')),
  ];
  return {
    mission,
    missionIndex,
    grid,
    w: BOARD_W,
    h: BOARD_H,
    units,
    turn: 1,
    phase: 'player', // 'player' | 'enemy' | 'over'
    log: [],
    kills: 0,
    damageDealt: 0,
    result: null, // 'victory' | 'defeat'
  };
}

export const statsOf = (unit) => CLASSES[unit.cls];
export const isAlive = (unit) => !unit.dead && unit.hp > 0;
export const livingUnits = (state, side) =>
  state.units.filter((u) => isAlive(u) && (!side || u.side === side));
export const unitAt = (state, x, y) =>
  state.units.find((u) => isAlive(u) && u.x === x && u.y === y) || null;
export const terrainKeyAt = (state, x, y) =>
  x < 0 || y < 0 || x >= state.w || y >= state.h ? null : state.grid[y][x];
export const terrainAt = (state, x, y) => {
  const key = terrainKeyAt(state, x, y);
  return key ? TERRAIN[key] : null;
};

// High ground extends a ranged unit's reach by one tile.
export function effectiveRange(state, unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = statsOf(unit).range;
  const onHill = terrainKeyAt(state, fromX, fromY) === 'hill';
  return [min, max + (onHill && max > 1 ? 1 : 0)];
}

export function turnOrder(state) {
  return livingUnits(state).slice().sort((a, b) =>
    statsOf(b).speed - statsOf(a).speed || a.id - b.id);
}

export function addLog(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}
