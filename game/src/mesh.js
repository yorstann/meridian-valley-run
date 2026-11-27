// Small matrix/vector helpers and a mesh builder. Everything the game draws
// is triangles in one of these builders, merged and uploaded once.
export function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mat4Multiply(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  // Column-major: column 2 is [0, 0, A, B], column 3 is [0, 0, -1, 0].
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, 2 * far * near * nf, 0, 0, -1, 0];
}

export function mat4LookAt(eye, target, up) {
  const zx = eye[0] - target[0];
  const zy = eye[1] - target[1];
  const zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz);
  const z = [zx / zl, zy / zl, zz / zl];
  let xx = up[1] * z[2] - up[2] * z[1];
  let xy = up[2] * z[0] - up[0] * z[2];
  let xz = up[0] * z[1] - up[1] * z[0];
  zl = Math.hypot(xx, xy, xz) || 1;
  const x = [xx / zl, xy / zl, xz / zl];
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
    1,
  ];
}

export function mat4FromYawPitchRoll(yaw, pitch, roll) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  // R = Ry(yaw) * Rx(pitch) * Rz(roll), column-major.
  return [
    cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, 0,
    -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, 0,
    sy * cp, -sp, cy * cp, 0,
    0, 0, 0, 1,
  ];
}

export function mat4Translate(m, x, y, z) {
  const o = m.slice();
  o[12] = m[0] * x + m[4] * y + m[8] * z + m[12];
  o[13] = m[1] * x + m[5] * y + m[9] * z + m[13];
  o[14] = m[2] * x + m[6] * y + m[10] * z + m[14];
  return o;
}

