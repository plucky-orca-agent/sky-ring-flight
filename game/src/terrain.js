// terrain.js — the island of Ember Bay: coast, river, fields, city flats, runway plateau.
export const RUNWAY = { x: 1050, zMin: -520, zMax: 520, halfWidth: 34, elevation: 26, heading: 0 };
export const CITY = { x: 120, z: -1650, radius: 780 };
export const SEA_LEVEL = 0;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic value noise from layered sines — same island every flight, no assets.
function rollingHills(x, z) {
  return 46 * Math.sin(x * 0.0011 + 1.7) * Math.cos(z * 0.0009 - 0.6)
       + 30 * Math.sin(x * 0.0023 - z * 0.0016 + 4.1)
       + 14 * Math.sin(x * 0.0051 + z * 0.0043)
       + 6 * Math.sin(x * 0.013 - z * 0.011 + 2.0);
}
function mountainMassif(x, z) {
  const north = smooth(2100, 4600, z);
  const east = smooth(2400, 5200, x);
  const ridge = Math.max(north, east * 0.85);
  const crag = 0.72 + 0.28 * Math.sin(x * 0.0016 + z * 0.0013) * Math.sin(x * 0.0007 - z * 0.0019);
  return ridge * ridge * 980 * crag;
}
export function shorelineX(z) { return -820 + 360 * Math.sin(z * 0.00034 + 0.8) + 140 * Math.sin(z * 0.0011); }
export function riverCenterX(z) { return -60 + 520 * Math.sin(z * 0.00042 - 0.4) + 120 * Math.sin(z * 0.0013); }

export function terrainHeightAt(x, z) {
  const shore = shorelineX(z);
  const land = smooth(shore - 260, shore + 620, x);
  let h = lerp(-26, 34 + rollingHills(x, z), land) + mountainMassif(x, z) * land;
  // River valley carved through the farmland.
  const riverDist = Math.abs(x - riverCenterX(z));
  const valley = (1 - smooth(60, 340, riverDist)) * land * (1 - smooth(1800, 3200, z));
  h = lerp(h, 7, valley * 0.92);
  // City flats and the runway plateau are graded level.
  const cityDist = Math.hypot(x - CITY.x, z - CITY.z);
  h = lerp(18, h, smooth(CITY.radius * 0.55, CITY.radius, cityDist));
  const rwDist = Math.max(Math.abs(x - RUNWAY.x) - 130, Math.abs(z) - 720);
  h = lerp(RUNWAY.elevation, h, smooth(-40, 420, rwDist));
  return h;
}

export function isOverRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + margin && z >= RUNWAY.zMin - margin && z <= RUNWAY.zMax + margin;
}

// Patchwork fields: each surveyed parcel keeps one crop colour all season.
function parcelHash(cx, cz) {
  let n = (cx * 374761393 + cz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
const FIELD_TONES = ['#6f9440', '#9db356', '#c9a94f', '#59823c', '#b98a44', '#7fa653', '#d3ba68', '#4f7d4a'];

export function surfaceColorAt(x, z, h, slope) {
  if (h < 1.5) return h < -7 ? '#14586b' : '#1d7285';           // sea, shallows near shore
  if (h < 6) return '#d9c08a';                                    // sand
  if (Math.abs(x - riverCenterX(z)) < 88 && h < 16) return '#22707f'; // river ribbon
  if (h > 620) return '#e8e4da';                                  // snow caps
  if (h > 330 || slope > 0.85) return h > 480 ? '#8d8578' : '#6f6a5c'; // rock
  const cityDist = Math.hypot(x - CITY.x, z - CITY.z);
  if (cityDist < CITY.radius * 0.8) return parcelHash(Math.floor(x / 150), Math.floor(z / 150)) > 0.5 ? '#8a8378' : '#7c766b';
  if (h > 150) return slope > 0.45 ? '#5c6e42' : '#4d6b3e';       // forested foothills
  const parcel = parcelHash(Math.floor(x / 330), Math.floor(z / 330));
  return FIELD_TONES[Math.floor(parcel * FIELD_TONES.length) % FIELD_TONES.length];
}

// Pre-built city blocks and pine stands, placed once with a seeded scatter.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
export function buildCityBlocks() {
  const rand = seededRandom(20261219);
  const blocks = [];
  for (let gx = -5; gx <= 5; gx++) for (let gz = -5; gz <= 5; gz++) {
    if (Math.hypot(gx, gz) > 5.4 || rand() < 0.22) continue;
    const x = CITY.x + gx * 132 + (rand() - 0.5) * 26;
    const z = CITY.z + gz * 132 + (rand() - 0.5) * 26;
    const downtown = 1 - Math.hypot(gx, gz) / 6;
    blocks.push({ x, z, w: 52 + rand() * 34, d: 52 + rand() * 34,
      h: 26 + rand() * 60 + downtown * downtown * 150, tone: rand() });
  }
  return blocks;
}
export function buildPineStands() {
  const rand = seededRandom(777001);
  const pines = [];
  for (let i = 0; i < 900; i++) {
    const x = -500 + rand() * 4200, z = -3400 + rand() * 6800;
    const h = terrainHeightAt(x, z);
    if (h < 24 || h > 420 || isOverRunway(x, z, 220)) continue;
    if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.radius) continue;
    pines.push({ x, z, h, size: 13 + rand() * 15 });
  }
  return pines;
}
export function buildCloudBank() {
  const rand = seededRandom(424242);
  const clouds = [];
  for (let i = 0; i < 64; i++) {
    clouds.push({ x: -5200 + rand() * 10400, z: -5200 + rand() * 10400,
      y: 880 + rand() * 560, r: 230 + rand() * 330, puffs: 3 + Math.floor(rand() * 3), seed: rand() * 10 });
  }
  return clouds;
}
