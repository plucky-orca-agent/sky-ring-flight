// world-render.js — dusk over Ember Bay: projected terrain mesh, sea, city, runway, rings.
import { terrainHeightAt, surfaceColorAt, RUNWAY, CITY, buildCityBlocks, buildPineStands, buildCloudBank } from './terrain.js';

export const CITY_BLOCKS = buildCityBlocks();
export const PINE_STANDS = buildPineStands();
export const CLOUD_BANK = buildCloudBank();
const SUN = { x: -0.62, y: 0.30, z: 0.72 }; // low in the north-west, amber hour

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Camera basis from heading/pitch/roll; chase view banks less than the plane.
export function makeCamera(plane, view, width, height) {
  const cp = Math.cos(plane.pitch);
  const fwd = { x: Math.sin(plane.heading) * cp, y: Math.sin(plane.pitch), z: Math.cos(plane.heading) * cp };
  let right = { x: fwd.z, y: 0, z: -fwd.x };
  const rl = Math.hypot(right.x, right.z) || 1; right = { x: right.x / rl, y: 0, z: right.z / rl };
  let up = { x: fwd.y * right.z - fwd.z * 0, y: fwd.z * right.x - fwd.x * right.z, z: -fwd.y * right.x };
  up = { x: fwd.y * right.z, y: fwd.z * right.x - fwd.x * right.z, z: -fwd.y * right.x };
  const bank = plane.roll * (view === 'cockpit' ? 0.92 : 0.52);
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const rolledRight = { x: right.x * cb - up.x * sb, y: right.y * cb - up.y * sb, z: right.z * cb - up.z * sb };
  const rolledUp = { x: right.x * sb + up.x * cb, y: right.y * sb + up.y * cb, z: right.z * sb + up.z * cb };
  const back = view === 'cockpit' ? -2 : 46, lift = view === 'cockpit' ? 3.4 : 15;
  return {
    x: plane.x - fwd.x * back, y: plane.y - fwd.y * back + lift, z: plane.z - fwd.z * back,
    fwd, right: rolledRight, up: rolledUp,
    focal: height * 1.02, cx: width / 2, cy: height * (view === 'cockpit' ? 0.44 : 0.47),
    width, height,
  };
}
export function projectPoint(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 4) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return { x: cam.cx + (cx / cz) * cam.focal, y: cam.cy - (cy / cz) * cam.focal, depth: cz, scale: cam.focal / cz };
}

export function drawSkyAndSun(ctx, cam, time) {
  const horizonY = cam.cy + Math.tan(0) * cam.focal - cam.fwd.y * cam.focal * 0.9;
  const grad = ctx.createLinearGradient(0, 0, 0, cam.height);
  grad.addColorStop(0, '#1d3a5f'); grad.addColorStop(0.34, '#3d6a8a');
  grad.addColorStop(0.55, '#c97e4e'); grad.addColorStop(0.66, '#f2a95c'); grad.addColorStop(1, '#7a5a44');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, cam.width, cam.height);
  // Sun disc + glow where the light direction projects.
  const sunP = projectPoint(cam, cam.x + SUN.x * 9000, cam.y + SUN.y * 9000, cam.z + SUN.z * 9000);
  if (sunP) {
    const glow = ctx.createRadialGradient(sunP.x, sunP.y, 4, sunP.x, sunP.y, cam.height * 0.55);
    glow.addColorStop(0, 'rgba(255,214,150,0.95)'); glow.addColorStop(0.12, 'rgba(255,170,90,0.55)');
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, cam.width, cam.height);
    ctx.fillStyle = '#ffe9bd';
    ctx.beginPath(); ctx.arc(sunP.x, sunP.y, cam.height * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  return horizonY;
}

