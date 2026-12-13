// Emberfall Tactics - game controller: screens, turn flow, animations,
// player input handling, enemy phase, campaign progression, shot states.

import { SoundBank } from './audio.js';
import { planEnemyTurn } from './ai.js';
import {
  abilityReady, abilityTiles, aoeTiles, checkBattleEnd, damagePreview,
  missionScore, missionStars, resolveAbility, resolveAttack, tickStatuses,
} from './combat.js';
import { manhattan, tileKey } from './config.js';
import { drawBanner, drawEndOverlay, drawHelpOverlay, drawSidePanel, drawTitleScreen, drawTooltip, drawTopBar, drawTurnOrderStrip } from './hud.js';
import { attachInput, buttonAt } from './input.js';
import { MISSIONS } from './maps.js';
import { canAttackFrom, reachableTiles, attackTilesFrom } from './pathfinding.js';
import {
  LAYOUT, drawBackdrop, drawBoardFrame, drawFloaters, drawMoveDots, drawParticles,
  drawPathPreview, drawProjectiles, drawTerrainTile, drawTileOverlay, drawUnitOnBoard,
  pixelToTile, tileCenter,
} from './render.js';
import { addLog, buildBattleState, isAlive, livingUnits, statsOf, unitAt } from './units.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  sound: new SoundBank(),
  campaign: { missionIndex: 0, totalScore: 0, totalStars: 0 },
  state: buildBattleState(MISSIONS[0], 0),
  ui: {
    screen: 'title',
    selected: null,
    mode: null, // 'move' | 'attack' | 'ability'
    reach: new Map(),
    attackTilesList: [],
    abilityTilesList: [],
    hoverTile: null,
    hoverPx: null,
    hoverUnit: null,
    preview: null,
    abilityPreview: null,
    aoeHover: null,
    pathPreview: null,
    buttons: [],
    floaters: [],
    particles: [],
    projectiles: [],
    busy: false,
    undoMove: null,
    banner: null,
    help: false,
    actingUnit: null,
    speed: 1,
    shake: 0,
    frozen: false,
    phase: 'player',
    turnOrder: [],
    cursor: { x: 1, y: 4 },
  },
};
const ui = game.ui;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms / ui.speed));

// --- Effects ---------------------------------------------------------------

function addFloater(tileX, tileY, text, color, size = 25) {
  const c = tileCenter(tileX, tileY);
  ui.floaters.push({ x: c.x, y: c.y - 34, text, color, size, life: 1.25 });
}

function spawnParticles(tileX, tileY, color, count = 16, spread = 46) {
  const c = tileCenter(tileX, tileY);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 24 + Math.random() * spread;
    ui.particles.push({
      x: c.x + (Math.random() - 0.5) * 22,
      y: c.y - 18 + (Math.random() - 0.5) * 26,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 34,
      size: 2 + Math.random() * 3.6,
      color,
      life: 0.65 + Math.random() * 0.55,
    });
  }
}

function showBanner(title, subtitle, color) {
  ui.banner = { title, subtitle, color, alpha: 1.7 };
}

// --- Selection and overlays --------------------------------------------------

function refreshOverlays() {
  const sel = ui.selected;
  ui.reach = new Map();
  ui.attackTilesList = [];
  ui.abilityTilesList = [];
  ui.pathPreview = null;
  if (!sel || !isAlive(sel) || game.state.phase !== 'player') return;
  if (sel.side !== 'player' || sel.acted) return;
  if (ui.mode === 'move' && !sel.moved) {
    const points = sel.dashMove || statsOf(sel).move;
    ui.reach = reachableTiles(game.state, sel, points);
    ui.attackTilesList = attackTilesFrom(game.state, sel);
  } else if (ui.mode === 'attack') {
    ui.attackTilesList = attackTilesFrom(game.state, sel);
  } else if (ui.mode === 'ability') {
    ui.abilityTilesList = abilityTiles(game.state, sel);
  }
}

function selectUnit(unit, mode = 'move') {
  ui.selected = unit;
  ui.mode = unit && unit.side === 'player' && !unit.acted ? mode : null;
  ui.preview = null;
  ui.abilityPreview = null;
  ui.aoeHover = null;
  if (unit) ui.cursor = { x: unit.x, y: unit.y };
  refreshOverlays();
  updateHoverPreview();
}

function nextUnactedHero(after = null) {
  const heroes = livingUnits(game.state, 'player').filter((u) => !u.acted);
  if (!heroes.length) return null;
  if (!after) return heroes[0];
  const idx = heroes.findIndex((u) => u.id > after.id);
  return heroes[idx === -1 ? 0 : idx];
}

