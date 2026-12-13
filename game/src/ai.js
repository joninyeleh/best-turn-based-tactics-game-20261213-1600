// Enemy AI: scores every reachable tile x target by expected value,
// heals wounded allies, uses area abilities on clusters, retreats when dying.

import { manhattan } from './config.js';
import { abilityReady, aoeTiles, damagePreview, hitChance } from './combat.js';
import { canAttackFrom, reachableTiles, targetsFrom } from './pathfinding.js';
import { isAlive, livingUnits, statsOf, terrainAt, unitAt } from './units.js';

function expectedDamage(state, attacker, defender) {
  const preview = damagePreview(state, attacker, defender);
  return ((preview.dmgMin + preview.dmgMax) / 2) * (preview.hit / 100);
}

// How dangerous a tile is: expected incoming damage next player phase.
function tileDanger(state, unit, x, y) {
  let danger = 0;
  const ghost = { ...unit, x, y };
  for (const foe of livingUnits(state, unit.side === 'enemy' ? 'player' : 'enemy')) {
    const reach = statsOf(foe).move + statsOf(foe).range[1];
    if (manhattan(foe.x, foe.y, x, y) <= reach) {
      danger += statsOf(foe).damage * 0.35;
    }
  }
  const terrain = terrainAt(state, x, y);
  if (terrain) danger -= terrain.cover * 0.05 + terrain.defense * 0.8;
  void ghost;
  return danger;
}

function targetValue(state, unit, target, fromX, fromY) {
  const expected = expectedDamage(state, { ...unit, x: fromX, y: fromY }, target);
  let value = expected * 2;
  if (expected >= target.hp + target.shield) value += 40; // finishing blow
  if (target.cls === 'cleric' || target.cls === 'acolyte') value += 8; // kill the healer
  if (target.cls === 'mage' || target.cls === 'hexer') value += 5;
  value += (1 - target.hp / target.maxHp) * 10; // focus the wounded
  // Counterattack risk.
  if (canAttackFrom(state, target, target.x, target.y, { ...unit, x: fromX, y: fromY })) {
    value -= statsOf(target).damage * 0.7;
  }
  return value;
}

function bestAoeTile(state, unit, fromX, fromY) {
  let best = null;
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      if (manhattan(fromX, fromY, x, y) > 4 || manhattan(fromX, fromY, x, y) === 0) continue;
      let score = 0;
      let hits = 0;
      for (const tile of aoeTiles(state, x, y)) {
        const victim = unitAt(state, tile.x, tile.y);
        if (!victim) continue;
        if (victim.side !== unit.side) { score += 18; hits += 1; }
        else score -= 14;
      }
      if (hits >= 2 && (!best || score > best.score)) best = { x, y, score };
    }
  }
  return best;
}

// Returns { path, action } where action is attack / ability / heal / wait.
export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  const standTiles = [{ x: unit.x, y: unit.y, path: [] }, ...reach.values()];
  const ability = statsOf(unit).ability;
  const wounded = unit.hp <= unit.maxHp * 0.3;
  const healerAlive = livingUnits(state, unit.side)
    .some((u) => statsOf(u).ability.kind === 'heal' && u !== unit);

  // Healers mend the most wounded ally in reach instead of attacking.
  if (ability.kind === 'heal' && abilityReady(unit)) {
    const allies = livingUnits(state, unit.side)
      .filter((u) => u.hp < u.maxHp - 4)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    for (const ally of allies) {
      const tile = standTiles.find((t) => manhattan(t.x, t.y, ally.x, ally.y) <= 3);
      if (tile) {
        return { path: tile.path, action: { type: 'ability', target: { x: ally.x, y: ally.y, unit: ally } } };
      }
    }
  }

  let best = null;
  for (const tile of standTiles) {
    const danger = tileDanger(state, unit, tile.x, tile.y);
    for (const target of targetsFrom(state, unit, tile.x, tile.y)) {
      const score = targetValue(state, unit, target, tile.x, tile.y) - danger * (wounded ? 1.6 : 0.7);
      if (!best || score > best.score) {
        best = { score, path: tile.path, action: { type: 'attack', target } };
      }
    }
    if (ability.kind === 'aoe' && abilityReady(unit)) {
      const aoe = bestAoeTile(state, unit, tile.x, tile.y);
      if (aoe && aoe.score - danger > (best?.score ?? -Infinity)) {
        best = { score: aoe.score - danger, path: tile.path,
          action: { type: 'ability', target: { x: aoe.x, y: aoe.y } } };
      }
    }
    if (ability.kind === 'pierce' && abilityReady(unit)) {
      for (const target of targetsFrom(state, unit, tile.x, tile.y)) {
        const score = ability.power * 2 + (ability.power >= target.hp ? 40 : 0) - danger;
        if (!best || score > best.score) {
          best = { score, path: tile.path,
            action: { type: 'ability', target: { x: target.x, y: target.y, unit: target } } };
        }
      }
    }
  }
  if (best && best.score > -6) return { path: best.path, action: best.action };

  // Dying with a healer alive: fall back toward safety.
  if (wounded && healerAlive) {
    const safest = standTiles.slice().sort((a, b) =>
      tileDanger(state, unit, a.x, a.y) - tileDanger(state, unit, b.x, b.y))[0];
    if (safest) return { path: safest.path, action: { type: 'wait' } };
  }

  // Otherwise advance toward the nearest foe, preferring cover.
  const foes = livingUnits(state, unit.side === 'enemy' ? 'player' : 'enemy');
  if (!foes.length) return { path: [], action: { type: 'wait' } };
  const advance = standTiles.slice().sort((a, b) => {
    const da = Math.min(...foes.map((f) => manhattan(a.x, a.y, f.x, f.y)));
    const db = Math.min(...foes.map((f) => manhattan(b.x, b.y, f.x, f.y)));
    const coverA = (terrainAt(state, a.x, a.y)?.cover || 0) * 0.02;
    const coverB = (terrainAt(state, b.x, b.y)?.cover || 0) * 0.02;
    return (da - coverA) - (db - coverB);
  })[0];
  const shieldUp = ability.kind === 'shield' && abilityReady(unit) &&
    foes.some((f) => manhattan(f.x, f.y, advance.x, advance.y) <= 5);
  return {
    path: advance.path,
    action: shieldUp ? { type: 'ability', target: { x: advance.x, y: advance.y } } : { type: 'wait' },
  };
}

export { hitChance, isAlive };
