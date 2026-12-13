// Emberfall Tactics - shared constants: terrain, unit classes, abilities, statuses.

export const BOARD_W = 12;
export const BOARD_H = 9;

export const TERRAIN = {
  plain:  { name: 'Meadow',  moveCost: 1,        cover: 0,  defense: 0, blocksSight: false, passable: true,  glyph: '.' },
  forest: { name: 'Forest',  moveCost: 2,        cover: 20, defense: 2, blocksSight: false, passable: true,  glyph: 'F' },
  hill:   { name: 'Hill',    moveCost: 2,        cover: 0,  defense: 1, blocksSight: false, passable: true,  glyph: 'H', highGround: true },
  ruin:   { name: 'Ruins',   moveCost: 2,        cover: 10, defense: 2, blocksSight: false, passable: true,  glyph: 'R' },
  bridge: { name: 'Bridge',  moveCost: 1,        cover: 0,  defense: 0, blocksSight: false, passable: true,  glyph: '=' },
  sand:   { name: 'Shore',   moveCost: 1,        cover: 0,  defense: 0, blocksSight: false, passable: true,  glyph: 's' },
  water:  { name: 'River',   moveCost: Infinity, cover: 0,  defense: 0, blocksSight: false, passable: false, glyph: '~' },
  rock:   { name: 'Crag',    moveCost: Infinity, cover: 0,  defense: 0, blocksSight: true,  passable: false, glyph: '#' },
};

export const GLYPH_TO_TERRAIN = Object.fromEntries(
  Object.entries(TERRAIN).map(([key, t]) => [t.glyph, key]),
);

// range: [min, max] in Manhattan tiles. ability.kind drives combat.js targeting.
export const CLASSES = {
  knight: {
    name: 'Knight', side: 'player', hp: 36, move: 4, range: [1, 1], damage: 11, speed: 5,
    color: '#2e7fd9', trim: '#ffd75e', weapon: 'sword',
    ability: { name: 'Shield Wall', kind: 'shield', cooldown: 3, power: 9,
      desc: 'Gain a 9-point shield and grant 6 to adjacent allies.' },
    blurb: 'Armored front line. Holds bridges and chokes.',
  },
  archer: {
    name: 'Archer', side: 'player', hp: 23, move: 5, range: [2, 3], damage: 9, speed: 7,
    color: '#37a05a', trim: '#ffe9a8', weapon: 'bow',
    ability: { name: 'Piercing Shot', kind: 'pierce', cooldown: 3, power: 13,
      desc: 'A 13-damage shot that ignores cover and cannot miss.' },
    blurb: 'Long bow. Deadly from hills, fragile up close.',
  },
  mage: {
    name: 'Mage', side: 'player', hp: 21, move: 4, range: [1, 3], damage: 12, speed: 6,
    color: '#8b4fd8', trim: '#ffb347', weapon: 'staff',
    ability: { name: 'Emberfall', kind: 'aoe', cooldown: 4, power: 10,
      desc: 'Rain fire on a 3x3 area: 10 damage and Burning.' },
    blurb: 'Ember magic. Burns clustered enemies.',
  },
  cleric: {
    name: 'Cleric', side: 'player', hp: 25, move: 5, range: [1, 2], damage: 6, speed: 6,
    color: '#e8e3d5', trim: '#37c8b4', weapon: 'mace',
    ability: { name: 'Mend', kind: 'heal', cooldown: 2, power: 16,
      desc: 'Restore 16 HP to an ally within 3 tiles.' },
    blurb: 'Healer of the Ember order. Keep her safe.',
  },
  scout: {
    name: 'Scout', side: 'player', hp: 27, move: 7, range: [1, 1], damage: 8, speed: 9,
    color: '#1fa8a0', trim: '#ffd75e', weapon: 'dagger',
    ability: { name: 'Venom Dash', kind: 'dash', cooldown: 3, power: 3,
      desc: 'Move again up to 4 tiles; next strike poisons.' },
    blurb: 'Fastest feet in the vale. Poisons and vanishes.',
  },
  brute: {
    name: 'Brute', side: 'enemy', hp: 38, move: 4, range: [1, 1], damage: 12, speed: 4,
    color: '#b03a2e', trim: '#3a3a44', weapon: 'axe',
    ability: { name: 'Sunder', kind: 'shield', cooldown: 4, power: 8,
      desc: 'Raises a scrap shield.' },
    blurb: 'Ashen raider with a notched axe.',
  },
  stinger: {
    name: 'Stinger', side: 'enemy', hp: 22, move: 5, range: [2, 3], damage: 8, speed: 7,
    color: '#c96a1e', trim: '#40260f', weapon: 'bow',
    ability: { name: 'Piercing Shot', kind: 'pierce', cooldown: 4, power: 11,
      desc: 'A shot that ignores cover.' },
    blurb: 'Raider bowman. Hunts your healers.',
  },
  hexer: {
    name: 'Hexer', side: 'enemy', hp: 20, move: 4, range: [1, 3], damage: 11, speed: 6,
    color: '#6e2a8f', trim: '#ff5e5e', weapon: 'staff',
    ability: { name: 'Ash Nova', kind: 'aoe', cooldown: 4, power: 9,
      desc: 'Fire over a 3x3 area.' },
    blurb: 'Ashen warlock. Do not bunch up.',
  },
  acolyte: {
    name: 'Acolyte', side: 'enemy', hp: 24, move: 5, range: [1, 2], damage: 5, speed: 6,
    color: '#7a4a3a', trim: '#d8c8a8', weapon: 'mace',
    ability: { name: 'Mend', kind: 'heal', cooldown: 3, power: 13,
      desc: 'Restores an ally.' },
    blurb: 'Keeps the raiders standing.',
  },
  wraith: {
    name: 'Wraith', side: 'enemy', hp: 25, move: 7, range: [1, 1], damage: 9, speed: 9,
    color: '#4a4a6e', trim: '#9fe8ff', weapon: 'dagger',
    ability: { name: 'Venom Dash', kind: 'dash', cooldown: 4, power: 3,
      desc: 'Darts away, venom ready.' },
    blurb: 'A shadow with a poisoned blade.',
  },
  warlord: {
    name: 'Ashen Warlord', side: 'enemy', hp: 58, move: 4, range: [1, 2], damage: 15, speed: 5,
    color: '#8f1d1d', trim: '#ffb347', weapon: 'greatsword', boss: true,
    ability: { name: 'Ember Nova', kind: 'aoe', cooldown: 4, power: 11,
      desc: 'The tower itself burns.' },
    blurb: 'Vorgath, who burned the vale. End him.',
  },
};

export const STATUS_INFO = {
  burn:   { name: 'Burning',  color: '#ff7b33', perTurn: 3, icon: 'B' },
  poison: { name: 'Poisoned', color: '#7ed957', perTurn: 2, icon: 'P' },
  stun:   { name: 'Stunned',  color: '#ffe14d', perTurn: 0, icon: 'S' },
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const tileKey = (x, y) => x + ',' + y;

// Deterministic PRNG so terrain decoration and shot states never change.
export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashTile(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
