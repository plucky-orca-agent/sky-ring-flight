// main.js — Emberwing: game state, main loop, event wiring, screenshot scenes.
import { createAircraftState, stepFlightModel, applyScrapeDamage } from './flight-model.js';
import { terrainHeightAt } from './terrain.js';
import { MISSIONS, createMissionState, checkRingPass, dropPod, stepPods, settleScore, objectivesDone } from './missions.js';
import { makeCamera, projectPoint, drawSkyAndSun, drawTerrainMesh, drawRunway, drawCity,
         drawPines, drawClouds, drawRings, drawDropPads, drawPodsAndShadow, drawRoads } from './world-render.js';
import { drawChaseAircraft } from './aircraft-art.js';
import { drawCockpitPanel } from './cockpit.js';
import { drawFlightHud } from './hud.js';
import { drawTitleScreen, drawPauseCard, drawResultScreen } from './screens.js';
import { createInput, readFlightControls } from './input.js';
import { createAudioEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudioEngine();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const game = {
  mode: 'title', selectedMission: 0, view: 'chase', time: 0,
  plane: null, missionState: null, camera: null, project: projectPoint, audio,
  particles: [], clickRegions: [], endTimer: null, stallBeepAt: 0,
  bestScores: loadBestScores(),
};
function loadBestScores() {
  try { return JSON.parse(localStorage.getItem('emberwing-best') || '{}'); } catch { return {}; }
}
function saveBestScore(missionId, score) {
  if (score > (game.bestScores[missionId] || 0)) {
    game.bestScores[missionId] = score;
    try { localStorage.setItem('emberwing-best', JSON.stringify(game.bestScores)); } catch { /* private mode */ }
  }
}

function startSortie(index) {
  const mission = MISSIONS[index];
  game.selectedMission = index;
  game.plane = createAircraftState(mission.spawn);
  game.missionState = createMissionState(mission);
  game.mode = 'flying';
  game.view = 'chase';
  game.particles = [];
  game.endTimer = null;
  say(`${mission.name}. ${mission.tagline}`);
  flashMessage(mission.name + ' — GOOD HUNTING');
}
function flashMessage(text) {
  if (!game.missionState) return;
  game.missionState.message = text;
  game.missionState.messageTimer = 2.6;
}
function say(text) { if (statusLine) statusLine.textContent = text; }

function finishSortie() {
  settleScore(game.missionState, game.plane);
  saveBestScore(game.missionState.mission.id, game.missionState.score);
  game.mode = 'result';
  audio.updateEngine(0, 0, false);
  say(game.plane.crashed ? 'Aircraft lost.' : `Sortie complete. Score ${game.missionState.score}.`);
}

// --- simulation -------------------------------------------------------------
function simulate(dt) {
  const plane = game.plane, state = game.missionState;
  state.elapsed += dt;
  if (state.messageTimer > 0) state.messageTimer -= dt;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const controls = readFlightControls(input);
  const gust = state.mission.id === 'landing'
    ? { x: state.mission.wind.x + Math.sin(game.time * 0.7) * 3.2, z: state.mission.wind.z }
    : state.mission.wind;
  const events = stepFlightModel(plane, controls, dt, gust);
  const scrape = applyScrapeDamage(plane, dt);
  if (scrape !== null && Math.random() < dt * 8) flashMessage('SCRAPING THE TREETOPS!');

  const ringEvent = checkRingPass(state, prev, plane);
  if (ringEvent?.type === 'ring') {
    audio.ringChime(ringEvent.centered);
    burstParticles(ringEvent.ring, ringEvent.centered ? '#ffd98a' : '#7fe6a8');
    flashMessage(ringEvent.centered ? `CENTRE HIT +${ringEvent.points}` : `RING +${ringEvent.points}`);
    if (objectivesDone(state) && state.mission.id !== 'landing') flashMessage('OBJECTIVES DONE — LAND ON RUNWAY 36');
  } else if (ringEvent?.type === 'ring-missed') {
    audio.missBuzz();
    flashMessage('MISSED THE RING — COME AROUND');
  }
  for (const ev of stepPods(state, dt, terrainHeightAt)) {
    if (ev.type === 'pod-hit') {
      audio.podThump(true);
      flashMessage(ev.bullseye ? `BULLSEYE DROP +${ev.points}` : `POD DELIVERED +${ev.points}`);
      if (objectivesDone(state)) flashMessage('ALL PODS AWAY — LAND ON RUNWAY 36');
    } else { audio.podThump(false); flashMessage('POD LOST IN THE FIELDS'); }
  }
  for (const ev of events) {
    if (ev.type === 'landing') { audio.touchdownThud(false); flashMessage('TOUCHDOWN — ROLL OUT'); spawnTouchdownSmoke(); }
    if (ev.type === 'hard-landing') { audio.touchdownThud(true); flashMessage('HARD LANDING! HULL DAMAGED'); spawnTouchdownSmoke(); }
    if (ev.type === 'forced-landing') { audio.touchdownThud(true); flashMessage('FORCED LANDING IN A FIELD'); }
    if (ev.type === 'crash') {
      audio.crashNoise(); spawnCrashFire();
      flashMessage('CRASH');
      game.endTimer = 1.6;
    }
    if (ev.type === 'stopped' && game.endTimer === null) game.endTimer = 0.9;
  }
  if (plane.landed && plane.speed < 14 && game.endTimer === null) game.endTimer = 0.9;
  if (plane.hull <= 0 && !plane.crashed) { plane.crashed = true; audio.crashNoise(); spawnCrashFire(); game.endTimer = 1.6; }
  if (game.endTimer !== null) {
    game.endTimer -= dt;
    if (game.endTimer <= 0) finishSortie();
  }
  if (plane.stalled && game.time > game.stallBeepAt) { audio.stallWarning(); game.stallBeepAt = game.time + 0.85; }
  audio.updateEngine(plane.throttle, plane.speed, plane.engineOn && !plane.crashed);
  spawnTrailParticles(dt);
  stepParticles(dt);
}

// Screen-space particles trailing the aircraft (vapor, smoke, fire, ring sparks).
function spawnTrailParticles(dt) {
  const plane = game.plane;
  if (game.view !== 'chase' || plane.crashed) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const banking = Math.abs(plane.roll) > 0.55 && plane.speed > 70;
  if ((banking || plane.hull < 55) && Math.random() < dt * 42) {
    const side = Math.random() < 0.5 ? -1 : 1;
    game.particles.push({
      x: w / 2 + side * Math.min(w * 0.20, 260) * Math.cos(plane.roll),
      y: h * 0.655 + side * Math.min(w * 0.20, 260) * Math.sin(plane.roll) * 0.8,
      vx: -side * 12, vy: 46 + plane.speed * 0.35, r: 3 + Math.random() * 5,
      life: 1, decay: 1.7, alpha: plane.hull < 55 ? 0.4 : 0.30,
      color: plane.hull < 55 ? 'rgba(60,60,66,A)' : 'rgba(255,244,230,A)',
    });
  }
}
function burstParticles(ring, color) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 190;
    game.particles.push({ x: w / 2, y: h * 0.44, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: 2.5 + Math.random() * 4, life: 1, decay: 1.5, alpha: 0.9,
      color: color === '#ffd98a' ? 'rgba(255,217,138,A)' : 'rgba(127,230,168,A)' });
  }
}
function spawnTouchdownSmoke() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (let i = 0; i < 18; i++)
    game.particles.push({ x: w / 2 + (Math.random() - 0.5) * 160, y: h * 0.72,
      vx: (Math.random() - 0.5) * 130, vy: -30 - Math.random() * 60, r: 8 + Math.random() * 14,
      life: 1, decay: 1.1, alpha: 0.4, color: 'rgba(235,230,220,A)' });
}
function spawnCrashFire() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (let i = 0; i < 46; i++)
    game.particles.push({ x: w / 2 + (Math.random() - 0.5) * 220, y: h * 0.66 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 240, vy: -60 - Math.random() * 190, r: 7 + Math.random() * 20,
      life: 1, decay: 0.8, alpha: 0.75,
      color: Math.random() < 0.5 ? 'rgba(255,140,60,A)' : 'rgba(70,66,66,A)' });
}
function stepParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 9; p.life -= dt * p.decay;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// --- rendering --------------------------------------------------------------
function render() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const plane = game.plane;
  const camera = makeCamera(plane, game.mode === 'title' ? 'chase' : game.view, width, height);
  game.camera = camera;
  drawSkyAndSun(ctx, camera, game.time);
  drawTerrainMesh(ctx, camera, plane);
  drawRoads(ctx, camera);
  drawRunway(ctx, camera, game.time);
  drawCity(ctx, camera);
  drawPines(ctx, camera);
  if (game.missionState && game.mode !== 'title') {
    drawDropPads(ctx, camera, game.missionState.pads, game.time);
    drawRings(ctx, camera, game.missionState.rings, game.missionState.nextIndex, game.time);
    drawPodsAndShadow(ctx, camera, game.missionState.pods, plane);
  }
  drawClouds(ctx, camera, game.time);
  if (game.mode !== 'title') {
    if (game.view === 'cockpit') drawCockpitPanel(ctx, plane, width, height, game.time);
    else drawChaseAircraft(ctx, plane, width, height, game.time, game.particles);
    if (game.mode === 'flying' || game.mode === 'paused') drawFlightHud(ctx, game, width, height, game.time);
  } else {
    drawChaseAircraft(ctx, plane, width, height, game.time, game.particles, { yFrac: 0.47, xFrac: 0.63, spanScale: 0.82 });
  }
  if (game.mode === 'title') game.clickRegions = drawTitleScreen(ctx, game, width, height, game.time);
  else if (game.mode === 'paused') drawPauseCard(ctx, game, width, height);
  else if (game.mode === 'result') game.clickRegions = drawResultScreen(ctx, game, width, height, game.time);
}

