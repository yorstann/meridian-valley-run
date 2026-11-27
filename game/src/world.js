// Meridian Valley: the terrain, the river, the three airfields and the
// villages between them. The height function is pure (the physics and the
// playtest use it), the meshes are built once from one seed.
import { VALLEY, PLACES } from './config.js';
import { mulberry32, noise1 } from './random.js';
import { Mesh } from './mesh.js';

const { floorHalf, wallStart, wallTop, mountain, seaZ, waterLevel } = VALLEY;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The river wanders down the valley floor, east to west and back.
export function riverX(z) {
  return 55 * Math.sin(z * 0.0011) + 28 * Math.sin(z * 0.0027 + 1.7) + 12 * noise1(31, z * 0.004);
}

function wallRough(x, z) {
  return 26 * noise1(17, x * 0.01 + z * 0.004) + 14 * noise1(23, z * 0.008);
}

// Height of the ground at (x, z), in metres. Airfield aprons are flattened
// so a runway is a runway, not a hillside.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  let h = 2 + 3 * noise1(11, z * 0.006) + 2 * noise1(13, x * 0.02);
  // Valley walls rise beyond the floor.
  const wall = smoothstep(wallStart, wallTop, ax);
  h += wall * (240 + wallRough(x, z));
  // The north end is Mount Meridian itself.
  const dm = Math.hypot(x - mountain.x, z - mountain.z);
  const m = Math.max(0, 1 - dm / mountain.r);
  // Radial ridges so the peak is a mountain, not a smooth cone.
  const ang = Math.atan2(z - mountain.z, x - mountain.x);
  h += m * m * mountain.peak + m * m * 42 * noise1(41, ang * 2.5 + 3);
  // South of the sea line the ground falls away under the water.
  if (z > seaZ) h -= smoothstep(seaZ, seaZ + 260, z) * 26;
  // Flatten the apron around each airfield.
  for (const f of PLACES.fields) {
    const d = Math.hypot(x - f.pos[0], z - f.pos[1]);
    const flat = 1 - smoothstep(120, 260, d);
    h = h * (1 - flat) + 2 * flat;
  }
  return h;
}

const FIELD_COLORS = [
  [0.55, 0.62, 0.22], [0.72, 0.66, 0.28], [0.42, 0.55, 0.2],
  [0.62, 0.5, 0.24], [0.5, 0.66, 0.34], [0.78, 0.72, 0.4],
];
const GRASS = [0.32, 0.5, 0.2];
const PINE = [0.14, 0.32, 0.16];
const ROCK = [0.42, 0.36, 0.32];
const SNOW = [0.92, 0.93, 0.95];
const SAND = [0.8, 0.74, 0.55];

function groundColor(x, z, h) {
  const ax = Math.abs(x);
  const dm = Math.hypot(x - mountain.x, z - mountain.z);
  // Mount Meridian: snow cap, then rock, then pine at its foot.
  if (dm < mountain.r * 1.05) {
    if (h > 200) return SNOW;
    if (h > 90) {
      const hash = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      return hash < 0.5 ? ROCK : [0.38, 0.34, 0.3];
    }
    if (h > 40) return PINE;
  }
  const wall = smoothstep(wallStart, wallTop, ax);
  if (wall > 0.55 && h > 120) {
    // Deterministic speckle: rock or pine by a hash of the cell, never Math.random.
    const hash = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    return hash < 0.5 ? ROCK : PINE;
  }
  if (wall > 0.25) return PINE;
  if (Math.abs(x - riverX(z)) < 26 && h < 4) return SAND;
  // Patchwork fields on the floor.
  const cellX = Math.floor((x + 2000) / 130);
  const cellZ = Math.floor((z + 2600) / 170);
  const rng = mulberry32(cellX * 7919 + cellZ * 104729 + 5);
  if (rng() < 0.62 && ax < floorHalf - 20) return FIELD_COLORS[Math.floor(rng() * FIELD_COLORS.length)];
  const shade = 0.9 + 0.2 * noise1(7, x * 0.05 + z * 0.03);
  return [GRASS[0] * shade, GRASS[1] * shade, GRASS[2] * shade];
}