function shadeColor(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * factor, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * factor, 0, 255) | 0;
  const b = clamp((n & 255) * factor, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

// Terrain as a projected heightfield mesh centred under the camera, far quads first.
export function drawTerrainMesh(ctx, cam, plane) {
  const spacing = clamp(plane.y * 0.52, 150, 430);
  const cells = 50, half = cells / 2;
  const originX = Math.round(cam.x / spacing) * spacing;
  const originZ = Math.round(cam.z / spacing) * spacing;
  const verts = [];
  for (let j = 0; j <= cells; j++) {
    verts.push([]);
    for (let i = 0; i <= cells; i++) {
      const x = originX + (i - half) * spacing, z = originZ + (j - half) * spacing;
      const h = terrainHeightAt(x, z);
      verts[j].push({ x, z, h, p: projectPoint(cam, x, h, z) });
    }
  }
  const quads = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const a = verts[j][i], b = verts[j][i + 1], c = verts[j + 1][i + 1], d = verts[j + 1][i];
    if (!a.p || !b.p || !c.p || !d.p) continue;
    const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
    quads.push({ a, b, c, d, depth });
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const { a, b, c, d, depth } of quads) {
    const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, mh = (a.h + b.h + c.h + d.h) / 4;
    const slope = Math.max(Math.abs(b.h - a.h), Math.abs(d.h - a.h)) / spacing;
    // Sun-facing slopes catch amber light; distance melts into dusk haze.
    const facing = clamp(0.78 + ((a.h - c.h) + (d.h - b.h)) / (spacing * 2.4), 0.45, 1.22);
    let color = shadeColor(surfaceColorAt(mx, mz, mh, slope), mh < 1.5 ? 1 : facing);
    const haze = clamp((depth - 2200) / 7600, 0, 0.78);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y); ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.3; ctx.stroke();
    if (haze > 0.02) { ctx.fillStyle = `rgba(226,164,110,${haze.toFixed(3)})`; ctx.fill(); }
  }
}

function drawGroundQuad(ctx, cam, corners, fill) {
  const pts = corners.map(([x, y, z]) => projectPoint(cam, x, y, z));
  if (pts.some((p) => !p)) return null;
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  return pts;
}

// Runway 36: asphalt, threshold piano keys, centreline, edge + approach lights, PAPI.
export function drawRunway(ctx, cam, time) {
  const { x, zMin, zMax, halfWidth, elevation: y } = RUNWAY;
  drawGroundQuad(ctx, cam, [[x - 95, y - 0.4, zMin - 90], [x + 95, y - 0.4, zMin - 90],
                            [x + 95, y - 0.4, zMax + 90], [x - 95, y - 0.4, zMax + 90]], '#5d6b46');
  drawGroundQuad(ctx, cam, [[x - halfWidth, y, zMin], [x + halfWidth, y, zMin],
                            [x + halfWidth, y, zMax], [x - halfWidth, y, zMax]], '#33373d');
  for (let i = 0; i < 6; i++) { // threshold stripes
    const sx = x - halfWidth + 6 + i * 11;
    drawGroundQuad(ctx, cam, [[sx, y + 0.15, zMin + 14], [sx + 6, y + 0.15, zMin + 14],
                              [sx + 6, y + 0.15, zMin + 74], [sx, y + 0.15, zMin + 74]], '#e8e6da');
  }
  for (let z = zMin + 130; z < zMax - 60; z += 92) // centreline dashes
    drawGroundQuad(ctx, cam, [[x - 1.6, y + 0.15, z], [x + 1.6, y + 0.15, z],
                              [x + 1.6, y + 0.15, z + 46], [x - 1.6, y + 0.15, z + 46]], '#f0ead2');
  drawGroundQuad(ctx, cam, [[x - halfWidth + 2, y + 0.12, zMin], [x - halfWidth + 4, y + 0.12, zMin],
                            [x - halfWidth + 4, y + 0.12, zMax], [x - halfWidth + 2, y + 0.12, zMax]], '#cfd4d8');
  drawGroundQuad(ctx, cam, [[x + halfWidth - 4, y + 0.12, zMin], [x + halfWidth - 2, y + 0.12, zMin],
                            [x + halfWidth - 2, y + 0.12, zMax], [x + halfWidth - 4, y + 0.12, zMax]], '#cfd4d8');
  // Lit edge lights + sequenced approach strobes running south from the threshold.
  const lightDot = (lx, ly, lz, color, r) => {
    const p = projectPoint(cam, lx, ly, lz);
    if (!p || p.depth > 5200) return;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(r * p.scale, 1.1, 5), 0, Math.PI * 2); ctx.fill();
  };
  for (let z = zMin; z <= zMax; z += 78) {
    lightDot(x - halfWidth - 5, y + 1.6, z, '#ffd98a', 1.5);
    lightDot(x + halfWidth + 5, y + 1.6, z, '#ffd98a', 1.5);
  }
  for (let i = 1; i <= 9; i++) {
    const chase = (Math.floor(time * 2.4) % 9) === (9 - i);
    lightDot(x, y + 1.6, zMin - i * 62, chase ? '#ffffff' : '#ffb85e', chase ? 2.6 : 1.7);
  }
  for (let i = 0; i < 4; i++) lightDot(x - halfWidth - 16 - i * 9, y + 2, zMin + 150, i < 2 ? '#ff5a4e' : '#fff3d6', 1.8);
  // Tower + hangars beside the strip.
  drawBuildingBox(ctx, cam, { x: x + 190, z: -120, w: 34, d: 34, h: 86, tone: 0.4 });
  drawBuildingBox(ctx, cam, { x: x + 210, z: 90, w: 120, d: 64, h: 26, tone: 0.75 });
  drawBuildingBox(ctx, cam, { x: x + 215, z: 240, w: 110, d: 60, h: 24, tone: 0.6 });
}

