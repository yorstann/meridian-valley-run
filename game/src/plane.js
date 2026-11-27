// The jet and how it flies. The mesh is a built aircraft — fuselage, swept
// wings with nav lights, tail, canopy, livery stripe and an afterburner —
// and the physics is pure: stepPlane takes a state, an input and a world
// and returns events, so the playtest can fly it in Node.
import { PLANE } from './config.js';
import { Mesh } from './mesh.js';

const FUSELAGE = [0.82, 0.78, 0.75]; // warm white
const STRIPE = [0.85, 0.35, 0.15]; // Meridian orange livery
const WING = [0.72, 0.68, 0.66];
const CANOPY = [0.45, 0.72, 0.85];
const BURNER = [1.0, 0.55, 0.15];
const DARK = [0.2, 0.2, 0.22];

// Local space: forward is -z, up is +y, wingspan along x. About 9 m long.
export function buildJetMeshes() {
  const body = new Mesh();
  // Fuselage: tapered nose to tail.
  body.addTaper([0, 0, 0], 8.4, [0.55, 0.55], [0.85, 0.8], FUSELAGE);
  // Nose cone.
  body.addCone([0, 0.1, -5.2], [0, 0, -4.2], 0.55, STRIPE, 8);
  // Canopy: a low blue hump over the cockpit.
  body.addTaper([0, 0.75, -1.6], 3.4, [0.42, 0.42], [0.55, 0.5], CANOPY);
  // Livery stripe along the spine.
  body.addBox([0, 0.82, 0.4], [0.1, 0.08, 3.4], STRIPE);
  body.addBox([0, 0.55, -3.6], [0.08, 0.06, 0.9], STRIPE);
  // Swept main wings with tip lights.
  body.addWing([0, -0.15, 0.6], [-5.6, -0.15, 2.6], 2.6, 1.1, 0.16, WING);
  body.addWing([0, -0.15, 0.6], [5.6, -0.15, 2.6], 2.6, 1.1, 0.16, WING);
  body.addBox([-5.6, -0.05, 2.6], [0.18, 0.18, 0.5], [1.0, 0.15, 0.15], 0, 1);
  body.addBox([5.6, -0.05, 2.6], [0.18, 0.18, 0.5], [0.15, 1.0, 0.3], 0, 1);
  // Tailplane and fin.
  body.addWing([0, 0.1, 3.4], [-2.6, 0.1, 4.6], 1.6, 0.8, 0.12, WING);
  body.addWing([0, 0.1, 3.4], [2.6, 0.1, 4.6], 1.6, 0.8, 0.12, WING);
  body.addWing([0, 0.5, 3.6], [0, 2.2, 4.9], 1.5, 0.7, 0.14, STRIPE);
  // Tail number plate.
  body.addBox([0, 1.5, 4.35], [0.5, 0.35, 0.05], [0.95, 0.92, 0.8], 0, 0.4);

  const burner = new Mesh();
  burner.addCone([0, 0, 5.6], [0, 0, 4.2], 0.5, BURNER, 8);
  burner.addCone([0, 0, 6.4], [0, 0, 5.2], 0.28, [1.0, 0.85, 0.4], 8);

  const gear = new Mesh();
  for (const sx of [-1, 1]) {
    gear.addBox([sx * 1.1, -1.0, -0.6], [0.09, 0.9, 0.09], DARK);
    gear.addBox([sx * 1.1, -1.95, -0.6], [0.45, 0.45, 0.3], DARK);
  }
  gear.addBox([0, -1.0, -3.4], [0.09, 0.9, 0.09], DARK);
  gear.addBox([0, -1.95, -3.4], [0.35, 0.35, 0.3], DARK);
  return { body, burner, gear };
}

export function createPlane(start) {
  return {
    pos: [start[0], start[1], start[2]],
    yaw: start[3] ?? 0, // 0 = north (-z)
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0.55,
    fuel: PLANE.fuelMax,
    water: 0, // 0 empty, 1 full tank
    gearDown: false,
    flaps: false,
    lives: 3,
    damage: 0,
    airborne: false,
    crashed: false,
  };
}

export function forwardOf(plane) {
  const cp = Math.cos(plane.pitch);
  return [
    Math.sin(plane.yaw) * cp,
    Math.sin(plane.pitch),
    -Math.cos(plane.yaw) * cp,
  ];
}

export function headingDeg(plane) {
  return ((plane.yaw * 180) / Math.PI % 360 + 360) % 360;
}