function buildTerrain() {
  const mesh = new Mesh();
  const x0 = -1250;
  const x1 = 1250;
  const z0 = -2650;
  const z1 = 1950;
  const step = 50;
  const cols = Math.floor((x1 - x0) / step) + 1;
  const rows = Math.floor((z1 - z0) / step) + 1;
  const heights = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      heights.push(terrainHeight(x0 + c * step, z0 + r * step));
    }
  }
  const at = (r, c) => heights[r * cols + c];
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const x = x0 + c * step;
      const z = z0 + r * step;
      const h00 = at(r, c);
      const h10 = at(r, c + 1);
      const h01 = at(r + 1, c);
      const h11 = at(r + 1, c + 1);
      const color = groundColor(x + step / 2, z + step / 2, (h00 + h10 + h01 + h11) / 4);
      mesh.addQuad(
        [x, h00, z], [x + step, h10, z], [x + step, h11, z + step], [x, h01, z + step],
        color,
      );
    }
  }
  return mesh;
}

function buildWater() {
  const mesh = new Mesh();
  // The river: a ribbon down the floor, a little above the sand.
  const z0 = -2400;
  const z1 = seaZ + 300;
  const step = 60;
  for (let z = z0; z < z1; z += step) {
    const x0 = riverX(z) - 22;
    const x1 = riverX(z) + 22;
    const x2 = riverX(z + step) - 22;
    const x3 = riverX(z + step) + 22;
    mesh.addQuad(
      [x0, waterLevel, z], [x1, waterLevel, z], [x3, waterLevel, z + step], [x2, waterLevel, z + step],
      [0.25, 0.5, 0.62],
    );
  }
  // The sea opens to the south.
  mesh.addQuad(
    [-1300, waterLevel - 1, seaZ], [1300, waterLevel - 1, seaZ],
    [1300, waterLevel - 1, 2100], [-1300, waterLevel - 1, 2100],
    [0.2, 0.44, 0.58],
  );
  return mesh;
}

function buildForestAndVillages() {
  const mesh = new Mesh();
  const rng = mulberry32(VALLEY.seed);
  // Pine forest climbs the walls: 220 trees, merged into one mesh.
  let placed = 0;
  let guard = 0;
  while (placed < 220 && guard < 4000) {
    guard += 1;
    const x = (rng() * 2 - 1) * 1150;
    const z = -2500 + rng() * 4200;
    const ax = Math.abs(x);
    if (ax < wallStart + 30 || ax > wallTop + 60) continue;
    const h = terrainHeight(x, z);
    if (h < 30 || h > 260) continue;
    const s = 6 + rng() * 7;
    mesh.addCone([x, h + s * 2.2, z], [x, h + s * 0.4, z], s * 0.55, PINE, 6);
    mesh.addBox([x, h + s * 0.2, z], [s * 0.12, s * 0.2, s * 0.12], [0.3, 0.22, 0.14]);
    placed += 1;
  }
  // Villages: small houses with warm walls and pitched roofs.
  const wallCols = [[0.85, 0.72, 0.55], [0.8, 0.6, 0.5], [0.75, 0.7, 0.6]];
  const roofCols = [[0.55, 0.25, 0.18], [0.35, 0.3, 0.28], [0.5, 0.32, 0.2]];
  for (const v of PLACES.villages) {
    for (let i = 0; i < 7; i += 1) {
      const hx = v.pos[0] + (rng() * 2 - 1) * 55;
      const hz = v.pos[1] + (rng() * 2 - 1) * 55;
      const h = terrainHeight(hx, hz);
      const w = 4 + rng() * 3;
      const d = 4 + rng() * 3;
      const ht = 3 + rng() * 2;
      const yaw = rng() * Math.PI;
      mesh.addBox([hx, h + ht / 2, hz], [w / 2, ht / 2, d / 2], wallCols[i % 3], yaw);
      mesh.addCone([hx, h + ht + w * 0.35, hz], [hx, h + ht, hz], w * 0.72, roofCols[i % 3], 4);
    }
  }
  return mesh;
}