// --- input actions ----------------------------------------------------------
function handleKeys() {
  const pressed = input.justPressed;
  if (pressed.size) audio.ensureStarted();
  if (game.mode === 'title') {
    if (pressed.has('Digit1')) game.selectedMission = 0;
    if (pressed.has('Digit2')) game.selectedMission = 1;
    if (pressed.has('Digit3')) game.selectedMission = 2;
    if (pressed.has('Enter') || pressed.has('Space')) startSortie(game.selectedMission);
  } else if (game.mode === 'flying') {
    if (pressed.has('KeyC') || pressed.has('KeyV')) game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    if (pressed.has('KeyP') || pressed.has('Escape')) game.mode = 'paused';
    if (pressed.has('KeyR')) startSortie(game.selectedMission);
    if (pressed.has('Space') && game.missionState.mission.id === 'delivery' && !game.plane.onGround) {
      dropPod(game.missionState, game.plane);
      audio.podWhistle();
      flashMessage('POD AWAY');
    }
  } else if (game.mode === 'paused') {
    if (pressed.has('KeyP') || pressed.has('Escape')) game.mode = 'flying';
    if (pressed.has('KeyR')) startSortie(game.selectedMission);
    if (pressed.has('KeyQ')) toTitle();
  } else if (game.mode === 'result') {
    if (pressed.has('KeyR') || pressed.has('Enter')) startSortie(game.selectedMission);
    if (pressed.has('KeyQ') || pressed.has('Escape')) toTitle();
  }
  if (pressed.has('KeyM')) flashMessage(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
  pressed.clear();
  if (input.clicked) {
    audio.ensureStarted();
    const { x, y } = input.clicked;
    input.clicked = null;
    for (const region of game.clickRegions) {
      if (x >= region.x && x <= region.x + region.w && y >= region.y && y <= region.y + region.h) {
        audio.click();
        if (region.action === 'mission') {
          if (game.selectedMission === region.index) startSortie(region.index);
          else game.selectedMission = region.index;
        }
        if (region.action === 'start') startSortie(game.selectedMission);
        if (region.action === 'restart') startSortie(game.selectedMission);
        if (region.action === 'menu') toTitle();
        break;
      }
    }
  }
}
function toTitle() {
  game.mode = 'title';
  setupTitleFlight();
  audio.updateEngine(0, 0, false);
}
function setupTitleFlight() {
  game.plane = createAircraftState({ x: -260, y: 430, z: -2650, heading: 0.34, speed: 84, throttle: 0.7 });
  game.plane.roll = -0.20;
  game.missionState = createMissionState(MISSIONS[0]);
  game.missionState.nextIndex = 1;
}

// --- deterministic screenshot scenes ----------------------------------------
function setupShotScene(shot) {
  if (shot === 'title') { toTitle(); game.time = 4.2; return; }
  if (shot === 'cockpit') {
    startSortie(2);
    Object.assign(game.plane, { x: 1038, y: 118, z: -985, heading: 0.015, pitch: -0.055, roll: 0.03,
                                speed: 64, throttle: 0.34, fuel: 71, hull: 100 });
    game.missionState.nextIndex = 3;
    game.missionState.rings.forEach((r) => { r.done = true; });
    game.missionState.ringScore = 3000; game.missionState.score = 3000;
    game.missionState.elapsed = 58;
    game.missionState.message = 'CLEARED TO LAND — RUNWAY 36';
    game.missionState.messageTimer = 3;
    game.view = 'cockpit';
    game.time = 7.3;
    return;
  }
  if (shot === 'result') {
    startSortie(0);
    const state = game.missionState;
    state.rings.forEach((r) => { r.done = true; });
    state.nextIndex = 8; state.ringScore = 11000; state.elapsed = 128; state.centerHits = 3;
    Object.assign(game.plane, { x: 1056, y: 28.2, z: 120, heading: 0, pitch: 0, roll: 0,
                                speed: 12, throttle: 0.05, fuel: 46, hull: 96, onGround: true, landed: true });
    game.plane.touchdown = { quality: 0.88, verticalSpeed: -2.4, speed: 58, centerOffset: 6, onRunway: true };
    settleScore(state, game.plane);
    game.bestScores = { rings: 14250 };
    game.mode = 'result';
    game.time = 9.1;
    return;
  }
  // cover: banked toward the amber ring over coast, river and city
  startSortie(0);
  Object.assign(game.plane, { x: 520, y: 368, z: -940, heading: -0.40, pitch: 0.04, roll: -0.42,
                              speed: 92, throttle: 0.78, fuel: 82, hull: 100, gLoad: 1.14 });
  const state = game.missionState;
  state.rings[0].done = true;
  state.nextIndex = 1;
  state.rings[1].x = 210; state.rings[1].y = 438; state.rings[1].z = -300; state.rings[1].heading = -0.40;
  state.ringScore = 2000; state.score = 2000; state.elapsed = 34; state.centerHits = 1;
  state.message = 'CENTRE HIT +2000';
  state.messageTimer = 3;
  game.view = 'chase';
  game.time = 5.6;
}

// --- boot + loop --------------------------------------------------------------
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
if (shotMode) setupShotScene(shotMode);
else toTitle();

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!shotMode) {
    handleKeys();
    if (game.mode === 'flying') { game.time += dt; simulate(dt); }
    else if (game.mode === 'title') {
      game.time += dt;
      // Attract flight: gentle circuit over the bay behind the title.
      const plane = game.plane;
      plane.heading += dt * 0.045;
      plane.roll = -0.24 + Math.sin(game.time * 0.4) * 0.08;
      plane.x += Math.sin(plane.heading) * plane.speed * dt;
      plane.z += Math.cos(plane.heading) * plane.speed * dt;
      plane.y = 430 + Math.sin(game.time * 0.3) * 26;
      stepParticles(dt);
    } else if (game.mode === 'result') { game.time += dt; stepParticles(dt); }
  }
  render();
}
requestAnimationFrame(frame);
