// screens.js — title + mission select, pause card, and the sortie debrief.
import { MISSIONS } from './missions.js';
import { formatTime } from './hud.js';

function dim(ctx, width, height, alpha) {
  ctx.fillStyle = `rgba(8,14,20,${alpha})`;
  ctx.fillRect(0, 0, width, height);
}
function card(ctx, x, y, w, h, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, cy); line = word; cy += lineHeight; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

export function drawTitleScreen(ctx, game, width, height, time) {
  dim(ctx, width, height, 0.30);
  const regions = [];
  ctx.textAlign = 'left';
  // Eyebrow + title block, upper left over the live island.
  ctx.fillStyle = '#ffb85e';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('EMBER BAY FLYING CLUB · EST. DUSK', width * 0.055, height * 0.115);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(Math.min(92, width * 0.072))}px system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillText('EMBERWING', width * 0.05, height * 0.115 + Math.min(92, width * 0.072));
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Sky Ring Flight — one plane, three sorties, last light', width * 0.055, height * 0.115 + Math.min(92, width * 0.072) + 38);

  // Mission cards along the bottom.
  const cardW = Math.min(372, width * 0.29), cardH = 196, gap = 22;
  const totalW = cardW * 3 + gap * 2;
  const startX = (width - totalW) / 2, cardY = height - cardH - 92;
  const icons = ['◎', '▣', '✈'];
  MISSIONS.forEach((mission, i) => {
    const x = startX + i * (cardW + gap);
    const selected = game.selectedMission === i;
    card(ctx, x, cardY, cardW, cardH,
         selected ? 'rgba(24,38,48,0.94)' : 'rgba(12,22,30,0.82)',
         selected ? '#ffb040' : 'rgba(255,184,94,0.35)');
    if (selected) { ctx.fillStyle = '#ffb040'; ctx.fillRect(x + 18, cardY, 54, 5); }
    ctx.fillStyle = selected ? '#ffb040' : '#8fb6c4';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(icons[i], x + 20, cardY + 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText(mission.name, x + 62, cardY + 46);
    ctx.fillStyle = '#ffd98a';
    ctx.font = '600 16.5px system-ui, sans-serif';
    wrapText(ctx, mission.tagline, x + 20, cardY + 78, cardW - 40, 22);
    ctx.fillStyle = '#cfe0e8';
    ctx.font = '500 15px system-ui, sans-serif';
    wrapText(ctx, mission.detail, x + 20, cardY + 128, cardW - 40, 20);
    const best = game.bestScores[mission.id];
    ctx.fillStyle = '#8fb6c4';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(best ? `BEST ${best.toLocaleString()} · KEY ${i + 1}` : `KEY ${i + 1} · PAR ${formatTime(mission.parTime)}`,
                 x + 20, cardY + cardH - 16);
    regions.push({ x: x / width, y: cardY / height, w: cardW / width, h: cardH / height, action: 'mission', index: i });
  });

  // Launch button + controls strip.
  const btnW = 320, btnH = 54, btnX = width / 2 - btnW / 2, btnY = height - 88;
  const pulse = 0.9 + 0.1 * Math.sin(time * 3.2);
  ctx.fillStyle = `rgba(232,106,78,${pulse})`;
  ctx.beginPath(); ctx.roundRect(btnX, btnY, btnW, btnH, 28); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAKE OFF  ⏎', width / 2, btnY + 36);
  regions.push({ x: btnX / width, y: btnY / height, w: btnW / width, h: btnH / height, action: 'start' });
  ctx.fillStyle = 'rgba(240,246,249,0.92)';
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillText('W/S throttle · ↑↓ pitch · A/D or ←→ bank · mouse steers · SPACE drop pod · C cockpit · P pause',
               width / 2, height - 12);
  return regions;
}

export function drawPauseCard(ctx, game, width, height) {
  dim(ctx, width, height, 0.55);
  const w = 460, h = 330, x = width / 2 - w / 2, y = height / 2 - h / 2;
  card(ctx, x, y, w, h, 'rgba(14,24,32,0.96)', '#ffb040');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb85e'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(game.missionState.mission.name, width / 2, y + 52);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', width / 2, y + 102);
  ctx.fillStyle = '#cfe0e8'; ctx.font = '600 18px system-ui, sans-serif';
  const lines = ['P / Esc — resume flight', 'R — restart sortie', 'C — cockpit / chase view',
                 'M — sound on / off', 'Q — back to mission select'];
  lines.forEach((line, i) => ctx.fillText(line, width / 2, y + 152 + i * 34));
  return [];
}