function updateHoverPreview() {
  ui.preview = null;
  ui.abilityPreview = null;
  ui.aoeHover = null;
  const sel = ui.selected;
  const hover = ui.hoverUnit;
  if (!sel || sel.side !== 'player' || sel.acted || game.state.phase !== 'player') return;
  if (ui.mode === 'ability') {
    const ability = statsOf(sel).ability;
    if (ability.kind === 'aoe' && ui.hoverTile) {
      const inRange = ui.abilityTilesList.some((t) => t.x === ui.hoverTile.x && t.y === ui.hoverTile.y);
      if (inRange) {
        ui.aoeHover = ui.hoverTile;
        const victims = aoeTiles(game.state, ui.hoverTile.x, ui.hoverTile.y)
          .map((t) => unitAt(game.state, t.x, t.y)).filter(Boolean);
        const foes = victims.filter((u) => u.side === 'enemy');
        const friends = victims.filter((u) => u.side === 'player');
        ui.abilityPreview = {
          title: `${ability.name} - ${ability.power} damage + Burning`,
          text: foes.length
            ? `Hits ${foes.map((u) => u.name).join(', ')}.` +
              (friends.length ? ` WARNING: also hits ${friends.map((u) => u.name).join(', ')}!` : ' No allies in the blast.')
            : 'No enemies in the blast. Aim at a cluster!',
        };
      }
    } else if (ability.kind === 'heal' && hover && hover.side === 'player') {
      ui.abilityPreview = {
        title: `Mend ${hover.name}`,
        text: hover.hp >= hover.maxHp
          ? `${hover.name} is already at full HP.`
          : `Restore ${Math.min(ability.power, hover.maxHp - hover.hp)} HP (${hover.hp} → ${Math.min(hover.maxHp, hover.hp + ability.power)}).`,
      };
    } else if (ability.kind === 'pierce' && hover && hover.side === 'enemy') {
      ui.abilityPreview = {
        title: `Piercing Shot → ${hover.name}`,
        text: `Guaranteed ${ability.power} damage, ignores cover.${ability.power >= hover.hp + hover.shield ? ' LETHAL!' : ''}`,
      };
    }
    return;
  }
  if (hover && hover.side === 'enemy' && canAttackFrom(game.state, sel, sel.x, sel.y, hover)) {
    ui.preview = { attacker: sel, defender: hover, ...damagePreview(game.state, sel, hover) };
  }
}

// --- Animations --------------------------------------------------------------

async function animateMove(unit, path) {
  for (const step of path) {
    unit.facing = step.x > unit.x ? 1 : step.x < unit.x ? -1 : unit.facing;
    const fromX = unit.px;
    const fromY = unit.py;
    const frames = 7;
    for (let i = 1; i <= frames; i++) {
      unit.px = fromX + (step.x - fromX) * (i / frames);
      unit.py = fromY + (step.y - fromY) * (i / frames) - Math.sin((i / frames) * Math.PI) * 0.09;
      await sleep(26);
    }
    unit.x = step.x;
    unit.y = step.y;
    unit.px = step.x;
    unit.py = step.y;
    game.sound.step();
  }
}

async function animateProjectile(attacker, targetTile, kind) {
  const from = tileCenter(attacker.px, attacker.py);
  const to = tileCenter(targetTile.x, targetTile.y);
  const projectile = { x1: from.x, y1: from.y - 26, x2: to.x, y2: to.y - 24, t: 0, kind };
  ui.projectiles.push(projectile);
  for (let i = 0; i <= 10; i++) {
    projectile.t = i / 10;
    await sleep(30);
  }
  ui.projectiles = ui.projectiles.filter((p) => p !== projectile);
}

async function animateStrike(attacker, defender) {
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (dist > 1) {
    const kind = attacker.cls === 'mage' || attacker.cls === 'hexer' || attacker.cls === 'warlord'
      ? 'fire' : 'arrow';
    if (kind === 'fire') game.sound.fire();
    else game.sound.bow();
    await animateProjectile(attacker, defender, kind);
  } else {
    game.sound.sword();
    for (let i = 0; i <= 5; i++) { attacker.lunge = i / 5; await sleep(24); }
    for (let i = 5; i >= 0; i--) { attacker.lunge = i / 5; await sleep(20); }
  }
}

async function showCombatEvent(event) {
  if (event.type === 'miss' || event.type === 'counter-miss') {
    game.sound.miss();
    addFloater(event.defender.x, event.defender.y, 'MISS', '#dbe4f2', 23);
    await sleep(340);
    return;
  }
  const target = event.defender || event.unit;
  if (!target) return;
  target.flash = 1;
  game.sound.hit();
  ui.shake = Math.max(ui.shake, event.killed ? 7 : 3.5);
  spawnParticles(target.x, target.y, event.type === 'aoe-hit' ? '#ff9f43' : '#ffd2c9', event.killed ? 30 : 15);
  addFloater(target.x, target.y, `-${event.dealt}`, event.killed ? '#ff5e4d' : '#ffffff', event.killed ? 32 : 26);
  if (event.absorbed) addFloater(target.x, target.y + 0.55, `blocked ${event.absorbed}`, '#7dd7ff', 16);
  if (event.statusApplied) addFloater(target.x, target.y - 0.55, 'POISONED', '#7ed957', 17);
  if (event.killed) {
    game.sound.death();
    addFloater(target.x, target.y - 0.8, 'FALLEN!', '#ffd75e', 24);
  }
  await sleep(430);
}

