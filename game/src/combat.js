// Combat resolution: hit chance, damage preview, attacks, abilities, statuses.
// Every resolver returns event objects so the controller can animate them.

import { STATUS_INFO, clamp, manhattan } from './config.js';
import { canAttackFrom, hasLineOfSight } from './pathfinding.js';
import { addLog, isAlive, livingUnits, statsOf, terrainAt, terrainKeyAt } from './units.js';

export function hitChance(state, attacker, defender, options = {}) {
  if (options.guaranteed) return 100;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  let chance = dist <= 1 ? 92 : 86;
  const defenderTerrain = terrainAt(state, defender.x, defender.y);
  if (defenderTerrain && dist > 1) chance -= defenderTerrain.cover;
  if (defenderTerrain && dist <= 1) chance -= Math.floor(defenderTerrain.cover / 2);
  if (terrainKeyAt(state, attacker.x, attacker.y) === 'hill') chance += 10;
  if (terrainKeyAt(state, defender.x, defender.y) === 'hill' && dist > 1) chance -= 5;
  return clamp(chance, 35, 100);
}

export function baseDamage(state, attacker, defender, power = statsOf(attacker).damage) {
  const terrain = terrainAt(state, defender.x, defender.y);
  let dmg = power - (terrain ? terrain.defense : 0);
  if (terrainKeyAt(state, attacker.x, attacker.y) === 'hill' && statsOf(attacker).range[1] > 1) dmg += 1;
  return Math.max(1, dmg);
}

export function damagePreview(state, attacker, defender) {
  const hit = hitChance(state, attacker, defender);
  const dmg = baseDamage(state, attacker, defender);
  const counterPossible = isAlive(defender) && canAttackFrom(state, defender, defender.x, defender.y, attacker);
  return {
    hit,
    dmgMin: Math.max(1, dmg - 2),
    dmgMax: dmg + 2,
    lethal: dmg - 2 >= defender.hp + defender.shield,
    counter: counterPossible
      ? { hit: hitChance(state, defender, attacker), dmg: baseDamage(state, defender, attacker) }
      : null,
  };
}

// Applies damage through shield first. Returns {dealt, absorbed, killed}.
export function applyDamage(state, target, amount, source = null) {
  const absorbed = Math.min(target.shield, amount);
  target.shield -= absorbed;
  const dealt = Math.max(0, amount - absorbed);
  target.hp = Math.max(0, target.hp - dealt);
  const killed = target.hp <= 0 && !target.dead;
  if (killed) {
    target.dead = true;
    if (source && source.side === 'player') state.kills += 1;
    addLog(state, `${target.name} (${target.className}) falls!`, target.side === 'enemy' ? 'good' : 'bad');
  }
  if (source && source.side === 'player') state.damageDealt += dealt;
  return { dealt, absorbed, killed };
}

function strikeOnce(state, attacker, defender, rng, options = {}) {
  const hit = hitChance(state, attacker, defender, options);
  const roll = Math.floor(rng() * 100);
  if (roll >= hit) {
    addLog(state, `${attacker.name} misses ${defender.name} (${hit}% to hit).`, 'miss');
    return { type: 'miss', attacker, defender, hit };
  }
  const power = options.power ?? statsOf(attacker).damage;
  const variance = Math.floor(rng() * 5) - 2;
  const raw = Math.max(1, baseDamage(state, attacker, defender, power) + variance);
  const result = applyDamage(state, defender, raw, attacker);
  let statusApplied = null;
  if (attacker.venomReady && !result.killed) {
    defender.statuses.poison = Math.max(defender.statuses.poison, 3);
    statusApplied = 'poison';
  }
  attacker.venomReady = false;
  addLog(state,
    `${attacker.name} hits ${defender.name} for ${result.dealt}` +
    (result.absorbed ? ` (${result.absorbed} blocked)` : '') +
    (statusApplied ? ' - poisoned!' : '') + '.',
    attacker.side === 'player' ? 'good' : 'bad');
  return { type: 'hit', attacker, defender, ...result, statusApplied };
}

// Full attack exchange including a counterattack when the defender can reply.
export function resolveAttack(state, attacker, defender, rng = Math.random) {
  const events = [strikeOnce(state, attacker, defender, rng)];
  const first = events[0];
  if (isAlive(defender) && canAttackFrom(state, defender, defender.x, defender.y, attacker)) {
    const counter = strikeOnce(state, defender, attacker, rng);
    counter.type = counter.type === 'hit' ? 'counter-hit' : 'counter-miss';
    events.push(counter);
  }
  attacker.acted = true;
  return events;
}

export function healUnit(state, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  addLog(state, `${healer.name} mends ${target.name} for ${healed} HP.`, 'heal');
  return healed;
}

// --- Abilities -------------------------------------------------------------

