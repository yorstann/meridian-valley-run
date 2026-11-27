// Seeded randomness. The whole valley is built from one seed, so the same
// seed always gives the same valley, the same rings, the same fires —
// and the same screenshot.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// Smooth 1-D value noise for the river's wander and the walls' roughness.
export function noise1(seed, x) {
  const rng = mulberry32(seed + Math.floor(x) * 1013);
  const a = rng();
  const b = mulberry32(seed + (Math.floor(x) + 1) * 1013)();
  const t = x - Math.floor(x);
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s;
}