// --- Player actions ------------------------------------------------------------

async function playerMove(unit, entry) {
  ui.busy = true;
  if (!unit.moved && !unit.dashMove) {
    ui.undoMove = { unit, x: unit.x, y: unit.y };
  }
  await animateMove(unit, entry.path);
  unit.moved = true;
  unit.dashMove = 0;
  ui.busy = false;
  ui.mode = unit.acted ? null : 'attack';
  refreshOverlays();
  updateHoverPreview();
}

async function playerAttack(attacker, defender) {
  ui.busy = true;
  ui.preview = null;
  await animateStrike(attacker, defender);
  const events = resolveAttack(game.state, attacker, defender);
  await showCombatEvent(events[0]);
  if (events[1]) {
    await sleep(160);
    if (isAlive(defender) && isAlive(attacker)) await animateStrike(defender, attacker);
    await showCombatEvent(events[1]);
  }
  ui.undoMove = null;
  ui.busy = false;
  if (!checkEnd()) {
    const next = nextUnactedHero(attacker);
    if (next) selectUnit(next);
    else { ui.mode = null; refreshOverlays(); }
  }
}

async function playerAbility(unit, target) {
  const ability = statsOf(unit).ability;
  ui.busy = true;
  ui.abilityPreview = null;
  if (ability.kind === 'heal') {
    game.sound.heal();
    await animateProjectile(unit, target.unit, 'heal');
  } else if (ability.kind === 'pierce') {
    game.sound.bow();
    await animateProjectile(unit, target.unit, 'arrow');
  } else if (ability.kind === 'aoe') {
    game.sound.fire();
    await animateProjectile(unit, target, 'fire');
    for (const tile of aoeTiles(game.state, target.x, target.y)) {
      spawnParticles(tile.x, tile.y, '#ff7b33', 13, 60);
    }
    ui.shake = Math.max(ui.shake, 8);
  } else if (ability.kind === 'shield') {
    game.sound.shield();
  }
  const events = resolveAbility(game.state, unit, target);
  for (const event of events) {
    if (event.type === 'heal') {
      addFloater(event.unit.x, event.unit.y, `+${event.amount}`, '#7dffb0', 27);
      spawnParticles(event.unit.x, event.unit.y, '#a8ffc8', 18, 34);
    } else if (event.type === 'shield') {
      addFloater(event.unit.x, event.unit.y, `SHIELD ${event.amount}`, '#7dd7ff', 18);
      spawnParticles(event.unit.x, event.unit.y, '#7dd7ff', 10, 30);
    } else if (event.type === 'aoe-hit' || event.type === 'pierce') {
      await showCombatEvent(event);
    } else if (event.type === 'dash') {
      addFloater(unit.x, unit.y, 'VENOM DASH', '#7ed957', 19);
      spawnParticles(unit.x, unit.y, '#7ed957', 14, 36);
    }
  }
  ui.busy = false;
  if (checkEnd()) return;
  if (ability.kind === 'dash') {
    ui.mode = 'move';
    refreshOverlays();
    return;
  }
  ui.undoMove = null;
  const next = nextUnactedHero(unit);
  if (next) selectUnit(next);
  else { ui.mode = null; refreshOverlays(); }
}

function finishHero(unit) {
  unit.acted = true;
  unit.moved = true;
  ui.undoMove = null;
  game.sound.click();
  const next = nextUnactedHero(unit);
  if (next) selectUnit(next);
  else { ui.mode = null; refreshOverlays(); }
}

// --- Turn flow -----------------------------------------------------------------

function applyPhaseStart(side) {
  for (const unit of livingUnits(game.state, side)) {
    unit.moved = false;
    unit.acted = false;
    unit.dashMove = 0;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    const { events, stunned } = tickStatuses(game.state, unit);
    for (const event of events) {
      addFloater(unit.x, unit.y, `-${event.dealt} ${event.status.toUpperCase()}`,
        event.status === 'burn' ? '#ff9f43' : '#7ed957', 18);
      if (event.killed) game.sound.death();
    }
    if (stunned && isAlive(unit)) {
      unit.moved = true;
      unit.acted = true;
      addFloater(unit.x, unit.y, 'STUNNED', '#ffe14d', 20);
      addLog(game.state, `${unit.name} is stunned and loses the turn.`, 'info');
    }
  }
}

