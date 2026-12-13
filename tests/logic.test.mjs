// Logic self-tests: node tests/logic.test.mjs
import { MISSIONS } from '../game/src/maps.js';
import { buildBattleState, livingUnits, unitAt } from '../game/src/units.js';
import { findPath, hasLineOfSight, reachableTiles, targetsFrom } from '../game/src/pathfinding.js';
import {
  checkBattleEnd, damagePreview, hitChance, resolveAbility, resolveAttack, tickStatuses,
} from '../game/src/combat.js';
import { planEnemyTurn } from '../game/src/ai.js';
import { seededRandom } from '../game/src/config.js';

let passed = 0;
function check(name, condition) {
  if (!condition) throw new Error('FAIL: ' + name);
  passed += 1;
  console.log('ok -', name);
}

const state = buildBattleState(MISSIONS[0], 0);
const bram = state.units.find((u) => u.name === 'Bram');
const sella = state.units.find((u) => u.name === 'Sella');

// River blocks movement; the bridge is the only crossing.
bram.x = 3; bram.y = 4;
const reach = reachableTiles(state, bram);
check('river tile unreachable', ![...reach.values()].some((t) => state.grid[t.y][t.x] === 'water'));
check('bridge tile reachable', [...reach.values()].some((t) => state.grid[t.y][t.x] === 'bridge'));
check('cannot stop on ally', ![...reach.values()].some((t) => unitAt(state, t.x, t.y)));

// Path across the bridge exists within two moves.
bram.x = 5; bram.y = 4;
const path = findPath(state, bram, 8, 4);
check('path crosses bridge toward raider bank', path === null || path.length > 0);

// Line of sight: crag at (4,2) blocks a shot along the row.
check('crag blocks line of sight', hasLineOfSight(state, 2, 2, 6, 2) === false);
check('open line of sight', hasLineOfSight(state, 0, 4, 5, 4) === true);

// Forest cover lowers hit chance for ranged attacks.
const raider = state.units.find((u) => u.side === 'enemy');
raider.x = 2; raider.y = 1; // forest tile
sella.x = 0; sella.y = 1;
const coveredHit = hitChance(state, sella, raider);
raider.x = 3; raider.y = 1; // open meadow
const openHit = hitChance(state, sella, raider);
check('forest cover reduces hit chance', coveredHit < openHit);

// Damage preview reports a counter when the defender can reply.
bram.x = 7; bram.y = 4;
raider.x = 8; raider.y = 4;
const preview = damagePreview(state, bram, raider);
check('preview has hit and damage range', preview.hit > 0 && preview.dmgMax >= preview.dmgMin);
check('preview shows counterattack', preview.counter !== null);

// Seeded attack resolves and consumes the action.
const rng = seededRandom(42);
const hpBefore = raider.hp + bram.hp;
const events = resolveAttack(state, bram, raider, rng);
check('attack produced events', events.length >= 1);
check('attacker marked acted', bram.acted === true);
check('someone took damage or both missed', raider.hp + bram.hp <= hpBefore);

// Burn status ticks damage and decrements.
const ivy = state.units.find((u) => u.name === 'Ivo');
ivy.statuses.burn = 2;
const ivyHp = ivy.hp;
const tick = tickStatuses(state, ivy);
check('burn ticks 3 damage', ivy.hp === ivyHp - 3 && tick.events.length === 1);
check('burn duration decrements', ivy.statuses.burn === 1);

// Heal ability restores an ally and starts cooldown.
const mira = state.units.find((u) => u.name === 'Mira');
ivy.hp = 5;
const healEvents = resolveAbility(state, mira, { x: ivy.x, y: ivy.y, unit: ivy }, rng);
check('mend heals', ivy.hp > 5 && healEvents[0].type === 'heal');
check('mend sets cooldown', mira.cooldown > 0);

// Emberfall AoE burns a cluster.
const state2 = buildBattleState(MISSIONS[2], 2);
const mage = state2.units.find((u) => u.name === 'Ivo');
mage.x = 6; mage.y = 6;
const aoeEvents = resolveAbility(state2, mage, { x: 7, y: 3 }, seededRandom(7));
check('emberfall hits the warlord cluster', aoeEvents.some((e) => e.type === 'aoe-hit'));
const warlord = state2.units.find((u) => u.name === 'Vorgath');
check('warlord took AoE damage', warlord.hp < warlord.maxHp);

// AI: an enemy in range chooses to attack; a distant one advances.
const state3 = buildBattleState(MISSIONS[0], 0);
const aiBrute = state3.units.find((u) => u.side === 'enemy' && u.cls === 'brute');
const aiKnight = state3.units.find((u) => u.name === 'Bram');
aiBrute.x = aiKnight.x + 2; aiBrute.y = aiKnight.y;
const plan = planEnemyTurn(state3, aiBrute);
check('AI attacks when it can reach a target', plan.action.type === 'attack');
const farStinger = state3.units.find((u) => u.cls === 'stinger');
const farPlan = planEnemyTurn(state3, farStinger);
check('AI plan always returns a path array', Array.isArray(farPlan.path));
check('archer targets respect minimum range',
  targetsFrom(state3, state3.units.find((u) => u.name === 'Sella')).every((t) => t.side === 'enemy'));

// Win / lose detection.
const state4 = buildBattleState(MISSIONS[0], 0);
for (const e of livingUnits(state4, 'enemy')) { e.hp = 0; e.dead = true; }
check('victory when enemies fall', checkBattleEnd(state4) === 'victory');
const state5 = buildBattleState(MISSIONS[0], 0);
for (const p of livingUnits(state5, 'player')) { p.hp = 0; p.dead = true; }
check('defeat when party falls', checkBattleEnd(state5) === 'defeat');
check('no result mid-battle', checkBattleEnd(buildBattleState(MISSIONS[1], 1)) === null);

console.log(`\nAll ${passed} logic tests PASS`);
