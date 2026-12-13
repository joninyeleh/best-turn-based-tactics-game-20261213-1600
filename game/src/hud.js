// HUD: top bar with turn order, side panel with unit card / preview / log,
// and the title, help, victory and defeat overlays. Registers clickable buttons.

import { STATUS_INFO, TERRAIN } from './config.js';
import { abilityReady, missionScore, missionStars } from './combat.js';
import { LAYOUT, drawUnitFigure } from './render.js';
import { isAlive, livingUnits, statsOf, terrainKeyAt, turnOrder } from './units.js';

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawButton(ctx, ui, button, hover) {
  const { x, y, w, h, label, enabled = true, primary = false, danger = false } = button;
  const isHover = hover && hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (!enabled) { grad.addColorStop(0, '#3a4152'); grad.addColorStop(1, '#2c3242'); }
  else if (primary) { grad.addColorStop(0, isHover ? '#ffb347' : '#f09a2e'); grad.addColorStop(1, '#c46a14'); }
  else if (danger) { grad.addColorStop(0, isHover ? '#c94f42' : '#a83a30'); grad.addColorStop(1, '#7e2a22'); }
  else { grad.addColorStop(0, isHover ? '#46536e' : '#39445c'); grad.addColorStop(1, '#29324a'); }
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(255,215,94,0.55)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = enabled ? '#ffffff' : '#8b93a5';
  ctx.font = `bold ${button.fontSize || 16}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ui.buttons.push(button);
}

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(22,28,44,0.94)';
  roundedRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 20);
  }
}

export function drawTopBar(ctx, game) {
  const { state, ui } = game;
  ctx.fillStyle = 'rgba(16,20,34,0.96)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.topH);
  ctx.fillStyle = '#c9a24d';
  ctx.fillRect(0, LAYOUT.topH - 2, LAYOUT.width, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('EMBERFALL TACTICS', 22, 30);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(state.mission.name, 22, 54);
  // Turn / phase / objective / score block.
  const phaseText = state.phase === 'player' ? 'YOUR TURN' : state.phase === 'enemy' ? 'ENEMY TURN' : 'BATTLE OVER';
  ctx.fillStyle = state.phase === 'player' ? '#3ddc74' : '#ff8a75';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText(`Turn ${state.turn} - ${phaseText}`, 330, 30);
  ctx.fillStyle = '#c8d2e4';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText(`Objective: ${state.mission.objective}`, 330, 54);
  const enemiesLeft = livingUnits(state, 'enemy').length;
  const partyLeft = livingUnits(state, 'player').length;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(`Score ${game.campaign.totalScore + missionScore(state)}`, 1258, 30);
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillStyle = '#c8d2e4';
  ctx.fillText(`Party ${partyLeft}/5   Enemies left ${enemiesLeft}`, 1258, 54);
  ctx.textAlign = 'left';
  drawTurnOrder(ctx, game);
  void ui;
}

// Speed-ordered chips under the top bar, left-aligned over the board.
function drawTurnOrder(ctx, game) {
  const order = turnOrder(game.state);
  const y = 0; // chips live in the strip drawn by drawTurnOrderStrip
  void y;
  game.ui.turnOrder = order;
}

export function drawTurnOrderStrip(ctx, game) {
  const order = game.ui.turnOrder || turnOrder(game.state);
  const label = 'TURN ORDER';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.textAlign = 'left';
  // Strip sits in the top bar's right-center gap on wide layouts; here it is
  // drawn as a compact row overlapping the bar bottom edge above the board.
  const startX = 655;
  const y = 40;
  ctx.fillText(label, startX, 18);
  order.forEach((unit, i) => {
    const cx = startX + 14 + i * 30;
    const active = game.ui.selected === unit || game.ui.actingUnit === unit;
    ctx.fillStyle = statsOf(unit).color;
    ctx.beginPath();
    ctx.arc(cx, y, active ? 15 : 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd75e' : unit.side === 'player' ? '#37c8ff' : '#ff5e4d';
    ctx.lineWidth = active ? 3.4 : 2.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unit.name[0], cx, y + 4);
    // Mini HP arc.
    ctx.strokeStyle = '#3ddc74';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, y, 16.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (unit.hp / unit.maxHp));
    ctx.stroke();
    if (unit.acted && unit.side === 'player') {
      ctx.fillStyle = 'rgba(10,12,18,0.55)';
      ctx.beginPath();
      ctx.arc(cx, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.textAlign = 'left';
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

export function drawSidePanel(ctx, game, time) {
  const { state, ui } = game;
  const x = LAYOUT.panelX;
  const w = LAYOUT.panelW;
  panelBox(ctx, x, LAYOUT.boardY, w, 9 * LAYOUT.tile, null);
  const focus = ui.selected || ui.hoverUnit;
  let cy = LAYOUT.boardY + 14;
  if (focus) {
    cy = drawUnitCard(ctx, game, focus, x + 12, cy, w - 24, time);
  } else {
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText('Select a unit', x + 14, cy + 16);
    ctx.fillStyle = '#c8d2e4';
    ctx.font = '13.5px Verdana, sans-serif';
    cy = wrapText(ctx,
      'Click a blue-ringed hero to see move tiles (blue) and attack range (red). ' +
      'Forest and ruins give cover, hills extend ranged reach, crags block sight, ' +
      'and the river can only be crossed at the bridge.',
      x + 14, cy + 42, w - 28, 19);
  }
  cy += 6;
  if (ui.preview) cy = drawPreviewBox(ctx, game, x + 12, cy, w - 24);
  else if (ui.abilityPreview) cy = drawAbilityPreview(ctx, game, x + 12, cy, w - 24);
  const btnY = LAYOUT.boardY + 9 * LAYOUT.tile - 196;
  // Terrain legend fills the panel and teaches the board at a glance.
  if (btnY - cy > 96) {
    const ly = cy + 4;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    roundedRect(ctx, x + 12, ly, w - 24, btnY - ly - 10, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TERRAIN & STATUS', x + 24, ly + 20);
    const rows = [
      ['#27663c', 'Forest', 'cover 20, def +2, move cost 2'],
      ['#a8b06a', 'Hill', 'ranged +1 reach, +10% accuracy'],
      ['#8d927f', 'Ruins', 'cover 10, def +2'],
      ['#6e7683', 'Crag', 'impassable, blocks line of sight'],
      ['#2a6ea8', 'River / Bridge', 'cross only at the bridge'],
      ['#ff7b33', 'Burning / Poison', 'damage each turn, shields absorb first'],
    ];
    ctx.font = '13px Verdana, sans-serif';
    rows.forEach(([color, name, desc], i) => {
      const ry = ly + 42 + i * 21;
      if (ry > btnY - 16) return;
      ctx.fillStyle = color;
      ctx.fillRect(x + 24, ry - 10, 14, 14);
      ctx.fillStyle = '#e8ecf4';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText(name, x + 46, ry + 2);
      ctx.fillStyle = '#a9bad4';
      ctx.font = '12.5px Verdana, sans-serif';
      ctx.fillText(desc, x + 158, ry + 2);
    });
  }
  // Action buttons for the selected hero.
  const sel = ui.selected;
  const canAct = sel && sel.side === 'player' && state.phase === 'player' && !ui.busy && isAlive(sel);
  if (canAct) {
    const bw = (w - 36) / 2;
    drawButton(ctx, ui, { id: 'attack', x: x + 12, y: btnY, w: bw, h: 40,
      label: sel.acted ? 'Attacked' : 'Attack', enabled: !sel.acted, danger: true }, ui.hoverPx);
    const ability = statsOf(sel).ability;
    drawButton(ctx, ui, { id: 'ability', x: x + 24 + bw, y: btnY, w: bw, h: 40,
      label: sel.cooldown > 0 ? `${ability.name} (${sel.cooldown})` : ability.name,
      enabled: abilityReady(sel), fontSize: 14.5 }, ui.hoverPx);
    drawButton(ctx, ui, { id: 'undo', x: x + 12, y: btnY + 48, w: bw, h: 36,
      label: 'Undo Move', enabled: Boolean(ui.undoMove) && !sel.acted }, ui.hoverPx);
    drawButton(ctx, ui, { id: 'wait', x: x + 24 + bw, y: btnY + 48, w: bw, h: 36,
      label: 'Wait', enabled: !sel.acted }, ui.hoverPx);
  }
  // Battle log.
  const logY = btnY + 92;
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BATTLE LOG', x + 14, logY);
  ctx.font = '12.5px Verdana, sans-serif';
  const lines = state.log.slice(-3);
  lines.forEach((entry, i) => {
    ctx.fillStyle = entry.kind === 'good' ? '#8fe8a8'
      : entry.kind === 'bad' ? '#ffab9e'
      : entry.kind === 'heal' ? '#a8ffc8'
      : entry.kind === 'miss' ? '#b8c4da' : '#dbe4f2';
    const text = entry.text.length > 52 ? entry.text.slice(0, 51) + '…' : entry.text;
    ctx.fillText(text, x + 14, logY + 17 + i * 15);
  });
  // End turn + small controls.
  const endY = LAYOUT.boardY + 9 * LAYOUT.tile - 52;
  drawButton(ctx, ui, { id: 'end-turn', x: x + 12, y: endY, w: w - 150, h: 42,
    label: state.phase === 'player' ? 'END TURN  (E)' : 'ENEMY MOVING…',
    enabled: state.phase === 'player' && !ui.busy, primary: true, fontSize: 17 }, ui.hoverPx);
  drawButton(ctx, ui, { id: 'mute', x: x + w - 128, y: endY, w: 54, h: 42,
    label: game.sound.muted ? 'SOUND OFF' : 'SOUND', fontSize: 11 }, ui.hoverPx);
  drawButton(ctx, ui, { id: 'help', x: x + w - 66, y: endY, w: 54, h: 42,
    label: 'HELP', fontSize: 12 }, ui.hoverPx);
  void cy;
}

function drawUnitCard(ctx, game, unit, x, y, w, time) {
  const cls = statsOf(unit);
  const terrain = TERRAIN[terrainKeyAt(game.state, unit.x, unit.y)];
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  roundedRect(ctx, x, y, w, 132, 8);
  ctx.fill();
  // Portrait.
  const ghost = { ...unit, fade: 1, flash: 0, shield: 0, statuses: { burn: 0, poison: 0, stun: 0 } };
  drawUnitFigure(ctx, ghost, x + 40, y + 112, 1.5, time);
  ctx.textAlign = 'left';
  ctx.fillStyle = unit.side === 'player' ? '#7dd7ff' : '#ffab9e';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText(`${unit.name}`, x + 92, y + 28);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(cls.name + (cls.boss ? '  ★ BOSS' : ''), x + 92 + ctx.measureText(unit.name + ' ').width + 34, y + 28);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '14px Verdana, sans-serif';
  const rangeText = cls.range[0] === cls.range[1] ? `${cls.range[1]}` : `${cls.range[0]}-${cls.range[1]}`;
  ctx.fillText(`HP ${unit.hp}/${unit.maxHp}${unit.shield ? `  Shield ${unit.shield}` : ''}`, x + 92, y + 52);
  // HP bar.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x + 92, y + 58, w - 106, 9);
  ctx.fillStyle = unit.side === 'player' ? '#3ddc74' : '#ff5e4d';
  ctx.fillRect(x + 92, y + 58, (w - 106) * (unit.hp / unit.maxHp), 9);
  ctx.fillStyle = '#c8d2e4';
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillText(`Move ${cls.move}   Range ${rangeText}   Damage ${cls.damage}   Speed ${cls.speed}`, x + 92, y + 86);
  ctx.fillText(`Terrain: ${terrain.name}${terrain.cover ? ` (cover ${terrain.cover})` : ''}${terrain.highGround ? ' (+1 range)' : ''}`, x + 92, y + 106);
  const statusText = Object.entries(STATUS_INFO)
    .filter(([key]) => unit.statuses[key] > 0)
    .map(([key, info]) => `${info.name} ${unit.statuses[key]}t`)
    .join('  ');
  if (statusText || unit.venomReady) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText([statusText, unit.venomReady ? 'Venom ready' : ''].filter(Boolean).join('  '), x + 92, y + 125);
  }
  // Ability line under the card.
  let cy = y + 152;
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(`Ability: ${cls.ability.name}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ' - READY'}`, x + 2, cy);
  ctx.fillStyle = '#c8d2e4';
  ctx.font = '13px Verdana, sans-serif';
  cy = wrapText(ctx, cls.ability.desc, x + 2, cy + 19, w - 4, 17);
  ctx.fillStyle = '#93a5c4';
  ctx.font = 'italic 12.5px Verdana, sans-serif';
  cy = wrapText(ctx, cls.blurb, x + 2, cy + 2, w - 4, 16);
  return cy;
}

function drawPreviewBox(ctx, game, x, y, w) {
  const p = game.ui.preview;
  ctx.fillStyle = 'rgba(120,30,24,0.35)';
  roundedRect(ctx, x, y, w, 86, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,120,100,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText(`${p.attacker.name}  →  ${p.defender.name}`, x + 12, y + 25);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = '#ffd2c9';
  ctx.fillText(`Hit ${p.hit}%    Damage ${p.dmgMin}-${p.dmgMax}${p.lethal ? '    LETHAL!' : ''}`, x + 12, y + 50);
  ctx.fillStyle = '#ffb8a8';
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillText(p.counter
    ? `Counter: ${p.counter.hit}% for ~${p.counter.dmg} damage`
    : 'No counterattack - safe strike', x + 12, y + 72);
  return y + 94;
}

function drawAbilityPreview(ctx, game, x, y, w) {
  const p = game.ui.abilityPreview;
  ctx.fillStyle = 'rgba(70,40,120,0.38)';
  roundedRect(ctx, x, y, w, 86, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,150,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText(p.title, x + 12, y + 25);
  ctx.font = '14.5px Verdana, sans-serif';
  ctx.fillStyle = '#e2d4ff';
  wrapText(ctx, p.text, x + 12, y + 50, w - 24, 19);
  return y + 94;
}

export function drawBanner(ctx, ui) {
  if (!ui.banner || ui.banner.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, ui.banner.alpha);
  ctx.fillStyle = 'rgba(12,16,28,0.82)';
  const w = 560;
  const x = (LAYOUT.boardX + 12 * LAYOUT.tile / 2) - w / 2;
  roundedRect(ctx, x, 330, w, 86, 12);
  ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = ui.banner.color || '#ffd75e';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(ui.banner.title, x + w / 2, 368);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText(ui.banner.subtitle || '', x + w / 2, 394);
  ctx.restore();
}

export function drawTooltip(ctx, game) {
  const { ui, state } = game;
  if (!ui.hoverTile || ui.screen !== 'battle' || ui.frozen) return;
  const { x, y } = ui.hoverTile;
  const terrain = TERRAIN[terrainKeyAt(state, x, y)];
  const parts = [terrain.name];
  if (terrain.cover) parts.push(`cover ${terrain.cover}`);
  if (terrain.defense) parts.push(`def +${terrain.defense}`);
  if (!terrain.passable) parts.push(terrain.blocksSight ? 'blocks sight' : 'impassable');
  if (terrain.highGround) parts.push('+1 ranged reach');
  const text = parts.join(' · ');
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  const w = ctx.measureText(text).width + 18;
  const px = Math.min(LAYOUT.boardX + x * LAYOUT.tile, LAYOUT.boardX + 12 * LAYOUT.tile - w);
  const py = LAYOUT.boardY + y * LAYOUT.tile - 26;
  ctx.fillStyle = 'rgba(12,16,28,0.92)';
  roundedRect(ctx, px, Math.max(LAYOUT.boardY, py), w, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'left';
  ctx.fillText(text, px + 9, Math.max(LAYOUT.boardY, py) + 15);
}

// --- Overlays --------------------------------------------------------------

export function drawTitleScreen(ctx, game, time) {
  const { ui } = game;
  const grad = ctx.createLinearGradient(0, 0, 0, LAYOUT.height);
  grad.addColorStop(0, '#1a1430');
  grad.addColorStop(0.5, '#3a2340');
  grad.addColorStop(0.78, '#7a3b2e');
  grad.addColorStop(1, '#2a1c22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  // Ember sun + drifting embers.
  const sun = ctx.createRadialGradient(640, 430, 10, 640, 430, 260);
  sun.addColorStop(0, 'rgba(255,180,80,0.9)');
  sun.addColorStop(0.35, 'rgba(240,110,50,0.45)');
  sun.addColorStop(1, 'rgba(240,110,50,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(340, 150, 600, 560);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(640, 430, 62, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 46; i++) {
    const ex = (i * 173 + Math.sin(time / 900 + i) * 22) % LAYOUT.width;
    const ey = LAYOUT.height - ((i * 97 + time / 26) % LAYOUT.height);
    ctx.fillStyle = `rgba(255,${150 + (i % 5) * 18},70,${0.35 + (i % 4) * 0.15})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Hills, pines and the ashen tower silhouette.
  ctx.fillStyle = '#241a30';
  ctx.beginPath();
  ctx.moveTo(0, 720);
  ctx.lineTo(0, 540);
  ctx.quadraticCurveTo(300, 460, 560, 545);
  ctx.quadraticCurveTo(820, 470, 1280, 555);
  ctx.lineTo(1280, 720);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#171021';
  ctx.fillRect(952, 300, 74, 300);
  ctx.beginPath();
  ctx.moveTo(940, 302); ctx.lineTo(989, 238); ctx.lineTo(1038, 302);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(980, 340, 16, 24);
  ctx.fillRect(976, 420, 12, 18);
  for (let i = 0; i < 14; i++) {
    const px = 40 + i * 92;
    const py = 600 + (i % 3) * 26;
    ctx.fillStyle = '#120c1c';
    ctx.beginPath();
    ctx.moveTo(px - 20, py);
    ctx.lineTo(px, py - 74);
    ctx.lineTo(px + 20, py);
    ctx.closePath();
    ctx.fill();
  }
  // Party silhouettes on the ridge.
  const party = ['knight', 'archer', 'mage', 'cleric', 'scout'];
  party.forEach((cls, i) => {
    const fake = { id: 90 + i, cls, name: cls, side: 'player', facing: 1, fade: 1, flash: 0, shield: 0,
      hp: 1, maxHp: 1, statuses: { burn: 0, poison: 0, stun: 0 } };
    drawUnitFigure(ctx, fake, 470 + i * 86, 596 + (i % 2) * 10, 1.5, time + i * 300);
  });
  ctx.textAlign = 'center';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,10,8,0.85)';
  ctx.strokeText('EMBERFALL', 640, 150);
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('EMBERFALL', 640, 150);
  ctx.font = 'bold 44px Georgia, serif';
  ctx.strokeText('T A C T I C S', 640, 204);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('T A C T I C S', 640, 204);
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillStyle = '#f2e4ce';
  ctx.fillText('Five heroes. Three battles. One burning vale to take back.', 640, 244);
  drawButton(ctx, ui, { id: 'start', x: 490, y: 272, w: 300, h: 56,
    label: 'START CAMPAIGN', primary: true, fontSize: 21 }, ui.hoverPx);
  drawButton(ctx, ui, { id: 'help', x: 540, y: 340, w: 200, h: 44,
    label: 'HOW TO PLAY', fontSize: 16 }, ui.hoverPx);
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(242,228,206,0.85)';
  ctx.fillText('Mission 1 Ember Ford  ·  Mission 2 Ruins of Vhal  ·  Mission 3 The Ashen Tower', 640, 688);
}

