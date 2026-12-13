// Lantern Reef Tactics — game shell: input, turn flow, animation, shot scenes.
// All rules live in logic.js; all drawing lives in render.js.
import { CLASSES, COLS, DIFFICULTIES, ROWS } from './data.js';
import {
  applyMove, attackTiles, byId, canAttackFrom, checkEnd, chooseAiAction,
  createGame, forecast, healAction, key, living, log, movementRange,
  rating, resolveCombat, startPhase, targetsFrom, threatTiles, unitAt,
} from './logic.js';
import { BX, BY, CARD_H, CARD_Y, PX, PW, TILE, draw, tileCx, tileCy } from './render.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { makeRng } from './rng.js';

const canvas = document.getElementById('reef');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const baseSeed = Number(params.get('seed')) || (shot ? 7 : (Date.now() % 100000) + 1);

let difficulty = 'standard';
let gamesPlayed = 0;
let state = createGame({ seed: baseSeed, difficulty });
let rng = makeRng(baseSeed);
let generation = 0;

const ui = {
  time: 0, cursor: { x: 3, y: 4 }, selectedId: null, mode: 'idle',
  moveTiles: null, threatTiles: null, targetTiles: null, targetKind: 'attack',
  pathPreview: null, forecast: null, banner: null, overlay: shot ? null : 'title',
  buttons: [], floats: [], projectiles: [], flashes: new Map(), pos: new Map(),
  rating: '—', difficulty,
};
let busy = false;
let movedFrom = null;
let helpReturn = null;
let bannerUntil = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const selected = () => byId(state, ui.selectedId);

function syncPos() {
  ui.pos.clear();
  for (const u of state.units) ui.pos.set(u.id, { x: u.x, y: u.y });
}
syncPos();

function showBanner(label, sub, color = 'rgba(18,90,84,0.92)', ms = 1500) {
  ui.banner = { text: label, sub, color, alpha: 1 };
  bannerUntil = performance.now() + ms;
}

function clearSelection() {
  ui.selectedId = null;
  ui.mode = 'idle';
  ui.moveTiles = null;
  ui.threatTiles = null;
  ui.targetTiles = null;
  ui.pathPreview = null;
  ui.forecast = null;
  movedFrom = null;
}

function selectUnit(unit, { moved = false } = {}) {
  ui.selectedId = unit.id;
  ui.cursor = { x: unit.x, y: unit.y };
  ui.forecast = null;
  ui.targetTiles = null;
  if (moved) {
    ui.mode = 'action';
    ui.moveTiles = null;
    ui.threatTiles = attackTiles(state, unit, unit);
    ui.pathPreview = null;
  } else {
    ui.mode = 'selected';
    ui.moveTiles = movementRange(state, unit);
    ui.threatTiles = threatTiles(state, unit);
    updatePathPreview();
  }
}

function updatePathPreview() {
  ui.pathPreview = null;
  if (ui.mode !== 'selected' || !ui.moveTiles) return;
  const dest = ui.moveTiles.get(key(ui.cursor.x, ui.cursor.y));
  if (dest && dest.path.length > 1) ui.pathPreview = dest.path;
}

