// Lantern Reef Tactics — canvas rendering. Everything is drawn in code:
// terrain, units, panels, forecast, banners, overlays. No image assets.
import { CLASSES, COLS, ROWS, TERRAIN } from './data.js';
import { byId, key, living, terrainAt, unitAt } from './logic.js';
import { tileHash } from './rng.js';

export const TILE = 54;
export const BX = 20;
export const BY = 72;
export const PX = 792;
export const PW = 468;
export const CARD_Y = 146;
export const CARD_H = 252;

const INK = '#eaf2f8';
const DIM = '#9db4c6';
const GOLD = '#ffd97a';
const PANEL = 'rgba(13, 30, 46, 0.92)';
const PANEL_EDGE = 'rgba(255, 217, 122, 0.35)';

const tileCx = (x) => BX + x * TILE + TILE / 2;
const tileCy = (y) => BY + y * TILE + TILE / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 14, color = INK, bold = false, align = 'left', font = '"Segoe UI", system-ui, sans-serif' } = {}) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size = 13, color = DIM, lineH = 18) {
  ctx.font = `${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, { size, color });
      line = w;
      cy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, { size, color });
  return cy;
}

function hpBar(ctx, x, y, w, hp, maxHp, h = 6) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const frac = Math.max(0, hp / maxHp);
  if (frac > 0) {
    rr(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fillStyle = frac > 0.5 ? '#57d977' : frac > 0.25 ? '#ffc857' : '#ff6b6b';
    ctx.fill();
  }
}

// ---- terrain ---------------------------------------------------------------
function drawTile(ctx, state, x, y, time) {
  const px = BX + x * TILE;
  const py = BY + y * TILE;
  const ch = state.map[y][x];
  const h1 = tileHash(x, y, 1);
  const h2 = tileHash(x, y, 2);
  const base = {
    '.': ['#2e7d5b', '#35936a'], ',': ['#c9b083', '#d8c096'],
    '~': ['#3d8fa8', '#4aa3bc'], 'W': ['#14486e', '#18587f'],
    'C': ['#2e7d5b', '#35936a'], 'R': ['#4d7a63', '#57876e'],
    'L': ['#3a7d5c', '#42906a'], '=': ['#14486e', '#18587f'],
    'X': ['#3d5a52', '#45665c'],
  }[ch];
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, base[h1 > 0.5 ? 0 : 1]);
  grad.addColorStop(1, base[h1 > 0.5 ? 1 : 0]);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, TILE, TILE);
  ctx.clip();
  // speckles
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 5; i++) {
    const sx = px + tileHash(x, y, 10 + i) * TILE;
    const sy = py + tileHash(x, y, 20 + i) * TILE;
    ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, 7); ctx.fill();
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  if (ch === '.' || ch === 'C' || ch === 'L' || ch === 'R') {
    ctx.strokeStyle = 'rgba(20,70,45,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + tileHash(x, y, 30 + i) * (TILE - 16);
      const gy = py + TILE - 6 - tileHash(x, y, 40 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + 2, gy - 6, gx + (h2 > 0.5 ? 5 : -4), gy - 10);
      ctx.stroke();
    }
  }
  if (ch === '~' || ch === 'W' || ch === '=') {
    ctx.strokeStyle = ch === 'W' ? 'rgba(160,220,255,0.35)' : 'rgba(230,250,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 15 + Math.sin(time / 700 + x + i) * 1.5;
      const wx = px + 6 + tileHash(x, y, 50 + i) * 14;
      ctx.beginPath();
      ctx.arc(wx, wy, 7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(wx + 20, wy + 3, 6, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  if (ch === '=') {
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = '#a07444';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 10 + i * 10, TILE - 4, 7);
    ctx.strokeStyle = 'rgba(60,38,18,0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) ctx.strokeRect(px + 2, py + 10 + i * 10, TILE - 4, 7);
    ctx.fillStyle = '#5e4020';
    ctx.beginPath(); ctx.arc(px + 7, py + 12, 3, 0, 7); ctx.arc(px + TILE - 7, py + 12, 3, 0, 7);
    ctx.arc(px + 7, py + TILE - 12, 3, 0, 7); ctx.arc(px + TILE - 7, py + TILE - 12, 3, 0, 7);
    ctx.fill();
  }
  if (ch === 'C') {
    const cols = ['#ff8fab', '#ffb26b', '#ff6b8a'];
    for (let i = 0; i < 3; i++) {
      const bx = px + 12 + i * 15 + (h1 - 0.5) * 6;
      const by = py + TILE - 8;
      ctx.strokeStyle = cols[i % 3];
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 3, by - 14, bx - 7, by - 22 - h2 * 6);
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 16, bx + 6, by - 26 - h1 * 6);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, by - 18);
      ctx.stroke();
      ctx.fillStyle = '#fff0f3';
      ctx.beginPath(); ctx.arc(bx + 6, by - 26 - h1 * 6, 2.6, 0, 7); ctx.fill();
    }
    ctx.lineCap = 'butt';
  }
  if (ch === 'R') {
    const rock = (rx, ry, s, tone) => {
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(rx - s, ry + s * 0.7);
      ctx.lineTo(rx - s * 0.4, ry - s * 0.8);
      ctx.lineTo(rx + s * 0.5, ry - s);
      ctx.lineTo(rx + s, ry + s * 0.4);
      ctx.lineTo(rx + s * 0.4, ry + s * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(rx - s * 0.4, ry - s * 0.8);
      ctx.lineTo(rx + s * 0.5, ry - s);
      ctx.lineTo(rx + s * 0.2, ry - s * 0.1);
      ctx.lineTo(rx - s * 0.2, ry);
      ctx.closePath();
      ctx.fill();
    };
    rock(cx - 6, cy + 4, 17, '#6b7c8c');
    rock(cx + 13, cy + 12, 11, '#5b6c7c');
    rock(cx + 8, cy - 12, 9, '#7a8a9a');
  }
  if (ch === 'X') {
    ctx.fillStyle = '#54626e';
    ctx.fillRect(px + 6, py + 26, 42, 20);
    ctx.fillStyle = '#647482';
    ctx.fillRect(px + 10, py + 12, 12, 34);
    ctx.fillRect(px + 34, py + 18, 10, 28);
    ctx.fillStyle = '#48545e';
    ctx.fillRect(px + 8, py + 8, 16, 6);
    ctx.strokeStyle = 'rgba(20,30,36,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 14); ctx.lineTo(px + 18, py + 28); ctx.lineTo(px + 13, py + 40);
    ctx.moveTo(px + 38, py + 20); ctx.lineTo(px + 35, py + 34);
    ctx.stroke();
    ctx.fillStyle = 'rgba(90,160,110,0.8)';
    ctx.beginPath(); ctx.arc(px + 16, py + 10, 4, 0, 7); ctx.arc(px + 40, py + 44, 5, 0, 7); ctx.fill();
  }
  if (ch === 'L') {
    const glow = ctx.createRadialGradient(cx, cy - 8, 2, cx, cy - 8, 34);
    glow.addColorStop(0, 'rgba(255,214,110,0.55)');
    glow.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(230,220,190,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, 17, 6, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#3d2c18';
    ctx.fillRect(cx - 2, cy - 16, 4, 32);
    ctx.fillRect(cx - 9, cy - 20, 18, 4);
    const flicker = 0.85 + Math.sin(time / 160 + x * 3 + y) * 0.15;
    ctx.fillStyle = `rgba(255,${Math.floor(190 * flicker)},80,0.95)`;
    rr(ctx, cx - 7, cy - 16, 14, 17, 3); ctx.fill();
    ctx.strokeStyle = '#2c1f10';
    ctx.lineWidth = 2;
    rr(ctx, cx - 7, cy - 16, 14, 17, 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy + 1); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- units -----------------------------------------------------------------
export function drawUnit(ctx, unit, cx, cy, scale = 1, opts = {}) {
  const c = CLASSES[unit.cls];
  const s = scale * (unit.cls === 'brute' ? 1.22 : unit.cls === 'herald' ? 1.14 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (opts.dim) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 17, 15, 5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.team === 'player' ? 'rgba(94,234,212,0.9)' : 'rgba(255,107,107,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 17, 15, 5.5, 0, 0, 7); ctx.stroke();
  if (opts.selected) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 17, 18, 7, 0, 0, 7); ctx.stroke();
  }
  const bob = opts.bob || 0;
  ctx.translate(0, bob);
  const body = opts.flash ? '#ffffff' : c.color;
  // cloak / body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-11, 16);
  ctx.quadraticCurveTo(-12, -4, -6, -10);
  ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(12, -4, 11, 16);
  ctx.quadraticCurveTo(0, 20, -11, 16);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(12, -4, 11, 16);
  ctx.quadraticCurveTo(5, 18, 0, 17);
  ctx.closePath(); ctx.fill();
  // belt / trim
  ctx.fillStyle = c.trim;
  ctx.fillRect(-8, 5, 16, 3);
  // head
  const skin = unit.team === 'player' ? '#f2c79b' : '#8d84a8';
  ctx.fillStyle = opts.flash ? '#fff' : skin;
  ctx.beginPath(); ctx.arc(0, -16, 7.5, 0, 7); ctx.fill();

  ctx.lineCap = 'round';
  if (unit.team === 'player') {
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(-2.6, -16, 1.1, 0, 7); ctx.arc(2.6, -16, 1.1, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(-2.8, -16, 1.5, 0, 7); ctx.arc(2.8, -16, 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c1428';
    ctx.beginPath(); ctx.arc(0, -11.5, 2.4, 0, Math.PI); ctx.fill();
  }

  const gear = (fn) => { ctx.save(); fn(); ctx.restore(); };
  switch (unit.cls) {
    case 'captain':
      gear(() => {
        ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, -19, 7, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
        ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(19, -14); ctx.stroke();
        ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(6, -1); ctx.lineTo(12, 4); ctx.stroke();
        ctx.fillStyle = '#24507a';
        ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-7, -8); ctx.lineTo(-7, 6);
        ctx.quadraticCurveTo(-11, 11, -16, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(-11.5, -1, 2.4, 0, 7); ctx.fill();
      });
      break;
    case 'bulwark':
      gear(() => {
        ctx.fillStyle = '#93a7bd';
        ctx.beginPath(); ctx.arc(0, -18, 8, Math.PI, 0); ctx.fill();
        ctx.fillRect(-8, -18, 16, 3);
        ctx.fillStyle = '#5b6ee1';
        rr(ctx, -19, -9, 15, 24, 4); ctx.fill();
        ctx.strokeStyle = '#cfd8ff'; ctx.lineWidth = 2; rr(ctx, -19, -9, 15, 24, 4); ctx.stroke();
        ctx.fillStyle = '#cfd8ff'; ctx.beginPath(); ctx.arc(-11.5, 3, 3.4, 0, 7); ctx.fill();
        ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(17, -8); ctx.stroke();
        ctx.fillStyle = '#8d9bab'; rr(ctx, 12, -16, 12, 9, 2); ctx.fill();
      });
      break;
    case 'archer':
      gear(() => {
        ctx.strokeStyle = '#1f6e4a'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, -16, 8.6, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
        ctx.fillStyle = '#1f6e4a';
        ctx.beginPath(); ctx.moveTo(-9, -14); ctx.lineTo(-11, -4); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(13, -4, 13, -1.25, 1.25); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(13 + Math.cos(-1.25) * 13, -4 + Math.sin(-1.25) * 13);
        ctx.lineTo(13 + Math.cos(1.25) * 13, -4 + Math.sin(1.25) * 13);
        ctx.stroke();
        ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-13, -12); ctx.lineTo(-16, 2); ctx.stroke();
      });
      break;
    case 'keeper':
      gear(() => {
        ctx.fillStyle = '#e8e2d2';
        ctx.beginPath(); ctx.moveTo(-5, -12); ctx.lineTo(5, -12); ctx.lineTo(2, -2); ctx.lineTo(-2, -2);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#5e4020'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(12, -20); ctx.stroke();
        const glow = ctx.createRadialGradient(12, -24, 1, 12, -24, 15);
        glow.addColorStop(0, 'rgba(255,220,130,0.9)');
        glow.addColorStop(1, 'rgba(255,220,130,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(12, -24, 15, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffca55'; rr(ctx, 7, -29, 10, 11, 2); ctx.fill();
        ctx.strokeStyle = '#3d2c18'; ctx.lineWidth = 1.8; rr(ctx, 7, -29, 10, 11, 2); ctx.stroke();
      });
      break;
    case 'runner':
      gear(() => {
        ctx.fillStyle = '#ff8c42'; ctx.fillRect(-8, -22, 16, 4);
        ctx.beginPath(); ctx.moveTo(8, -20); ctx.lineTo(16, -14); ctx.lineTo(9, -13); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(18, -4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-9, 4); ctx.lineTo(-18, -3); ctx.stroke();
      });
      break;
    case 'mistcaller':
      gear(() => {
        ctx.fillStyle = '#4a3570';
        ctx.beginPath(); ctx.moveTo(-9, -20); ctx.lineTo(0, -36); ctx.lineTo(9, -20); ctx.closePath(); ctx.fill();
        ctx.fillRect(-11, -21, 22, 3.4);
        ctx.fillStyle = '#c9a7ff'; ctx.beginPath(); ctx.arc(0, -36, 2.6, 0, 7); ctx.fill();
        const glow = ctx.createRadialGradient(13, -8, 1, 13, -8, 12);
        glow.addColorStop(0, 'rgba(201,167,255,0.95)');
        glow.addColorStop(1, 'rgba(201,167,255,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(13, -8, 12, 0, 7); ctx.fill();
        ctx.fillStyle = '#e6d4ff'; ctx.beginPath(); ctx.arc(13, -8, 4, 0, 7); ctx.fill();
      });
      break;
    case 'husk':
      gear(() => {
        ctx.strokeStyle = '#cfc4e8'; ctx.lineWidth = 2.6;
        for (const side of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(side * 6, -21);
          ctx.quadraticCurveTo(side * 12, -26, side * 11, -31); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(side * 10, 4); ctx.lineTo(side * 17, 10); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(side * 10, 7); ctx.lineTo(side * 16, 14); ctx.stroke();
        }
      });
      break;
    case 'spitter':
      gear(() => {
        ctx.fillStyle = '#9fe0b8';
        ctx.beginPath(); ctx.ellipse(0, -6, 7, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#c8ffd8';
        ctx.beginPath(); ctx.arc(-2, -8, 2, 0, 7); ctx.arc(3, -5, 1.6, 0, 7); ctx.fill();
        ctx.strokeStyle = '#7ac79a'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-6, -22); ctx.quadraticCurveTo(-12, -30, -16, -28); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(6, -22); ctx.quadraticCurveTo(12, -30, 16, -28); ctx.stroke();
      });
      break;
    case 'brute':
      gear(() => {
        ctx.fillStyle = '#7d8a99';
        ctx.beginPath(); ctx.arc(-11, -9, 6.5, 0, 7); ctx.arc(11, -9, 6.5, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6e4a2a'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(20, -16); ctx.stroke();
        ctx.fillStyle = '#8a6238'; rr(ctx, 15, -24, 11, 12, 3); ctx.fill();
        ctx.fillStyle = '#e8e2d2';
        ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(-2, -7); ctx.lineTo(0, -11); ctx.fill();
        ctx.beginPath(); ctx.moveTo(1, -11); ctx.lineTo(3, -7); ctx.lineTo(5, -11); ctx.fill();
      });
      break;
    case 'shade':
      gear(() => {
        ctx.fillStyle = '#8fd8ff';
        ctx.beginPath(); ctx.moveTo(-7, -20); ctx.lineTo(-16, -27); ctx.lineTo(-9, -14); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(7, -20); ctx.lineTo(16, -27); ctx.lineTo(9, -14); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#d6f2ff'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(9, 3); ctx.lineTo(17, -5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-9, 3); ctx.lineTo(-16, -4); ctx.stroke();
      });
      break;
    case 'herald':
      gear(() => {
        ctx.fillStyle = 'rgba(60,18,44,0.85)';
        ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(-19, 18); ctx.lineTo(-6, 18); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(19, 18); ctx.lineTo(6, 18); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e8e2d2';
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 5 - 2.4, -22);
          ctx.lineTo(i * 5, -32 - (2 - Math.abs(i)) * 3);
          ctx.lineTo(i * 5 + 2.4, -22);
          ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = '#3d2c18'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(13, 12); ctx.lineTo(13, -12); ctx.stroke();
        ctx.fillStyle = '#c9a227';
        ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(18, -12); ctx.lineTo(20, -2); ctx.lineTo(6, -2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#8a6d14'; ctx.beginPath(); ctx.arc(13, 0, 2.6, 0, 7); ctx.fill();
      });
      break;
    default:
      break;
  }
  ctx.lineCap = 'butt';
  ctx.restore();

  if (opts.hpBar !== false) {
    hpBar(ctx, cx - 16, cy + 21 * scale, 32, unit.hp, unit.maxHp, 5);
    text(ctx, `${unit.hp}`, cx + 19, cy + 26 * scale, { size: 10, bold: true, color: '#fff' });
  }
  if (opts.actedBadge) {
    ctx.fillStyle = 'rgba(20,40,60,0.9)';
    ctx.beginPath(); ctx.arc(cx + 16, cy - 20, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, '✓', cx + 16, cy - 16, { size: 11, bold: true, align: 'center', color: '#7dd3fc' });
  }
  if (unit.level > 1) {
    text(ctx, `Lv${unit.level}`, cx - 20, cy - 14, { size: 10, bold: true, color: GOLD });
  }
}

// ---- panels ------------------------------------------------------------------
function drawHeader(ctx, state, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, 58);
  grad.addColorStop(0, '#10283e');
  grad.addColorStop(1, '#0b1c2c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 58);
  ctx.fillStyle = 'rgba(255,217,122,0.5)';
  ctx.fillRect(0, 57, 1280, 1);
  // lantern mark
  const glow = ctx.createRadialGradient(34, 28, 2, 34, 28, 22);
  glow.addColorStop(0, 'rgba(255,214,110,0.9)');
  glow.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(34, 28, 22, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffca55';
  rr(ctx, 27, 18, 14, 19, 3); ctx.fill();
  ctx.strokeStyle = '#3d2c18'; ctx.lineWidth = 2; rr(ctx, 27, 18, 14, 19, 3); ctx.stroke();
  text(ctx, 'LANTERN REEF', 56, 30, { size: 21, bold: true, color: GOLD, font: 'Georgia, serif' });
  text(ctx, 'T A C T I C S', 57, 48, { size: 11, bold: true, color: DIM });
  const phaseLabel = state.over
    ? (state.over === 'victory' ? 'VICTORY' : 'DEFEAT')
    : state.phase === 'player' ? "WARDENS' PHASE" : 'GLOAM PHASE';
  panel(ctx, 470, 10, 340, 38, state.phase === 'player' && !state.over
    ? 'rgba(18,70,66,0.95)' : 'rgba(74,32,58,0.95)');
  text(ctx, `TURN ${state.turn}  ·  ${phaseLabel}`, 640, 35,
    { size: 17, bold: true, align: 'center', color: '#fff' });
  const foes = living(state, 'enemy').length;
  const wardens = living(state, 'player').length;
  text(ctx, `Wardens ${wardens}/6   ·   Gloam ${foes}/9`, 838, 35,
    { size: 14, bold: true, color: DIM });
}

function statGrid(ctx, unit, x, y) {
  const rows = [
    ['ATK', unit.atk], ['DEF', unit.def], ['SPD', unit.spd],
    ['MOV', unit.move], ['RNG', unit.minR === unit.maxR ? `${unit.minR}` : `${unit.minR}-${unit.maxR}`],
    ['HIT', `${unit.hit}%`],
  ];
  rows.forEach(([label, value], i) => {
    const cx = x + (i % 3) * 76;
    const cy = y + Math.floor(i / 3) * 34;
    panel(ctx, cx, cy, 68, 28, 'rgba(255,255,255,0.05)');
    text(ctx, label, cx + 8, cy + 18, { size: 10, bold: true, color: DIM });
    text(ctx, `${value}`, cx + 60, cy + 19, { size: 14, bold: true, align: 'right' });
  });
}

function drawUnitCard(ctx, state, ui, unit) {
  const c = CLASSES[unit.cls];
  panel(ctx, PX, CARD_Y, PW, CARD_H);
  // portrait medallion
  const grad = ctx.createRadialGradient(PX + 58, CARD_Y + 58, 6, PX + 58, CARD_Y + 58, 52);
  grad.addColorStop(0, unit.team === 'player' ? '#1d4e5e' : '#46224a');
  grad.addColorStop(1, '#0d1e2e');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(PX + 58, CARD_Y + 58, 50, 0, 7); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  drawUnit(ctx, unit, PX + 58, CARD_Y + 62, 1.25, { hpBar: false });
  text(ctx, unit.name, PX + 122, CARD_Y + 38, { size: 22, bold: true, font: 'Georgia, serif' });
  text(ctx, `${c.name} · Lv ${unit.level}${unit.team === 'player' ? ` · XP ${unit.xp}/100` : ''}`,
    PX + 122, CARD_Y + 60, { size: 13, color: DIM });
  text(ctx, c.weapon + (unit.heal ? ` · Mend ${unit.heal} HP ×${unit.healCharges}` : ''),
    PX + 122, CARD_Y + 80, { size: 13, color: GOLD });
  hpBar(ctx, PX + 122, CARD_Y + 92, 220, unit.hp, unit.maxHp, 10);
  text(ctx, `${unit.hp} / ${unit.maxHp} HP`, PX + 352, CARD_Y + 101, { size: 13, bold: true });
  const status = state.over ? (state.over === 'victory' ? 'The reef is safe — dawn breaks.' : 'The lanterns have gone dark.')
    : !unit.alive ? 'Fallen'
    : unit.team === 'enemy' ? 'Enemy — defeat it'
    : unit.acted ? 'Acted this turn ✓'
    : ui.mode === 'action' ? 'Choose an action below'
    : ui.mode === 'target' ? 'Pick a target on the reef'
    : 'Ready — blue tiles are movement, red is reach';
  text(ctx, status, PX + 122, CARD_Y + 122, { size: 12.5, color: unit.acted ? DIM : '#7dd3fc' });
  statGrid(ctx, unit, PX + 16, CARD_Y + 128);
  wrap(ctx, c.desc, PX + 252, CARD_Y + 142, PW - 268, 12, DIM, 16);
}

function drawForecast(ctx, state, ui) {
  const atk = byId(state, ui.forecast.attackerId);
  const def = byId(state, ui.forecast.defenderId);
  const f = ui.forecast.data;
  panel(ctx, PX, CARD_Y, PW, CARD_H, 'rgba(46,26,40,0.95)');
  text(ctx, '⚔  COMBAT FORECAST', PX + 18, CARD_Y + 30, { size: 15, bold: true, color: GOLD });
  const side = (unit, x, label) => {
    drawUnit(ctx, unit, x + 34, CARD_Y + 74, 0.95, { hpBar: false });
    text(ctx, label, x + 34, CARD_Y + 46, { size: 10, bold: true, align: 'center', color: DIM });
    text(ctx, unit.name, x + 34, CARD_Y + 118, { size: 14, bold: true, align: 'center' });
    text(ctx, CLASSES[unit.cls].name, x + 34, CARD_Y + 134, { size: 10.5, align: 'center', color: DIM });
    hpBar(ctx, x, CARD_Y + 142, 68, unit.hp, unit.maxHp, 7);
    text(ctx, `${unit.hp}/${unit.maxHp}`, x + 34, CARD_Y + 164, { size: 11, bold: true, align: 'center' });
  };
  side(atk, PX + 24, 'ATTACKER');
  side(def, PX + PW - 92, 'DEFENDER');
  text(ctx, 'VS', PX + PW / 2, CARD_Y + 84, { size: 20, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
  const rows = [
    ['Damage', `${f.dmg}${f.lethal ? '  — lethal!' : ''}`],
    ['Hit', `${f.hit}%`],
    ['Crit', `${f.crit}%  (${f.critDmg} dmg)`],
  ];
  rows.forEach(([label, value], i) => {
    const y = CARD_Y + 104 + i * 20;
    text(ctx, label, PX + 150, y, { size: 13, color: DIM });
    text(ctx, value, PX + PW - 150, y, { size: 13, bold: true, align: 'right', color: f.lethal && i === 0 ? '#ff8c8c' : INK });
  });
  const ground = terrainAt(state, def.x, def.y);
  text(ctx, `${def.name} stands on ${ground.name.toLowerCase()} (+${ground.def} def).`,
    PX + PW / 2, CARD_Y + 172, { size: 12, align: 'center', color: DIM });
  if (f.counter) {
    panel(ctx, PX + 110, CARD_Y + 178, PW - 220, 24, 'rgba(255,107,107,0.14)');
    text(ctx, `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit`,
      PX + PW / 2, CARD_Y + 194, { size: 12.5, bold: true, align: 'center', color: '#ffb3b3' });
  } else {
    text(ctx, 'No counterattack — out of their reach.', PX + PW / 2, CARD_Y + 194,
      { size: 12.5, align: 'center', color: '#8fe3b0' });
  }
}

function drawSidePanel(ctx, state, ui) {
  // objective
  panel(ctx, PX, BY, PW, 66);
  text(ctx, 'OBJECTIVE', PX + 16, BY + 24, { size: 11, bold: true, color: GOLD });
  const foes = living(state, 'enemy').length;
  text(ctx, foes ? `Defeat all Gloam husks — ${foes} remain` : 'The reef is safe.',
    PX + 16, BY + 47, { size: 16, bold: true });
  text(ctx, 'Lose if every warden falls.', PX + PW - 16, BY + 24,
    { size: 11.5, align: 'right', color: DIM });
  const ready = living(state, 'player').filter((u) => !u.acted).length;
  text(ctx, state.phase === 'player' && !state.over ? `${ready} wardens ready` : '',
    PX + PW - 16, BY + 47, { size: 12.5, align: 'right', color: '#7dd3fc' });

  if (ui.forecast) drawForecast(ctx, state, ui);
  else {
    const focus = byId(state, ui.selectedId) || unitAt(state, ui.cursor.x, ui.cursor.y);
    if (focus) drawUnitCard(ctx, state, ui, focus);
    else {
      panel(ctx, PX, CARD_Y, PW, CARD_H);
      text(ctx, 'Select a warden', PX + 18, CARD_Y + 40, { size: 20, bold: true, font: 'Georgia, serif' });
      wrap(ctx, 'Click a warden (or move the cursor with arrow keys / WASD and press Enter). ' +
        'Blue tiles show movement, red tiles show every tile they can strike this turn. ' +
        'Coral and lanterns give cover; the deep channel can only be crossed by pier.',
        PX + 18, CARD_Y + 68, PW - 36, 13.5, DIM, 20);
      text(ctx, 'Tab — next warden      E — end turn      H — help', PX + 18, CARD_Y + 196,
        { size: 13, bold: true, color: GOLD });
    }
  }

  // terrain at cursor
  const t = terrainAt(state, ui.cursor.x, ui.cursor.y);
  panel(ctx, PX, 406, PW, 78);
  text(ctx, `TERRAIN · ${t.name.toUpperCase()}`, PX + 16, 430, { size: 11, bold: true, color: GOLD });
  text(ctx, t.passable ? `Move cost ${t.cost} · +${t.def} def · ${t.avoid >= 0 ? '-' : '+'}${Math.abs(t.avoid)} enemy hit` : 'Impassable',
    PX + PW - 16, 430, { size: 11.5, align: 'right', color: DIM });
  wrap(ctx, t.desc, PX + 16, 452, PW - 32, 12.5, DIM, 17);

  // battle log
  panel(ctx, PX, 492, PW, 120);
  text(ctx, 'BATTLE LOG', PX + 16, 514, { size: 11, bold: true, color: GOLD });
  const lines = state.log.slice(-5);
  lines.forEach((line, i) => {
    const isLast = i === lines.length - 1;
    text(ctx, `· ${line}`, PX + 16, 536 + i * 17, {
      size: 12, color: isLast ? INK : DIM, bold: isLast,
    });
  });
}

function drawTurnOrder(ctx, state, ui) {
  panel(ctx, BX, 620, 1240, 92, 'rgba(11,26,40,0.92)');
  text(ctx, 'TURN ORDER', BX + 14, 640, { size: 11, bold: true, color: GOLD });
  text(ctx, 'Wardens act in any order, then the Gloam answers. Dimmed = already acted.',
    BX + 108, 640, { size: 11.5, color: DIM });
  const order = [...state.units].sort((a, b) =>
    (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1));
  order.forEach((unit, i) => {
    const x = BX + 14 + i * 62;
    const y = 648;
    const c = CLASSES[unit.cls];
    const isSel = unit.id === ui.selectedId;
    panel(ctx, x, y, 56, 56, isSel ? 'rgba(120,90,20,0.55)'
      : unit.team === 'player' ? 'rgba(24,70,80,0.6)' : 'rgba(74,36,64,0.6)');
    if (isSel) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      rr(ctx, x, y, 56, 56, 10); ctx.stroke();
    }
    ctx.save();
    if (!unit.alive || unit.acted) ctx.globalAlpha = 0.4;
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x + 28, y + 19, 13, 0, 7); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, unit.name[0], x + 28, y + 24, { size: 14, bold: true, align: 'center', color: '#fff' });
    ctx.restore();
    text(ctx, unit.name.replace(/^The /, '').split(' ')[0].slice(0, 7), x + 28, y + 44,
      { size: 9.5, align: 'center', color: unit.alive ? INK : '#ff8c8c' });
    if (unit.alive) hpBar(ctx, x + 6, y + 48, 44, unit.hp, unit.maxHp, 4);
    else text(ctx, '✕', x + 28, y + 53, { size: 11, bold: true, align: 'center', color: '#ff8c8c' });
    if (unit.acted && unit.alive) {
      text(ctx, '✓', x + 48, y + 14, { size: 12, bold: true, color: '#7dd3fc' });
    }
  });
}

function drawBoard(ctx, state, ui) {
  // frame + sea glow behind
  rr(ctx, BX - 6, BY - 6, COLS * TILE + 12, ROWS * TILE + 12, 12);
  ctx.fillStyle = '#0a2c42';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, ui.time);

  const fillTiles = (set, style) => {
    if (!set) return;
    ctx.fillStyle = style;
    for (const k of set) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2);
    }
  };
  fillTiles(ui.threatTiles, 'rgba(255,64,64,0.32)');
  if (ui.moveTiles) {
    ctx.fillStyle = 'rgba(70,150,255,0.34)';
    for (const dest of ui.moveTiles.values()) {
      ctx.fillRect(BX + dest.x * TILE + 1, BY + dest.y * TILE + 1, TILE - 2, TILE - 2);
    }
    ctx.strokeStyle = 'rgba(160,210,255,0.5)';
    ctx.lineWidth = 1;
    for (const dest of ui.moveTiles.values()) {
      ctx.strokeRect(BX + dest.x * TILE + 1.5, BY + dest.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
  if (ui.targetTiles) {
    const pulse = 0.55 + Math.sin(ui.time / 180) * 0.3;
    for (const [k, kind] of ui.targetTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.strokeStyle = kind === 'heal' ? `rgba(110,255,160,${pulse})` : `rgba(255,90,90,${pulse})`;
      ctx.lineWidth = 3;
      rr(ctx, BX + x * TILE + 3, BY + y * TILE + 3, TILE - 6, TILE - 6, 8);
      ctx.stroke();
    }
  }
  // path preview
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const p of ui.pathPreview.slice(1)) {
      ctx.beginPath(); ctx.arc(tileCx(p.x), tileCy(p.y), 4.5, 0, 7); ctx.fill();
    }
    const last = ui.pathPreview[ui.pathPreview.length - 1];
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(tileCx(last.x), tileCy(last.y), 11, 0, 7); ctx.stroke();
  }
  // forecast aim line
  if (ui.forecast) {
    const a = byId(state, ui.forecast.attackerId);
    const d = byId(state, ui.forecast.defenderId);
    if (a && d) {
      ctx.strokeStyle = 'rgba(255,120,120,0.9)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(tileCx(a.x), tileCy(a.y) - 14);
      ctx.lineTo(tileCx(d.x), tileCy(d.y) - 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(tileCx(d.x), tileCy(d.y), 24, 0, 7); ctx.stroke();
    }
  }
  // cursor
  const cur = ui.cursor;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  const cx0 = BX + cur.x * TILE;
  const cy0 = BY + cur.y * TILE;
  const L = 13;
  for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx0 + sx * TILE + dx * 2, cy0 + sy * TILE + dy * (2 + L));
    ctx.lineTo(cx0 + sx * TILE + dx * 2, cy0 + sy * TILE + dy * 2);
    ctx.lineTo(cx0 + sx * TILE + dx * (2 + L), cy0 + sy * TILE + dy * 2);
    ctx.stroke();
  }
  // units, back row first
  const sorted = [...living(state)].sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const pos = ui.pos.get(unit.id) || { x: unit.x, y: unit.y };
    const px = BX + pos.x * TILE + TILE / 2;
    const py = BY + pos.y * TILE + TILE / 2;
    drawUnit(ctx, unit, px, py, 1, {
      selected: unit.id === ui.selectedId,
      dim: unit.team === 'player' && unit.acted && state.phase === 'player',
      actedBadge: unit.team === 'player' && unit.acted && state.phase === 'player',
      flash: ui.flashes.has(unit.id),
      bob: Math.sin(ui.time / 480 + unit.id * 1.7) * 1.4,
    });
  }
  // projectiles
  for (const p of ui.projectiles) {
    const x = p.x1 + (p.x2 - p.x1) * p.t;
    const y = p.y1 + (p.y2 - p.y1) * p.t - Math.sin(p.t * Math.PI) * 46;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
  }
  // floating combat text
  for (const f of ui.floats) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t * f.t);
    ctx.font = `800 ${f.size || 22}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(6,16,26,0.85)';
    const fy = f.y - f.t * 44;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, fy);
    ctx.restore();
  }
}