// One physics step. `world` supplies height(x,z), waterAt(x,z) and a wind
// vector; `up` carries shop multipliers. Returns an array of events:
// 'takeoff' | 'stall' | 'crash' | 'scooped' | 'landed'.
export function stepPlane(p, input, dt, world, up = {}) {
  const events = [];
  const engineBoost = 1 + (up.engine || 0);
  const handlingBoost = 1 + (up.handling || 0);
  const stallSpeed = PLANE.stallSpeed + (p.water ? PLANE.waterWeight : 0) - (p.flaps ? 3 : 0);

  // Throttle.
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + 0.7 * dt);
  if (input.throttleDown) p.throttle = Math.max(0, p.throttle - 0.7 * dt);

  // Speed chases the throttle, drag bleeds it in a hard turn. On the ground
  // the target is the throttle alone, so cutting power after touchdown
  // actually stops the plane instead of rolling on at flying speed.
  const target = p.airborne
    ? PLANE.takeoff + p.throttle * (PLANE.maxSpeed - PLANE.takeoff) * engineBoost
    : p.throttle * PLANE.maxSpeed * engineBoost;
  const turnBleed = Math.abs(input.turn) * 6 * dt;
  p.speed += (target - p.speed) * Math.min(1, (PLANE.accel / 60) * dt * 3.2) - turnBleed;
  if (p.speed < 0) p.speed = 0;

  // Turn and pitch. Below stall speed the nose drops on its own.
  const speedFactor = Math.min(1, p.speed / 40);
  p.yaw += input.turn * PLANE.turnRate * handlingBoost * speedFactor * dt;
  let pitchTarget = input.pitch * PLANE.pitchRate * 0.42;
  if (p.speed < stallSpeed && p.airborne) {
    pitchTarget = -0.35;
    if (!p._stalled) events.push('stall');
    p._stalled = true;
  } else {
    p._stalled = false;
  }
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, 6 * dt);
  p.roll += (-input.turn * PLANE.maxRoll - p.roll) * Math.min(1, 5 * dt);

  // Move.
  const f = forwardOf(p);
  const wind = world.wind || [0, 0];
  p.pos[0] += (f[0] * p.speed + wind[0]) * dt;
  p.pos[1] += f[1] * p.speed * dt;
  p.pos[2] += (f[2] * p.speed + wind[1]) * dt;

  // Fuel.
  p.fuel -= PLANE.fuelDrain * (0.25 + p.throttle) * dt * (p.airborne ? 1 : 0.4);
  if (p.fuel <= 0) {
    p.fuel = 0;
    p.throttle = 0;
  }

  // Takeoff: rolling fast on the ground, or already flying.
  const ground = world.height(p.pos[0], p.pos[2]);
  if (!p.airborne && p.speed > PLANE.takeoff && p.pos[1] <= ground + 3) {
    p.airborne = true;
    events.push('takeoff');
  }

  // Scoop water: low over the river or the sea with an empty tank.
  if (!p.water && p.airborne && p.pos[1] < 9 && world.waterAt(p.pos[0], p.pos[2])) {
    p.water = 1;
    events.push('scooped');
  }

  // Ground contact. A gear-down touchdown with a gentle descent at landing
  // speed is a landing, not a crash; anything else at speed is.
  if (p.pos[1] <= ground + 1.2) {
    const vspeed = f[1] * p.speed;
    const gentle = Math.abs(vspeed) < 7;
    if (p.airborne && p.speed > 8 && !(p.gearDown && gentle && p.speed < 42)) {
      events.push('crash');
      p.crashed = true;
    } else {
      p.pos[1] = ground + 1.2;
      p.airborne = false;
      if (p.speed < 4) p.speed = 0;
    }
  }
  return events;
}

// Landing check at an airfield: gear down, slow, gentle descent, near the
// centreline. Returns 'PERFECT' | 'GOOD' | 'ROUGH' | null.
export function gradeLanding(p, field, vspeed) {
  const dx = Math.abs(p.pos[0] - field.pos[0]);
  const dz = Math.abs(p.pos[2] - field.pos[1]);
  if (!p.gearDown || p.speed > 42 || dx > 16 || dz > 260) return null;
  if (p.speed < 30 && Math.abs(vspeed) < 3 && dx < 6) return 'PERFECT';
  if (p.speed < 38 && Math.abs(vspeed) < 6 && dx < 11) return 'GOOD';
  return 'ROUGH';
}
