// missions.js — three sorties over Ember Bay, each scored on its own terms.
import { RUNWAY } from './terrain.js';

export const MISSIONS = [
  {
    id: 'rings', name: 'RING SLALOM', tagline: 'Thread 8 sky rings, then bring her home',
    detail: 'Amber ring is next. Centre hits pay double. Land on the runway to bank the score.',
    spawn: { x: 1050, y: 330, z: -1750, heading: 0, speed: 86, throttle: 0.72 },
    wind: { x: 0, z: 0 }, parTime: 150,
  },
  {
    id: 'delivery', name: 'LOW DELIVERY', tagline: 'Drop 5 supply pods on the glowing pads',
    detail: 'Fly under 190 m over a pad and press SPACE. Low and slow is accurate — and risky.',
    spawn: { x: -350, y: 300, z: -2600, heading: 0.25, speed: 78, throttle: 0.66 },
    wind: { x: 2.5, z: 0 }, parTime: 210,
  },
  {
    id: 'landing', name: 'DUSK LANDING', tagline: 'Crosswind final: grease it onto runway 36',
    detail: 'Three approach gates, a gusting crosswind, one runway. Touchdown quality is the score.',
    spawn: { x: 760, y: 430, z: -2650, heading: 0.14, speed: 66, throttle: 0.42 },
    wind: { x: 7.5, z: -1.5 }, parTime: 95,
  },
];

// Ring courses wind over coast, river, city and foothills so the island does the talking.
function ringCourse() {
  const pts = [
    [1050, 340, -1050], [620, 300, -420], [60, 380, 260], [-520, 330, 760],
    [-260, 460, 1500], [420, 520, 2050], [1180, 430, 1650], [1250, 320, 760],
  ];
  return pts.map(([x, y, z], i) => {
    const next = pts[Math.min(i + 1, pts.length - 1)], prev = pts[Math.max(i - 1, 0)];
    return { x, y, z, radius: 46, heading: Math.atan2(next[0] - prev[0], next[2] - prev[2]), done: false, id: i };
  });
}
function approachGates() {
  return [[980, 265, -1650], [1030, 155, -1120], [1050, 82, -720]]
    .map(([x, y, z], i) => ({ x, y, z, radius: 52, heading: 0, done: false, id: i }));
}
function dropPads() {
  return [[-120, -1850], [420, -1050], [-260, -180], [640, 620], [150, 1480]]
    .map(([x, z], i) => ({ x, z, radius: 95, done: false, id: i }));
}

export function createMissionState(mission) {
  return {
    mission, rings: mission.id === 'rings' ? ringCourse() : mission.id === 'landing' ? approachGates() : [],
    pads: mission.id === 'delivery' ? dropPads() : [],
    nextIndex: 0, score: 0, ringScore: 0, dropScore: 0, landingScore: 0, timeBonus: 0,
    elapsed: 0, finished: false, message: '', messageTimer: 0, pods: [], centerHits: 0,
  };
}
export function currentTarget(state) {
  if (state.mission.id === 'delivery') {
    const pad = state.pads.find((p) => !p.done);
    return pad ? { x: pad.x, y: 30, z: pad.z, label: 'DROP PAD' } : { x: RUNWAY.x, y: 60, z: 0, label: 'RUNWAY 36' };
  }
  const ring = state.rings[state.nextIndex];
  if (ring) return { x: ring.x, y: ring.y, z: ring.z, label: state.mission.id === 'rings' ? 'NEXT RING' : 'APPROACH GATE' };
  return { x: RUNWAY.x, y: 60, z: -200, label: 'RUNWAY 36' };
}
export function objectivesDone(state) {
  return state.mission.id === 'delivery' ? state.pads.every((p) => p.done)
                                          : state.nextIndex >= state.rings.length;
}
export function objectiveText(state) {
  const m = state.mission.id;
  if (m === 'rings') return state.nextIndex < 8 ? `RING ${state.nextIndex + 1} / 8` : 'ALL RINGS — LAND RWY 36';
  if (m === 'delivery') {
    const done = state.pads.filter((p) => p.done).length;
    return done < 5 ? `PODS DELIVERED ${done} / 5` : 'ALL PODS AWAY — LAND RWY 36';
  }
  return state.nextIndex < 3 ? `APPROACH GATE ${state.nextIndex + 1} / 3` : 'CLEARED TO LAND · RWY 36';
}