function addFloat(unit, label, color, size = 22) {
  ui.floats.push({
    x: tileCx(unit.x), y: tileCy(unit.y) - 26, text: label, color, size, t: 0,
  });
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  const gen = generation;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const start = performance.now();
    const dur = 95;
    sfx.step();
    await new Promise((resolve) => {
      const step = (now) => {
        if (gen !== generation) return resolve();
        const t = Math.min(1, (now - start) / dur);
        ui.pos.set(unit.id, {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
        });
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  ui.pos.set(unit.id, { x: unit.x, y: unit.y });
}

async function playEvents(events, attacker) {
  for (const ev of events) {
    if (ev.type === 'levelup') {
      const u = byId(state, ev.unitId);
      if (u) addFloat(u, `LEVEL ${ev.level}!`, '#ffd97a', 20);
      sfx.levelup();
      await sleep(420);
      continue;
    }
    if (ev.type === 'death') {
      const u = byId(state, ev.unitId);
      if (u) addFloat(u, '✕', '#ff8c8c', 26);
      sfx.death();
      await sleep(380);
      continue;
    }
    const target = byId(state, ev.targetId);
    const source = byId(state, ev.attackerId) || attacker;
    if (!target) continue;
    const ranged = source && Math.abs(source.x - target.x) + Math.abs(source.y - target.y) > 1;
    if (ev.type === 'heal') {
      addFloat(target, `+${ev.dmg}`, '#6effa0');
      sfx.heal();
      await sleep(430);
      continue;
    }
    if (ranged && source) {
      sfx.shoot();
      const proj = {
        x1: tileCx(source.x), y1: tileCy(source.y) - 16,
        x2: tileCx(target.x), y2: tileCy(target.y) - 16,
        t: 0, color: source.team === 'player' ? '#ffe9a8' : '#c9a7ff',
      };
      ui.projectiles.push(proj);
      const start = performance.now();
      await new Promise((resolve) => {
        const step = (now) => {
          proj.t = Math.min(1, (now - start) / 300);
          if (proj.t < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });
      ui.projectiles = ui.projectiles.filter((p) => p !== proj);
    } else {
      sfx.swing();
      await sleep(150);
    }
    if (ev.type === 'miss') {
      addFloat(target, 'MISS', '#c8d6e2', 18);
      sfx.miss();
    } else {
      ui.flashes.set(target.id, performance.now());
      addFloat(target, ev.type === 'crit' ? `${ev.dmg} CRIT!` : `-${ev.dmg}`,
        ev.type === 'crit' ? '#ffd97a' : '#ff8c8c', ev.type === 'crit' ? 25 : 22);
      if (ev.type === 'crit') sfx.crit(); else sfx.hit();
    }
    await sleep(430);
  }
}

function finishIfOver() {
  checkEnd(state);
  if (!state.over) return false;
  ui.rating = rating(state);
  clearSelection();
  const gen = generation;
  setTimeout(() => {
    if (gen !== generation) return;
    ui.overlay = state.over;
    if (state.over === 'victory') sfx.victory(); else sfx.defeat();
  }, 650);
  return true;
}

function afterAction(unit) {
  unit.acted = true;
  clearSelection();
  if (finishIfOver()) return;
  const ready = living(state, 'player').filter((u) => !u.acted);
  if (ready.length === 0) {
    log(state, 'All wardens have acted. End the turn when ready (E).');
  } else {
    ui.cursor = { x: ready[0].x, y: ready[0].y };
  }
}

async function doAttack(attacker, defender) {
  busy = true;
  ui.forecast = null;
  ui.targetTiles = null;
  const events = resolveCombat(state, attacker, defender, rng);
  await playEvents(events, attacker);
  busy = false;
  if (attacker.team === 'player') afterAction(attacker);
  else finishIfOver();
}

async function doHeal(healer, target) {
  busy = true;
  ui.targetTiles = null;
  const events = healAction(state, healer, target);
  await playEvents(events, healer);
  busy = false;
  afterAction(healer);
}

async function moveSelectedTo(dest) {
  const unit = selected();
  if (!unit || !dest) return;
  busy = true;
  movedFrom = { x: unit.x, y: unit.y };
  applyMove(state, unit, dest);
  ui.cursor = { x: dest.x, y: dest.y };
  await animateMove(unit, dest.path);
  busy = false;
  selectUnit(unit, { moved: true });
  sfx.select();
}

function openForecast(attacker, defender) {
  ui.forecast = {
    attackerId: attacker.id, defenderId: defender.id,
    data: forecast(state, attacker, defender),
  };
  ui.mode = 'forecast';
  ui.targetTiles = null;
  ui.cursor = { x: defender.x, y: defender.y };
  sfx.select();
}

function enterTargetMode(kind) {
  const unit = selected();
  if (!unit) return;
  ui.mode = 'target';
  ui.targetKind = kind;
  ui.forecast = null;
  const targets = targetsFrom(state, unit, unit, kind);
  ui.targetTiles = new Map(targets.map((t) => [key(t.x, t.y), kind]));
  if (targets.length) ui.cursor = { x: targets[0].x, y: targets[0].y };
  sfx.select();
}

function undoMove() {
  const unit = selected();
  if (!unit || !movedFrom) return;
  unit.x = movedFrom.x;
  unit.y = movedFrom.y;
  ui.pos.set(unit.id, { x: unit.x, y: unit.y });
  movedFrom = null;
  selectUnit(unit);
  sfx.cancel();
}

async function endTurn() {
  if (busy || ui.overlay || state.phase !== 'player' || state.over) return;
  clearSelection();
  busy = true;
  const gen = generation;
  const lanternEvents = startPhase(state, 'enemy');
  showBanner('GLOAM PHASE', 'The husks move in the dark…', 'rgba(92,36,72,0.92)', 1100);
  sfx.enemyTurn();
  await sleep(950);
  if (lanternEvents.length) await playEvents(lanternEvents, null);
  for (const enemy of living(state, 'enemy')) {
    if (gen !== generation || state.over) break;
    if (!enemy.alive) continue;
    ui.selectedId = enemy.id;
    ui.cursor = { x: enemy.x, y: enemy.y };
    ui.moveTiles = movementRange(state, enemy);
    ui.threatTiles = threatTiles(state, enemy);
    await sleep(330);
    const action = chooseAiAction(state, enemy);
    ui.moveTiles = null;
    ui.threatTiles = null;
    if (action.to && (action.to.x !== enemy.x || action.to.y !== enemy.y)) {
      applyMove(state, enemy, action.to);
      ui.cursor = { x: enemy.x, y: enemy.y };
      await animateMove(enemy, action.path);
    }
    if (action.type === 'attack') {
      const target = byId(state, action.targetId);
      if (target && target.alive && canAttackFrom(state, enemy, enemy, target)) {
        ui.cursor = { x: target.x, y: target.y };
        const events = resolveCombat(state, enemy, target, rng);
        await playEvents(events, enemy);
      }
    } else if (action.type === 'heal') {
      const target = byId(state, action.targetId);
      if (target) await playEvents(healAction(state, enemy, target), enemy);
    }
    enemy.acted = true;
    if (finishIfOver()) { busy = false; return; }
    await sleep(180);
  }
  if (gen !== generation) return;
  clearSelection();
  state.turn += 1;
  const events = startPhase(state, 'player');
  showBanner(`TURN ${state.turn}`, "Wardens' phase — hold the lanterns.", 'rgba(18,90,84,0.92)', 1200);
  sfx.turn();
  const ready = living(state, 'player');
  if (ready.length) ui.cursor = { x: ready[0].x, y: ready[0].y };
  busy = false;
  if (events.length) { busy = true; await playEvents(events, null); busy = false; }
}

function restart(toTitle = false) {
  generation += 1;
  gamesPlayed += 1;
  const seed = baseSeed + gamesPlayed;
  state = createGame({ seed, difficulty });
  rng = makeRng(seed);
  log(state, `Seed ${seed} · ${DIFFICULTIES[difficulty].name}. The Gloam is coming.`);
  ui.difficulty = difficulty;
  ui.overlay = toTitle ? 'title' : null;
  ui.floats = [];
  ui.projectiles = [];
  ui.flashes.clear();
  clearSelection();
  syncPos();
  ui.cursor = { x: 3, y: 4 };
  busy = false;
  if (!toTitle) {
    showBanner('TURN 1', "Wardens' phase — defeat all nine husks.", 'rgba(18,90,84,0.92)', 1400);
    sfx.turn();
  }
}

// ---- buttons ---------------------------------------------------------------
function computeButtons() {
  const buttons = [];
  const add = (id, x, y, w, h, label, opts = {}) => buttons.push({ id, x, y, w, h, label, ...opts });

  if (ui.overlay === 'title') {
    ['story', 'standard', 'hard'].forEach((d, i) => {
      add(`diff:${d}`, 418 + i * 152, 500, 140, 38, DIFFICULTIES[d].name,
        { kind: 'normal', active: difficulty === d, size: 13.5 });
    });
    add('start', 415, 548, 250, 48, '⚔  BEGIN THE DEFENCE', { kind: 'primary', size: 15 });
    add('help', 680, 548, 190, 48, 'HOW TO PLAY', { kind: 'normal' });
    return buttons;
  }
  if (ui.overlay === 'help') {
    add('close-help', 540, 556, 200, 48, 'BACK TO THE REEF', { kind: 'primary' });
    return buttons;
  }
  if (ui.overlay === 'pause') {
    add('resume', 490, 312, 300, 42, 'RESUME', { kind: 'primary' });
    add('mute', 490, 362, 300, 42, isMuted() ? 'SOUND: OFF' : 'SOUND: ON', { kind: 'normal' });
    add('restart', 490, 412, 300, 42, 'RESTART BATTLE', { kind: 'normal' });
    add('to-title', 490, 462, 300, 42, 'QUIT TO TITLE', { kind: 'danger' });
    return buttons;
  }
  if (ui.overlay === 'victory' || ui.overlay === 'defeat') {
    const y = ui.overlay === 'victory' ? 524 : 452;
    add('restart', 430, y, 200, 48, '↻  PLAY AGAIN', { kind: 'primary' });
    add('to-title', 650, y, 200, 48, 'TITLE', { kind: 'normal' });
    return buttons;
  }

  add('help', 1024, 10, 74, 38, '? HELP', { kind: 'ghost', size: 12.5 });
  add('mute', 1106, 10, 74, 38, isMuted() ? '🔇 OFF' : '🔊 ON', { kind: 'ghost', size: 12.5 });
  add('pause', 1188, 10, 74, 38, '❚❚', { kind: 'ghost', size: 12.5 });

  const ready = living(state, 'player').filter((u) => !u.acted).length;
  add('end-turn', 1096, 634, 164, 64, 'END TURN ⏭', {
    kind: ready === 0 && state.phase === 'player' ? 'gold' : 'primary',
    sub: state.phase === 'player' ? `E key · ${ready} ready` : 'Gloam moving…',
    enabled: state.phase === 'player' && !busy && !state.over,
    size: 16,
  });

  const unit = selected();
  if (ui.forecast) {
    add('strike', PX + 16, CARD_Y + 208, 250, 36, '⚔  STRIKE', { kind: 'danger' });
    add('forecast-back', PX + 278, CARD_Y + 208, PW - 294, 36, 'BACK', { kind: 'normal' });
  } else if (unit && unit.team === 'player' && !unit.acted &&
             (ui.mode === 'selected' || ui.mode === 'action' || ui.mode === 'target')) {
    if (ui.mode === 'target') {
      add('cancel-target', PX + 16, CARD_Y + 196, PW - 32, 44,
        ui.targetKind === 'heal' ? 'Choose a warden to mend — or cancel' : 'Choose a husk to strike — or cancel',
        { kind: 'normal' });
    } else {
      const canAtk = targetsFrom(state, unit, unit, 'attack').length > 0;
      const canHeal = unit.heal > 0 && unit.healCharges > 0 &&
        targetsFrom(state, unit, unit, 'heal').length > 0;
      const bw = (PW - 32 - 24) / 4;
      const y = CARD_Y + 196;
      add('act-attack', PX + 16, y, bw, 44, '⚔ Attack', { kind: 'danger', enabled: canAtk, sub: '1', size: 13.5 });
      add('act-heal', PX + 16 + (bw + 8), y, bw, 44, '✚ Mend', { kind: 'primary', enabled: canHeal, sub: '2', size: 13.5 });
      add('act-wait', PX + 16 + (bw + 8) * 2, y, bw, 44, 'Wait', { kind: 'normal', sub: '3', size: 13.5 });
      if (ui.mode === 'action' && movedFrom) {
        add('act-undo', PX + 16 + (bw + 8) * 3, y, bw, 44, '↩ Undo', { kind: 'normal', sub: 'U', size: 13.5 });
      } else {
        add('act-back', PX + 16 + (bw + 8) * 3, y, bw, 44, 'Back', { kind: 'normal', sub: 'Esc', size: 13.5 });
      }
    }
  }
  return buttons;
}

function pressButton(id) {
  if (id.startsWith('diff:')) {
    difficulty = id.slice(5);
    ui.difficulty = difficulty;
    sfx.select();
    return;
  }
  switch (id) {
    case 'start': restart(false); break;
    case 'help': helpReturn = ui.overlay; ui.overlay = 'help'; sfx.select(); break;
    case 'close-help': ui.overlay = helpReturn; helpReturn = null; sfx.cancel(); break;
    case 'pause': if (!busy) { ui.overlay = 'pause'; sfx.select(); } break;
    case 'resume': ui.overlay = null; sfx.confirm(); break;
    case 'mute': setMuted(!isMuted()); if (!isMuted()) sfx.confirm(); break;
    case 'restart': restart(false); break;
    case 'to-title': restart(true); break;
    case 'end-turn': endTurn(); break;
    case 'strike': {
      const atk = byId(state, ui.forecast?.attackerId);
      const def = byId(state, ui.forecast?.defenderId);
      if (atk && def) doAttack(atk, def);
      break;
    }
    case 'forecast-back': {
      const atk = selected();
      ui.forecast = null;
      if (atk) enterTargetMode('attack');
      sfx.cancel();
      break;
    }
    case 'act-attack': {
      const u = selected();
      if (u && targetsFrom(state, u, u, 'attack').length) enterTargetMode('attack');
      break;
    }
    case 'act-heal': {
      const u = selected();
      if (u && u.healCharges > 0 && targetsFrom(state, u, u, 'heal').length) enterTargetMode('heal');
      break;
    }
    case 'act-wait': { const u = selected(); if (u) { sfx.confirm(); afterAction(u); } break; }
    case 'act-undo': undoMove(); break;
    case 'act-back': clearSelection(); sfx.cancel(); break;
    case 'cancel-target': {
      const u = selected();
      ui.targetTiles = null;
      if (u) selectUnit(u, { moved: Boolean(movedFrom) });
      sfx.cancel();
      break;
    }
    default: break;
  }
}

// ---- board interaction -------------------------------------------------------
async function tileConfirm(x, y) {
  if (busy || ui.overlay || state.phase !== 'player' || state.over) return;
  ui.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  const unit = selected();

  if (ui.mode === 'forecast') {
    if (clicked && clicked.id === ui.forecast.defenderId) pressButton('strike');
    else pressButton('forecast-back');
    return;
  }
  if (ui.mode === 'target' && unit) {
    if (clicked && ui.targetTiles?.has(key(x, y))) {
      if (ui.targetKind === 'heal') await doHeal(unit, clicked);
      else openForecast(unit, clicked);
    } else {
      pressButton('cancel-target');
    }
    return;
  }
  if (ui.mode === 'action' && unit) {
    if (clicked && clicked.team === 'enemy' && canAttackFrom(state, unit, unit, clicked)) {
      openForecast(unit, clicked);
    } else if (clicked && clicked.team === 'player' && unit.heal > 0 &&
               targetsFrom(state, unit, unit, 'heal').some((t) => t.id === clicked.id)) {
      await doHeal(unit, clicked);
    } else if (clicked && clicked.id === unit.id) {
      pressButton('act-wait');
    }
    return;
  }
  // idle / selected
  if (clicked && clicked.team === 'player' && !clicked.acted) {
    if (unit && clicked.id === unit.id && ui.mode === 'selected') {
      selectUnit(clicked, { moved: true }); // stay put, choose action
      movedFrom = null;
    } else {
      selectUnit(clicked);
      sfx.select();
    }
    return;
  }
  if (unit && ui.mode === 'selected') {
    if (clicked && clicked.team === 'enemy' && canAttackFrom(state, unit, unit, clicked)) {
      openForecast(unit, clicked);
      return;
    }
    if (clicked && clicked.team === 'player' && unit.heal > 0 &&
        targetsFrom(state, unit, unit, 'heal').some((t) => t.id === clicked.id)) {
      await doHeal(unit, clicked);
      return;
    }
    const dest = ui.moveTiles?.get(key(x, y));
    if (dest && !clicked) {
      await moveSelectedTo(dest);
      return;
    }
  }
  if (clicked) {
    // inspect any unit (enemy or acted warden) in the side card
    ui.selectedId = clicked.id;
    ui.mode = 'idle';
    ui.moveTiles = null;
    ui.threatTiles = clicked.team === 'enemy' ? threatTiles(state, clicked) : null;
    ui.pathPreview = null;
    sfx.select();
  } else if (ui.mode === 'selected') {
    clearSelection();
    sfx.cancel();
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener('click', (event) => {
  const p = canvasPos(event);
  for (let i = ui.buttons.length - 1; i >= 0; i--) {
    const b = ui.buttons[i];
    if (b.enabled !== false && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tx = Math.floor((p.x - BX) / TILE);
  const ty = Math.floor((p.y - BY) / TILE);
  if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) tileConfirm(tx, ty);
});

canvas.addEventListener('mousemove', (event) => {
  if (busy || ui.overlay || state.phase !== 'player') return;
  const p = canvasPos(event);
  const tx = Math.floor((p.x - BX) / TILE);
  const ty = Math.floor((p.y - BY) / TILE);
  if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS &&
      (tx !== ui.cursor.x || ty !== ui.cursor.y)) {
    ui.cursor = { x: tx, y: ty };
    updatePathPreview();
  }
});

function cycleWarden() {
  const ready = living(state, 'player').filter((u) => !u.acted);
  if (!ready.length) return;
  const idx = ready.findIndex((u) => u.id === ui.selectedId);
  const next = ready[(idx + 1) % ready.length];
  movedFrom = null;
  selectUnit(next);
  sfx.select();
}

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
    event.preventDefault();
  }
  if (ui.overlay === 'title') {
    if (k === 'enter' || k === ' ') restart(false);
    else if (k === 'h') pressButton('help');
    else if (k === '1') pressButton('diff:story');
    else if (k === '2') pressButton('diff:standard');
    else if (k === '3') pressButton('diff:hard');
    return;
  }
  if (ui.overlay === 'help') {
    if (['escape', 'h', 'enter', ' '].includes(k)) pressButton('close-help');
    return;
  }
  if (ui.overlay === 'pause') {
    if (k === 'p' || k === 'escape' || k === 'enter') pressButton('resume');
    else if (k === 'm') pressButton('mute');
    return;
  }
  if (ui.overlay === 'victory' || ui.overlay === 'defeat') {
    if (k === 'r' || k === 'enter' || k === ' ') restart(false);
    return;
  }
  if (k === 'm') { pressButton('mute'); return; }
  if (k === 'h') { pressButton('help'); return; }
  if (busy || state.phase !== 'player' || state.over) return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    ui.cursor = {
      x: Math.max(0, Math.min(COLS - 1, ui.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, ui.cursor.y + dy)),
    };
    updatePathPreview();
    sfx.cursor();
  } else if (k === 'enter' || k === ' ') {
    tileConfirm(ui.cursor.x, ui.cursor.y);
  } else if (k === 'tab') {
    cycleWarden();
  } else if (k === 'e') {
    endTurn();
  } else if (k === 'p') {
    pressButton('pause');
  } else if (k === 'escape') {
    if (ui.mode === 'forecast') pressButton('forecast-back');
    else if (ui.mode === 'target') pressButton('cancel-target');
    else if (ui.mode === 'action' && movedFrom) undoMove();
    else clearSelection();
  } else if (k === '1' && (ui.mode === 'selected' || ui.mode === 'action')) {
    pressButton('act-attack');
  } else if (k === '2' && (ui.mode === 'selected' || ui.mode === 'action')) {
    pressButton('act-heal');
  } else if (k === '3' && (ui.mode === 'selected' || ui.mode === 'action')) {
    pressButton('act-wait');
  } else if (k === 'u' && ui.mode === 'action') {
    undoMove();
  }
});

// ---- screenshot scenes ---------------------------------------------------------
function arrangeBattle() {
  state.turn = 3;
  const place = (cls, x, y, hp, acted = false) => {
    const u = state.units.find((unit) => unit.cls === cls && unit.alive &&
      !unit._placed);
    if (!u) return null;
    u._placed = true;
    u.x = x; u.y = y;
    if (hp) u.hp = hp;
    u.acted = acted;
    return u;
  };
  const captain = place('captain', 5, 4, 21);
  const bulwark = place('bulwark', 5, 5, 29);
  const archer = place('archer', 4, 3, 16);
  const keeper = place('keeper', 3, 5, 19);
  const runner = place('runner', 5, 7, 18, true);
  const mist = place('mistcaller', 4, 6, 15);
  place('husk', 8, 4, 14);
  place('husk', 10, 6, 22);
  place('husk', 9, 3, 9);
  place('spitter', 9, 2, 12);
  place('spitter', 11, 7, 18);
  place('shade', 8, 7, 13);
  place('shade', 10, 8, 18);
  place('brute', 9, 5, 27);
  place('herald', 11, 4, 34);
  state.log = [
    'Mara Vane hit Husk for 8.',
    'Brine Spitter hit Wren for 5.',
    'Old Sef mended Boro for 9 HP.',
    'Pip hit Eel Shade for 7 — critical!',
    'Turn 3: the Herald is crossing the pier.',
  ];
  state.stats = { kills: 0, losses: 0, heals: 1, damageDealt: 58 };
  for (const u of state.units) delete u._placed;
  syncPos();
  return { captain, bulwark, archer, keeper, runner, mist };
}

function setupShot(name) {
  setMuted(true);
  if (name === 'title' || name === 'help') {
    state = createGame({ seed: baseSeed, difficulty });
    syncPos();
    ui.overlay = name;
    return;
  }
  const cast = arrangeBattle();
  if (name === 'cover') {
    selectUnit(cast.archer);
    ui.cursor = { x: 5, y: 2 };
    updatePathPreview();
  } else if (name === 'move') {
    selectUnit(cast.captain);
    ui.cursor = { x: 5, y: 2 };
    updatePathPreview();
  } else if (name === 'forecast') {
    const spitter = state.units.find((u) => u.cls === 'spitter' && u.x === 9);
    spitter.hp = 7;
    cast.archer.hp = 14;
    cast.archer.x = 6; cast.archer.y = 2; // on the pier, range 3 to the spitter
    syncPos();
    selectUnit(cast.archer, { moved: true });
    movedFrom = { x: 4, y: 3 };
    openForecast(cast.archer, spitter);
    ui.threatTiles = attackTiles(state, cast.archer, cast.archer);
  } else if (name === 'victory') {
    state.turn = 5;
    for (const u of living(state, 'enemy')) { u.alive = false; u.hp = 0; }
    const spots = [[6, 2], [8, 4], [5, 3], [8, 7], [9, 5], [6, 7]];
    living(state, 'player').forEach((u, i) => {
      u.x = spots[i][0]; u.y = spots[i][1]; u.acted = false;
      u.hp = Math.min(u.maxHp, u.hp + 5);
    });
    state.stats = { kills: 9, losses: 0, heals: 2, damageDealt: 187 };
    state.log = [
      'Wren hit Spitter for 8 — critical!',
      'Old Sef mended Mara Vane for 12 HP.',
      'Mara Vane hit The Herald for 9.',
      'The Herald dissolved into the Gloam.',
      'Dawn breaks over Saltmere. The reef is safe.',
    ];
    state.over = 'victory';
    ui.rating = rating(state);
    ui.overlay = 'victory';
    ui.cursor = { x: 8, y: 4 };
    syncPos();
  }
}
if (shot) setupShot(shot);

// ---- frame loop ------------------------------------------------------------------
function frame(now) {
  ui.time = now;
  if (ui.banner && now > bannerUntil) {
    ui.banner.alpha -= 0.04;
    if (ui.banner.alpha <= 0) ui.banner = null;
  }
  for (const f of ui.floats) f.t += 0.016;
  ui.floats = ui.floats.filter((f) => f.t < 1);
  for (const [id, at] of ui.flashes) if (now - at > 200) ui.flashes.delete(id);
  ui.buttons = computeButtons();
  draw(ctx, state, ui);
  requestAnimationFrame(frame);

// Small handle for automated smoke tests and curious wardens in devtools.
window.__lanternReef = { get state() { return state; }, ui };
}
requestAnimationFrame(frame);