function buildAirfields() {
  const mesh = new Mesh();
  const ASPHALT = [0.16, 0.16, 0.18];
  const LINE = [0.9, 0.9, 0.85];
  const LIGHT = [1.0, 0.75, 0.3];
  for (const f of PLACES.fields) {
    const [fx, fz] = f.pos;
    const len = f.key === 'far' ? 320 : 480;
    const wid = 26;
    const y = 2.6;
    // Runway slab.
    mesh.addQuad(
      [fx - wid / 2, y, fz - len / 2], [fx + wid / 2, y, fz - len / 2],
      [fx + wid / 2, y, fz + len / 2], [fx - wid / 2, y, fz + len / 2], ASPHALT,
    );
    // Centreline dashes.
    for (let z = fz - len / 2 + 20; z < fz + len / 2 - 10; z += 40) {
      mesh.addQuad(
        [fx - 1, y + 0.15, z], [fx + 1, y + 0.15, z],
        [fx + 1, y + 0.15, z + 18], [fx - 1, y + 0.15, z + 18], LINE, 0.35,
      );
    }
    // Edge lights, lit at dusk and night.
    for (let z = fz - len / 2; z <= fz + len / 2; z += 40) {
      mesh.addBox([fx - wid / 2 - 3, y + 0.8, z], [0.7, 0.7, 0.7], LIGHT, 0, 1);
      mesh.addBox([fx + wid / 2 + 3, y + 0.8, z], [0.7, 0.7, 0.7], LIGHT, 0, 1);
    }
    // Windsocks on a pole beside the threshold. The cone itself is drawn
    // separately by the renderer so it can swing with the wind.
    const wx = fx + wid / 2 + 18;
    const wz = fz - len / 2 + 30;
    mesh.addBox([wx, y + 5, wz], [0.25, 5, 0.25], [0.8, 0.8, 0.8]);
  }
  // Meridian Gate: two rock spires flanking the route north of Gate Village.
  const gateZ = -1980;
  for (const sx of [-130, 130]) {
    const h = terrainHeight(sx, gateZ);
    mesh.addCone([sx, h + 150, gateZ], [sx, h, gateZ], 42, ROCK, 7);
    mesh.addCone([sx, h + 185, gateZ], [sx, h + 120, gateZ], 18, SNOW, 6);
  }
  return mesh;
}

// Windsocks: pole-top positions, one per airfield. The renderer draws a
// cone at each one, swung to point downwind.
export function windsockPlacements() {
  return PLACES.fields.map((f) => {
    const len = f.key === 'far' ? 320 : 480;
    return { pos: [f.pos[0] + 31, 2.6 + 9.4, f.pos[1] - len / 2 + 30] };
  });
}

// A canvas texture with the place's name, for a board you can read in flight.
export function makeBoardTexture(gl, title, sub) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#123524';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 72);
  ctx.fillStyle = '#e8b64c';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(sub, 256, 126);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

// Boards stand beside each runway threshold and at the Gate, facing the
// approach so the pilot reads the place before landing on it.
export function boardPlacements() {
  const out = [];
  for (const f of PLACES.fields) {
    out.push({
      title: f.short, sub: `${f.rwy} · MERIDIAN VALLEY`,
      pos: [f.pos[0] + 34, 2.6, f.pos[1] - 150], yaw: Math.PI / 2,
    });
  }
  out.push({
    title: 'MERIDIAN GATE', sub: 'NORTH PASS · 1,980 M',
    pos: [150, terrainHeight(150, -1980), -1980], yaw: Math.PI / 2,
  });
  return out;
}

// Fire sites on the east wall, for the Fire Bomber mission.
export function fireSites() {
  return [
    { pos: [470, -820], id: 0 },
    { pos: [490, -320], id: 1 },
    { pos: [450, 180], id: 2 },
  ].map((f) => ({ ...f, y: terrainHeight(f.pos[0], f.pos[1]) }));
}

// Ring line for the Golden Hour Run: down the valley, through the Gate.
export function ringLine() {
  const zs = [900, 300, -300, -900, -1500, -1980];
  return zs.map((z, i) => {
    const x = riverX(z) + (i % 2 === 0 ? 40 : -40);
    const y = terrainHeight(x, z) + 42 + (i === 5 ? 30 : 0);
    return { pos: [x, y, z], id: i };
  });
}

// Drop zones for the Supply Drop mission, beside each village and the Gate.
export function dropZones() {
  return [
    { pos: [150, 420], name: 'Riverside' },
    { pos: [-190, -240], name: 'Pine Hollow' },
    { pos: [120, -1420], name: 'Gate Village' },
    { pos: [60, -620], name: 'North Field' },
  ].map((d) => ({ ...d, y: terrainHeight(d.pos[0], d.pos[1]) }));
}

export function buildWorld() {
  return {
    terrain: buildTerrain(),
    water: buildWater(),
    forest: buildForestAndVillages(),
    airfields: buildAirfields(),
  };
}