// Ring crossing test: the plane's step segment pierces the ring disc.
export function checkRingPass(state, prev, plane) {
  const ring = state.rings[state.nextIndex];
  if (!ring) return null;
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return null;
  const t = dPrev / (dPrev - dNow);
  const px = prev.x + (plane.x - prev.x) * t, py = prev.y + (plane.y - prev.y) * t,
        pz = prev.z + (plane.z - prev.z) * t;
  const offset = Math.hypot(px - ring.x, py - ring.y, pz - ring.z);
  if (offset > ring.radius) return { type: 'ring-missed', ring, offset };
  const centered = offset < ring.radius * 0.38;
  const points = centered ? 2000 : 1000;
  ring.done = true; state.nextIndex++;
  if (centered) state.centerHits++;
  state.ringScore += points; state.score += points;
  return { type: 'ring', ring, offset, centered, points };
}

export function dropPod(state, plane) {
  const pod = { x: plane.x, y: plane.y - 3, z: plane.z,
                vx: Math.sin(plane.heading) * plane.speed * 0.82,
                vz: Math.cos(plane.heading) * plane.speed * 0.82, vy: plane.verticalSpeed,
                landed: false, hit: false };
  state.pods.push(pod);
  return pod;
}
export function stepPods(state, dt, groundHeightAt) {
  const events = [];
  for (const pod of state.pods) {
    if (pod.landed) continue;
    pod.vy -= 26 * dt;
    pod.vx *= (1 - dt * 0.55); pod.vz *= (1 - dt * 0.55); // parachute drag
    pod.x += pod.vx * dt; pod.y += pod.vy * dt; pod.z += pod.vz * dt;
    if (pod.y <= groundHeightAt(pod.x, pod.z) + 2) {
      pod.landed = true;
      const pad = state.pads.find((p) => !p.done && Math.hypot(pod.x - p.x, pod.z - p.z) < p.radius);
      if (pad) {
        const bullseye = Math.hypot(pod.x - pad.x, pod.z - pad.z) < pad.radius * 0.35;
        pad.done = true; pod.hit = true;
        const points = bullseye ? 2000 : 1200;
        state.dropScore += points; state.score += points;
        events.push({ type: 'pod-hit', pad, points, bullseye });
      } else events.push({ type: 'pod-missed', pod });
    }
  }
  return events;
}

// Final tally once the sortie ends: objectives, landing, time, and what you brought home.
export function settleScore(state, plane) {
  const done = objectivesDone(state);
  let landing = 0;
  if (plane.touchdown && plane.touchdown.onRunway && !plane.crashed)
    landing = Math.round(600 + plane.touchdown.quality * 2400) * (done ? 1 : 0.45);
  else if (plane.landed && !plane.crashed) landing = 250;
  state.landingScore = Math.round(landing);
  state.timeBonus = done && !plane.crashed
    ? Math.max(0, Math.round((state.mission.parTime - state.elapsed) * 22)) : 0;
  const careBonus = plane.crashed ? 0 : Math.round(plane.hull * 6 + plane.fuel * 4);
  state.careBonus = careBonus;
  state.score = state.ringScore + state.dropScore + state.landingScore + state.timeBonus + careBonus;
  const max = state.mission.id === 'rings' ? 21000 : state.mission.id === 'delivery' ? 16500 : 10500;
  const ratio = state.score / max;
  state.grade = plane.crashed ? '—' : ratio > 0.72 ? 'S' : ratio > 0.55 ? 'A' : ratio > 0.38 ? 'B' : ratio > 0.2 ? 'C' : 'D';
  state.objectivesComplete = done;
  return state;
}