function drawBuildingBox(ctx, cam, b) {
  const groundY = terrainHeightAt(b.x, b.z);
  const hw = b.w / 2, hd = b.d / 2, top = groundY + b.h;
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const base = corners.map(([dx, dz]) => projectPoint(cam, b.x + dx, groundY, b.z + dz));
  const roof = corners.map(([dx, dz]) => projectPoint(cam, b.x + dx, top, b.z + dz));
  if (base.some((p) => !p) || roof.some((p) => !p)) return;
  const depth = roof[0].depth;
  if (depth > 6800) return;
  const wall = b.tone > 0.66 ? '#9a8d7c' : b.tone > 0.33 ? '#7e7f88' : '#6b7280';
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    ctx.fillStyle = shadeColor(wall, i % 2 ? 0.72 : 1.02);
    ctx.beginPath();
    ctx.moveTo(base[i].x, base[i].y); ctx.lineTo(base[j].x, base[j].y);
    ctx.lineTo(roof[j].x, roof[j].y); ctx.lineTo(roof[i].x, roof[i].y);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = shadeColor(wall, 1.18);
  ctx.beginPath();
  roof.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  if (depth < 2600) { // lit windows at dusk
    ctx.fillStyle = 'rgba(255,214,140,0.85)';
    const rows = Math.min(7, Math.floor(b.h / 18));
    for (let r = 0; r < rows; r++) for (let cIdx = 0; cIdx < 4; cIdx++) {
      if (((r * 7 + cIdx * 13 + Math.floor(b.tone * 97)) % 5) < 2) continue;
      const wx = roof[0].x + (roof[1].x - roof[0].x) * (0.16 + cIdx * 0.22);
      const wy = roof[0].y + (base[0].y - roof[0].y) * (0.14 + r * (0.8 / Math.max(1, rows)));
      const s = clamp(2.6 * roof[0].scale, 1, 4.5);
      ctx.fillRect(wx, wy, s, s * 1.3);
    }
  }
}
export function drawCity(ctx, cam) {
  const sorted = CITY_BLOCKS
    .map((b) => ({ b, d: Math.hypot(b.x - cam.x, b.z - cam.z) }))
    .filter(({ d }) => d < 6800).sort((p, q) => q.d - p.d);
  for (const { b } of sorted) drawBuildingBox(ctx, cam, b);
}
export function drawPines(ctx, cam) {
  for (const pine of PINE_STANDS) {
    const dist = Math.hypot(pine.x - cam.x, pine.z - cam.z);
    if (dist > 2400) continue;
    const base = projectPoint(cam, pine.x, pine.h, pine.z);
    const tip = projectPoint(cam, pine.x, pine.h + pine.size, pine.z);
    if (!base || !tip) continue;
    const w = clamp(pine.size * 0.34 * base.scale, 0.8, 26);
    ctx.fillStyle = dist > 1500 ? '#47603c' : '#2f4d33';
    ctx.beginPath();
    ctx.moveTo(base.x - w, base.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(base.x + w, base.y);
    ctx.closePath(); ctx.fill();
  }
}
export function drawClouds(ctx, cam, time) {
  const sorted = CLOUD_BANK
    .map((c) => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
    .filter(({ d }) => d < 9500).sort((p, q) => q.d - p.d);
  for (const { c } of sorted) {
    const drift = (time * 6 + c.seed * 40) % 400;
    const center = projectPoint(cam, c.x + drift, c.y, c.z);
    if (!center) continue;
    const r = c.r * center.scale;
    if (r < 6) continue;
    for (let i = 0; i < c.puffs; i++) {
      const ox = (i - (c.puffs - 1) / 2) * r * 0.40;
      const oy = Math.sin(c.seed + i * 2.1) * r * 0.13;
      const pr = r * (0.52 - Math.abs(i - (c.puffs - 1) / 2) * 0.09);
      const grad = ctx.createRadialGradient(center.x + ox, center.y + oy - pr * 0.3, pr * 0.1,
                                            center.x + ox, center.y + oy, pr);
      grad.addColorStop(0, 'rgba(255,238,220,0.62)');
      grad.addColorStop(0.65, 'rgba(246,200,164,0.36)');
      grad.addColorStop(1, 'rgba(240,180,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(center.x + ox, center.y + oy, pr * 1.55, pr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Sky rings: glowing torus hoops; the next one burns amber with a light pillar.
export function drawRings(ctx, cam, rings, nextIndex, time) {
  const ordered = rings.map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.x, ring.z - cam.z) }))
    .sort((p, q) => q.d - p.d);
  for (const { ring, i } of ordered) {
    const isNext = i === nextIndex, done = ring.done;
    const rightX = Math.cos(ring.heading), rightZ = -Math.sin(ring.heading);
    const pts = [];
    for (let s = 0; s <= 36; s++) {
      const a = (s / 36) * Math.PI * 2;
      const px = ring.x + rightX * Math.cos(a) * ring.radius;
      const pz = ring.z + rightZ * Math.cos(a) * ring.radius;
      const py = ring.y + Math.sin(a) * ring.radius;
      pts.push(projectPoint(cam, px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const center = projectPoint(cam, ring.x, ring.y, ring.z);
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
    if (isNext && center) { // beacon pillar so the next objective reads from anywhere
      const ground = projectPoint(cam, ring.x, terrainHeightAt(ring.x, ring.z), ring.z);
      if (ground) {
        const w = clamp(9 * center.scale, 2, 26);
        const grad = ctx.createLinearGradient(0, center.y, 0, ground.y);
        grad.addColorStop(0, 'rgba(255,190,80,0.34)'); grad.addColorStop(1, 'rgba(255,190,80,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(center.x - w / 2, center.y, w, ground.y - center.y);
      }
    }
    const trace = () => { ctx.beginPath(); pts.forEach((p, s) => s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); };
    ctx.lineJoin = 'round';
    ctx.strokeStyle = done ? 'rgba(120,230,160,0.5)' : isNext ? `rgba(255,176,64,${0.35 * pulse})` : 'rgba(64,200,205,0.30)';
    ctx.lineWidth = clamp(15 * (center ? center.scale : 1), 3, 30); trace(); ctx.stroke();
    ctx.strokeStyle = done ? '#7fe6a8' : isNext ? '#ffb040' : '#3fc6cd';
    ctx.lineWidth = clamp(6.5 * (center ? center.scale : 1), 2, 15); trace(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = clamp(2 * (center ? center.scale : 1), 1, 5); trace(); ctx.stroke();
    if (center && center.depth < 3600) { // chevrons point the way through
      ctx.fillStyle = isNext ? '#ffd98a' : 'rgba(160,230,235,0.8)';
      const s = clamp(11 * center.scale, 3, 20);
      ctx.beginPath();
      ctx.moveTo(center.x - s, center.y - s * 0.7); ctx.lineTo(center.x, center.y + s * 0.5);
      ctx.lineTo(center.x + s, center.y - s * 0.7); ctx.lineTo(center.x, center.y - s * 0.05);
      ctx.closePath(); ctx.fill();
    }
  }
}

export function drawDropPads(ctx, cam, pads, time) {
  for (const pad of pads) {
    const gy = terrainHeightAt(pad.x, pad.z);
    const pts = [];
    for (let s = 0; s <= 30; s++) {
      const a = (s / 30) * Math.PI * 2;
      pts.push(projectPoint(cam, pad.x + Math.cos(a) * pad.radius, gy + 1.5, pad.z + Math.sin(a) * pad.radius));
    }
    if (pts.some((p) => !p)) continue;
    const center = projectPoint(cam, pad.x, gy + 2, pad.z);
    ctx.beginPath(); pts.forEach((p, s) => s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.fillStyle = pad.done ? 'rgba(110,230,160,0.20)' : 'rgba(255,176,64,0.18)'; ctx.fill();
    ctx.strokeStyle = pad.done ? '#7fe6a8' : '#ffb040'; ctx.lineWidth = 3; ctx.stroke();
    if (!pad.done && center) {
      const top = projectPoint(cam, pad.x, gy + 150 + Math.sin(time * 3) * 8, pad.z);
      if (top) {
        ctx.strokeStyle = 'rgba(255,190,80,0.55)'; ctx.lineWidth = clamp(5 * center.scale, 1.5, 9);
        ctx.beginPath(); ctx.moveTo(center.x, center.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(top.x, top.y, clamp(7 * center.scale, 2, 11), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}


// Roads stitch city, airfield and coast together so the island reads as inhabited.
export function drawRoads(ctx, cam) {
  const routes = [
    [[120, -1650], [520, -1150], [900, -700], [1030, -560]],
    [[700, -3200], [720, -1600], [700, 0], [760, 1800], [900, 3000]],
    [[-420, -2600], [60, -1900], [120, -1650], [420, -600], [300, 700], [120, 1900]],
  ];
  for (const route of routes) {
    for (let i = 0; i < route.length - 1; i++) {
      const [x1, z1] = route[i], [x2, z2] = route[i + 1];
      const steps = 14;
      let prev = null;
      for (let s = 0; s <= steps; s++) {
        const x = x1 + (x2 - x1) * s / steps, z = z1 + (z2 - z1) * s / steps;
        const p = projectPoint(cam, x, terrainHeightAt(x, z) + 1.2, z);
        if (p && prev && p.depth < 7000) {
          ctx.strokeStyle = 'rgba(74,72,68,0.85)';
          ctx.lineWidth = clamp(11 * p.scale, 1, 13);
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
          ctx.strokeStyle = 'rgba(240,234,210,0.5)';
          ctx.lineWidth = clamp(1.4 * p.scale, 0.5, 2);
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
        prev = p;
      }
    }
  }
}

export function drawPodsAndShadow(ctx, cam, pods, plane) {
  const gy = terrainHeightAt(plane.x, plane.z);
  const shadow = projectPoint(cam, plane.x, gy + 1, plane.z);
  if (shadow && plane.y - gy < 700) {
    const r = clamp(15 * shadow.scale, 3, 60);
    ctx.fillStyle = `rgba(20,26,30,${clamp(0.42 - (plane.y - gy) / 1600, 0.06, 0.42)})`;
    ctx.beginPath(); ctx.ellipse(shadow.x, shadow.y, r * 1.5, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const pod of pods) {
    const p = projectPoint(cam, pod.x, pod.y, pod.z);
    if (!p) continue;
    const s = clamp(7 * p.scale, 2, 22);
    if (!pod.landed) { // parachute canopy
      ctx.fillStyle = '#e86a4e';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 1.7, s * 1.5, s * 0.62, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x - s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
      ctx.moveTo(p.x + s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    ctx.fillStyle = pod.hit ? '#7fe6a8' : '#c9853e';
    ctx.fillRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.95);
    ctx.strokeStyle = '#6e4a22'; ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.4, s * 1.1, s * 0.95);
  }
}