export function drawHelpOverlay(ctx, game) {
  const { ui } = game;
  ctx.fillStyle = 'rgba(8,10,18,0.78)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  const x = 290;
  const y = 70;
  const w = 700;
  panelBox(ctx, x, y, w, 580, null);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('How to play', x + 30, y + 48);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '15.5px Verdana, sans-serif';
  const lines = [
    'Goal: defeat every raider in 3 missions. If your party falls, retry the mission.',
    '',
    'Your turn: click a hero. Blue tiles = move, red tiles = attack range.',
    'Click a blue tile to move (Undo is free until you act), then Attack,',
    'use the hero Ability, or Wait. Hover an enemy to preview hit %,',
    'damage and the counterattack before you commit.',
    '',
    'Terrain matters: Forest cover -20% to be hit, Ruins -10%, both soften',
    'damage. Hills give ranged units +1 reach and +10% accuracy. Crags block',
    'line of sight. The river is impassable except at the bridge.',
    '',
    'Abilities: Shield Wall (Knight), Piercing Shot (Archer), Emberfall',
    'area fire (Mage), Mend heal (Cleric), Venom Dash (Scout).',
    'Burning and Poison tick each turn; shields absorb damage first.',
    '',
    'Keys: Tab next hero · Arrows + Enter move cursor · Esc cancel',
    'E / Space end turn · H help · M mute · F animation speed',
    '',
    'Stars: win fast and keep heroes alive. Score carries across missions.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 30, y + 88 + i * 24));
  drawButton(ctx, ui, { id: 'close-help', x: x + w / 2 - 90, y: y + 580 - 62, w: 180, h: 44,
    label: 'CLOSE', primary: true }, ui.hoverPx);
}

function drawStars(ctx, cx, cy, earned) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 64;
    ctx.save();
    ctx.translate(x, cy);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? 27 : 12;
      const a = -Math.PI / 2 + (p * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = i < earned ? '#ffd75e' : 'rgba(255,255,255,0.16)';
    ctx.fill();
    ctx.strokeStyle = i < earned ? '#c46a14' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawEndOverlay(ctx, game) {
  const { state, ui, campaign } = game;
  const victory = state.result === 'victory';
  const finalMission = state.missionIndex >= 2;
  ctx.fillStyle = victory ? 'rgba(10,20,14,0.42)' : 'rgba(24,8,8,0.55)';
  ctx.fillRect(0, LAYOUT.topH, LAYOUT.width, LAYOUT.height - LAYOUT.topH);
  const x = 340;
  const y = 150;
  const w = 600;
  const h = 400;
  panelBox(ctx, x, y, w, h, null);
  ctx.textAlign = 'center';
  ctx.fillStyle = victory ? '#ffd75e' : '#ff8a75';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(
    victory ? (finalMission ? 'THE VALE IS FREE!' : 'VICTORY!') : 'THE PARTY FALLS',
    x + w / 2, y + 66);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '16px Verdana, sans-serif';
  ctx.fillText(
    victory
      ? `${state.mission.name} cleared in ${state.turn} turns - ${livingUnits(state, 'player').length} heroes standing`
      : `${state.mission.name} - the raiders hold the field. Regroup and retry.`,
    x + w / 2, y + 98);
  if (victory) {
    drawStars(ctx, x + w / 2, y + 152, missionStars(state));
    ctx.fillStyle = '#c8d2e4';
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillText(`Kills ${state.kills}    Damage dealt ${state.damageDealt}    Mission score ${missionScore(state)}`, x + w / 2, y + 212);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 19px Verdana, sans-serif';
    ctx.fillText(`Campaign score ${campaign.totalScore + missionScore(state)}   Stars ${campaign.totalStars + missionStars(state)}/9`, x + w / 2, y + 246);
  }
  if (victory && !finalMission) {
    drawButton(ctx, ui, { id: 'next-mission', x: x + w / 2 - 140, y: y + h - 84, w: 280, h: 54,
      label: 'NEXT MISSION →', primary: true, fontSize: 19 }, ui.hoverPx);
  } else if (victory && finalMission) {
    drawButton(ctx, ui, { id: 'play-again', x: x + w / 2 - 140, y: y + h - 84, w: 280, h: 54,
      label: 'PLAY AGAIN', primary: true, fontSize: 19 }, ui.hoverPx);
  } else {
    drawButton(ctx, ui, { id: 'retry', x: x + w / 2 - 140, y: y + h - 84, w: 280, h: 54,
      label: 'RETRY MISSION', primary: true, fontSize: 19 }, ui.hoverPx);
  }
}