async function endPlayerTurn() {
  if (game.state.phase !== 'player' || ui.busy) return;
  ui.busy = true;
  ui.mode = null;
  ui.preview = null;
  ui.undoMove = null;
  refreshOverlays();
  game.state.phase = 'enemy';
  addLog(game.state, `--- Enemy turn ${game.state.turn} ---`, 'info');
  showBanner('ENEMY TURN', 'The raiders move…', '#ff8a75');
  game.sound.turn();
  await sleep(750);
  applyPhaseStart('enemy');
  if (checkEnd()) { ui.busy = false; return; }
  for (const enemy of livingUnits(game.state, 'enemy')) {
    if (!isAlive(enemy) || enemy.acted) continue;
    ui.actingUnit = enemy;
    ui.selected = enemy;
    await sleep(240);
    const plan = planEnemyTurn(game.state, enemy);
    if (plan.path.length) await animateMove(enemy, plan.path);
    enemy.moved = true;
    if (plan.action.type === 'attack' && isAlive(plan.action.target)) {
      await animateStrike(enemy, plan.action.target);
      const events = resolveAttack(game.state, enemy, plan.action.target);
      await showCombatEvent(events[0]);
      if (events[1]) {
        await sleep(160);
        if (isAlive(plan.action.target) && isAlive(enemy)) {
          await animateStrike(plan.action.target, enemy);
        }
        await showCombatEvent(events[1]);
      }
    } else if (plan.action.type === 'ability') {
      const ability = statsOf(enemy).ability;
      if (ability.kind === 'aoe') {
        game.sound.fire();
        await animateProjectile(enemy, plan.action.target, 'fire');
        for (const tile of aoeTiles(game.state, plan.action.target.x, plan.action.target.y)) {
          spawnParticles(tile.x, tile.y, '#ff7b33', 12, 58);
        }
        ui.shake = Math.max(ui.shake, 8);
      } else if (ability.kind === 'heal') {
        game.sound.heal();
        await animateProjectile(enemy, plan.action.target.unit, 'heal');
      } else if (ability.kind === 'pierce') {
        game.sound.bow();
        await animateProjectile(enemy, plan.action.target.unit, 'arrow');
      } else if (ability.kind === 'shield') {
        game.sound.shield();
      }
      const events = resolveAbility(game.state, enemy, plan.action.target);
      for (const event of events) {
        if (event.type === 'heal') addFloater(event.unit.x, event.unit.y, `+${event.amount}`, '#7dffb0', 25);
        else if (event.type === 'shield') addFloater(event.unit.x, event.unit.y, `SHIELD ${event.amount}`, '#7dd7ff', 17);
        else if (event.type === 'aoe-hit' || event.type === 'pierce') await showCombatEvent(event);
      }
      enemy.acted = true;
    } else {
      enemy.acted = true;
    }
    if (checkEnd()) { ui.busy = false; ui.actingUnit = null; return; }
    await sleep(200);
  }
  ui.actingUnit = null;
  game.state.turn += 1;
  game.state.phase = 'player';
  addLog(game.state, `--- Your turn ${game.state.turn} ---`, 'info');
  applyPhaseStart('player');
  ui.busy = false;
  if (checkEnd()) return;
  showBanner(`TURN ${game.state.turn}`, game.state.mission.objective, '#ffd75e');
  game.sound.turn();
  const first = nextUnactedHero();
  if (first) selectUnit(first);
}

function checkEnd() {
  const result = checkBattleEnd(game.state);
  if (!result) return false;
  game.state.result = result;
  game.state.phase = 'over';
  ui.mode = null;
  ui.preview = null;
  refreshOverlays();
  if (result === 'victory') {
    game.sound.victory();
    addLog(game.state, 'Victory! The field is yours.', 'good');
  } else {
    game.sound.defeat();
    addLog(game.state, 'The party has fallen…', 'bad');
  }
  return true;
}

function startMission(index, announce = true) {
  game.campaign.missionIndex = index;
  game.state = buildBattleState(MISSIONS[index], index);
  ui.screen = 'battle';
  ui.floaters = [];
  ui.particles = [];
  ui.projectiles = [];
  ui.undoMove = null;
  ui.busy = false;
  addLog(game.state, MISSIONS[index].subtitle, 'info');
  for (const line of MISSIONS[index].intro) addLog(game.state, line, 'info');
  if (announce) showBanner(MISSIONS[index].name, MISSIONS[index].objective, '#ffd75e');
  const first = nextUnactedHero();
  if (first) selectUnit(first);
}

function bankMissionResult() {
  if (game.state.banked) return;
  game.state.banked = true;
  game.campaign.totalScore += missionScore(game.state);
  game.campaign.totalStars += missionStars(game.state);
}

// --- Input handling --------------------------------------------------------------

