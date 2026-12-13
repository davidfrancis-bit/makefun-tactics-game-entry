// Lantern Reef Tactics — pure battle logic: grid, movement, combat, AI.
// No DOM, no canvas: the renderer and the node tests both drive this module.
import { CLASSES, COLS, DIFFICULTIES, ENEMY_SPAWNS, MAP_ROWS, PLAYER_SPAWNS, ROWS, TERRAIN } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(spawn, difficulty) {
  const c = CLASSES[spawn.cls];
  const mod = c.team === 'enemy' ? DIFFICULTIES[difficulty] : { enemyAtk: 0, enemyHp: 0 };
  const hp = Math.max(1, c.hp + mod.enemyHp);
  return {
    id: nextId++, cls: spawn.cls, name: spawn.name, team: c.team,
    x: spawn.x, y: spawn.y, hp, maxHp: hp,
    atk: c.atk + mod.enemyAtk, def: c.def, spd: c.spd, move: c.move,
    minR: c.minR, maxR: c.maxR, hit: c.hit, crit: c.crit,
    heal: c.heal || 0, healCharges: c.healCharges || 0,
    level: 1, xp: 0, acted: false, alive: true,
  };
}

export function createGame({ seed = 1, difficulty = 'standard' } = {}) {
  nextId = 1;
  const units = [
    ...PLAYER_SPAWNS.map((s) => makeUnit(s, difficulty)),
    ...ENEMY_SPAWNS.map((s) => makeUnit(s, difficulty)),
  ];
  return {
    seed, difficulty, map: MAP_ROWS, units,
    turn: 1, phase: 'player', over: null,
    stats: { kills: 0, losses: 0, heals: 0, damageDealt: 0 },
    log: ['The storm took the east lanterns. Hold the reef, wardens.'],
  };
}

export const terrainAt = (state, x, y) => TERRAIN[state.map[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const living = (state, team) =>
  state.units.filter((u) => u.alive && (!team || u.team === team));

export function log(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

// Dijkstra over terrain costs. Enemies block passage entirely; allies may be
// passed through but not stopped on. Returns Map key -> {x, y, cost, path}.
export function movementRange(state, unit) {
  const out = new Map();
  const best = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!t.passable) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.team !== unit.team) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      if (cost < (best.get(key(x, y)) ?? Infinity)) {
        best.set(key(x, y), cost);
        prev.set(key(x, y), key(cur.x, cur.y));
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, cost] of best) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(state, x, y);
    if (occ && occ.id !== unit.id) continue; // may pass allies, not stop on them
    const path = [];
    let ck = k;
    while (ck) {
      const [px, py] = ck.split(',').map(Number);
      path.unshift({ x: px, y: py });
      ck = prev.get(ck);
    }
    out.set(k, { x, y, cost, path });
  }
  return out;
}

// Ranged shots (distance > 1) are blocked by drowned ruins between the tiles.
export function hasLineOfSight(state, a, b) {
  if (dist(a, b) <= 1) return true;
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
    const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    if (state.map[y][x] === 'X') return false;
  }
  return true;
}

export function canAttackFrom(state, unit, from, target) {
  const d = dist(from, target);
  return d >= unit.minR && d <= unit.maxR && hasLineOfSight(state, from, target);
}

// Tiles a unit could strike from a given position (the red ring).
export function attackTiles(state, unit, from) {
  const out = new Set();
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= unit.minR && d <= unit.maxR && hasLineOfSight(state, from, { x, y })) {
      out.add(key(x, y));
    }
  }
  return out;
}

// Every tile the unit threatens this turn: attack ring from every reachable tile.
export function threatTiles(state, unit) {
  const out = new Set();
  for (const dest of movementRange(state, unit).values()) {
    for (const k of attackTiles(state, unit, dest)) out.add(k);
  }
  return out;
}

