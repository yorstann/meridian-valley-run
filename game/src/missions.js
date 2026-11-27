// The five missions of Meridian Valley. Each one is a small state machine
// over the same plane: collect, douse, drop, land, rescue. Pure logic —
// the playtest runs it in Node without a browser.
import { RINGS, FIRE, SUPPLY, GRADES, PLACES } from './config.js';
import { ringLine, fireSites, dropZones } from './world.js';
import { gradeLanding } from './plane.js';

export function createMission(def) {
  const state = {
    def,
    phase: 'fly',
    score: 0,
    credits: 0,
    combo: 0,
    message: def.blurb,
    banner: null,
    bannerT: 0,
    done: false,
    failed: false,
    rings: [],
    fires: [],
    zones: [],
    parcelsLeft: SUPPLY.parcels,
    dropResults: [],
    landed: null,
    pickupT: 0,
    rescued: false,
    time: 0,
  };
  if (def.id === 'rings') {
    state.rings = ringLine().map((r) => ({ ...r, taken: false }));
  }
  if (def.id === 'fire') {
    state.fires = fireSites().map((f) => ({ ...f, out: false }));
  }
  if (def.id === 'supply') {
    state.zones = dropZones().map((z) => ({ ...z, hit: false }));
  }
  return state;
}

function addScore(state, base, label) {
  const mult = 1 + Math.min(4, state.combo) * 0.25;
  const gained = Math.round(base * mult);
  state.score += gained;
  state.credits += gained;
  return { gained, label, combo: state.combo };
}