function handleButton(id) {
  game.sound.ensure();
  if (id === 'start') {
    game.campaign = { missionIndex: 0, totalScore: 0, totalStars: 0 };
    game.sound.startMusic();
    game.sound.turn();
    startMission(0);
  } else if (id === 'help') {
    ui.help = true;
    game.sound.click();
  } else if (id === 'close-help') {
    ui.help = false;
    game.sound.click();
  } else if (id === 'mute') {
    game.sound.toggleMute();
  } else if (id === 'attack' && ui.selected) {
    ui.mode = 'attack';
    game.sound.click();
    refreshOverlays();
    updateHoverPreview();
  } else if (id === 'ability' && ui.selected) {
    const unit = ui.selected;
    const kind = statsOf(unit).ability.kind;
    if (kind === 'shield' || kind === 'dash') {
      playerAbility(unit, { x: unit.x, y: unit.y });
    } else {
      ui.mode = 'ability';
      game.sound.select();
      refreshOverlays();
      updateHoverPreview();
    }
  } else if (id === 'undo' && ui.undoMove) {
    const { unit, x, y } = ui.undoMove;
    unit.x = x; unit.y = y; unit.px = x; unit.py = y;
    unit.moved = false;
    ui.undoMove = null;
    ui.mode = 'move';
    game.sound.click();
    refreshOverlays();
  } else if (id === 'wait' && ui.selected) {
    finishHero(ui.selected);
  } else if (id === 'end-turn') {
    endPlayerTurn();
  } else if (id === 'next-mission') {
    bankMissionResult();
    startMission(game.campaign.missionIndex + 1);
  } else if (id === 'retry') {
    startMission(game.campaign.missionIndex);
  } else if (id === 'play-again') {
    bankMissionResult();
    game.campaign = { missionIndex: 0, totalScore: 0, totalStars: 0 };
    startMission(0);
  }
}

function handleTileClick(tile) {
  const state = game.state;
  if (ui.screen !== 'battle' || ui.busy || state.phase !== 'player' || ui.help) return;
  const clicked = unitAt(state, tile.x, tile.y);
  const sel = ui.selected;
  // Ability targeting first.
  if (sel && ui.mode === 'ability' && abilityReady(sel)) {
    const kind = statsOf(sel).ability.kind;
    const inTiles = ui.abilityTilesList.some((t) => t.x === tile.x && t.y === tile.y);
    if (kind === 'aoe' && inTiles) { playerAbility(sel, { x: tile.x, y: tile.y }); return; }
    if (kind === 'heal' && clicked && clicked.side === 'player' && inTiles && clicked.hp < clicked.maxHp) {
      playerAbility(sel, { x: tile.x, y: tile.y, unit: clicked });
      return;
    }
    if (kind === 'pierce' && clicked && clicked.side === 'enemy' && inTiles) {
      playerAbility(sel, { x: tile.x, y: tile.y, unit: clicked });
      return;
    }
  }
  // Attack a clicked enemy with the selected hero.
  if (sel && sel.side === 'player' && !sel.acted && clicked && clicked.side === 'enemy' &&
      canAttackFrom(state, sel, sel.x, sel.y, clicked)) {
    playerAttack(sel, clicked);
    return;
  }
  // Move to a highlighted tile.
  if (sel && sel.side === 'player' && !sel.moved && ui.mode === 'move') {
    const entry = ui.reach.get(tileKey(tile.x, tile.y));
    if (entry) { playerMove(sel, entry); return; }
  }
  // Select a hero (or inspect an enemy).
  if (clicked) {
    game.sound.select();
    selectUnit(clicked);
    return;
  }
  if (sel && sel.side === 'player' && !sel.acted) {
    ui.mode = sel.moved ? 'attack' : 'move';
    refreshOverlays();
  }
}

function onClick(x, y) {
  game.sound.ensure();
  const button = buttonAt(ui.buttons, x, y);
  if (button) { handleButton(button.id); return; }
  if (ui.help) return;
  const tile = pixelToTile(x, y);
  if (tile) handleTileClick(tile);
}

function onHover(x, y) {
  ui.hoverPx = { x, y };
  const tile = pixelToTile(x, y);
  ui.hoverTile = tile;
  ui.hoverUnit = tile ? unitAt(game.state, tile.x, tile.y) : null;
  if (tile) ui.cursor = tile;
  ui.pathPreview = null;
  if (tile && ui.mode === 'move' && ui.selected && !ui.selected.moved) {
    const entry = ui.reach.get(tileKey(tile.x, tile.y));
    if (entry) ui.pathPreview = [{ x: ui.selected.x, y: ui.selected.y }, ...entry.path];
  }
  updateHoverPreview();
}

function onCancel() {
  if (ui.help) { ui.help = false; return; }
  if (ui.mode === 'ability' || ui.mode === 'attack') {
    ui.mode = ui.selected && !ui.selected.moved ? 'move' : 'attack';
    refreshOverlays();
    updateHoverPreview();
  }
}

