// Lantern Reef Tactics — static data: terrain, unit classes, the map, spawns.
// Original design: reef wardens defend the four storm lanterns of Saltmere
// from the Gloam husks that crawl out of the channel when the lights go out.

export const COLS = 14;
export const ROWS = 10;

// cost: movement points to enter. def: damage soaked. avoid: hit% penalty
// for attackers. passable false = nobody may enter.
export const TERRAIN = {
  '.': { name: 'Reef meadow', cost: 1, def: 0, avoid: 0, passable: true,
         desc: 'Open ground. No bonus.' },
  ',': { name: 'Wet sand', cost: 1, def: 0, avoid: 0, passable: true,
         desc: 'Firm footing at low tide.' },
  '~': { name: 'Shallows', cost: 2, def: 0, avoid: -10, passable: true,
         desc: 'Wading is slow and exposed: move cost 2, easier to hit.' },
  'W': { name: 'Deep channel', cost: 99, def: 0, avoid: 0, passable: false,
         desc: 'Too deep to cross. Use a pier.' },
  'C': { name: 'Coral grove', cost: 2, def: 2, avoid: 15, passable: true,
         desc: 'Living cover: +2 defence, attackers lose 15 hit. Move cost 2.' },
  'R': { name: 'Tide rock', cost: 2, def: 1, avoid: 10, passable: true,
         desc: 'High ground: +1 defence, attackers lose 10 hit. Move cost 2.' },
  'L': { name: 'Storm lantern', cost: 1, def: 2, avoid: 10, passable: true,
         desc: 'Lantern light: +2 defence, and the keeper of this tile mends 4 HP each phase.' },
  '=': { name: 'Pier', cost: 1, def: 0, avoid: 0, passable: true,
         desc: 'Plank bridge over the channel. No cover.' },
  'X': { name: 'Drowned ruin', cost: 99, def: 0, avoid: 0, passable: false,
         desc: 'Broken walls. Impassable, and blocks ranged shots.' },
};

export const MAP_ROWS = [
  '..C...WW...C..',
  '....R.WW..R...',
  '.L...C==C...L.',
  '...C..WW..C...',
  '.R..X.WW.X..R.',
  '....C.WW.C....',
  '..~~.CWWC.~~..',
  '.L...C==C...L.',
  '....R.WW..R...',
  '..C...WW...C..',
];

