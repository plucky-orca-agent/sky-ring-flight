// cockpit.js — lit instrument panel: attitude, speed, altimeter, heading, engine gauges.
import { headingDegrees, STALL_SPEED } from './flight-model.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function gaugeBezel(ctx, x, y, r, label) {
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, '#2c343c'); grad.addColorStop(0.8, '#161c22'); grad.addColorStop(1, '#05080b');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a545e'; ctx.lineWidth = Math.max(2, r * 0.05); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,110,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, r * 0.93, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
  ctx.fillStyle = '#ffb85e';
  ctx.font = `600 ${Math.max(9, r * 0.20)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.62);
}
function needle(ctx, x, y, r, angle, color = '#ffd98a') {
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, r * 0.055); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.16, y - Math.sin(angle) * r * 0.16);
  ctx.lineTo(x + Math.cos(angle) * r * 0.78, y + Math.sin(angle) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, Math.PI * 2); ctx.fill();
}
function dialTicks(ctx, x, y, r, count, startAngle, sweep, labels = null, labelEvery = 1) {
  ctx.fillStyle = '#d8e2e8'; ctx.strokeStyle = '#d8e2e8';
  ctx.font = `600 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    const major = i % labelEvery === 0;
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (major ? 0.74 : 0.82), y + Math.sin(a) * r * (major ? 0.74 : 0.82));
    ctx.lineTo(x + Math.cos(a) * r * 0.90, y + Math.sin(a) * r * 0.90);
    ctx.stroke();
    if (labels && major) ctx.fillText(labels[i / labelEvery] ?? '', x + Math.cos(a) * r * 0.57, y + Math.sin(a) * r * 0.57);
  }
  ctx.textBaseline = 'alphabetic';
}

// Artificial horizon: sky/ground ball that pitches and banks with the plane.
function drawAttitudeIndicator(ctx, x, y, r, plane) {
  gaugeBezel(ctx, x, y, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.90, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.7, 0.7) * r * 1.15;
  ctx.fillStyle = '#3d7ea6'; ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a5c38'; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#f4ead2'; ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  ctx.strokeStyle = 'rgba(244,234,210,0.75)'; ctx.lineWidth = 2;
  for (const d of [-0.35, -0.18, 0.18, 0.35]) {
    const ly = pitchPx - d * r * 1.15, w = r * (Math.abs(d) > 0.3 ? 0.34 : 0.22);
    ctx.beginPath(); ctx.moveTo(-w, ly); ctx.lineTo(w, ly); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank pointer.
  ctx.strokeStyle = '#ffb040'; ctx.lineWidth = Math.max(3, r * 0.07); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x - r * 0.18, y + r * 0.13);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.18, y + r * 0.13);
  ctx.stroke();
  ctx.fillStyle = '#ffb040';
  ctx.beginPath(); ctx.arc(x, y, r * 0.055, 0, Math.PI * 2); ctx.fill();
  const ba = -Math.PI / 2 - plane.roll;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(ba) * r * 0.97, y + Math.sin(ba) * r * 0.97);
  ctx.lineTo(x + Math.cos(ba + 0.16) * r * 0.80, y + Math.sin(ba + 0.16) * r * 0.80);
  ctx.lineTo(x + Math.cos(ba - 0.16) * r * 0.80, y + Math.sin(ba - 0.16) * r * 0.80);
  ctx.closePath(); ctx.fill();
}