export function targetsFrom(state, unit, from, kind = 'attack') {
  return living(state).filter((t) => {
    if (kind === 'attack') return t.team !== unit.team && canAttackFrom(state, unit, from, t);
    // mend: wounded ally within 1-2 tiles (or self)
    return t.team === unit.team && t.hp < t.maxHp &&
      (t.id === unit.id || (dist(from, t) >= 1 && dist(from, t) <= 2));
  });
}

function strikeNumbers(state, attacker, defender) {
  const ground = terrainAt(state, defender.x, defender.y);
  const dmg = Math.max(1, attacker.atk - defender.def - ground.def);
  const hit = Math.max(35, Math.min(100,
    attacker.hit + (attacker.spd - defender.spd) * 2 - ground.avoid));
  return { dmg, hit, crit: attacker.crit, critDmg: Math.floor(dmg * 1.5) };
}

// What the forecast panel shows before the player commits.
export function forecast(state, attacker, defender) {
  const main = strikeNumbers(state, attacker, defender);
  let counter = null;
  if (canAttackFrom(state, defender, defender, attacker)) {
    counter = strikeNumbers(state, defender, attacker);
  }
  return { ...main, lethal: main.dmg >= defender.hp, counter };
}

export function gainXp(state, unit, amount, events) {
  if (unit.team !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 2;
    unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    if (unit.level % 2 === 0) unit.atk += 1; else unit.def += 1;
    events.push({ type: 'levelup', unitId: unit.id, level: unit.level });
    log(state, `${unit.name} reached level ${unit.level}!`);
  }
}

function strike(state, attacker, defender, rng, events, isCounter) {
  const n = strikeNumbers(state, attacker, defender);
  if (!rng.chance(n.hit)) {
    events.push({ type: 'miss', attackerId: attacker.id, targetId: defender.id, counter: isCounter });
    log(state, `${attacker.name} ${isCounter ? 'countered' : 'struck'} at ${defender.name} — missed.`);
    return;
  }
  const crit = rng.chance(n.crit);
  const dmg = crit ? n.critDmg : n.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  if (attacker.team === 'player') state.stats.damageDealt += dmg;
  events.push({
    type: crit ? 'crit' : 'hit', attackerId: attacker.id, targetId: defender.id,
    dmg, hpAfter: defender.hp, counter: isCounter,
  });
  log(state, `${attacker.name} ${isCounter ? 'countered' : 'hit'} ${defender.name} for ${dmg}${crit ? ' — critical!' : ''}.`);
  gainXp(state, attacker, isCounter ? 10 : 18, events);
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    if (defender.team === 'enemy') { state.stats.kills += 1; gainXp(state, attacker, 35, events); }
    else state.stats.losses += 1;
    events.push({ type: 'death', unitId: defender.id });
    log(state, defender.team === 'enemy'
      ? `${defender.name} dissolved into the Gloam.`
      : `${defender.name} has fallen!`);
  }
}

// Resolve one attack plus the defender's counterattack when in range.
export function resolveCombat(state, attacker, defender, rng) {
  const events = [];
  strike(state, attacker, defender, rng, events, false);
  if (defender.alive && attacker.alive &&
      canAttackFrom(state, defender, defender, attacker)) {
    strike(state, defender, attacker, rng, events, true);
  }
  checkEnd(state);
  return events;
}

export function healAction(state, healer, target) {
  const events = [];
  if (healer.healCharges <= 0) return events;
  healer.healCharges -= 1;
  const amount = Math.min(healer.heal, target.maxHp - target.hp);
  target.hp += amount;
  state.stats.heals += 1;
  events.push({ type: 'heal', attackerId: healer.id, targetId: target.id, dmg: amount, hpAfter: target.hp });
  log(state, `${healer.name} mended ${target.name} for ${amount} HP.`);
  gainXp(state, healer, 20, events);
  return events;
}

export function checkEnd(state) {
  if (state.over) return state.over;
  if (living(state, 'enemy').length === 0) state.over = 'victory';
  else if (living(state, 'player').length === 0) state.over = 'defeat';
  return state.over;
}