export function abilityReady(unit) {
  return unit.cooldown <= 0 && !unit.acted;
}

// Valid target tiles for the unit's ability, for overlay + input.
export function abilityTiles(state, unit) {
  const kind = statsOf(unit).ability.kind;
  const tiles = [];
  if (kind === 'shield' || kind === 'dash') return [{ x: unit.x, y: unit.y }];
  const maxRange = kind === 'heal' ? 3 : effectiveAbilityRange(state, unit);
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const dist = manhattan(unit.x, unit.y, x, y);
      if (dist === 0 || dist > maxRange) continue;
      if (dist > 1 && !hasLineOfSight(state, unit.x, unit.y, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

function effectiveAbilityRange(state, unit) {
  const base = statsOf(unit).range[1];
  const hill = terrainKeyAt(state, unit.x, unit.y) === 'hill' ? 1 : 0;
  return Math.max(3, base) + hill;
}

export function aoeTiles(state, cx, cy) {
  const tiles = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (x >= 0 && y >= 0 && x < state.w && y < state.h) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Executes an ability. target is {x, y, unit?}. Returns animation events.
export function resolveAbility(state, unit, target, rng = Math.random) {
  const ability = statsOf(unit).ability;
  const events = [];
  unit.cooldown = ability.cooldown;
  if (ability.kind === 'shield') {
    unit.shield += ability.power;
    events.push({ type: 'shield', unit, amount: ability.power });
    for (const ally of livingUnits(state, unit.side)) {
      if (ally !== unit && manhattan(unit.x, unit.y, ally.x, ally.y) === 1) {
        ally.shield += 6;
        events.push({ type: 'shield', unit: ally, amount: 6 });
      }
    }
    addLog(state, `${unit.name} raises Shield Wall.`, 'info');
    unit.acted = true;
  } else if (ability.kind === 'heal') {
    const healed = healUnit(state, unit, target.unit, ability.power);
    events.push({ type: 'heal', unit: target.unit, amount: healed });
    unit.acted = true;
  } else if (ability.kind === 'pierce') {
    const event = strikeOnce(state, unit, target.unit, rng,
      { guaranteed: true, power: ability.power });
    event.type = 'pierce';
    events.push(event);
    unit.acted = true;
  } else if (ability.kind === 'aoe') {
    addLog(state, `${unit.name} calls ${ability.name}!`, 'info');
    for (const tile of aoeTiles(state, target.x, target.y)) {
      const victim = state.units.find((u) => isAlive(u) && u.x === tile.x && u.y === tile.y);
      if (!victim) continue;
      const result = applyDamage(state, victim, ability.power, unit);
      if (!result.killed) victim.statuses.burn = Math.max(victim.statuses.burn, 2);
      events.push({ type: 'aoe-hit', unit: victim, ...result });
    }
    events.push({ type: 'aoe-blast', x: target.x, y: target.y });
    unit.acted = true;
  } else if (ability.kind === 'dash') {
    unit.venomReady = true;
    unit.moved = false; // may move again; controller grants bonus move points
    unit.dashMove = 4;
    addLog(state, `${unit.name} slips away, venom ready.`, 'info');
    events.push({ type: 'dash', unit });
    // Dash does not consume the action: strike after dashing.
  }
  return events;
}

// Start-of-phase status damage and stun check for one unit.
export function tickStatuses(state, unit) {
  const events = [];
  for (const key of ['burn', 'poison']) {
    if (unit.statuses[key] > 0 && isAlive(unit)) {
      const amount = STATUS_INFO[key].perTurn;
      const result = applyDamage(state, unit, amount);
      events.push({ type: 'status', unit, status: key, ...result });
      addLog(state, `${unit.name} suffers ${result.dealt} ${STATUS_INFO[key].name.toLowerCase()} damage.`, 'bad');
      unit.statuses[key] -= 1;
    }
  }
  const stunned = unit.statuses.stun > 0;
  if (stunned) unit.statuses.stun -= 1;
  return { events, stunned };
}

export function checkBattleEnd(state) {
  if (livingUnits(state, 'enemy').length === 0) return 'victory';
  if (livingUnits(state, 'player').length === 0) return 'defeat';
  return null;
}

export function missionStars(state) {
  const survivors = livingUnits(state, 'player').length;
  let stars = 1;
  if (state.turn <= state.mission.parTurns) stars += 1;
  if (survivors >= 4) stars += 1;
  return stars;
}

export function missionScore(state) {
  const survivors = livingUnits(state, 'player');
  const hpLeft = survivors.reduce((sum, u) => sum + u.hp, 0);
  return state.kills * 100 + state.damageDealt * 2 + hpLeft * 5 +
    Math.max(0, (state.mission.parTurns + 4 - state.turn)) * 50;
}