export function drawCockpitPanel(ctx, plane, width, height, time) {
  const panelTop = height * 0.635;
  // Canopy frame pillars and glareshield.
  ctx.fillStyle = '#131a20';
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, height * 0.30); ctx.lineTo(width * 0.055, height * 0.34);
  ctx.lineTo(width * 0.10, panelTop); ctx.lineTo(width * 0.90, panelTop);
  ctx.lineTo(width * 0.945, height * 0.34); ctx.lineTo(width, height * 0.30); ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
  const panelGrad = ctx.createLinearGradient(0, panelTop, 0, height);
  panelGrad.addColorStop(0, '#232c34'); panelGrad.addColorStop(0.25, '#1a2129'); panelGrad.addColorStop(1, '#0d1218');
  ctx.fillStyle = panelGrad;
  ctx.fillRect(width * 0.055, panelTop, width * 0.89, height - panelTop);
  ctx.fillStyle = 'rgba(255,184,94,0.20)';
  ctx.fillRect(width * 0.055, panelTop, width * 0.89, 3);
  // Rivets along the panel edge.
  ctx.fillStyle = '#57636e';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.arc(width * 0.075 + i * width * 0.0335, panelTop + 12, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // Nose cowling visible ahead, low centre.
  ctx.fillStyle = '#1d6a7a';
  ctx.beginPath();
  ctx.ellipse(width / 2, panelTop + 4, width * 0.085, height * 0.045, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,160,0.5)';
  ctx.beginPath();
  ctx.ellipse(width / 2 - width * 0.02, panelTop - height * 0.018, width * 0.03, height * 0.012, -0.2, 0, Math.PI * 2); ctx.fill();

  const gy = height * 0.82, gr = Math.min(height * 0.116, width * 0.078);
  const cx = width / 2;
  // Airspeed (left), attitude (centre), altimeter (right) — the classic six-pack row.
  const speedX = cx - gr * 2.32, altX = cx + gr * 2.32;
  gaugeBezel(ctx, speedX, gy, gr, 'KNOTS');
  dialTicks(ctx, speedX, gy, gr, 16, Math.PI * 0.75, Math.PI * 1.5,
            ['0', '20', '40', '60', '80', '100', '120', '140', '160'], 2);
  ctx.strokeStyle = '#ff5a4e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(speedX, gy, gr * 0.84, Math.PI * 0.75, Math.PI * 0.75 + (STALL_SPEED / 160) * Math.PI * 1.5); ctx.stroke();
  needle(ctx, speedX, gy, gr, Math.PI * 0.75 + clamp(plane.speed / 160, 0, 1) * Math.PI * 1.5);
  drawAttitudeIndicator(ctx, cx, gy, gr * 1.08, plane);
  gaugeBezel(ctx, altX, gy, gr, 'ALT · M');
  dialTicks(ctx, altX, gy, gr, 10, -Math.PI / 2, Math.PI * 2,
            ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ''], 1);
  needle(ctx, altX, gy, gr, -Math.PI / 2 + ((plane.y % 1000) / 1000) * Math.PI * 2);
  needle(ctx, altX, gy, gr * 0.62, -Math.PI / 2 + ((plane.y % 10000) / 10000) * Math.PI * 2, '#ffb85e');
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.round(gr * 0.34)}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(plane.y)), altX, gy + gr * 0.36);

  // Heading gyro + throttle/fuel/hull small gauges on the wings of the panel.
  const smallR = gr * 0.62, sy = height * 0.80;
  const hdgX = width * 0.122;
  gaugeBezel(ctx, hdgX, sy, smallR, '');
  const hdg = headingDegrees(plane);
  const cards = ['N', 'E', 'S', 'W'];
  ctx.font = `700 ${Math.round(smallR * 0.34)}px system-ui, sans-serif`;
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + (i * 90 - hdg) * Math.PI / 180;
    ctx.fillStyle = i === 0 ? '#ffb040' : '#d8e2e8';
    ctx.fillText(cards[i], hdgX + Math.cos(a) * smallR * 0.70, sy + Math.sin(a) * smallR * 0.70 + smallR * 0.12);
  }
  ctx.fillStyle = '#ffb040';
  ctx.beginPath();
  ctx.moveTo(hdgX, sy - smallR * 0.92); ctx.lineTo(hdgX - 6, sy - smallR * 0.72); ctx.lineTo(hdgX + 6, sy - smallR * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.round(smallR * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(String(hdg).padStart(3, '0') + '°', hdgX, sy + smallR * 0.15);
  ctx.fillStyle = '#ffb85e'; ctx.font = `600 ${Math.max(9, smallR * 0.30)}px system-ui, sans-serif`;
  ctx.fillText('HEADING', hdgX, sy + smallR + 20);

  const smallGauge = (x, label, value, color, warn) => {
    gaugeBezel(ctx, x, sy, smallR, label);
    dialTicks(ctx, x, sy, smallR, 4, Math.PI * 0.75, Math.PI * 1.5, ['0', '', '½', '', 'F'], 1);
    needle(ctx, x, sy, smallR, Math.PI * 0.75 + clamp(value, 0, 1) * Math.PI * 1.5, warn ? '#ff5a4e' : color);
  };
  smallGauge(width * 0.902, 'FUEL', plane.fuel / 100, '#ffd98a', plane.fuel < 22);
  smallGauge(width * 0.798, 'HULL', plane.hull / 100, '#7fe6a8', plane.hull < 35);

  // Throttle quadrant + warning lamps.
  const tqX = width * 0.222, tqY = height * 0.905, tqH = height * 0.135;
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(tqX - 13, tqY - tqH, 26, tqH + 12);
  ctx.strokeStyle = '#4a545e'; ctx.strokeRect(tqX - 13, tqY - tqH, 26, tqH + 12);
  ctx.fillStyle = '#ffb85e';
  ctx.font = `600 ${Math.round(height * 0.018)}px system-ui, sans-serif`;
  ctx.fillText('THR', tqX, tqY + 30);
  const leverY = tqY - plane.throttle * tqH;
  ctx.strokeStyle = '#c8d2da'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(tqX, tqY + 6); ctx.lineTo(tqX, leverY); ctx.stroke();
  ctx.fillStyle = '#e86a4e';
  ctx.beginPath(); ctx.arc(tqX, leverY, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(tqX - 3, leverY - 3, 4, 0, Math.PI * 2); ctx.fill();

  const lamp = (x, label, on, color) => {
    ctx.fillStyle = on ? color : '#2a323a';
    ctx.beginPath();
    const w = width * 0.052, h = height * 0.032;
    ctx.roundRect(x - w / 2, height * 0.652, w, h, 5); ctx.fill();
    ctx.fillStyle = on ? '#1a1206' : '#6a7682';
    ctx.font = `700 ${Math.round(height * 0.019)}px system-ui, sans-serif`;
    ctx.fillText(label, x, height * 0.652 + h * 0.68);
  };
  const flash = (time % 0.8) < 0.45;
  lamp(cx - width * 0.085, 'STALL', plane.stalled && flash, '#ff5a4e');
  lamp(cx, 'FUEL LOW', plane.fuel < 22 && flash, '#ffb040');
  lamp(cx + width * 0.085, 'GEAR ✓', plane.onGround || plane.y < 420, '#7fe6a8');

  // Gunsight-style flight path marker in the windscreen.
  ctx.strokeStyle = 'rgba(127,230,168,0.85)'; ctx.lineWidth = 2.4;
  const fx = width / 2, fy = height * 0.44;
  ctx.beginPath(); ctx.arc(fx, fy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fx - 34, fy); ctx.lineTo(fx - 20, fy);
  ctx.moveTo(fx + 20, fy); ctx.lineTo(fx + 34, fy);
  ctx.moveTo(fx, fy - 30); ctx.lineTo(fx, fy - 20);
  ctx.stroke();
}
