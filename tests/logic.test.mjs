// Lantern Reef Tactics logic tests: node --test tests/
import assert from 'node:assert/strict';
import test from 'node:test';
import { CLASSES, COLS, MAP_ROWS, ROWS, TERRAIN } from '../game/src/data.js';
import {
  applyMove, attackTiles, canAttackFrom, checkEnd, chooseAiAction,
  createGame, forecast, hasLineOfSight, healAction, key, living,
  movementRange, rating, resolveCombat, startPhase, targetsFrom,
  terrainAt, threatTiles, unitAt,
} from '../game/src/logic.js';
import { makeRng } from '../game/src/rng.js';

const stubRng = (rolls) => {
  let i = 0;
  return { chance: () => rolls[Math.min(i++, rolls.length - 1)] };
};
const find = (state, cls) => state.units.find((u) => u.cls === cls);

test('map is well-formed and spawns stand on passable ground', () => {
  assert.equal(MAP_ROWS.length, ROWS);
  for (const row of MAP_ROWS) {
    assert.equal(row.length, COLS);
    for (const ch of row) assert.ok(TERRAIN[ch], `unknown terrain ${ch}`);
  }
  const state = createGame({ seed: 7 });
  assert.equal(living(state, 'player').length, 6);
  assert.equal(living(state, 'enemy').length, 9);
  const seen = new Set();
  for (const u of state.units) {
    assert.ok(terrainAt(state, u.x, u.y).passable, `${u.name} on impassable tile`);
    assert.ok(!seen.has(key(u.x, u.y)), 'two units share a tile');
    seen.add(key(u.x, u.y));
  }
  const classes = new Set(living(state, 'player').map((u) => u.cls));
  assert.equal(classes.size, 6, 'six distinct warden classes');
});

test('movement range respects terrain cost and impassable water', () => {
  const state = createGame({ seed: 7 });
  const captain = find(state, 'captain'); // at 3,4, move 5
  const range = movementRange(state, captain);
  assert.ok(range.has(key(3, 4)), 'own tile included');
  assert.ok(!range.has(key(6, 4)), 'deep channel is impassable');
  assert.ok(range.has(key(2, 4)), 'adjacent meadow reachable');
  assert.ok(!range.has(key(4, 4)), 'ruin east of captain is impassable');
  // coral at 5,2 costs 2 to enter: path 3,4 -> 4,4 -> 5,4? (ruin at 4,4 is X)
  const coral = range.get(key(5, 2));
  if (coral) assert.ok(coral.cost >= 4, 'coral entry costs extra');
  for (const dest of range.values()) {
    assert.ok(dest.cost <= captain.move);
    assert.equal(dest.path[0].x, captain.x);
    assert.equal(dest.path[dest.path.length - 1].x, dest.x);
    for (const step of dest.path) {
      assert.ok(terrainAt(state, step.x, step.y).passable, 'path never crosses water/ruin');
    }
  }
});

test('pathfinding routes around ruins and through the pier', () => {
  const state = createGame({ seed: 7 });
  const runner = find(state, 'runner'); // 3,6 move 7
  const range = movementRange(state, runner);
  const bridge = range.get(key(7, 7));
  assert.ok(bridge, 'runner can reach the far end of the south pier');
  assert.ok(bridge.path.some((p) => state.map[p.y][p.x] === '='), 'path uses the pier');
  assert.ok(!range.has(key(4, 4)), 'ruin tile itself is not a destination');
});

test('allies can be passed but not stopped on; enemies block', () => {
  const state = createGame({ seed: 7 });
  const captain = find(state, 'captain');
  const bulwark = find(state, 'bulwark');
  bulwark.x = 3; bulwark.y = 3; // directly north of captain
  const range = movementRange(state, captain);
  assert.ok(!range.has(key(3, 3)), 'cannot stop on an ally');
  assert.ok(range.has(key(3, 2)), 'can pass through an ally');
  const husk = find(state, 'husk');
  husk.x = 2; husk.y = 4; // west of captain
  const range2 = movementRange(state, captain);
  assert.ok(!range2.has(key(2, 4)), 'cannot enter an enemy tile');
  assert.ok(!range2.has(key(1, 4)) || range2.get(key(1, 4)).path.every((p) => !(p.x === 2 && p.y === 4)),
    'path does not pass through the enemy');
});

test('attack range ring honours min/max range and ruin line of sight', () => {
  const state = createGame({ seed: 7 });
  const archer = find(state, 'archer'); // range 2-3
  const tiles = attackTiles(state, archer, { x: 5, y: 5 });
  assert.ok(!tiles.has(key(6, 5)), 'archer cannot shoot adjacent');
  assert.ok(tiles.has(key(7, 5)), 'range 2 included');
  assert.ok(tiles.has(key(8, 5)), 'range 3 included');
  assert.ok(!tiles.has(key(9, 5)), 'range 4 excluded');
  // ruin at 4,4 blocks a shot from 2,4 to 6,4... 6,4 is water; use 3,4 -> 5,4
  assert.equal(hasLineOfSight(state, { x: 3, y: 4 }, { x: 5, y: 4 }), false);
  assert.equal(hasLineOfSight(state, { x: 3, y: 4 }, { x: 4, y: 4 }), true, 'adjacent always clear');
  const mist = find(state, 'mistcaller');
  mist.x = 3; mist.y = 4;
  const husk = find(state, 'husk');
  husk.x = 5; husk.y = 4;
  assert.equal(canAttackFrom(state, mist, mist, husk), false, 'ruin blocks the fog bell');
});