export function rating(state) {
  if (state.over !== 'victory') return '—';
  const score = 100 - (state.turn - 1) * 6 - state.stats.losses * 18;
  return score >= 70 ? 'S' : score >= 50 ? 'A' : score >= 32 ? 'B' : 'C';
}

// Start a team's phase: fresh actions, lantern tiles mend their keeper.
export function startPhase(state, team) {
  state.phase = team;
  const events = [];
  for (const u of living(state, team)) {
    u.acted = false;
    if (state.map[u.y][u.x] === 'L' && u.hp < u.maxHp) {
      const amount = Math.min(4, u.maxHp - u.hp);
      u.hp += amount;
      events.push({ type: 'heal', attackerId: u.id, targetId: u.id, dmg: amount, hpAfter: u.hp, lantern: true });
      log(state, `Lantern light mended ${u.name} for ${amount} HP.`);
    }
  }
  return events;
}

// ---- Enemy / auto-play AI -------------------------------------------------
// Scores every reachable destination: expected damage, kills, wounded and
// valuable targets, counterattack risk, defensive ground. With no shot in
// reach it advances on the nearest foe, preferring cover. Healers mend a
// badly hurt ally instead of attacking when they can.
export function chooseAiAction(state, unit) {
  const range = movementRange(state, unit);
  const foes = living(state).filter((u) => u.team !== unit.team);
  if (!foes.length) return { type: 'wait', to: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }] };

  let best = null;
  const consider = (score, action) => {
    if (!best || score > best.score) best = { score, ...action };
  };

  for (const dest of range.values()) {
    const ground = terrainAt(state, dest.x, dest.y);
    const cover = ground.def * 2 + ground.avoid * 0.08;

    if (unit.heal > 0 && unit.healCharges > 0) {
      for (const ally of targetsFrom(state, unit, dest, 'heal')) {
        const missing = ally.maxHp - ally.hp;
        if (ally.hp / ally.maxHp < 0.62) {
          consider(30 + Math.min(unit.heal, missing) * 3 + cover,
            { type: 'heal', to: dest, path: dest.path, targetId: ally.id });
        }
      }
    }

    for (const foe of foes) {
      if (!canAttackFrom(state, unit, dest, foe)) continue;
      const n = strikeNumbers(state, unit, foe);
      const expected = (n.dmg * n.hit) / 100;
      let score = expected * 4 + cover - dest.cost * 0.15;
      if (n.dmg >= foe.hp) score += 45;                       // secure the kill
      score += (foe.maxHp - foe.hp) * 0.35;                   // finish the wounded
      score += foe.atk * 0.5 + (foe.heal ? 6 : 0);            // valuable targets
      if (foe.hp > n.dmg && canAttackFrom(state, foe, foe, { ...unit, x: dest.x, y: dest.y })) {
        const c = strikeNumbers(state, foe, { ...unit, x: dest.x, y: dest.y });
        score -= ((c.dmg * c.hit) / 100) * 2.6;               // counterattack risk
        if (c.dmg >= unit.hp) score -= 40;                    // suicidal trade
      }
      if (unit.minR > 1 && dist(dest, foe) >= 2) score += 4;  // ranged units keep distance
      consider(score, { type: 'attack', to: dest, path: dest.path, targetId: foe.id });
    }
  }
  if (best && best.type !== 'wait') return best;

  // No shot: advance toward the nearest foe, ending on good ground.
  for (const dest of range.values()) {
    const nearest = Math.min(...foes.map((f) => dist(dest, f)));
    const ground = terrainAt(state, dest.x, dest.y);
    const score = -nearest * 10 + ground.def * 2.2 + ground.avoid * 0.06 - dest.cost * 0.1;
    consider(score, { type: 'move', to: dest, path: dest.path });
  }
  return best || { type: 'wait', to: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }] };
}

export function applyMove(state, unit, to) {
  unit.x = to.x;
  unit.y = to.y;
}
