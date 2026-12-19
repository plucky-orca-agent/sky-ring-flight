// aircraft-art.js — the Emberwing K-7, drawn from the chase camera: wings, canopy, tail.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Rear-quarter view of a low-wing prop plane, banking with the flight model.
export function drawChaseAircraft(ctx, plane, width, height, time, particles, opts = {}) {
  const cx = width * (opts.xFrac ?? 0.5), cy = height * (opts.yFrac ?? 0.655) - plane.pitch * height * 0.10;
  const span = Math.min(width * 0.345, 450) * (opts.spanScale ?? 1);
  const u = span / 2; // half-span unit
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  const squash = 1 - Math.abs(plane.pitch) * 0.22;
  ctx.scale(1, squash);

  // Wingtip vapor + exhaust particles stream behind in world space, drawn first.
  drawTrailParticles(ctx, particles, width, height);

  const wingGrad = ctx.createLinearGradient(-u, 0, u, 0);
  wingGrad.addColorStop(0, '#8c3b2e'); wingGrad.addColorStop(0.5, '#e86a4e'); wingGrad.addColorStop(1, '#8c3b2e');
  // Main wing: swept, tapered, with amber tips and dark aileron lines.
  for (const side of [-1, 1]) {
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(side * u * 0.10, -u * 0.055);
    ctx.lineTo(side * u * 0.98, u * 0.10);
    ctx.quadraticCurveTo(side * u * 1.02, u * 0.16, side * u * 0.94, u * 0.20);
    ctx.lineTo(side * u * 0.12, u * 0.17);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2a95c'; // tip band
    ctx.beginPath();
    ctx.moveTo(side * u * 0.82, u * 0.082); ctx.lineTo(side * u * 0.98, u * 0.10);
    ctx.quadraticCurveTo(side * u * 1.02, u * 0.16, side * u * 0.94, u * 0.20);
    ctx.lineTo(side * u * 0.80, u * 0.185);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,20,16,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * u * 0.45, u * 0.02); ctx.lineTo(side * u * 0.47, u * 0.175); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * u * 0.68, u * 0.055); ctx.lineTo(side * u * 0.69, u * 0.185); ctx.stroke();
    // Roundel on each wing.
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath(); ctx.ellipse(side * u * 0.60, u * 0.105, u * 0.055, u * 0.030, side * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d7285';
    ctx.beginPath(); ctx.ellipse(side * u * 0.60, u * 0.105, u * 0.032, u * 0.018, side * 0.1, 0, Math.PI * 2); ctx.fill();
  }
  // Fuselage: teal spine tapering to the nose far ahead, cream belly near the tail.
  const bodyGrad = ctx.createLinearGradient(0, -u * 0.34, 0, u * 0.30);
  bodyGrad.addColorStop(0, '#2a8a99'); bodyGrad.addColorStop(0.55, '#1d6a7a'); bodyGrad.addColorStop(1, '#14424f');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -u * 0.36);                                   // spinner, far ahead
  ctx.quadraticCurveTo(u * 0.075, -u * 0.20, u * 0.085, -u * 0.02);
  ctx.quadraticCurveTo(u * 0.09, u * 0.16, u * 0.045, u * 0.27);
  ctx.lineTo(-u * 0.045, u * 0.27);
  ctx.quadraticCurveTo(-u * 0.09, u * 0.16, -u * 0.085, -u * 0.02);
  ctx.quadraticCurveTo(-u * 0.075, -u * 0.20, 0, -u * 0.36);
  ctx.closePath(); ctx.fill();
  // Propeller blur disc at the nose.
  if (plane.engineOn) {
    ctx.fillStyle = 'rgba(240,240,235,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -u * 0.355, u * 0.20, u * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -u * 0.355, u * 0.20, u * 0.045, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#f2a95c';
  ctx.beginPath(); ctx.ellipse(0, -u * 0.35, u * 0.028, u * 0.035, 0, 0, Math.PI * 2); ctx.fill();
  // Canopy: smoked glass with a sunset streak and frame bars.
  const canopyGrad = ctx.createLinearGradient(-u * 0.06, 0, u * 0.06, 0);
  canopyGrad.addColorStop(0, '#10222e'); canopyGrad.addColorStop(0.45, '#7fb6c4');
  canopyGrad.addColorStop(0.62, '#ffd9a0'); canopyGrad.addColorStop(1, '#16242e');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -u * 0.205);
  ctx.quadraticCurveTo(u * 0.062, -u * 0.13, u * 0.058, -u * 0.01);
  ctx.quadraticCurveTo(u * 0.05, u * 0.075, 0, u * 0.085);
  ctx.quadraticCurveTo(-u * 0.05, u * 0.075, -u * 0.058, -u * 0.01);
  ctx.quadraticCurveTo(-u * 0.062, -u * 0.13, 0, -u * 0.205);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,30,38,0.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-u * 0.058, -u * 0.045); ctx.lineTo(u * 0.058, -u * 0.045); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -u * 0.205); ctx.lineTo(0, u * 0.085); ctx.stroke();
  // Cream cheatline + exhaust stubs.
  ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = u * 0.016;
  ctx.beginPath(); ctx.moveTo(-u * 0.082, u * 0.10); ctx.quadraticCurveTo(0, u * 0.15, u * 0.082, u * 0.10); ctx.stroke();
  // Tailplane and fin, closest to camera.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#c4553f';
    ctx.beginPath();
    ctx.moveTo(side * u * 0.03, u * 0.20);
    ctx.lineTo(side * u * 0.34, u * 0.27);
    ctx.lineTo(side * u * 0.33, u * 0.33);
    ctx.lineTo(side * u * 0.03, u * 0.30);
    ctx.closePath(); ctx.fill();
  }
  const finGrad = ctx.createLinearGradient(0, u * 0.02, 0, u * 0.30);
  finGrad.addColorStop(0, '#e86a4e'); finGrad.addColorStop(1, '#a03d2c');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-u * 0.016, u * 0.30);
  ctx.quadraticCurveTo(-u * 0.02, u * 0.10, u * 0.005, u * 0.015);
  ctx.quadraticCurveTo(u * 0.055, u * 0.10, u * 0.045, u * 0.30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4ead2';
  ctx.font = `700 ${Math.round(u * 0.075)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('K7', u * 0.012, u * 0.235);
  // Navigation lights: red port, green starboard, white strobe on the tail.
  const blink = (time % 1.2) < 0.12;
  const lamp = (x, y, color, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  lamp(-u * 0.985, u * 0.145, 'rgba(255,70,60,0.9)', u * 0.018);
  lamp(u * 0.985, u * 0.145, 'rgba(80,255,150,0.9)', u * 0.018);
  if (blink) lamp(0, u * 0.30, 'rgba(255,255,255,0.95)', u * 0.02);
  // Damage smoke when the hull is torn up.
  if (plane.hull < 55 && !plane.crashed) {
    ctx.fillStyle = 'rgba(50,50,55,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc((Math.sin(time * 7 + i) * u * 0.03), u * (0.1 + i * 0.09), u * (0.035 + i * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTrailParticles(ctx, particles, width, height) {
  // Particles live in screen space behind the plane; main.js feeds and ages them.
  for (const p of particles) {
    ctx.fillStyle = p.color.replace('A', String(clamp(p.life, 0, 1) * p.alpha));
    ctx.beginPath(); ctx.arc(p.x - width / 2, p.y - height * 0.655, p.r, 0, Math.PI * 2); ctx.fill();
  }
}
