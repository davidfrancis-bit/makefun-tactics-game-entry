// Seeded RNG (mulberry32). Same seed => same battle, every time.
export function makeRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    chance(pct) { return this.next() * 100 < pct; },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    pick(arr) { return arr[this.int(arr.length)]; },
    get state() { return state; },
  };
}

// Deterministic per-tile hash for decoration (speckles, wave phase, coral shape).
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