function drawBanner(ctx, ui) {
  if (!ui.banner || ui.banner.alpha <= 0) return;
  const { text: label, sub, color } = ui.banner;
  ctx.save();
  ctx.globalAlpha = ui.banner.alpha;
  const w = 520;
  const x = BX + (COLS * TILE - w) / 2;
  const y = BY + 26;
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, 'rgba(10,24,38,0)');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.82, color);
  grad.addColorStop(1, 'rgba(10,24,38,0)');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, sub ? 74 : 56, 12);
  ctx.fill();
  text(ctx, label, x + w / 2, y + 38, { size: 27, bold: true, align: 'center', color: '#fff', font: 'Georgia, serif' });
  if (sub) text(ctx, sub, x + w / 2, y + 62, { size: 13.5, align: 'center', color: 'rgba(255,255,255,0.9)' });
  ctx.restore();
}

function drawButtons(ctx, ui) {
  for (const b of ui.buttons) {
    const enabled = b.enabled !== false;
    ctx.save();
    if (!enabled) ctx.globalAlpha = 0.42;
    const fills = {
      primary: ['#1d7a5f', '#155e49'],
      danger: ['#8c2f45', '#6e2436'],
      gold: ['#b8860b', '#8f6808'],
      normal: ['#1b3a54', '#142c40'],
      ghost: ['rgba(27,58,84,0.55)', 'rgba(20,44,64,0.55)'],
    };
    const [top, bottom] = fills[b.kind || 'normal'];
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, b.active ? '#c79a1e' : top);
    grad.addColorStop(1, b.active ? '#9a760f' : bottom);
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = b.active ? GOLD : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = b.active ? 2 : 1;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + (b.sub ? 0 : 5),
      { size: b.size || 14.5, bold: true, align: 'center', color: '#fff' });
    if (b.sub) {
      text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + 17,
        { size: 10.5, align: 'center', color: 'rgba(255,255,255,0.75)' });
    }
    ctx.restore();
  }
}