test('forecast applies defence, terrain cover and counterattack reach', () => {
  const state = createGame({ seed: 7 });
  const captain = find(state, 'captain'); // atk 11
  const husk = find(state, 'husk'); // def 3
  captain.x = 10; captain.y = 2;
  husk.x = 10; husk.y = 3; // coral grove: +2 def, 15 avoid
  assert.equal(state.map[3][10], 'C');
  const f = forecast(state, captain, husk);
  assert.equal(f.dmg, 11 - 3 - 2);
  assert.ok(f.hit < captain.hit, 'coral cover lowers hit chance');
  assert.ok(f.counter, 'melee defender counters');
  assert.equal(f.counter.dmg, Math.max(1, husk.atk - captain.def - terrainAt(state, 10, 2).def));

  const archer = find(state, 'archer');
  archer.x = 8; archer.y = 2;
  husk.x = 10; husk.y = 3;
  const f2 = forecast(state, archer, husk);
  assert.equal(f2.counter, null, 'melee husk cannot counter a range-3 shot');
  husk.hp = f2.dmg;
  assert.equal(forecast(state, archer, husk).lethal, true);
});

test('combat resolves hit, counterattack, miss and death', () => {
  const state = createGame({ seed: 7 });
  const captain = find(state, 'captain');
  const husk = find(state, 'husk');
  captain.x = 8; captain.y = 4;
  husk.x = 8; husk.y = 5; // meadow
  const huskHp = husk.hp;
  const capHp = captain.hp;
  const events = resolveCombat(state, captain, husk, stubRng([true, false, true, false]));
  assert.equal(events[0].type, 'hit');
  assert.ok(husk.hp < huskHp);
  assert.ok(events.some((e) => e.counter), 'defender countered');
  assert.ok(captain.hp < capHp);

  const events2 = resolveCombat(state, captain, husk, stubRng([false, false]));
  assert.equal(events2[0].type, 'miss');

  husk.hp = 1;
  const events3 = resolveCombat(state, captain, husk, stubRng([true, false]));
  assert.ok(events3.some((e) => e.type === 'death'));
  assert.equal(husk.alive, false);
  assert.equal(state.stats.kills, 1);
  assert.ok(!events3.some((e) => e.counter), 'the dead do not counter');
});

test('critical hits deal half again as much', () => {
  const state = createGame({ seed: 7 });
  const runner = find(state, 'runner');
  const brute = find(state, 'brute');
  runner.x = 8; runner.y = 4;
  brute.x = 8; brute.y = 5;
  const f = forecast(state, runner, brute);
  const events = resolveCombat(state, runner, brute, stubRng([true, true, false]));
  assert.equal(events[0].type, 'crit');
  assert.equal(events[0].dmg, f.critDmg);
  assert.ok(f.critDmg > f.dmg || f.dmg === 1);
});

test('keeper mends with limited charges; lantern tiles mend each phase', () => {
  const state = createGame({ seed: 7 });
  const keeper = find(state, 'keeper');
  const captain = find(state, 'captain');
  captain.hp = 10;
  const events = healAction(state, keeper, captain);
  assert.equal(events[0].type, 'heal');
  assert.equal(captain.hp, 22);
  assert.equal(keeper.healCharges, CLASSES.keeper.healCharges - 1);
  keeper.healCharges = 0;
  assert.equal(healAction(state, keeper, captain).length, 0, 'no charges, no mend');

  captain.x = 1; captain.y = 2; // storm lantern
  captain.hp = 20;
  captain.acted = true;
  const phaseEvents = startPhase(state, 'player');
  assert.equal(captain.hp, 24);
  assert.equal(captain.acted, false, 'phase resets actions');
  assert.ok(phaseEvents.some((e) => e.lantern));
});

test('XP levels a warden up with better stats', () => {
  const state = createGame({ seed: 7 });
  const captain = find(state, 'captain');
  captain.xp = 95;
  const husk = find(state, 'husk');
  captain.x = 8; captain.y = 4;
  husk.x = 8; husk.y = 5;
  husk.hp = 1;
  const atkBefore = captain.atk;
  const events = resolveCombat(state, captain, husk, stubRng([true, false]));
  assert.ok(events.some((e) => e.type === 'levelup'));
  assert.equal(captain.level, 2);
  assert.ok(captain.atk > atkBefore, 'even level raises attack');
});