function onKey(key) {
  game.sound.ensure();
  if (key === 'h' || key === 'H') { ui.help = !ui.help; return; }
  if (key === 'm' || key === 'M') { game.sound.toggleMute(); return; }
  if (key === 'f' || key === 'F') {
    ui.speed = ui.speed >= 3 ? 1 : ui.speed + 1;
    showBanner(`Animation speed x${ui.speed}`, '', '#c8d2e4');
    return;
  }
  if (ui.screen === 'title' && (key === 'Enter' || key === ' ')) { handleButton('start'); return; }
  if (ui.screen !== 'battle' || ui.busy || ui.help) return;
  if (key === 'Escape') { onCancel(); return; }
  if (key === 'Tab') {
    const next = nextUnactedHero(ui.selected);
    if (next) { game.sound.select(); selectUnit(next); }
    return;
  }
  if (key === 'e' || key === 'E' || key === ' ') { endPlayerTurn(); return; }
  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (arrows[key]) {
    const [dx, dy] = arrows[key];
    ui.cursor = {
      x: Math.max(0, Math.min(11, ui.cursor.x + dx)),
      y: Math.max(0, Math.min(8, ui.cursor.y + dy)),
    };
    const c = tileCenter(ui.cursor.x, ui.cursor.y);
    onHover(c.x, c.y);
    return;
  }
  if (key === 'Enter') handleTileClick(ui.cursor);
}

attachInput(canvas, { onClick, onHover, onCancel, onKey });

// --- Rendering -------------------------------------------------------------------

function drawBattle(time) {
  const state = game.state;
  ui.phase = state.phase;
  drawBackdrop(ctx);
  ctx.save();
  if (ui.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  }
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) drawTerrainTile(ctx, state.grid[y][x], x, y, time);
  }
  // Range overlays: move blue, attack red, ability violet/green.
  if (ui.mode === 'move') {
    drawTileOverlay(ctx, [...ui.reach.values()], 'rgba(50,140,255,0.42)', 'rgba(140,205,255,0.9)');
    drawTileOverlay(ctx, ui.attackTilesList, 'rgba(255,60,45,0.34)', 'rgba(255,120,95,1)');
    drawMoveDots(ctx, [...ui.reach.values()]);
  } else if (ui.mode === 'attack') {
    drawTileOverlay(ctx, ui.attackTilesList, 'rgba(255,60,45,0.34)', 'rgba(255,110,90,0.95)');
  } else if (ui.mode === 'ability' && ui.selected) {
    const kind = statsOf(ui.selected).ability.kind;
    const fill = kind === 'heal' ? 'rgba(60,220,140,0.30)' : 'rgba(170,110,255,0.30)';
    const stroke = kind === 'heal' ? 'rgba(140,255,190,0.95)' : 'rgba(205,170,255,0.95)';
    drawTileOverlay(ctx, ui.abilityTilesList, fill, stroke);
    if (ui.aoeHover) {
      drawTileOverlay(ctx, aoeTiles(state, ui.aoeHover.x, ui.aoeHover.y),
        'rgba(255,140,40,0.5)', 'rgba(255,200,90,1)');
    }
  }
  drawPathPreview(ctx, ui.pathPreview);
  if (ui.hoverTile && state.phase === 'player') {
    drawTileOverlay(ctx, [ui.hoverTile], 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.85)');
  }
  const sorted = state.units.slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (unit.dead && unit.fade <= 0.02) continue;
    drawUnitOnBoard(ctx, unit, time, ui);
  }
  drawParticles(ctx, ui.particles);
  drawProjectiles(ctx, ui.projectiles);
  drawFloaters(ctx, ui.floaters);
  drawBoardFrame(ctx);
  ctx.restore();
  ui.buttons = [];
  drawTopBar(ctx, game);
  drawTurnOrderStrip(ctx, game);
  drawSidePanel(ctx, game, time);
  drawBanner(ctx, ui);
  drawTooltip(ctx, game);
  if (state.result) drawEndOverlay(ctx, game);
  if (ui.help) drawHelpOverlay(ctx, game);
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!ui.frozen) {
    for (const f of ui.floaters) { f.y -= dt * 42; f.life -= dt; }
    ui.floaters = ui.floaters.filter((f) => f.life > 0);
    for (const p of ui.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      p.life -= dt;
    }
    ui.particles = ui.particles.filter((p) => p.life > 0);
    if (ui.banner) ui.banner.alpha -= dt * 0.55;
    ui.shake *= Math.pow(0.001, dt);
    if (ui.shake < 0.05) ui.shake = 0;
    for (const unit of game.state.units) {
      if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3.2);
      if (unit.dead && unit.fade > 0) unit.fade = Math.max(0, unit.fade - dt * 0.55);
    }
    // Ambient drifting embers over the battlefield.
    if (ui.screen === 'battle' && Math.random() < 0.16) {
      ui.particles.push({
        x: LAYOUT.boardX + Math.random() * 12 * LAYOUT.tile,
        y: LAYOUT.boardY + 9 * LAYOUT.tile,
        vx: (Math.random() - 0.5) * 14,
        vy: -22 - Math.random() * 26,
        size: 1.4 + Math.random() * 2,
        color: '#ffb347',
        life: 1.6 + Math.random(),
      });
    }
  }
  if (ui.screen === 'title') {
    ui.buttons = [];
    drawTitleScreen(ctx, game, now);
    if (ui.help) drawHelpOverlay(ctx, game);
  } else {
    drawBattle(now);
  }
  window.__emberfall = game;
