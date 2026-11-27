// Meridian Valley Run — the game loop and its screens: menu, hangar shop,
// briefing, flight, flyover celebration, and the end panel. The flight
// itself is the plane, the missions and the renderer; this file only drives
// them and draws the 2D layer.
import { MISSIONS, PLACES, SHOP, VALLEY } from './config.js';
import { terrainHeight } from './world.js';
import { createPlane, stepPlane } from './plane.js';
import { createMission, stepMission, respawnPlane } from './missions.js';
import { Renderer } from './render.js';
import { drawHUD, drawMenu, drawShop, drawEnd } from './hud.js';
import { drawCockpit } from './cockpit.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const statusEl = document.getElementById('status');

const renderer = new Renderer(canvas);
const { input, poll, attach } = createInput();
const audio = createAudio();
attach();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('meridian-valley-run') || '{}');
  } catch {
    return {};
  }
})();

const game = {
  screen: 'menu', // menu | shop | brief | fly | end
  selected: 0,
  credits: saved.credits || 0,
  shop: saved.shop || { tank: 0, engine: 0, handling: 0 },
  plane: null,
  mission: null,
  missionDef: null,
  camera: 'chase',
  weather: 'golden',
  wind: [-6, 0],
  tower: 'Meridian Tower: valley is yours, runway 09 clear.',
  paused: false,
  muted: false,
  failed: false,
  flyoverT: 0,
  time: 0,
  status: '',
};

function save() {
  try {
    localStorage.setItem('meridian-valley-run', JSON.stringify({ credits: game.credits, shop: game.shop }));
  } catch {
    // Private mode or no storage: the game still plays.
  }
}

function upgrades() {
  return {
    engine: SHOP.engineBoost[game.shop.engine],
    handling: SHOP.handlingBoost[game.shop.handling],
    fuelMax: SHOP.tankMax[game.shop.tank],
  };
}

function worldFor(def) {
  return {
    height: (x, z) => terrainHeight(x, z),
    waterAt: (x, z) => {
      const rx = 55 * Math.sin(z * 0.0011) + 28 * Math.sin(z * 0.0027 + 1.7);
      return (Math.abs(x - rx) < 24 && z < VALLEY.seaZ) || z > VALLEY.seaZ;
    },
    wind: game.wind,
  };
}

function startMission(index) {
  const def = MISSIONS[index];
  game.missionDef = def;
  game.mission = createMission(def);
  game.plane = createPlane([0, 3.5, 1180, Math.PI / 2]);
  game.plane.gearDown = true;
  game.plane.fuel = upgrades().fuelMax;
  game.weather = def.weather;
  game.wind = def.id === 'courier' ? [0, 16] : [-6, 0];
  game.tower = def.id === 'courier'
    ? 'Meridian Tower: crosswind 16 knots from the north — hold the centreline.'
    : def.id === 'rescue'
      ? 'Meridian Tower: rain over Far Strip, lights are on. Good luck.'
      : 'Meridian Tower: valley is yours, runway 09 clear.';
  game.camera = 'chase';
  game.failed = false;
  game.flyoverT = 0;
  renderer.setWeather(def.weather);
  game.screen = 'brief';
  setStatus(`${def.name}. ${def.blurb}`);
}

function setStatus(text) {
  game.status = text;
  if (statusEl) statusEl.textContent = text;
}

function fly() {
  game.screen = 'fly';
  audio.ensure();
  setStatus(`${game.missionDef.name} — flying.`);
}

function endMission(failed) {
  game.failed = failed;
  game.screen = 'end';
  game.credits += game.mission ? game.mission.credits : 0;
  save();
  setStatus(failed ? 'Sortie lost.' : 'Mission complete.');
}

function buy(kind) {
  const costs = { tank: SHOP.tankCost, engine: SHOP.engineCost, handling: SHOP.handlingCost }[kind];
  const level = game.shop[kind];
  if (level >= 2 || game.credits < costs[level]) return;
  game.credits -= costs[level];
  game.shop[kind] += 1;
  save();
}