test('AI picks a legal, aggressive action', () => {
  const state = createGame({ seed: 7 });
  const husk = find(state, 'husk');
  const captain = find(state, 'captain');
  husk.x = 8; husk.y = 4;
  captain.x = 8; captain.y = 6;
  const action = chooseAiAction(state, husk);
  assert.equal(action.type, 'attack', 'husk in reach of a warden attacks');
  assert.equal(action.targetId, captain.id);
  const range = movementRange(state, husk);
  assert.ok(range.has(key(action.to.x, action.to.y)), 'destination is reachable');
  assert.ok(canAttackFrom(state, husk, action.to, captain), 'shot is legal from destination');

  // far away: AI advances toward the wardens instead of idling
  const state2 = createGame({ seed: 7 });
  const herald = find(state2, 'herald');
  const before = Math.min(...living(state2, 'player').map(
    (p) => Math.abs(p.x - herald.x) + Math.abs(p.y - herald.y)));
  const advance = chooseAiAction(state2, herald);
  const after = Math.min(...living(state2, 'player').map(
    (p) => Math.abs(p.x - advance.to.x) + Math.abs(p.y - advance.to.y)));
  assert.ok(after < before, 'herald advances when no shot is available');
});

test('AI healer mends a badly wounded ally', () => {
  const state = createGame({ seed: 7 });
  const keeper = find(state, 'keeper');
  const captain = find(state, 'captain');
  captain.hp = 6;
  captain.x = keeper.x + 1;
  captain.y = keeper.y;
  const action = chooseAiAction(state, keeper);
  assert.equal(action.type, 'heal');
  assert.equal(action.targetId, captain.id);
});

test('threat tiles cover movement plus attack reach', () => {
  const state = createGame({ seed: 7 });
  const archer = find(state, 'archer');
  const threat = threatTiles(state, archer);
  assert.ok(threat.size > 30, 'archer threatens a wide band');
  assert.ok(threat.has(key(6, 3)) || threat.has(key(7, 3)), 'reach crosses toward the channel');
});

test('win and lose detection plus rating', () => {
  const state = createGame({ seed: 7 });
  for (const u of living(state, 'enemy')) u.alive = false;
  assert.equal(checkEnd(state), 'victory');
  state.turn = 5;
  assert.equal(rating(state), 'S');

  const state2 = createGame({ seed: 7 });
  for (const u of living(state2, 'player')) u.alive = false;
  assert.equal(checkEnd(state2), 'defeat');
});

test('difficulty scales the Gloam', () => {
  const hard = createGame({ seed: 7, difficulty: 'hard' });
  const story = createGame({ seed: 7, difficulty: 'story' });
  assert.ok(find(hard, 'herald').atk > find(story, 'herald').atk);
  assert.ok(find(hard, 'herald').maxHp > find(story, 'herald').maxHp);
  assert.equal(find(hard, 'captain').atk, find(story, 'captain').atk);
});

test('seeded RNG is deterministic', () => {
  const a = makeRng(42);
  const b = makeRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
});

test('a full AI-vs-AI battle reaches an ending', () => {
  for (const seed of [7, 19, 101]) {
    const state = createGame({ seed });
    const rng = makeRng(seed);
    let phases = 0;
    while (!state.over && phases < 160) {
      for (const team of ['player', 'enemy']) {
        startPhase(state, team);
        for (const unit of living(state, team)) {
          if (state.over || !unit.alive) break;
          const action = chooseAiAction(state, unit);
          const range = movementRange(state, unit);
          assert.ok(range.has(key(action.to.x, action.to.y)),
            `AI destination legal (seed ${seed})`);
          applyMove(state, unit, action.to);
          if (action.type === 'attack') {
            const target = state.units.find((u) => u.id === action.targetId);
            assert.ok(target && target.alive && canAttackFrom(state, unit, unit, target),
              'AI attack legal');
            resolveCombat(state, unit, target, rng);
          } else if (action.type === 'heal') {
            const target = state.units.find((u) => u.id === action.targetId);
            if (target) healAction(state, unit, target);
          }
          unit.acted = true;
        }
        phases += 1;
        if (state.over) break;
      }
      state.turn += 1;
    }
    assert.ok(state.over === 'victory' || state.over === 'defeat',
      `battle ends (seed ${seed}, over=${state.over}, turn=${state.turn})`);
    assert.ok(state.turn < 40, `battle ends promptly (seed ${seed}, turn ${state.turn})`);
  }
});

test('targetsFrom lists only legal targets', () => {
  const state = createGame({ seed: 7 });
  const archer = find(state, 'archer');
  const husk = find(state, 'husk');
  archer.x = 5; archer.y = 3;
  husk.x = 6; husk.y = 3; // adjacent: too close for the bow
  assert.ok(!targetsFrom(state, archer, archer, 'attack').some((t) => t.id === husk.id));
  husk.x = 8; husk.y = 3;
  assert.ok(targetsFrom(state, archer, archer, 'attack').some((t) => t.id === husk.id));
  assert.equal(unitAt(state, 8, 3).id, husk.id);
});
