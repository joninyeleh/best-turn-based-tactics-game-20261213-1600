// Canvas rendering: procedural terrain, unit figures, overlays and effects.

import { STATUS_INFO, hashTile } from './config.js';
import { isAlive, statsOf } from './units.js';

export const LAYOUT = {
  width: 1280,
  height: 720,
  boardX: 22,
  boardY: 84,
  tile: 69,
  panelX: 872,
  panelW: 386,
  topH: 76,
};

export const tileCenter = (x, y) => ({
  x: LAYOUT.boardX + (x + 0.5) * LAYOUT.tile,
  y: LAYOUT.boardY + (y + 0.5) * LAYOUT.tile,
});

export function pixelToTile(px, py) {
  const x = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const y = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  return x >= 0 && y >= 0 && x < 12 && y < 9 ? { x, y } : null;
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, LAYOUT.height);
  grad.addColorStop(0, '#141b2e');
  grad.addColorStop(0.55, '#1d2438');
  grad.addColorStop(1, '#10141f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
}

// --- Terrain ---------------------------------------------------------------

function drawMeadow(ctx, x, y, px, py, t) {
  const v = hashTile(x, y, 1);
  ctx.fillStyle = (x + y) % 2 === 0 ? '#4a7c3f' : '#527f43';
  ctx.fillRect(px, py, t, t);
  ctx.fillStyle = `rgba(255,255,200,${0.04 + v * 0.05})`;
  ctx.fillRect(px, py, t, t * 0.5);
  ctx.strokeStyle = 'rgba(30,60,25,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hashTile(x, y, 10 + i) * (t - 12);
    const gy = py + 10 + hashTile(x, y, 20 + i) * (t - 14);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
  if (v > 0.82) {
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(px + t * 0.7, py + t * 0.3, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPine(ctx, cx, cy, s, dark) {
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(cx - 2 * s, cy - 4 * s, 4 * s, 7 * s);
  for (let i = 0; i < 3; i++) {
    const w = (16 - i * 4) * s;
    const top = cy - (14 + i * 9) * s;
    ctx.fillStyle = dark ? '#1e4d2e' : '#27663c';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top + 13 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w / 2, top + 13 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.10)';
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx + w / 2, top + 13 * s);
    ctx.lineTo(cx, top + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawForest(ctx, x, y, px, py, t) {
  ctx.fillStyle = '#3d6b35';
  ctx.fillRect(px, py, t, t);
  drawPine(ctx, px + t * 0.3, py + t * 0.62, 1.05, true);
  drawPine(ctx, px + t * 0.68, py + t * 0.55, 1.25, false);
  drawPine(ctx, px + t * 0.5, py + t * 0.88, 0.85, true);
  void x; void y;
}

function drawHill(ctx, px, py, t) {
  ctx.fillStyle = '#7a8a4a';
  ctx.fillRect(px, py, t, t);
  const grad = ctx.createRadialGradient(px + t / 2, py + t * 0.42, 4, px + t / 2, py + t / 2, t * 0.62);
  grad.addColorStop(0, '#a8b06a');
  grad.addColorStop(0.7, '#86955a');
  grad.addColorStop(1, 'rgba(110,125,70,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, t, t);
  ctx.strokeStyle = 'rgba(70,80,40,0.6)';
  ctx.lineWidth = 1.6;
  for (const r of [0.22, 0.36]) {
    ctx.beginPath();
    ctx.ellipse(px + t / 2, py + t * 0.52, t * r, t * r * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,240,180,0.85)';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('^', px + t / 2, py + 16);
}

function drawWater(ctx, x, y, px, py, t, time) {
  const grad = ctx.createLinearGradient(px, py, px, py + t);
  grad.addColorStop(0, '#2a6ea8');
  grad.addColorStop(1, '#1d4f7e');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, t, t);
  ctx.strokeStyle = 'rgba(180,225,255,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 20 + Math.sin(time / 700 + x + i * 2) * 2;
    const wx = px + 8 + hashTile(x, y, 30 + i) * 18;
    ctx.beginPath();
    ctx.arc(wx, wy, 7, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx + 24, wy + 4, 6, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
}

function drawBridge(ctx, px, py, t, time, x, y) {
  drawWater(ctx, x, y, px, py, t, time);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(px, py + t * 0.16, t, t * 0.68);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#966e40' : '#7d5830';
    ctx.fillRect(px + i * (t / 5) + 1, py + t * 0.16, t / 5 - 2, t * 0.68);
  }
  ctx.fillStyle = '#5f4126';
  ctx.fillRect(px, py + t * 0.12, t, 5);
  ctx.fillRect(px, py + t * 0.82, t, 5);
  for (const fx of [0.08, 0.5, 0.92]) {
    ctx.fillRect(px + t * fx - 3, py + t * 0.06, 6, t * 0.88);
  }
}

function drawRock(ctx, px, py, t) {
  ctx.fillStyle = '#5c6650';
  ctx.fillRect(px, py, t, t);
  const peaks = [[0.5, 0.08, 0.95], [0.22, 0.34, 0.6], [0.78, 0.38, 0.55]];
  for (const [fx, fy, s] of peaks) {
    const cx = px + t * fx;
    const top = py + t * fy;
    const base = py + t * 0.94;
    const half = t * 0.34 * s;
    ctx.fillStyle = '#6e7683';
    ctx.beginPath();
    ctx.moveTo(cx - half, base);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + half, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#565e6b';
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx + half, base);
    ctx.lineTo(cx, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath();
    ctx.moveTo(cx - half * 0.28, top + (base - top) * 0.28);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + half * 0.28, top + (base - top) * 0.28);
    ctx.lineTo(cx, top + (base - top) * 0.4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRuin(ctx, px, py, t) {
  ctx.fillStyle = '#6b705c';
  ctx.fillRect(px, py, t, t);
  ctx.fillStyle = '#8d927f';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(px + 6 + (i % 2) * (t / 2), py + 8 + Math.floor(i / 2) * (t / 2), t / 2 - 12, t / 2 - 14);
  }
  // Broken pillars.
  for (const [fx, h] of [[0.24, 0.52], [0.74, 0.34]]) {
    const cx = px + t * fx;
    ctx.fillStyle = '#a9ad9c';
    ctx.fillRect(cx - 6, py + t * (0.9 - h), 12, t * h);
    ctx.fillStyle = '#c4c8b8';
    ctx.fillRect(cx - 8, py + t * (0.9 - h) - 5, 16, 6);
    ctx.strokeStyle = 'rgba(60,64,50,0.5)';
    ctx.beginPath();
    ctx.moveTo(cx - 6, py + t * (0.9 - h) + 12);
    ctx.lineTo(cx + 6, py + t * (0.9 - h) + 12);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,215,94,0.25)';
  ctx.beginPath();
  ctx.arc(px + t / 2, py + t / 2, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawSand(ctx, px, py, t) {
  ctx.fillStyle = '#c9b078';
  ctx.fillRect(px, py, t, t);
  ctx.fillStyle = 'rgba(140,110,60,0.5)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(px + 8 + i * 10, py + 16 + (i % 3) * 18, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTerrainTile(ctx, key, x, y, time) {
  const px = LAYOUT.boardX + x * LAYOUT.tile;
  const py = LAYOUT.boardY + y * LAYOUT.tile;
  const t = LAYOUT.tile;
  if (key === 'forest') drawForest(ctx, x, y, px, py, t);
  else if (key === 'hill') drawHill(ctx, px, py, t);
  else if (key === 'water') drawWater(ctx, x, y, px, py, t, time);
  else if (key === 'bridge') drawBridge(ctx, px, py, t, time, x, y);
  else if (key === 'rock') drawRock(ctx, px, py, t);
  else if (key === 'ruin') drawRuin(ctx, px, py, t);
  else if (key === 'sand') drawSand(ctx, px, py, t);
  else drawMeadow(ctx, x, y, px, py, t);
}

export function drawBoardFrame(ctx) {
  const w = 12 * LAYOUT.tile;
  const h = 9 * LAYOUT.tile;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 3;
  ctx.strokeRect(LAYOUT.boardX - 2, LAYOUT.boardY - 2, w + 4, h + 4);
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,26,18,0.35)';
  ctx.lineWidth = 1;
  for (let x = 1; x < 12; x++) {
    ctx.beginPath();
    ctx.moveTo(LAYOUT.boardX + x * LAYOUT.tile, LAYOUT.boardY);
    ctx.lineTo(LAYOUT.boardX + x * LAYOUT.tile, LAYOUT.boardY + h);
    ctx.stroke();
  }
  for (let y = 1; y < 9; y++) {
    ctx.beginPath();
    ctx.moveTo(LAYOUT.boardX, LAYOUT.boardY + y * LAYOUT.tile);
    ctx.lineTo(LAYOUT.boardX + w, LAYOUT.boardY + y * LAYOUT.tile);
    ctx.stroke();
  }
}

// --- Overlays --------------------------------------------------------------

export function drawTileOverlay(ctx, tiles, fill, stroke) {
  const t = LAYOUT.tile;
  for (const tile of tiles) {
    const px = LAYOUT.boardX + tile.x * t;
    const py = LAYOUT.boardY + tile.y * t;
    ctx.fillStyle = fill;
    ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
  }
}

export function drawMoveDots(ctx, tiles) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const tile of tiles) {
    const c = tileCenter(tile.x, tile.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPathPreview(ctx, path) {
  if (!path || !path.length) return;
  ctx.fillStyle = '#ffd75e';
  ctx.strokeStyle = 'rgba(255,215,94,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 7]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((tile, i) => {
    const c = tileCenter(tile.x, tile.y);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const end = tileCenter(path[path.length - 1].x, path[path.length - 1].y);
  ctx.beginPath();
  ctx.arc(end.x, end.y, 7, 0, Math.PI * 2);
  ctx.stroke();
}

// --- Unit figures ----------------------------------------------------------

function drawWeapon(ctx, weapon, x, y, s, facing, trim) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * s, s);
  ctx.lineCap = 'round';
  if (weapon === 'sword' || weapon === 'greatsword') {
    const len = weapon === 'greatsword' ? 30 : 23;
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(10 + len * 0.7, -len * 0.75); ctx.stroke();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(14, 6); ctx.stroke();
  } else if (weapon === 'axe') {
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(20, -16); ctx.stroke();
    ctx.fillStyle = '#aeb8c4';
    ctx.beginPath();
    ctx.moveTo(20, -20); ctx.quadraticCurveTo(32, -14, 27, -2); ctx.lineTo(18, -6);
    ctx.closePath(); ctx.fill();
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(14, -4, 17, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)';
    ctx.lineWidth = 1.4;
    const topX = 14 + 17 * Math.cos(-Math.PI * 0.62);
    const topY = -4 + 17 * Math.sin(-Math.PI * 0.62);
    const botY = -4 + 17 * Math.sin(Math.PI * 0.62);
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(topX, botY); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(26, -4); ctx.stroke();
  } else if (weapon === 'staff') {
    ctx.strokeStyle = '#5f4126';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(17, -26); ctx.stroke();
    const glow = ctx.createRadialGradient(18, -30, 1, 18, -30, 13);
    glow.addColorStop(0, 'rgba(255,190,90,0.95)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(18, -30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(18, -30, 5.5, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(20, -12); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(22, -15, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(20, -17, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'dagger') {
    ctx.strokeStyle = '#cfe8d8';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(24, -8); ctx.stroke();
    ctx.fillStyle = '#7ed957';
    ctx.beginPath(); ctx.arc(24, -8, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Draws one unit figure centered at (cx, cyFeet). scale 1 ~= one tile tall.
export function drawUnitFigure(ctx, unit, cx, cyFeet, scale = 1, time = 0) {
  const cls = statsOf(unit);
  const bossScale = cls.boss ? 1.18 : 1;
  const s = scale * bossScale;
  const bob = Math.sin(time / 480 + unit.id * 1.7) * 1.6 * s;
  const feetY = cyFeet + bob * 0.3;
  ctx.save();
  ctx.globalAlpha = unit.fade;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cyFeet + 3 * s, 20 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#37c8ff' : '#ff5e4d';
  ctx.lineWidth = 3.2 * s;
  ctx.beginPath();
  ctx.ellipse(cx, cyFeet + 3 * s, 21 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Cloak / body.
  const bodyTop = feetY - 34 * s;
  const grad = ctx.createLinearGradient(cx, bodyTop, cx, feetY);
  grad.addColorStop(0, shade(cls.color, 1.18));
  grad.addColorStop(1, shade(cls.color, 0.62));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * s, bodyTop);
  ctx.lineTo(cx + 10 * s, bodyTop);
  ctx.lineTo(cx + 16 * s, feetY);
  ctx.lineTo(cx - 16 * s, feetY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();
  // Trim sash + belt.
  ctx.fillStyle = cls.trim;
  ctx.fillRect(cx - 12.5 * s, feetY - 15 * s, 25 * s, 4.5 * s);
  ctx.beginPath();
  ctx.moveTo(cx - 10 * s, bodyTop + 2 * s);
  ctx.lineTo(cx + 10 * s, bodyTop + 2 * s);
  ctx.lineTo(cx + 6 * s, bodyTop + 12 * s);
  ctx.lineTo(cx - 6 * s, bodyTop + 12 * s);
  ctx.closePath();
  ctx.globalAlpha = unit.fade * 0.85;
  ctx.fill();
  ctx.globalAlpha = unit.fade;
  // Knight / warlord shield on the off arm.
  if (unit.cls === 'knight' || unit.cls === 'warlord') {
    const sx = cx - unit.facing * 15 * s;
    ctx.fillStyle = unit.side === 'player' ? '#2e5f9e' : '#5e1f1f';
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 8 * s, bodyTop + 4 * s);
    ctx.lineTo(sx + 8 * s, bodyTop + 4 * s);
    ctx.lineTo(sx + 8 * s, bodyTop + 20 * s);
    ctx.lineTo(sx, bodyTop + 28 * s);
    ctx.lineTo(sx - 8 * s, bodyTop + 20 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = cls.trim;
    ctx.beginPath();
    ctx.arc(sx, bodyTop + 14 * s, 3.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head + class headgear.
  const headY = bodyTop - 8 * s;
  ctx.fillStyle = unit.side === 'player' ? '#f2c79b' : '#c9a189';
  ctx.beginPath();
  ctx.arc(cx, headY, 8.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26221f';
  ctx.beginPath();
  ctx.arc(cx + unit.facing * 3 * s, headY - 0.5 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  if (unit.cls === 'knight' || unit.cls === 'brute' || unit.cls === 'warlord') {
    ctx.fillStyle = unit.cls === 'knight' ? '#b9c4d2' : '#4a4a55';
    ctx.beginPath();
    ctx.arc(cx, headY - 1.5 * s, 9.5 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 9.5 * s, headY - 2.5 * s, 19 * s, 3 * s);
    if (unit.cls === 'warlord') {
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 3 * s;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 8 * s, headY - 7 * s);
        ctx.quadraticCurveTo(cx + dir * 16 * s, headY - 14 * s, cx + dir * 13 * s, headY - 20 * s);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = cls.trim;
      ctx.fillRect(cx - 2 * s, headY - 15 * s, 4 * s, 6 * s);
    }
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.fillStyle = shade(cls.color, 0.8);
    ctx.beginPath();
    ctx.moveTo(cx - 12 * s, headY - 4 * s);
    ctx.lineTo(cx + 3 * s, headY - 24 * s);
    ctx.lineTo(cx + 12 * s, headY - 4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 13 * s, headY - 6 * s, 26 * s, 3.4 * s);
  } else if (unit.cls === 'cleric' || unit.cls === 'acolyte') {
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 13 * s, 8 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = shade(cls.color, 0.9);
    ctx.beginPath();
    ctx.arc(cx, headY - 3 * s, 9 * s, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
  } else {
    // Hood for archer / scout / stinger / wraith.
    ctx.fillStyle = shade(cls.color, 0.75);
    ctx.beginPath();
    ctx.arc(cx, headY - 1 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(cx + 8 * s, headY + 6 * s);
    ctx.lineTo(cx - 8 * s, headY + 6 * s);
    ctx.closePath();
    ctx.fill();
  }
  drawWeapon(ctx, cls.weapon, cx + unit.facing * 6 * s, bodyTop + 16 * s, s, unit.facing, cls.trim);
  // Hit flash.
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash) * unit.fade;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, feetY - 24 * s, 17 * s, 27 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = unit.fade;
  }
  // Shield bubble.
  if (unit.shield > 0 && isAlive(unit)) {
    ctx.strokeStyle = 'rgba(120,220,255,0.85)';
    ctx.lineWidth = 2.2 * s;
    ctx.setLineDash([6 * s, 5 * s]);
    ctx.beginPath();
    ctx.ellipse(cx, feetY - 24 * s, 23 * s, 31 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export function drawUnitOnBoard(ctx, unit, time, ui) {
  const c = tileCenter(unit.px, unit.py);
  const feetY = LAYOUT.boardY + (unit.py + 0.92) * LAYOUT.tile;
  const lungeX = unit.lunge * unit.facing * 12;
  if (ui.selected === unit && isAlive(unit)) {
    const pulse = 0.65 + Math.sin(time / 220) * 0.3;
    ctx.strokeStyle = `rgba(255,215,94,${pulse})`;
    ctx.lineWidth = 3.5;
    const px = LAYOUT.boardX + unit.x * LAYOUT.tile;
    const py = LAYOUT.boardY + unit.y * LAYOUT.tile;
    const t = LAYOUT.tile;
    const corner = 15;
    for (const [cx, cy, dx, dy] of [
      [px + 3, py + 3, 1, 1], [px + t - 3, py + 3, -1, 1],
      [px + 3, py + t - 3, 1, -1], [px + t - 3, py + t - 3, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * corner);
      ctx.stroke();
    }
  }
  const dimmed = unit.side === 'player' && unit.acted && ui.phase === 'player';
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  drawUnitFigure(ctx, unit, c.x + lungeX, feetY, 1.02, time);
  ctx.restore();
  if (!isAlive(unit)) return;
  // HP bar + number.
  const barW = 48;
  const barX = c.x - barW / 2;
  const barY = LAYOUT.boardY + unit.py * LAYOUT.tile + 3;
  ctx.fillStyle = 'rgba(10,12,16,0.78)';
  ctx.fillRect(barX - 1.5, barY - 1.5, barW + 3, 11);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'player'
    ? (frac > 0.35 ? '#3ddc74' : '#ffb347')
    : (frac > 0.35 ? '#ff5e4d' : '#ff9f43');
  ctx.fillRect(barX, barY, barW * frac, 8);
  if (unit.shield > 0) {
    ctx.fillStyle = '#7dd7ff';
    ctx.fillRect(barX, barY + 8, Math.min(barW, unit.shield * 3), 2.6);
  }
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  const hpText = `${unit.hp}/${unit.maxHp}`;
  ctx.strokeText(hpText, c.x, barY + 8.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(hpText, c.x, barY + 8.5);
  // Name under the feet.
  ctx.font = 'bold 10.5px Verdana, sans-serif';
  ctx.strokeText(unit.name, c.x, feetY + 15);
  ctx.fillStyle = unit.side === 'player' ? '#cfeeff' : '#ffd2c9';
  ctx.fillText(unit.name, c.x, feetY + 15);
  // Status pips.
  let pip = 0;
  for (const [key, info] of Object.entries(STATUS_INFO)) {
    if (unit.statuses[key] > 0) {
      const px = c.x + 26;
      const py = barY + 6 + pip * 15;
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14181f';
      ctx.font = 'bold 9px Verdana, sans-serif';
      ctx.fillText(info.icon, px, py + 3);
      pip += 1;
    }
  }
  if (unit.venomReady) {
    ctx.fillStyle = '#7ed957';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.strokeText('VENOM', c.x, barY - 5);
    ctx.fillText('VENOM', c.x, barY - 5);
  }
}

// --- Effects ---------------------------------------------------------------

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawFloaters(ctx, floaters) {
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
    ctx.font = `bold ${f.size || 24}px Verdana, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function drawProjectiles(ctx, projectiles) {
  for (const p of projectiles) {
    const x = p.x1 + (p.x2 - p.x1) * p.t;
    const y = p.y1 + (p.y2 - p.y1) * p.t - Math.sin(p.t * Math.PI) * 34;
    if (p.kind === 'arrow') {
      const angle = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#f0e2c0';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -4); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 17);
      glow.addColorStop(0, p.kind === 'heal' ? 'rgba(140,255,200,0.95)' : 'rgba(255,190,90,0.95)');
      glow.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.kind === 'heal' ? '#a8ffc8' : '#ffb347';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
}