export function vec3Normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// A Mesh collects coloured triangles. `color` is [r,g,b] 0..1, `glow` marks
// emissive faces (runway lights, nav lights, sun-lit boards) that skip the
// lambert shade so they read at dusk and night.
export class Mesh {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.glow = [];
    this.idx = [];
  }

  get vertexCount() {
    return this.pos.length / 3;
  }

  addTri(a, b, c, color, glow = 0) {
    const base = this.vertexCount;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = vec3Normalize([
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ]);
    if (n[1] < 0 && Math.abs(n[1]) > 0.5) n = [-n[0], -n[1], -n[2]];
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.col.push(color[0], color[1], color[2]);
      this.glow.push(glow);
    }
    this.idx.push(base, base + 1, base + 2);
    return this;
  }

  addQuad(a, b, c, d, color, glow = 0) {
    this.addTri(a, b, c, color, glow);
    this.addTri(a, c, d, color, glow);
    return this;
  }

  // Axis-aligned box centred at `c` with half-sizes `h`, rotated by yaw.
  addBox(c, h, color, yaw = 0, glow = 0) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rot = (x, z) => [c[0] + x * cy + z * sy, c[1], c[2] - x * sy + z * cy];
    const x0 = -h[0];
    const x1 = h[0];
    const y0 = c[1] - h[1];
    const y1 = c[1] + h[1];
    const z0 = -h[2];
    const z1 = h[2];
    const p = (x, y, z) => {
      const r = rot(x, z);
      return [r[0], y, r[2]];
    };
    // top, bottom, front, back, left, right
    this.addQuad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), color, glow);
    this.addQuad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), color, glow);
    this.addQuad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color, glow);
    this.addQuad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), color, glow);
    this.addQuad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), color, glow);
    this.addQuad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), color, glow);
    return this;
  }

  // A tapered box: front half-size `hF`, back half-size `hB`, length along z.
  addTaper(c, len, hF, hB, color, yaw = 0) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rot = (x, z) => [c[0] + x * cy + z * sy, c[1], c[2] - x * sy + z * cy];
    const zF = len / 2;
    const zB = -len / 2;
    const p = (x, y, z) => {
      const r = rot(x, z);
      return [r[0], y, r[2]];
    };
    const f = (sx, sy2, z, h) => p(sx * h[0], sy2 * h[1], z);
    this.addQuad(f(-1, 1, zF, hF), f(1, 1, zF, hF), f(1, 1, zB, hB), f(-1, 1, zB, hB), color);
    this.addQuad(f(-1, -1, zB, hB), f(1, -1, zB, hB), f(1, -1, zF, hF), f(-1, -1, zF, hF), color);
    this.addQuad(f(-1, -1, zF, hF), f(1, -1, zF, hF), f(1, 1, zF, hF), f(-1, 1, zF, hF), color);
    this.addQuad(f(1, -1, zB, hB), f(-1, -1, zB, hB), f(-1, 1, zB, hB), f(1, 1, zB, hB), color);
    this.addQuad(f(-1, -1, zB, hB), f(-1, -1, zF, hF), f(-1, 1, zF, hF), f(-1, 1, zB, hB), color);
    this.addQuad(f(1, -1, zF, hF), f(1, -1, zB, hB), f(1, 1, zB, hB), f(1, 1, zF, hF), color);
    return this;
  }

  // Cone with its tip at `tip`, base centre `base`, base radius `r`.
  addCone(tip, base, r, color, segments = 8) {
    const axis = vec3Normalize([base[0] - tip[0], base[1] - tip[1], base[2] - tip[2]]);
    const ref = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = vec3Normalize([
      axis[1] * ref[2] - axis[2] * ref[1],
      axis[2] * ref[0] - axis[0] * ref[2],
      axis[0] * ref[1] - axis[1] * ref[0],
    ]);
    const v = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p0 = [base[0] + (Math.cos(a0) * u[0] + Math.sin(a0) * v[0]) * r,
        base[1] + (Math.cos(a0) * u[1] + Math.sin(a0) * v[1]) * r,
        base[2] + (Math.cos(a0) * u[2] + Math.sin(a0) * v[2]) * r];
      const p1 = [base[0] + (Math.cos(a1) * u[0] + Math.sin(a1) * v[0]) * r,
        base[1] + (Math.cos(a1) * u[1] + Math.sin(a1) * v[1]) * r,
        base[2] + (Math.cos(a1) * u[2] + Math.sin(a1) * v[2]) * r];
      this.addTri(tip, p0, p1, color);
      this.addTri(base, p1, p0, color);
    }
    return this;
  }

  // Flat prism (a swept wing / fin): a quad strip between two chords.
  addWing(root, tip, chordRoot, chordTip, thick, color) {
    const dx = tip[0] - root[0];
    const dz = tip[2] - root[2];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const r0 = [root[0] - nx * chordRoot / 2, root[1], root[2] - nz * chordRoot / 2];
    const r1 = [root[0] + nx * chordRoot / 2, root[1], root[2] + nz * chordRoot / 2];
    const t0 = [tip[0] - nx * chordTip / 2, tip[1], tip[2] - nz * chordTip / 2];
    const t1 = [tip[0] + nx * chordTip / 2, tip[1], tip[2] + nz * chordTip / 2];
    const up = (p) => [p[0], p[1] + thick, p[2]];
    this.addQuad(up(r0), up(t0), up(t1), up(r1), color);
    this.addQuad(r1, t1, t0, r0, color);
    this.addQuad(r0, t0, up(t0), up(r0), color);
    this.addQuad(t1, r1, up(r1), up(t1), color);
    this.addQuad(r0, up(r0), up(r1), r1, color);
    this.addQuad(t0, r0, r1, t1, color);
    return this;
  }

  toArrays() {
    return {
      pos: new Float32Array(this.pos),
      nor: new Float32Array(this.nor),
      col: new Float32Array(this.col),
      glow: new Float32Array(this.glow),
      idx: new Uint16Array(this.idx), // Uint16: valid in every WebGL1 context; Uint32 needs an extension SwiftShader lacks.
    };
  }
}