export function drawResultScreen(ctx, game, width, height, time) {
  dim(ctx, width, height, 0.48);
  const regions = [];
  const state = game.missionState, plane = game.plane;
  const w = Math.min(640, width * 0.56), h = Math.min(560, height * 0.86);
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  card(ctx, x, y, w, h, 'rgba(13,23,31,0.97)', plane.crashed ? '#ff5a4e' : '#ffb040');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb85e'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`DEBRIEF · ${state.mission.name}`, width / 2, y + 44);
  const headline = plane.crashed ? 'AIRCRAFT LOST'
    : state.objectivesComplete && plane.touchdown?.onRunway ? 'SORTIE COMPLETE'
    : plane.touchdown?.onRunway ? 'HOME SAFE — OBJECTIVES SHORT'
    : 'FORCED LANDING';
  ctx.fillStyle = plane.crashed ? '#ff8a7a' : '#ffffff';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(headline, width / 2, y + 92);
  const sub = plane.crashed
    ? 'The bay keeps another Emberwing. The club forgives; the scoreboard does not.'
    : plane.touchdown
      ? `Touchdown ${Math.abs(plane.touchdown.verticalSpeed).toFixed(1)} m/s at ${Math.round(plane.touchdown.speed)} kt` +
        (plane.touchdown.onRunway ? `, ${Math.round(plane.touchdown.centerOffset)} m off centreline.` : ' in a field.')
      : '';
  ctx.fillStyle = '#cfe0e8'; ctx.font = '500 16.5px system-ui, sans-serif';
  wrapText(ctx, sub, width / 2, y + 122, w - 90, 22);

  // Score breakdown rows with bars.
  const rows = [
    [state.mission.id === 'delivery' ? 'Supply pods' : 'Rings / gates', state.mission.id === 'delivery' ? state.dropScore : state.ringScore],
    ['Landing', state.landingScore],
    ['Time bonus', state.timeBonus],
    ['Brought her home (hull + fuel)', state.careBonus || 0],
  ];
  const maxRow = Math.max(2000, ...rows.map((r) => r[1]));
  let ry = y + 168;
  ctx.textAlign = 'left';
  for (const [label, value] of rows) {
    ctx.fillStyle = '#e8eef2'; ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(label, x + 46, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(value.toLocaleString(), x + w - 46, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(x + 46, ry + 9, w - 92, 9, 4); ctx.fill();
    if (value > 0) {
      ctx.fillStyle = '#ffb040';
      ctx.beginPath(); ctx.roundRect(x + 46, ry + 9, (w - 92) * (value / maxRow), 9, 4); ctx.fill();
    }
    ry += 52;
  }
  // Total + grade stamp.
  ctx.strokeStyle = 'rgba(255,184,94,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x + 46, ry - 8); ctx.lineTo(x + w - 46, ry - 8); ctx.stroke();
  ctx.fillStyle = '#cfe0e8'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`TOTAL · ${formatTime(state.elapsed)} FLOWN`, x + 46, ry + 30);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(state.score.toLocaleString(), x + 46, ry + 80);
  const best = game.bestScores[state.mission.id] || 0;
  ctx.fillStyle = '#8fb6c4'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(state.score >= best && state.score > 0 ? 'NEW CLUB BEST' : `CLUB BEST ${best.toLocaleString()}`, x + 46, ry + 106);
  // Grade seal.
  const gx = x + w - 108, gy = ry + 52;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(-0.14);
  ctx.strokeStyle = plane.crashed ? '#ff5a4e' : '#ffb040'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 43, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = plane.crashed ? '#ff8a7a' : '#ffd98a';
  ctx.font = '900 58px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(state.grade || 'D', 0, 21);
  ctx.restore();

  // Buttons.
  const btnY = y + h - 72, btnW = 250, btnH = 50;
  const button = (bx, label, action, primary) => {
    ctx.fillStyle = primary ? '#e86a4e' : 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.roundRect(bx, btnY, btnW, btnH, 25); ctx.fill();
    if (!primary) { ctx.strokeStyle = 'rgba(255,184,94,0.5)'; ctx.lineWidth = 1.6; ctx.stroke(); }
    ctx.fillStyle = '#ffffff'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, bx + btnW / 2, btnY + 33);
    regions.push({ x: bx / width, y: btnY / height, w: btnW / width, h: btnH / height, action });
  };
  button(width / 2 - btnW - 14, 'FLY AGAIN  R', 'restart', true);
  button(width / 2 + 14, 'MISSIONS  Q', 'menu', false);
  return regions;
}
