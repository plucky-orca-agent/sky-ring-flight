// flight-model.js — arcade flight dynamics: throttle, banked turns, stall, fuel, damage.
import { terrainHeightAt, isOverRunway, RUNWAY } from './terrain.js';

export const STALL_SPEED = 36;        // knots-ish units used across the HUD
export const MAX_SPEED = 148;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createAircraftState(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading || 0, pitch: spawn.pitch || 0, roll: 0,
    speed: spawn.speed || 72, throttle: spawn.throttle ?? 0.62,
    fuel: 100, hull: 100, verticalSpeed: 0, gLoad: 1,
    stalled: false, onGround: false, crashed: false, landed: false,
    touchdown: null, engineOn: true,
  };
}
export function headingDegrees(plane) {
  const deg = Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
  return deg === 0 ? 360 : deg;
}
export function forwardVector(plane) {
  const cp = Math.cos(plane.pitch);
  return { x: Math.sin(plane.heading) * cp, y: Math.sin(plane.pitch), z: Math.cos(plane.heading) * cp };
}
export function altitudeAboveGround(plane) { return plane.y - terrainHeightAt(plane.x, plane.z); }

// One physics step. controls: {pitchInput, rollInput, throttleDelta} each roughly -1..1.
export function stepFlightModel(plane, controls, dt, wind = { x: 0, z: 0 }) {
  if (plane.crashed) return [];
  const events = [];
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) { plane.fuel = 0; plane.engineOn = false; }
  const thrust = plane.engineOn ? plane.throttle : 0;

  // Control authority grows with airspeed; a slow wing answers mushily, then stalls.
  const authority = clamp(plane.speed / 78, 0.32, 1.25);
  const pitchRate = controls.pitchInput * 0.62 * authority;
  plane.pitch = clamp(plane.pitch + pitchRate * dt, -0.72, 0.66);
  if (Math.abs(controls.pitchInput) < 0.05 && !plane.onGround)
    plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 0.35); // gentle self-trim
  const rollTarget = controls.rollInput * 1.05;
  plane.roll += (rollTarget - plane.roll) * Math.min(1, dt * (2.6 * authority + 0.7));
  plane.gLoad = 1 / Math.max(0.42, Math.cos(plane.roll));

  // Banked turn: heading rate follows tan(roll), eased at high speed so turns stay honest.
  if (!plane.onGround) {
    const turnRate = Math.tan(plane.roll) * 9.81 / Math.max(30, plane.speed * 0.92);
    plane.heading = wrapAngle(plane.heading + clamp(turnRate, -0.85, 0.85) * dt);
  } else {
    plane.heading = wrapAngle(plane.heading + controls.rollInput * dt * 0.22 * clamp(plane.speed / 30, 0, 1));
    plane.roll *= Math.max(0, 1 - dt * 6);
    plane.pitch *= Math.max(0, 1 - dt * 5);
  }

  // Energy: engine pushes, drag and climbing bleed speed, diving buys it back.
  const drag = 0.0052 * plane.speed * plane.speed / 10 + Math.abs(plane.roll) * 2.1;
  const accel = thrust * 15.5 - drag - Math.sin(plane.pitch) * 21 - (plane.onGround ? 3 + plane.speed * 0.10 : 0);
  plane.speed = clamp(plane.speed + accel * dt, 0, MAX_SPEED + 26);

  // Stall hysteresis: once stalled, require a few knots of margin before
  // clearing, so the warning and nose-drop do not flicker at the threshold.
  const stallLimit = plane.stalled ? STALL_SPEED + 6 : STALL_SPEED;
  plane.stalled = !plane.onGround && plane.speed < stallLimit && plane.pitch > -0.12;
  if (plane.stalled) {
    plane.pitch = clamp(plane.pitch - dt * 0.85, -0.72, 0.66); // nose drops on its own
    plane.roll += Math.sin(performance.now() * 0.02) * dt * 0.35;
  }
  const sink = plane.stalled ? (STALL_SPEED - plane.speed) * 0.55 : 0;
  const fwd = forwardVector(plane);
  const liftSink = plane.speed < 62 && !plane.onGround ? (62 - plane.speed) * 0.14 : 0;
  plane.verticalSpeed = fwd.y * plane.speed - sink - liftSink;
  plane.x += (fwd.x * plane.speed + wind.x) * dt;
  plane.z += (fwd.z * plane.speed + wind.z) * dt;
  plane.y += plane.verticalSpeed * dt;
  plane.y = Math.min(plane.y, 2400);

  if (plane.engineOn && !plane.onGround) plane.fuel = Math.max(0, plane.fuel - dt * (0.16 + thrust * 0.62));
  else if (plane.engineOn) plane.fuel = Math.max(0, plane.fuel - dt * 0.08);

  // Ground contact: runway landing, forced landing, or crash — decided by how you arrive.
  const ground = terrainHeightAt(plane.x, plane.z);
  const takingOff = plane.pitch > 0.16 && plane.speed > 58;
  if (plane.y <= ground + (plane.onGround ? 9 : 2.2) && !takingOff) {
    plane.y = ground + 2.2;
    if (!plane.onGround) events.push(...judgeTouchdown(plane, ground));
    plane.onGround = true;
    plane.verticalSpeed = 0;
    if (plane.speed < 4 && plane.landed) events.push({ type: 'stopped' });
  } else if (plane.y > ground + 6) {
    plane.onGround = false;
  }
  return events;
}

function judgeTouchdown(plane, ground) {
  const onRunway = isOverRunway(plane.x, plane.z, 6);
  const headingError = Math.min(Math.abs(wrapAngle(plane.heading - RUNWAY.heading)),
                                 Math.abs(wrapAngle(plane.heading - RUNWAY.heading - Math.PI)));
  const gentle = plane.verticalSpeed > -11 && Math.abs(plane.roll) < 0.5;
  if (onRunway && gentle && plane.speed < 98 && headingError < 0.42) {
    plane.landed = true;
    const centerOffset = Math.abs(plane.x - RUNWAY.x);
    plane.touchdown = {
      quality: clamp(1 - Math.abs(plane.verticalSpeed) / 13 - centerOffset / 130
                     - Math.max(0, plane.speed - 62) / 150 - headingError * 0.5, 0.08, 1),
      verticalSpeed: plane.verticalSpeed, speed: plane.speed, centerOffset, onRunway: true,
    };
    if (plane.verticalSpeed < -7.5) { plane.hull -= 14; return [{ type: 'hard-landing' }]; }
    return [{ type: 'landing' }];
  }
  if (!onRunway && gentle && plane.speed < 66 && ground > 3) {
    plane.landed = true; plane.hull = Math.max(8, plane.hull - 34);
    plane.touchdown = { quality: 0.22, verticalSpeed: plane.verticalSpeed, speed: plane.speed,
                         centerOffset: 999, onRunway: false };
    return [{ type: 'forced-landing' }];
  }
  plane.crashed = true; plane.hull = 0;
  plane.touchdown = { quality: 0, verticalSpeed: plane.verticalSpeed, speed: plane.speed,
                       centerOffset: Math.abs(plane.x - RUNWAY.x), onRunway };
  return [{ type: 'crash' }];
}

export function applyScrapeDamage(plane, dt) {
  // Skimming treetops and rooftops at speed tears the airframe up.
  const clearance = altitudeAboveGround(plane);
  if (!plane.onGround && clearance < 9 && plane.speed > 55) {
    plane.hull = Math.max(0, plane.hull - dt * 16);
    return clearance;
  }
  return null;
}
