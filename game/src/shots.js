// Deterministic screenshot scenes. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple
// autopilot, so the frame is what a short game really looks like — and the
// same seed always gives the same frame.
import { PLACES, VALLEY, MISSIONS } from './config.js';
import { terrainHeight } from './world.js';
import { createPlane, stepPlane } from './plane.js';
import { createMission, stepMission, respawnPlane } from './missions.js';

const DT = 1 / 60;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Steer toward a point, holding a target altitude. Returns the input the
// plane needs this step. Pure — the playtest uses it too.
export function autopilotStep(plane, target, dt, opts = {}) {
  const dx = target[0] - plane.pos[0];
  const dz = target[2] - plane.pos[2];
  const wantYaw = Math.atan2(dx, -dz);
  const turn = Math.max(-1, Math.min(1, angleDiff(wantYaw, plane.yaw) * 2.2));
  const altErr = target[1] - plane.pos[1];
  const pitch = Math.max(-1, Math.min(1, altErr / 28)) * 0.6;
  const input = {
    turn, pitch,
    throttleUp: false, throttleDown: false,
    drop: false,
  };
  const wantSpeed = opts.speed ?? 46;
  if (plane.speed < wantSpeed - 3) input.throttleUp = true;
  if (plane.speed > wantSpeed + 3) input.throttleDown = true;
  if (opts.gearDown !== undefined) plane.gearDown = opts.gearDown;
  if (opts.flaps !== undefined) plane.flaps = opts.flaps;
  return input;
}

function runSim(plane, mission, steps, steer, world) {
  for (let i = 0; i < steps; i += 1) {
    const input = steer(plane, mission, i);
    const events = stepPlane(plane, input, DT, world, {});
    for (const e of events) {
      if (e === 'crash') respawnPlane(plane);
    }
    const { events: mevents } = stepMission(mission, plane, { drop: input.drop }, DT, world);
    void mevents;
  }
}

// Each shot: the mission, the weather, the camera, and how the autopilot
// flies it. The sim is fixed-step, so the frame is byte-stable.
export const SHOTS = {
  cover: {
    mission: 0, weather: 'golden', camera: 'chase', seconds: 16,
    steer(plane, mission) {
      const next = mission.rings.find((r) => !r.taken) || mission.rings[mission.rings.length - 1];
      return autopilotStep(plane, next.pos, DT, { speed: 52 });
    },
  },
  cockpit: {
    mission: 4, weather: 'rain', camera: 'cockpit', seconds: 18,
    steer(plane, mission) {
      const far = PLACES.fields[2];
      const target = [far.pos[0] - 500, 90, far.pos[1] + 300];
      return autopilotStep(plane, target, DT, { speed: 48 });
    },
  },
  fire: {
    mission: 1, weather: 'smoke', camera: 'chase', seconds: 22,
    steer(plane, mission, i) {
      const next = mission.fires.find((f) => !f.out) || mission.fires[0];
      const over = Math.hypot(plane.pos[0] - next.pos[0], plane.pos[2] - next.pos[1]) < 55;
      const input = autopilotStep(
        plane,
        [next.pos[0], next.y + 55, next.pos[1]],
        DT,
        { speed: 44 },
      );
      input.drop = over && plane.water === 1;
      return input;
    },
  },
  landing: {
    mission: 3, weather: 'dusk', camera: 'chase', seconds: 80,
    steer(plane) {
      const field = PLACES.fields[1];
      const dist = Math.hypot(plane.pos[0] - field.pos[0], plane.pos[2] - field.pos[1]);
      // The slope ends at the runway itself, so the plane descends onto the
      // asphalt instead of holding above it.
      const alt = Math.max(0, Math.min(60, dist * 0.07 - 2));
      return autopilotStep(plane, [field.pos[0], alt, field.pos[1]], DT, { speed: 32, gearDown: true, flaps: true });
    },
  },
};

export function startPose(missionId) {
  // Every mission starts on Meridian Field's Runway 09, eastbound.
  void missionId;
  return [0, 3.5, 1180, Math.PI / 2];
}

export function buildWorld() {
  return {
    height: (x, z) => terrainHeight(x, z),
    waterAt: (x, z) => {
      const rx = 55 * Math.sin(z * 0.0011) + 28 * Math.sin(z * 0.0027 + 1.7);
      return (Math.abs(x - rx) < 24 && z < VALLEY.seaZ) || z > VALLEY.seaZ;
    },
    wind: [0, 0],
  };
}

// Stage one shot and render a single frame. Returns the render state so the
// caller can draw the HUD over it.
export function stageShot(renderer, shotName) {
  const shot = SHOTS[shotName];
  if (!shot) throw new Error(`unknown shot ${shotName}`);
  const realDef = MISSIONS[shot.mission];
  const plane = createPlane(startPose(shot.mission));
  // Gear per shot: down only for the landing frame; the flying shots tuck it.
  plane.gearDown = shotName === 'landing';
  const mission = createMission(realDef);
  const world = buildWorld();
  world.wind = shot.mission === 3 ? [0, 16] : [-6, 0];
  renderer.setWeather(shot.weather);
  runSim(plane, mission, Math.floor(shot.seconds / DT), (p, m, i) => shot.steer(p, m, i), world);
  const state = {
    plane, mission, camera: shot.camera, weather: shot.weather, time: 0,
    tower: 'Meridian Tower: valley is yours, runway 09 clear.',
    credits: 0, flyoverT: 0, wind: world.wind,
  };
  // Two renders: the first snaps the chase camera onto the plane (the eye
  // lerps toward its target), the second is the frame that is kept.
  renderer.render(state, 1);
  renderer.render(state, 0);
  return state;
}
