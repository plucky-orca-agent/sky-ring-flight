// hud.js — flight HUD: compass tape, speed/altitude, objective, minimap, warnings.
import { headingDegrees, altitudeAboveGround } from './flight-model.js';
import { objectiveText, currentTarget } from './missions.js';
import { RUNWAY, CITY, shorelineX } from './terrain.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function panel(ctx, x, y, w, h, alpha = 0.52) {
  ctx.fillStyle = `rgba(10,18,24,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,94,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function bar(ctx, x, y, w, h, value, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (value > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * clamp(value, 0, 1), h, h / 2); ctx.fill(); }
}

// Compass tape across the top with the target bearing bug.
export function drawCompassTape(ctx, plane, target, width) {
  const w = Math.min(520, width * 0.44), x = width / 2 - w / 2, y = 14, h = 44;
  panel(ctx, x, y, w, h, 0.5);
  const hdg = headingDegrees(plane);
  const pxPerDeg = w / 120;
  ctx.textAlign = 'center';
  for (let b = Math.floor((hdg - 70) / 5) * 5; b <= hdg + 70; b += 5) {
    const d = b - hdg;
    const bearing = ((b % 360) + 360) % 360;
    const tx = width / 2 + d * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const major = bearing % 30 === 0;
    ctx.strokeStyle = major ? '#ffe9bd' : 'rgba(216,226,232,0.6)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath(); ctx.moveTo(tx, y + h - 6); ctx.lineTo(tx, y + h - (major ? 17 : 12)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 360: 'N', 90: 'E', 180: 'S', 270: 'W' }[bearing] ?? String(bearing / 10).padStart(2, '0');
      ctx.fillStyle = bearing === 0 || bearing === 360 ? '#ffb040' : '#e8eef2';
      ctx.font = `700 ${label.length === 1 ? 19 : 15}px system-ui, sans-serif`;
      ctx.fillText(label, tx, y + 21);
    }
  }
  // Target bearing diamond.
  const targetBearing = ((Math.atan2(target.x - plane.x, target.z - plane.z) * 180 / Math.PI) % 360 + 360) % 360;
  let rel = targetBearing - hdg;
  if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
  if (Math.abs(rel) < 58) {
    const tx = width / 2 + rel * pxPerDeg;
    ctx.fillStyle = '#ffb040';
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 2); ctx.lineTo(tx - 7, y + h - 13); ctx.lineTo(tx + 7, y + h - 13);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffb040';
  ctx.beginPath();
  ctx.moveTo(width / 2, y + h + 1); ctx.lineTo(width / 2 - 8, y + h - 11); ctx.lineTo(width / 2 + 8, y + h - 11);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, width / 2, y + h + 22);
}

export function drawFlightHud(ctx, game, width, height, time) {
  const { plane, missionState } = game;
  const target = currentTarget(missionState);
  drawCompassTape(ctx, plane, target, width);

  // Mission + score, top-left.
  panel(ctx, 16, 14, 336, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb85e';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(missionState.mission.name, 32, 40);
  ctx.fillStyle = '#f4f7f9';
  const objective = objectiveText(missionState);
  ctx.font = `800 ${objective.length > 24 ? 20 : objective.length > 17 ? 24 : 27}px system-ui, sans-serif`;
  ctx.fillText(objective, 32, 70);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0e8';
  ctx.fillText(`SCORE ${missionState.score.toLocaleString()}   TIME ${formatTime(missionState.elapsed)}`, 32, 96);

  // Speed + altitude tapes as big readable blocks, left and right.
  const bigBlock = (x, label, value, unit, sub) => {
    panel(ctx, x, height * 0.30, 138, 104);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb85e'; ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(label, x + 69, height * 0.30 + 26);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(value, x + 69, height * 0.30 + 70);
    ctx.fillStyle = '#cfe0e8'; ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`${unit} · ${sub}`, x + 69, height * 0.30 + 92);
  };
  const agl = Math.max(0, Math.round(altitudeAboveGround(plane)));
  bigBlock(16, 'AIRSPEED', String(Math.round(plane.speed)), 'KT', plane.stalled ? 'STALL!' : `G ${plane.gLoad.toFixed(1)}`);
  bigBlock(width - 154, 'ALTITUDE', String(Math.round(plane.y)), 'M', `AGL ${agl} m`);

  // Throttle / fuel / hull, bottom-left (cockpit gauges already show these).
  if (game.view !== 'cockpit') {
  const bx = 16, by = height - 128;
  panel(ctx, bx, by, 252, 112);
  ctx.textAlign = 'left';
  const rows = [
    ['THROTTLE', plane.throttle, '#ffb040', `${Math.round(plane.throttle * 100)}%`],
    ['FUEL', plane.fuel / 100, plane.fuel < 22 ? '#ff5a4e' : '#ffd98a', `${Math.round(plane.fuel)}%`],
    ['HULL', plane.hull / 100, plane.hull < 35 ? '#ff5a4e' : '#7fe6a8', `${Math.round(plane.hull)}%`],
  ];
  rows.forEach(([label, value, color, text], i) => {
    const ry = by + 16 + i * 32;
    ctx.fillStyle = '#cfe0e8'; ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(label, bx + 16, ry + 12);
    bar(ctx, bx + 96, ry, 104, 13, value, color);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(text, bx + 206, ry + 12);
  });

  }
  drawMinimap(ctx, game, width, height, time);
  drawTargetMarker(ctx, game, target, width, height, time);

  // Centre message + warnings.
  if (missionState.messageTimer > 0) {
    ctx.textAlign = 'center';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(10,18,24,0.55)';
    const tw = ctx.measureText(missionState.message).width;
    ctx.beginPath(); ctx.roundRect(width / 2 - tw / 2 - 22, height * 0.155, tw + 44, 52, 12); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(missionState.message, width / 2, height * 0.155 + 37);
  }
  const warnings = [];
  if (plane.stalled) warnings.push('STALL — NOSE DOWN, ADD POWER');
  else if (!plane.engineOn && !plane.onGround) warnings.push('ENGINE OUT — GLIDE TO THE RUNWAY');
  else if (plane.fuel < 18 && !plane.onGround) warnings.push('FUEL LOW — HEAD HOME');
  else if (agl < 55 && plane.speed > 74 && !plane.onGround) warnings.push('TERRAIN — PULL UP');
  if (warnings.length && (time % 0.9) < 0.62) {
    ctx.textAlign = 'center';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(120,18,12,0.72)';
    const tw = ctx.measureText(warnings[0]).width;
    ctx.beginPath(); ctx.roundRect(width / 2 - tw / 2 - 20, height * 0.245, tw + 40, 44, 10); ctx.fill();
    ctx.fillStyle = '#ffe2dc';
    ctx.fillText(warnings[0], width / 2, height * 0.245 + 31);
  }
  // View / mute hints, bottom centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(230,238,242,0.75)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`C cockpit · P pause · R restart · M ${game.audio.muted ? 'unmute' : 'mute'}`, width / 2, height - 14);
}

// Edge arrow + distance when the target is off-screen; diamond when visible.
function drawTargetMarker(ctx, game, target, width, height, time) {
  const { plane, camera, project } = game;
  const dist = Math.hypot(target.x - plane.x, target.y - plane.y, target.z - plane.z);
  const p = project(camera, target.x, target.y, target.z);
  ctx.textAlign = 'center';
  if (p && p.x > 60 && p.x < width - 60 && p.y > 80 && p.y < height - 90) {
    const s = 13 + Math.sin(time * 5) * 2.5;
    ctx.strokeStyle = '#ffb040'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s, p.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(`${target.label} ${(dist / 1000).toFixed(1)} km`, p.x, p.y - s - 9);
    return;
  }
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  let rel = bearing - plane.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  const ex = clamp(width / 2 + Math.sin(rel) * width * 0.42, 70, width - 70);
  const ey = clamp(height * 0.42 - Math.cos(rel) * height * 0.26, 110, height - 150);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(rel);
  ctx.fillStyle = '#ffb040';
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`${target.label} ${(dist / 1000).toFixed(1)} km`, ex, ey + 38);
}

// North-up minimap: coast, city, runway, objectives, plane wedge.
export function drawMinimap(ctx, game, width, height, time) {
  const size = game.view === 'cockpit' ? 148 : 172, x = width - size - 16,
        y = game.view === 'cockpit' ? height * 0.30 + 118 : height - size - 16;
  panel(ctx, x, y, size, size, 0.58);
  const scale = size / 7600;
  const toMap = (wx, wz) => [x + size / 2 + (wx - 500) * scale, y + size / 2 - (wz - 100) * scale];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 8); ctx.clip();
  ctx.fillStyle = '#1d5a6b'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#5d7a44';
  ctx.beginPath();
  for (let wz = -3800; wz <= 4000; wz += 260) {
    const [mx, my] = toMap(shorelineX(wz), wz);
    wz === -3800 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  }
  ctx.lineTo(x + size, y); ctx.lineTo(x + size, y + size); ctx.closePath(); ctx.fill();
  const [cityX, cityY] = toMap(CITY.x, CITY.z);
  ctx.fillStyle = '#9a8d7c';
  ctx.beginPath(); ctx.arc(cityX, cityY, CITY.radius * scale * 0.8, 0, Math.PI * 2); ctx.fill();
  const [rwX, rwY1] = toMap(RUNWAY.x, RUNWAY.zMax);
  const [, rwY2] = toMap(RUNWAY.x, RUNWAY.zMin);
  ctx.strokeStyle = '#e8e6da'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(rwX, rwY1); ctx.lineTo(rwX, rwY2); ctx.stroke();
  const { missionState, plane } = game;
  for (const ring of missionState.rings) {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.fillStyle = ring.done ? '#7fe6a8' : ring === missionState.rings[missionState.nextIndex] ? '#ffb040' : '#3fc6cd';
    ctx.beginPath(); ctx.arc(mx, my, ring === missionState.rings[missionState.nextIndex] ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const pad of missionState.pads) {
    const [mx, my] = toMap(pad.x, pad.z);
    ctx.fillStyle = pad.done ? '#7fe6a8' : '#ffb040';
    ctx.fillRect(mx - 4, my - 4, 8, 8);
  }
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#ffb85e'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('EMBER BAY · N ↑', x + 10, y + 19);
}