requestAnimationFrame(frame);
}

// --- Deterministic screenshot states (?shot=cover|battle2|ability|victory) -------

function place(unit, x, y, hp, extra = {}) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
  Object.assign(unit, extra);
  return unit;
}

function byName(name) {
  return game.state.units.find((u) => u.name === name);
}

function shotLog(lines) {
  game.state.log = lines.map(([text, kind]) => ({ text, kind }));
}

function setupShot(name) {
  ui.frozen = true;
  ui.screen = 'battle';
  ui.banner = null;
  if (name === 'cover') {
    game.campaign = { missionIndex: 2, totalScore: 1180, totalStars: 5 };
    game.state = buildBattleState(MISSIONS[2], 2);
    game.state.turn = 7;
    game.state.kills = 3;
    game.state.damageDealt = 164;
    place(byName('Bram'), 5, 4, 24, { shield: 9 });
    place(byName('Sella'), 4, 6, 17, { acted: true, moved: true });
    place(byName('Ivo'), 6, 6, 21, { cooldown: 2 });
    place(byName('Mira'), 5, 7, 19);
    place(byName('Pell'), 7, 6, 13, { moved: true });
    byName('Pell').statuses.poison = 2;
    place(byName('Vorgath'), 7, 3, 34);
    byName('Vorgath').statuses.burn = 2;
    place(game.state.units.filter((u) => u.name === 'Hexer')[0], 8, 2, 12);
    place(game.state.units.filter((u) => u.name === 'Acolyte')[0], 8, 4, 24);
    const guards = game.state.units.filter((u) => u.name === 'Guard');
    place(guards[0], 6, 4, 18);
    place(guards[1], 9, 5, 30);
    const stingers = game.state.units.filter((u) => u.name === 'Stinger');
    place(stingers[0], 10, 3, 22);
    place(stingers[1], 3, 5, 9);
    const wraiths = game.state.units.filter((u) => u.name === 'Wraith');
    place(wraiths[0], 4, 3, 16);
    place(wraiths[1], 10, 6, 25);
    shotLog([
      ['Ivo calls Emberfall!', 'info'],
      ['Vorgath suffers 10 damage - burning!', 'good'],
      ['Mira mends Sella for 16 HP.', 'heal'],
      ['Wraith misses Pell (72% to hit).', 'miss'],
    ]);
    selectUnit(byName('Bram'), 'move');
    ui.hoverUnit = guards[0];
    ui.hoverTile = { x: guards[0].x, y: guards[0].y };
    updateHoverPreview();
    addFloater(6, 3.3, '-12', '#ffffff', 30);
    addFloater(4, 3, 'MISS', '#dbe4f2', 23);
    addFloater(4, 6, '+16', '#7dffb0', 26);
    for (let i = 0; i < 26; i++) {
      const c = tileCenter(7 + (Math.random() - 0.5) * 1.6, 3.4 + (Math.random() - 0.5) * 1.2);
      ui.particles.push({ x: c.x, y: c.y, vx: 0, vy: 0, size: 2 + Math.random() * 3.4,
        color: i % 3 ? '#ff9f43' : '#ffd75e', life: 1 });
    }
  } else if (name === 'battle2') {
    game.campaign = { missionIndex: 1, totalScore: 620, totalStars: 3 };
    game.state = buildBattleState(MISSIONS[1], 1);
    game.state.turn = 5;
    game.state.kills = 2;
    game.state.damageDealt = 96;
    place(byName('Bram'), 4, 4, 29, { shield: 6, acted: true, moved: true });
    place(byName('Sella'), 3, 6, 17);
    place(byName('Ivo'), 5, 4, 18);
    place(byName('Mira'), 4, 7, 25);
    place(byName('Pell'), 7, 5, 20, { moved: true });
    place(game.state.units.filter((u) => u.name === 'Hexer')[0], 6, 2, 14);
    place(game.state.units.filter((u) => u.name === 'Acolyte')[0], 7, 2, 24);
    const raiders = game.state.units.filter((u) => u.name === 'Raider');
    place(raiders[0], 5, 3, 26);
    place(raiders[1], 8, 4, 38);
    const stingers = game.state.units.filter((u) => u.name === 'Stinger');
    place(stingers[0], 9, 2, 22);
    place(stingers[1], 4, 1, 13);
    stingers[1].statuses.burn = 1;
    place(game.state.units.filter((u) => u.name === 'Wraith')[0], 10, 6, 25);
    shotLog([
      ['Bram raises Shield Wall.', 'info'],
      ['Sella hits Stinger for 9.', 'good'],
      ['Hexer hits Bram for 5 (6 blocked).', 'bad'],
      ['Acolyte mends Hexer for 13 HP.', 'heal'],
    ]);
    selectUnit(byName('Ivo'), 'ability');
    ui.hoverTile = { x: 6, y: 2 };
    ui.hoverUnit = unitAt(game.state, 6, 2);
    updateHoverPreview();
    addFloater(4.2, 3.1, '-9', '#ffffff', 26);
    addFloater(4, 1, 'BURNING', '#ff9f43', 17);
    for (let i = 0; i < 20; i++) {
      const c = tileCenter(6 + (Math.random() - 0.5) * 2.2, 2 + (Math.random() - 0.5) * 2.2);
      ui.particles.push({ x: c.x, y: c.y, vx: 0, vy: 0, size: 2 + Math.random() * 3,
        color: i % 3 ? '#c9a0ff' : '#ffb347', life: 1 });
    }
  } else if (name === 'ability') {
    game.campaign = { missionIndex: 0, totalScore: 0, totalStars: 0 };
    game.state = buildBattleState(MISSIONS[0], 0);
    game.state.turn = 4;
    game.state.kills = 1;
    game.state.damageDealt = 58;
    place(byName('Bram'), 7, 4, 14);
    place(byName('Sella'), 5, 3, 19, { acted: true, moved: true });
    place(byName('Ivo'), 5, 5, 21);
    place(byName('Mira'), 6, 4, 25);
    place(byName('Pell'), 8, 5, 22, { moved: true });
    byName('Pell').statuses.poison = 2;
    const raiders = game.state.units.filter((u) => u.name === 'Raider');
    place(raiders[0], 8, 4, 21);
    place(raiders[1], 9, 3, 30);
    const stingers = game.state.units.filter((u) => u.name === 'Stinger');
    place(stingers[0], 10, 5, 22);
    place(stingers[1], 11, 2, 22);
    place(game.state.units.filter((u) => u.name === 'Wraith')[0], 9, 7, 18);
    shotLog([
      ['Bram hits Raider for 11.', 'good'],
      ['Raider hits Bram for 12.', 'bad'],
      ['Stinger misses Sella (66% to hit).', 'miss'],
      ['Pell is poisoned!', 'bad'],
    ]);
    selectUnit(byName('Mira'), 'ability');
    ui.hoverTile = { x: 7, y: 4 };
    ui.hoverUnit = byName('Bram');
    updateHoverPreview();
    addFloater(6, 3.2, 'MEND +16', '#7dffb0', 24);
    addFloater(8.4, 4.55, '-11', '#ffffff', 26);
    for (let i = 0; i < 18; i++) {
      const c = tileCenter(6.6 + (Math.random() - 0.5) * 1.4, 4 + (Math.random() - 0.5) * 1.1);
      ui.particles.push({ x: c.x, y: c.y, vx: 0, vy: 0, size: 2 + Math.random() * 3,
        color: i % 3 ? '#a8ffc8' : '#37c8b4', life: 1 });
    }
  } else if (name === 'victory') {
    game.campaign = { missionIndex: 2, totalScore: 1240, totalStars: 6 };
    game.state = buildBattleState(MISSIONS[2], 2);
    game.state.turn = 9;
    game.state.kills = 9;
    game.state.damageDealt = 312;
    place(byName('Bram'), 6, 4, 18, { shield: 4 });
    place(byName('Sella'), 5, 5, 15);
    place(byName('Ivo'), 7, 5, 12);
    place(byName('Mira'), 6, 6, 20);
    place(byName('Pell'), 8, 4, 16);
    for (const enemy of livingUnits(game.state, 'enemy')) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.fade = 0.4;
    }
    place(byName('Vorgath'), 7, 3, 0, { dead: true, fade: 0.55 });
    game.state.result = 'victory';
    game.state.phase = 'over';
    shotLog([
      ['Bram hits Vorgath for 13.', 'good'],
      ['Vorgath (Ashen Warlord) falls!', 'good'],
      ['Victory! The field is yours.', 'good'],
    ]);
    selectUnit(byName('Bram'));
    ui.mode = null;
    refreshOverlays();
    addFloater(7, 3, 'FALLEN!', '#ffd75e', 28);
    for (let i = 0; i < 34; i++) {
      const c = tileCenter(6.5 + (Math.random() - 0.5) * 4.5, 4.4 + (Math.random() - 0.5) * 3);
      ui.particles.push({ x: c.x, y: c.y, vx: 0, vy: 0, size: 2 + Math.random() * 3.4,
        color: ['#ffd75e', '#ffb347', '#a8ffc8'][i % 3], life: 1 });
    }
  }
  ui.banner = null;
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) {
  document.body.classList.add('shot');
  setupShot(shotParam);
}
window.__emberfall = game;
requestAnimationFrame(frame);