function drawOverlay(ctx, state, ui) {
  if (!ui.overlay) return;
  ctx.fillStyle = 'rgba(4,12,20,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  if (ui.overlay === 'title') {
    panel(ctx, 250, 84, 780, 552, 'rgba(10,26,40,0.96)');
    const glow = ctx.createRadialGradient(640, 150, 4, 640, 150, 130);
    glow.addColorStop(0, 'rgba(255,214,110,0.5)');
    glow.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(480, 84, 320, 200);
    ctx.fillStyle = '#ffca55';
    rr(ctx, 628, 116, 24, 32, 4); ctx.fill();
    ctx.strokeStyle = '#3d2c18'; ctx.lineWidth = 2.5; rr(ctx, 628, 116, 24, 32, 4); ctx.stroke();
    text(ctx, 'LANTERN REEF', 640, 206, { size: 54, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
    text(ctx, 'T A C T I C S', 640, 238, { size: 20, bold: true, align: 'center', color: INK });
    wrap(ctx, 'A storm drowned the east lanterns, and the Gloam came crawling up the channel. ' +
      'Lead six reef wardens across the coral and piers, use cover and counters wisely, ' +
      'and defeat all nine husks — including the Herald of the Gloam — before your wardens fall.',
      360, 272, 560, 14.5, DIM, 21);
    // warden lineup
    const heroes = living(state, 'player');
    heroes.forEach((unit, i) => {
      const x = 400 + i * 96;
      drawUnit(ctx, unit, x, 392, 1.05, { hpBar: false, bob: Math.sin(ui.time / 480 + i) * 1.5 });
      text(ctx, unit.name, x, 438, { size: 11.5, bold: true, align: 'center' });
      text(ctx, CLASSES[unit.cls].name.replace('Warden ', '').replace('Lantern ', ''),
        x, 453, { size: 10, align: 'center', color: DIM });
    });
    text(ctx, 'DIFFICULTY', 640, 492, { size: 11, bold: true, align: 'center', color: GOLD });
    text(ctx, 'Mouse or keyboard · Arrows/WASD cursor · Enter confirm · E end turn · H help · M mute',
      640, 612, { size: 12, align: 'center', color: DIM });
  } else if (ui.overlay === 'help') {
    panel(ctx, 190, 64, 900, 592, 'rgba(10,26,40,0.97)');
    text(ctx, 'HOW TO PLAY', 640, 112, { size: 30, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
    const col = (x, title, lines) => {
      text(ctx, title, x, 152, { size: 14, bold: true, color: GOLD });
      lines.forEach((line, i) => text(ctx, line, x, 178 + i * 23, { size: 13, color: INK }));
    };
    col(240, 'YOUR TURN', [
      'Select a warden: blue = movement,',
      'red = every tile they can strike.',
      'Click a blue tile to move (path shown),',
      'then Attack, Mend, Wait — or Undo',
      'the move and choose again.',
      'Attacking shows a forecast first:',
      'damage, hit %, crit, and the counter.',
      'Each warden acts once per turn.',
      'End Turn (E) hands over to the Gloam.',
    ]);
    col(545, 'THE REEF', [
      'Coral grove: +2 def, -15 enemy hit.',
      'Storm lantern: +2 def, mends 4 HP.',
      'Tide rock: +1 def, -10 enemy hit.',
      'Shallows: slow, and easier to hit.',
      'Deep channel: cross only by pier.',
      'Drowned ruins block ranged shots.',
      'Archers strike at range 2-3 and',
      'cannot counter up close. Keep the',
      'Lantern Keeper behind the line.',
    ]);
    col(845, 'KEYS', [
      'Arrows / WASD — move cursor',
      'Enter / Space — confirm',
      'Esc — cancel / undo move',
      'Tab — next ready warden',
      '1 Attack · 2 Mend · 3 Wait',
      'E — end turn',
      'H — this help · P — pause',
      'M — mute sound',
      'R — restart after the battle',
    ]);
    wrap(ctx, 'Wardens gain XP for fighting and mending; level-ups raise HP and attack or defence. ' +
      'Win by defeating all nine Gloam husks. Lose if every warden falls. Your rating rewards a swift, bloodless dawn.',
      240, 438, 800, 13.5, DIM, 20);
  } else if (ui.overlay === 'pause') {
    panel(ctx, 440, 190, 400, 340, 'rgba(10,26,40,0.97)');
    text(ctx, 'PAUSED', 640, 262, { size: 34, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
    text(ctx, 'The tide waits for no one. Well — briefly.', 640, 292,
      { size: 13, align: 'center', color: DIM });
  } else if (ui.overlay === 'victory' || ui.overlay === 'defeat') {
    const win = ui.overlay === 'victory';
    panel(ctx, 340, 130, 600, 460, win ? 'rgba(12,38,34,0.96)' : 'rgba(42,18,30,0.96)');
    text(ctx, win ? 'DAWN OVER SALTMERE' : 'THE LANTERNS GO DARK', 640, 202,
      { size: 36, bold: true, align: 'center', color: win ? GOLD : '#ff9ec4', font: 'Georgia, serif' });
    text(ctx, win
      ? 'The last husk dissolves. The wardens relight the reef, one lantern at a time.'
      : 'The Gloam takes the channel. Somewhere, a bell rings under the water.',
      640, 234, { size: 13.5, align: 'center', color: DIM });
    if (win) {
      ctx.fillStyle = 'rgba(255,217,122,0.14)';
      ctx.beginPath(); ctx.arc(640, 316, 52, 0, 7); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
      text(ctx, ui.rating, 640, 340, { size: 58, bold: true, align: 'center', color: GOLD, font: 'Georgia, serif' });
      text(ctx, 'WARDEN RATING', 640, 392, { size: 11, bold: true, align: 'center', color: DIM });
    }
    const survivors = living(state, 'player').length;
    const stats = [
      ['Turns', state.turn],
      ['Husks defeated', `${state.stats.kills} / 9`],
      ['Wardens standing', `${survivors} / 6`],
      ['Damage dealt', state.stats.damageDealt],
      ['Mends cast', state.stats.heals],
      ['Difficulty', state.difficulty[0].toUpperCase() + state.difficulty.slice(1)],
    ];
    stats.forEach(([label, value], i) => {
      const x = 430 + (i % 3) * 150;
      const y = (win ? 436 : 300) + Math.floor(i / 3) * 52;
      text(ctx, `${value}`, x + 60, y, { size: 21, bold: true, align: 'center' });
      text(ctx, label, x + 60, y + 20, { size: 10.5, align: 'center', color: DIM });
    });
  }
}

export function draw(ctx, state, ui) {
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, '#0d2438');
  bg.addColorStop(0.6, '#0a1c2c');
  bg.addColorStop(1, '#071524');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);
  // distant waves
  ctx.strokeStyle = 'rgba(120,200,235,0.10)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = 90 + i * 96 + Math.sin(ui.time / 900 + i) * 4;
    ctx.beginPath();
    for (let x = 0; x <= 1280; x += 32) {
      const yy = y + Math.sin(x / 90 + i * 2) * 5;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  drawHeader(ctx, state, ui);
  drawBoard(ctx, state, ui);
  drawSidePanel(ctx, state, ui);
  drawTurnOrder(ctx, state, ui);
  drawBanner(ctx, ui);
  drawOverlay(ctx, state, ui);
  drawButtons(ctx, ui);
}

export { tileCx, tileCy };
export { TERRAIN };