export function stepMission(m, plane, input, dt, world) {
  const events = [];
  m.time += dt;
  if (m.bannerT > 0) m.bannerT -= dt;

  const die = (why) => {
    plane.lives -= 1;
    m.combo = 0;
    events.push({ type: 'crash', why });
    if (plane.lives <= 0) {
      m.failed = true;
      m.phase = 'failed';
      events.push({ type: 'failed' });
    } else {
      events.push({ type: 'respawn' });
    }
  };

  // Fuel out: glide it down, then it is over.
  if (plane.fuel <= 0 && plane.airborne) {
    m.failed = true;
    m.phase = 'failed';
    events.push({ type: 'failed', why: 'fuel' });
    return events;
  }

  if (m.def.id === 'rings') {
    for (const ring of m.rings) {
      if (ring.taken) continue;
      const d = Math.hypot(
        plane.pos[0] - ring.pos[0], plane.pos[1] - ring.pos[1], plane.pos[2] - ring.pos[2],
      );
      if (d < RINGS.radius) {
        ring.taken = true;
        m.combo += 1;
        const s = addScore(m, RINGS.score, 'ring');
        plane.fuel = Math.min(100, plane.fuel + RINGS.fuelGain);
        events.push({ type: 'ring', id: ring.id, ...s });
        m.message = `Ring ${m.rings.filter((r) => r.taken).length} of ${m.rings.length} — through the valley!`;
      }
    }
    if (m.rings.every((r) => r.taken)) {
      m.done = true;
      m.phase = 'done';
      m.banner = { title: 'MISSION COMPLETE', sub: m.def.payoff };
      m.bannerT = 5;
      events.push({ type: 'complete', score: m.score });
    }
  }

  if (m.def.id === 'fire') {
    if (input.drop && plane.water) {
      plane.water = 0;
      let best = null;
      let bestD = 60;
      for (const f of m.fires) {
        if (f.out) continue;
        const d = Math.hypot(plane.pos[0] - f.pos[0], plane.pos[2] - f.pos[1]);
        if (d < bestD) { best = f; bestD = d; }
      }
      if (best) {
        best.out = true;
        m.combo += 1;
        const s = addScore(m, FIRE.score, 'fire');
        events.push({ type: 'doused', id: best.id, ...s });
        m.message = `${m.fires.filter((f) => f.out).length} of ${m.fires.length} fires out.`;
      } else {
        m.combo = 0;
        events.push({ type: 'wasted' });
        m.message = 'Water wasted on bare rock — scoop again at the river.';
      }
    }
    if (m.fires.every((f) => f.out)) {
      m.done = true;
      m.phase = 'done';
      m.banner = { title: 'MISSION COMPLETE', sub: m.def.payoff };
      m.bannerT = 5;
      events.push({ type: 'complete', score: m.score });
    }
  }

  if (m.def.id === 'supply') {
    if (input.drop && m.parcelsLeft > 0) {
      m.parcelsLeft -= 1;
      let best = null;
      let bestD = 1e9;
      for (const z of m.zones) {
        if (z.hit) continue;
        const d = Math.hypot(plane.pos[0] - z.pos[0], plane.pos[2] - z.pos[1]);
        if (d < bestD) { best = z; bestD = d; }
      }
      if (best && bestD < 90) {
        best.hit = true;
        m.combo += 1;
        const base = bestD < 18 ? 400 : bestD < 45 ? 200 : 50;
        const s = addScore(m, base, bestD < 18 ? 'dead-centre' : 'drop');
        m.dropResults.push({ zone: best.name, dist: Math.round(bestD), ...s });
        events.push({ type: 'drop', zone: best.name, dist: Math.round(bestD), ...s });
        m.message = `Parcel down at ${best.name} — ${Math.round(bestD)} m off.`;
      } else {
        m.combo = 0;
        events.push({ type: 'missed' });
        m.message = 'Parcel lost in the pines. Fly the next one lower and slower.';
      }
    }
    if (m.zones.every((z) => z.hit) || (m.parcelsLeft === 0 && !m.zones.some((z) => !z.hit))) {
      if (m.zones.every((z) => z.hit)) {
        m.done = true;
        m.phase = 'done';
        m.banner = { title: 'MISSION COMPLETE', sub: m.def.payoff };
        m.bannerT = 5;
        events.push({ type: 'complete', score: m.score });
      }
    }
    if (m.parcelsLeft === 0 && m.zones.some((z) => !z.hit) && !m.done) {
      m.failed = true;
      m.phase = 'failed';
      events.push({ type: 'failed', why: 'parcels' });
    }
  }

  if (m.def.id === 'courier') {
    const field = PLACES.fields[1]; // North Field
    const vspeed = plane._prevY !== undefined ? (plane.pos[1] - plane._prevY) / dt : 0;
    plane._prevY = plane.pos[1];
    if (!plane.airborne && plane.speed < 6 && !m.landed) {
      const grade = gradeLanding(plane, field, vspeed);
      if (grade) {
        m.landed = grade;
        m.combo += 1;
        const s = addScore(m, GRADES[grade.toLowerCase()], `landing ${grade}`);
        events.push({ type: 'landed', grade, ...s });
        m.done = true;
        m.phase = 'done';
        m.banner = { title: `LANDED — ${grade}`, sub: m.def.payoff };
        m.bannerT = 5;
        events.push({ type: 'complete', score: m.score });
      }
    }
  }

  if (m.def.id === 'rescue') {
    const far = PLACES.fields[2]; // Far Strip
    const home = PLACES.fields[0]; // Meridian Field
    if (!m.rescued && !plane.airborne && plane.speed < 6) {
      const nearFar = Math.hypot(plane.pos[0] - far.pos[0], plane.pos[2] - far.pos[1]) < 200;
      if (nearFar) {
        m.pickupT += dt;
        m.message = `Picking up the hiker… ${Math.ceil(3 - m.pickupT)}`;
        if (m.pickupT >= 3) {
          m.rescued = true;
          m.combo += 1;
          const s = addScore(m, 300, 'pickup');
          events.push({ type: 'pickup', ...s });
          m.message = 'Hiker aboard! Fly home to Meridian Field.';
        }
      }
    }
    if (m.rescued && !plane.airborne && plane.speed < 6) {
      const nearHome = Math.hypot(plane.pos[0] - home.pos[0], plane.pos[2] - home.pos[1]) < 200;
      if (nearHome) {
        m.done = true;
        m.phase = 'done';
        m.banner = { title: 'MISSION COMPLETE', sub: m.def.payoff };
        m.bannerT = 5;
        events.push({ type: 'complete', score: m.score });
      }
    }
  }

  return { events, die };
}

// Respawn after a crash: back on the home runway, fuel full, tank empty.
export function respawnPlane(plane) {
  plane.pos = [0, 3.5, 1180];
  plane.yaw = Math.PI / 2; // east, down Runway 09
  plane.pitch = 0;
  plane.roll = 0;
  plane.speed = 0;
  plane.throttle = 0.4;
  plane.fuel = 100;
  plane.water = 0;
  plane.airborne = false;
  plane.crashed = false;
  plane.gearDown = true;
}
