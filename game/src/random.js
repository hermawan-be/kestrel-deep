// Kestrel Deep — seeded randomness: a mulberry32 generator plus the small helpers
// the world builder uses, so the same seed always grows the same star system.

// mulberry32: a tiny, fast, deterministic PRNG. The seed is a 32-bit integer.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A number in [min, max) from the generator.
function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

// An integer in [min, max] from the generator.
function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of an array, picked by the generator.
function randomPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

// A stable hash of a short string into a 32-bit seed, so a site name can seed its own detail.
function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