function sizeHud() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  hudCanvas.width = Math.floor(window.innerWidth * dpr);
  hudCanvas.height = Math.floor(window.innerHeight * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', sizeHud);
sizeHud();

function handleMenuKeys() {
  if (input.pauseToggle) { input.pauseToggle = false; }
  if (game.screen === 'menu') {
    if (input.keys.has('arrowup') || input.keys.has('w')) {
      game.selected = (game.selected + MISSIONS.length - 1) % MISSIONS.length;
      input.keys.delete('arrowup'); input.keys.delete('w');
    }
    if (input.keys.has('arrowdown') || input.keys.has('s')) {
      game.selected = (game.selected + 1) % MISSIONS.length;
      input.keys.delete('arrowdown'); input.keys.delete('s');
    }
    if (input.confirm) { input.confirm = false; startMission(game.selected); }
    if (input.keys.has('1')) { input.keys.delete('1'); startMission(0); }
    if (input.keys.has('2')) { input.keys.delete('2'); startMission(1); }
    if (input.keys.has('3')) { input.keys.delete('3'); startMission(2); }
    if (input.keys.has('4')) { input.keys.delete('4'); startMission(3); }
    if (input.keys.has('5')) { input.keys.delete('5'); startMission(4); }
    if (input.keys.has('s')) { input.keys.delete('s'); game.screen = 'shop'; }
  } else if (game.screen === 'shop') {
    if (input.keys.has('1')) { input.keys.delete('1'); buy('tank'); }
    if (input.keys.has('2')) { input.keys.delete('2'); buy('engine'); }
    if (input.keys.has('3')) { input.keys.delete('3'); buy('handling'); }
    if (input.keys.has('escape')) { input.keys.delete('escape'); game.screen = 'menu'; }
  } else if (game.screen === 'brief') {
    if (input.confirm) { input.confirm = false; fly(); }
    if (input.keys.has('escape')) { input.keys.delete('escape'); game.screen = 'menu'; }
  } else if (game.screen === 'end') {
    if (input.confirm) { input.confirm = false; game.screen = 'menu'; }
    if (input.keys.has('r')) { input.keys.delete('r'); startMission(MISSIONS.indexOf(game.missionDef)); }
  }
}

let last = performance.now();
let flyover = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  poll();

  if (input.muteToggle) { input.muteToggle = false; game.muted = audio.toggleMute(); }
  if (input.pauseToggle) { input.pauseToggle = false; game.paused = !game.paused; }

  handleMenuKeys();

  const w = window.innerWidth;
  const h = window.innerHeight;

  if (game.screen === 'menu') {
    drawMenu(hudCtx, w, h, { missions: MISSIONS, selected: game.selected, credits: game.credits });
    requestAnimationFrame(frame);
    return;
  }
  if (game.screen === 'shop') {
    drawShop(hudCtx, w, h, { credits: game.credits, shop: game.shop });
    requestAnimationFrame(frame);
    return;
  }
  if (game.screen === 'brief') {
    const def = game.missionDef;
    hudCtx.clearRect(0, 0, w, h);
    hudCtx.fillStyle = 'rgba(8, 18, 12, 0.88)';
    hudCtx.fillRect(0, 0, w, h);
    hudCtx.textAlign = 'center';
    hudCtx.fillStyle = '#e8b64c';
    hudCtx.font = 'bold 44px Georgia, serif';
    hudCtx.fillText(def.name.toUpperCase(), w / 2, h / 2 - 80);
    hudCtx.fillStyle = '#f5eeda';
    hudCtx.font = 'italic 20px Georgia, serif';
    hudCtx.fillText(def.blurb, w / 2, h / 2 - 40);
    hudCtx.font = '16px Georgia, serif';
    hudCtx.fillStyle = '#cfe3d4';
    hudCtx.fillText(`Weather ${def.weather} · ${def.time} · Meridian Valley — Runway 09, North Field`, w / 2, h / 2);
    hudCtx.fillText('Arrows / WASD fly · Shift / Ctrl throttle · Space drop · C cockpit · G gear · F flaps', w / 2, h / 2 + 34);
    hudCtx.fillStyle = '#e8b64c';
    hudCtx.font = 'bold 18px Georgia, serif';
    hudCtx.fillText('Enter — take off', w / 2, h / 2 + 78);
    requestAnimationFrame(frame);
    return;
  }
  if (game.screen === 'end') {
    drawEnd(hudCtx, w, h, { failed: game.failed, mission: game.mission, plane: game.plane, credits: game.credits });
    requestAnimationFrame(frame);
    return;
  }

  // Flying.
  if (!game.paused) {
    game.time += dt;
    const p = game.plane;
    if (input.cameraToggle) { input.cameraToggle = false; game.camera = game.camera === 'chase' ? 'cockpit' : 'chase'; }
    if (input.gearToggle) { input.gearToggle = false; p.gearDown = !p.gearDown; }
    if (input.flapsToggle) { input.flapsToggle = false; p.flaps = !p.flaps; }
    if (input.wheel !== 0) {
      p.throttle = Math.max(0, Math.min(1, p.throttle - input.wheel * 0.08));
      input.wheel = 0;
    }
    const world = worldFor(game.missionDef);
    const events = stepPlane(p, input, dt, world, upgrades());
    for (const e of events) {
      if (e === 'takeoff') { game.tower = 'Meridian Tower: airborne. Valley is yours.'; }
      if (e === 'stall') { game.tower = 'Meridian Tower: you are stalling — nose down!'; }
      if (e === 'scooped') { game.tower = 'Meridian Tower: tank full. Fires are waiting.'; audio.ring(); }
      if (e === 'crash') {
        audio.crash();
        game.tower = 'Meridian Tower: you went down. Back to Meridian Field.';
        p.lives -= 1;
        game.mission.combo = 0;
        if (p.lives <= 0) {
          endMission(true);
        } else {
          respawnPlane(p);
          p.fuel = upgrades().fuelMax;
        }
      }
    }
    if (game.screen === 'fly') {
      const { events: mevents } = stepMission(game.mission, p, input, dt, world);
      for (const e of mevents) {
        if (e.type === 'ring') { audio.ring(); game.tower = `Meridian Tower: ring ${e.id + 1} — nice flying.`; }
        if (e.type === 'doused') { audio.drop(); game.tower = 'Meridian Tower: fire out. Good drop.'; }
        if (e.type === 'drop') { audio.drop(); }
        if (e.type === 'pickup') { audio.land(); }
        if (e.type === 'landed') { audio.land(); }
        if (e.type === 'complete') {
          flyover = 5;
          game.flyoverT = 5;
        }
        if (e.type === 'failed') {
          endMission(true);
        }
      }
    }
    if (flyover > 0) {
      flyover -= dt;
      game.flyoverT = flyover;
      if (flyover <= 0) endMission(false);
    }
    audio.update(p.speed, p.throttle, p.airborne);
  }

  const cam = flyover > 0 ? 'flyover' : game.camera;
  renderer.render({
    plane: game.plane,
    mission: game.mission,
    camera: cam,
    weather: game.weather,
    time: game.time,
    tower: game.tower,
    credits: game.credits,
    flyoverT: game.flyoverT,
    wind: game.wind,
  }, dt);
  if (game.camera === 'cockpit' && flyover <= 0) {
    drawCockpit(hudCtx, w, h, {
      plane: game.plane, mission: game.mission, weather: game.weather, time: game.time,
    });
  } else {
    drawHUD(hudCtx, w, h, {
      plane: game.plane, mission: game.mission, weather: game.weather,
      time: game.time, tower: game.tower, credits: game.credits,
    });
  }
  if (game.paused) {
    hudCtx.fillStyle = 'rgba(8, 16, 12, 0.6)';
    hudCtx.fillRect(0, 0, w, h);
    hudCtx.fillStyle = '#f5eeda';
    hudCtx.font = 'bold 40px Georgia, serif';
    hudCtx.textAlign = 'center';
    hudCtx.fillText('PAUSED', w / 2, h / 2);
  }
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage one deterministic frame, then stop.
  sizeHud();
  const state = stageShot(renderer, shotName);
  // The cockpit shot is cockpit-only: the chase HUD underneath it would
  // show through the glareshield and double the instruments.
  if (shotName === 'cockpit') {
    drawCockpit(hudCtx, window.innerWidth, window.innerHeight, state);
  } else {
    drawHUD(hudCtx, window.innerWidth, window.innerHeight, state);
  }
  document.title = 'shot-ready';
  window.__shotReady = true;
} else {
  setStatus('Meridian Valley Run. Choose a mission.');
  requestAnimationFrame(frame);
}