// minR/maxR: attack range in Manhattan tiles. heal: HP restored per mend.
export const CLASSES = {
  captain: { name: 'Warden Captain', team: 'player', hp: 26, atk: 11, def: 5, spd: 7,
    move: 5, minR: 1, maxR: 1, hit: 92, crit: 12, weapon: 'Tideglass sabre',
    color: '#2e7fb8', trim: '#ffd97a', desc: 'Balanced sword-leader. Steady in any ground.' },
  bulwark: { name: 'Bulwark', team: 'player', hp: 34, atk: 10, def: 8, spd: 3,
    move: 4, minR: 1, maxR: 1, hit: 88, crit: 5, weapon: 'Anchor hammer',
    color: '#5b6ee1', trim: '#cfd8ff', desc: 'A walking breakwater. Slow, nearly immovable.' },
  archer: { name: 'Tide Archer', team: 'player', hp: 20, atk: 10, def: 3, spd: 8,
    move: 5, minR: 2, maxR: 3, hit: 90, crit: 15, weapon: 'Gullwing bow',
    color: '#2f9e6e', trim: '#ffe9a8', desc: 'Shoots over the channel at range 2-3. Fragile up close.' },
  keeper: { name: 'Lantern Keeper', team: 'player', hp: 21, atk: 8, def: 4, spd: 6,
    move: 5, minR: 1, maxR: 2, hit: 90, crit: 5, heal: 12, healCharges: 3,
    weapon: 'Storm lantern', color: '#e0a32e', trim: '#fff3c4',
    desc: 'Mends allies for 12 HP (3 charges) or lashes with lantern light.' },
  runner: { name: 'Skiff Runner', team: 'player', hp: 22, atk: 9, def: 4, spd: 11,
    move: 7, minR: 1, maxR: 1, hit: 95, crit: 20, weapon: 'Twin eel-knives',
    color: '#17a2a2', trim: '#b8fff2', desc: 'Fastest feet on the reef. Darts in, crits, darts out.' },
  mistcaller: { name: 'Mistcaller', team: 'player', hp: 19, atk: 12, def: 2, spd: 7,
    move: 5, minR: 1, maxR: 2, hit: 88, crit: 10, weapon: 'Fog bell',
    color: '#8a5fc0', trim: '#e6d4ff', desc: 'Rings the fog bell: heavy damage at range 1-2, thin armour.' },

  husk: { name: 'Gloam Husk', team: 'enemy', hp: 22, atk: 9, def: 3, spd: 5,
    move: 5, minR: 1, maxR: 1, hit: 88, crit: 5, weapon: 'Barnacle claws',
    color: '#4a3a63', trim: '#b79ae0', desc: 'A drowned shape that remembers how to walk.' },
  spitter: { name: 'Brine Spitter', team: 'enemy', hp: 18, atk: 9, def: 2, spd: 6,
    move: 5, minR: 2, maxR: 2, hit: 86, crit: 8, weapon: 'Brine jet',
    color: '#3f5a4a', trim: '#9fe0b8', desc: 'Spits stinging brine from two tiles away.' },
  brute: { name: 'Wreck Brute', team: 'enemy', hp: 36, atk: 12, def: 6, spd: 3,
    move: 4, minR: 1, maxR: 1, hit: 84, crit: 5, weapon: 'Mast club',
    color: '#5e3a4a', trim: '#e0a0b0', desc: 'Built from a shipwreck. Hits like one, too.' },
  shade: { name: 'Eel Shade', team: 'enemy', hp: 18, atk: 10, def: 2, spd: 10,
    move: 7, minR: 1, maxR: 1, hit: 92, crit: 15, weapon: 'Glass teeth',
    color: '#2c3e57', trim: '#8fd8ff', desc: 'Slides between lantern shadows, quick and cruel.' },
  herald: { name: 'Herald of the Gloam', team: 'enemy', hp: 34, atk: 13, def: 5, spd: 7,
    move: 5, minR: 1, maxR: 2, hit: 90, crit: 10, weapon: 'Drowned bell',
    color: '#6e2a4e', trim: '#ff9ec4', desc: 'It rings a bell no living hand cast. End it, end the night.' },
};

export const PLAYER_SPAWNS = [
  { cls: 'captain', name: 'Mara Vane', x: 3, y: 4 },
  { cls: 'bulwark', name: 'Boro', x: 2, y: 5 },
  { cls: 'archer', name: 'Wren', x: 1, y: 3 },
  { cls: 'keeper', name: 'Old Sef', x: 0, y: 4 },
  { cls: 'runner', name: 'Pip', x: 3, y: 6 },
  { cls: 'mistcaller', name: 'Ilsa', x: 1, y: 6 },
];

export const ENEMY_SPAWNS = [
  { cls: 'husk', name: 'Husk', x: 10, y: 3 },
  { cls: 'husk', name: 'Husk', x: 10, y: 6 },
  { cls: 'husk', name: 'Husk', x: 10, y: 4 },
  { cls: 'spitter', name: 'Spitter', x: 11, y: 2 },
  { cls: 'spitter', name: 'Spitter', x: 11, y: 7 },
  { cls: 'shade', name: 'Shade', x: 9, y: 5 },
  { cls: 'shade', name: 'Shade', x: 9, y: 8 },
  { cls: 'brute', name: 'Brute', x: 11, y: 5 },
  { cls: 'herald', name: 'The Herald', x: 12, y: 4 },
];

export const DIFFICULTIES = {
  story: { name: 'Story', enemyAtk: -2, enemyHp: -3, desc: 'A gentler night.' },
  standard: { name: 'Standard', enemyAtk: 0, enemyHp: 0, desc: 'The intended storm.' },
  hard: { name: 'Hard', enemyAtk: 2, enemyHp: 4, desc: 'The Gloam is hungry.' },
};
