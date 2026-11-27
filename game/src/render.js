// The renderer: hand-rolled WebGL, no libraries. One lit program for the
// world (lambert sun + fog + water shimmer + emissive glow), a sky dome
// with a real sun disc and glow, a textured program for the place boards,
// and a line program for rain. Everything is offline static geometry.
import { LIGHT, RINGS, VALLEY } from './config.js';
import { Mesh, mat4Identity, mat4Multiply, mat4Perspective, mat4LookAt, mat4FromYawPitchRoll, mat4Translate } from './mesh.js';
import { buildWorld, makeBoardTexture, boardPlacements, windsockPlacements, fireSites, ringLine, dropZones } from './world.js';
import { buildJetMeshes } from './plane.js';
import { mulberry32 } from './random.js';

const MAIN_VERT = `
precision highp float;
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute float aGlow;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform mat3 uNormal;
uniform float uTime; uniform float uWater;
varying vec3 vCol; varying vec3 vNor; varying float vGlow; varying float vDist; varying vec3 vWp;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWp = wp.xyz;
  vec3 n = uNormal * aNor;
  if (uWater > 0.5) {
    n = normalize(n + vec3(sin(wp.x * 0.35 + uTime * 1.7) * 0.35, 0.0, sin(wp.z * 0.3 + uTime * 1.3) * 0.35));
  }
  vNor = n;
  vCol = aCol; vGlow = aGlow;
  vec4 vp = uView * wp;
  vDist = -vp.z;
  gl_Position = uProj * vp;
}`;

const MAIN_FRAG = `
precision highp float;
uniform vec3 uSunDir; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform float uAlpha; uniform float uTime; uniform float uWater;
varying vec3 vCol; varying vec3 vNor; varying float vGlow; varying float vDist; varying vec3 vWp;
void main() {
  vec3 n = normalize(vNor);
  float lam = 0.55 + 0.45 * max(dot(n, normalize(uSunDir)), 0.0);
  vec3 col = vCol * mix(lam, 1.0, vGlow);
  if (uWater > 0.5) {
    float shimmer = 0.5 + 0.5 * sin(vWp.x * 0.8 + uTime * 2.0) * sin(vWp.z * 0.7 + uTime * 1.6);
    col = col * (0.85 + shimmer * 0.35);
  }
  float f = smoothstep(uFogNear, uFogFar, vDist);
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, uAlpha);
}`;

const SKY_VERT = `
precision highp float;
attribute vec3 aPos;
uniform mat4 uProj; uniform mat4 uView;
varying vec3 vDir;
void main() {
  vDir = aPos;
  vec4 p = uProj * uView * vec4(aPos, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = `
precision highp float;
uniform vec3 uSunDir; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunColor; uniform float uSunStrength;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float t = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(t, 0.75));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  float disc = smoothstep(0.9993, 0.9997, s);
  float glow = pow(s, 8.0) * 0.45 + pow(s, 64.0) * 0.9;
  col += uSunColor * (disc * 1.4 + glow) * uSunStrength;
  gl_FragColor = vec4(col, 1.0);
}`;

const BOARD_VERT = `
precision highp float;
attribute vec3 aPos; attribute vec2 aUv;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
}`;

const BOARD_FRAG = `
precision highp float;
uniform sampler2D uTex; uniform float uBright;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(uTex, vUv).rgb * uBright, 1.0);
}`;

const LINE_VERT = `
precision highp float;
attribute vec3 aPos;
uniform mat4 uProj; uniform mat4 uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FRAG = `
precision highp float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

const WEATHER = {
  golden: {
    top: [0.42, 0.32, 0.55], horizon: [1.0, 0.62, 0.34], sun: [1.0, 0.78, 0.45],
    fog: [0.94, 0.66, 0.42], fogNear: 500, fogFar: 3400, sunStrength: 1.0, rain: false,
  },
  dusk: {
    top: [0.16, 0.14, 0.32], horizon: [0.85, 0.4, 0.28], sun: [1.0, 0.55, 0.3],
    fog: [0.62, 0.38, 0.3], fogNear: 420, fogFar: 2800, sunStrength: 0.9, rain: false,
  },
  smoke: {
    top: [0.5, 0.38, 0.4], horizon: [0.95, 0.6, 0.38], sun: [1.0, 0.7, 0.4],
    fog: [0.85, 0.6, 0.42], fogNear: 380, fogFar: 2400, sunStrength: 0.7, rain: false,
  },
  rain: {
    top: [0.12, 0.13, 0.2], horizon: [0.3, 0.3, 0.38], sun: [0.7, 0.7, 0.75],
    fog: [0.32, 0.33, 0.4], fogNear: 300, fogFar: 1700, sunStrength: 0.25, rain: true,
  },
};

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  }
  return p;
}

function uploadMesh(gl, mesh) {
  const a = mesh.toArrays();
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const stride = 10;
  const interleaved = new Float32Array(a.pos.length / 3 * stride);
  for (let i = 0; i < a.pos.length / 3; i += 1) {
    const o = i * stride;
    interleaved[o] = a.pos[i * 3];
    interleaved[o + 1] = a.pos[i * 3 + 1];
    interleaved[o + 2] = a.pos[i * 3 + 2];
    interleaved[o + 3] = a.nor[i * 3];
    interleaved[o + 4] = a.nor[i * 3 + 1];
    interleaved[o + 5] = a.nor[i * 3 + 2];
    interleaved[o + 6] = a.col[i * 3];
    interleaved[o + 7] = a.col[i * 3 + 1];
    interleaved[o + 8] = a.col[i * 3 + 2];
    interleaved[o + 9] = a.glow[i];
  }
  gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a.idx, gl.STATIC_DRAW);
  return { vbo, ibo, count: a.idx.length };
}

function ringMesh() {
  const mesh = new Mesh();
  const N = 18;
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * RINGS.radius;
    const y = Math.sin(a) * RINGS.radius;
    mesh.addBox([x, y, 0], [1.1, 1.1, 1.1], [1.0, 0.72, 0.2], 0, 0.9);
  }
  return mesh;
}

function skyMesh() {
  const mesh = new Mesh();
  const R = 3800;
  const segs = 16;
  const rings = 8;
  for (let r = 0; r < rings; r += 1) {
    const p0 = (r / rings) * Math.PI - Math.PI / 2;
    const p1 = ((r + 1) / rings) * Math.PI - Math.PI / 2;
    for (let s = 0; s < segs; s += 1) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const pt = (p, a) => [Math.cos(p) * Math.cos(a) * R, Math.sin(p) * R, Math.cos(p) * Math.sin(a) * R];
      mesh.addQuad(pt(p0, a0), pt(p0, a1), pt(p1, a1), pt(p1, a0), [1, 1, 1]);
    }
  }
  return mesh;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    this.main = program(gl, MAIN_VERT, MAIN_FRAG);
    this.sky = program(gl, SKY_VERT, SKY_FRAG);
    this.board = program(gl, BOARD_VERT, BOARD_FRAG);
    this.line = program(gl, LINE_VERT, LINE_FRAG);
    const world = buildWorld();
    this.world = {
      terrain: uploadMesh(gl, world.terrain),
      water: uploadMesh(gl, world.water),
      forest: uploadMesh(gl, world.forest),
      airfields: uploadMesh(gl, world.airfields),
    };
    const jet = buildJetMeshes();
    this.jet = {
      body: uploadMesh(gl, jet.body),
      burner: uploadMesh(gl, jet.burner),
      gear: uploadMesh(gl, jet.gear),
    };
    this.ring = uploadMesh(gl, ringMesh());
    this.skyMesh = uploadMesh(gl, skyMesh());
    // Cloud: three merged puffs, drawn many times.
    const cloud = new Mesh();
    cloud.addBox([0, 0, 0], [26, 5, 12], [0.96, 0.95, 0.94]);
    cloud.addBox([18, 2, 4], [16, 4, 9], [0.98, 0.97, 0.96]);
    cloud.addBox([-18, 1, -3], [14, 4, 8], [0.94, 0.93, 0.92]);
    this.cloud = uploadMesh(gl, cloud);
    const rng = mulberry32(99);
    this.clouds = [];
    for (let i = 0; i < 14; i += 1) {
      this.clouds.push({
        x: (rng() * 2 - 1) * 1100,
        y: 300 + rng() * 160,
        z: -2400 + rng() * 4000,
        s: 1.6 + rng() * 1.8,
        drift: 2 + rng() * 3,
        yaw: rng() * Math.PI,
      });
    }
    // Windsocks: one cone each, spun by the wind at draw time.
    const sock = new Mesh();
    sock.addCone([7, 0, 0], [0, 0, 0], 1.1, [1.0, 0.45, 0.15], 8);
    this.sock = uploadMesh(gl, sock);
    this.socks = windsockPlacements();
    // Birds: six, each two triangles, flapping.
    this.birds = [];
    for (let i = 0; i < 6; i += 1) {
      this.birds.push({
        cx: -300 + i * 120, cy: 120 + (i % 3) * 40, cz: -400 - i * 180,
        r: 60 + i * 12, phase: i * 1.1, speed: 0.12 + i * 0.015,
      });
    }
    this.birdBuf = this.makeDynamicBuffer(6 * 6 * 3);
    // Rain streaks, generated around the camera each frame.
    this.rainBuf = this.makeDynamicBuffer(260 * 2 * 3);
    this.rainPts = [];
    const rr = mulberry32(4242);
    for (let i = 0; i < 260; i += 1) {
      this.rainPts.push([(rr() * 2 - 1) * 90, rr() * 90, (rr() * 2 - 1) * 90, 60 + rr() * 40]);
    }
    // Place boards.
    this.boards = boardPlacements().map((b) => {
      const tex = makeBoardTexture(gl, b.title, b.sub);
      return { ...b, tex, buf: this.makeBoardBuffer() };
    });
    this.fires = fireSites();
    this.rings = ringLine();
    this.zones = dropZones();
    // Flame cone and smoke sheet, built once and reused every frame.
    const flame = new Mesh();
    flame.addCone([0, 26, 0], [0, 0, 0], 9, [1.0, 0.5, 0.1], 7);
    this.flame = uploadMesh(gl, flame);
    const sq = new Mesh();
    sq.addQuad([-5, 0, 0], [5, 0, 0], [5, 20, 0], [-5, 20, 0], [0.45, 0.42, 0.4]);
    this.smokeQuad = uploadMesh(gl, sq);
    this.weather = WEATHER.golden;
    this.eye = [0, 40, 1250];
    this.time = 0;
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.1, 0.1, 0.15, 1);
  }

  makeDynamicBuffer(floats) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floats), gl.DYNAMIC_DRAW);
    return buf;
  }

  makeBoardBuffer() {
    const gl = this.gl;
    // A 22 x 7 m board on two posts, facing the approach (yaw about y).
    const verts = new Float32Array([
      -11, 0, 0, 0, 0, 11, 0, 0, 1, 0, 11, 7, 0, 1, 1,
      -11, 0, 0, 0, 0, 11, 7, 0, 1, 1, -11, 7, 0, 0, 1,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    // Posts.
    const post = new Mesh();
    post.addBox([-9, -2.5, 0], [0.3, 2.5, 0.3], [0.25, 0.22, 0.2]);
    post.addBox([9, -2.5, 0], [0.3, 2.5, 0.3], [0.25, 0.22, 0.2]);
    return { buf, posts: uploadMesh(gl, post) };
  }

  setWeather(name) {
    this.weather = WEATHER[name] || WEATHER.golden;
  }

  resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return [w, h];
  }

  drawMain(mesh, model, opts = {}) {
    const gl = this.gl;
    gl.useProgram(this.main);
    const n = [
      model[0], model[1], model[2],
      model[4], model[5], model[6],
      model[8], model[9], model[10],
    ];
    gl.uniformMatrix4fv(gl.getUniformLocation(this.main, 'uProj'), false, this.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.main, 'uView'), false, this.view);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.main, 'uModel'), false, model);
    gl.uniformMatrix3fv(gl.getUniformLocation(this.main, 'uNormal'), false, n);
    gl.uniform3fv(gl.getUniformLocation(this.main, 'uSunDir'), LIGHT.sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.main, 'uFogColor'), this.weather.fog);
    gl.uniform1f(gl.getUniformLocation(this.main, 'uFogNear'), this.weather.fogNear);
    gl.uniform1f(gl.getUniformLocation(this.main, 'uFogFar'), this.weather.fogFar);
    gl.uniform1f(gl.getUniformLocation(this.main, 'uTime'), this.time);
    gl.uniform1f(gl.getUniformLocation(this.main, 'uWater'), opts.water ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.main, 'uAlpha'), opts.alpha ?? 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    const stride = 40;
    const set = (loc, size, off) => {
      const l = gl.getAttribLocation(this.main, loc);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off);
    };
    set('aPos', 3, 0);
    set('aNor', 3, 12);
    set('aCol', 3, 24);
    set('aGlow', 1, 36);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  drawSky() {
    const gl = this.gl;
    gl.useProgram(this.sky);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.sky, 'uProj'), false, this.proj);
    const viewNoTrans = this.view.slice();
    viewNoTrans[12] = 0; viewNoTrans[13] = 0; viewNoTrans[14] = 0;
    gl.uniformMatrix4fv(gl.getUniformLocation(this.sky, 'uView'), false, viewNoTrans);
    gl.uniform3fv(gl.getUniformLocation(this.sky, 'uSunDir'), LIGHT.sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.sky, 'uTop'), this.weather.top);
    gl.uniform3fv(gl.getUniformLocation(this.sky, 'uHorizon'), this.weather.horizon);
    gl.uniform3fv(gl.getUniformLocation(this.sky, 'uSunColor'), this.weather.sun);
    gl.uniform1f(gl.getUniformLocation(this.sky, 'uSunStrength'), this.weather.sunStrength);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyMesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.skyMesh.ibo);
    const l = gl.getAttribLocation(this.sky, 'aPos');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 40, 0);
    gl.drawElements(gl.TRIANGLES, this.skyMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  drawBoard(b) {
    const gl = this.gl;
    const model = mat4Multiply(
      mat4Translate(mat4Identity(), b.pos[0], b.pos[1] + 7, b.pos[2]),
      mat4FromYawPitchRoll(b.yaw, 0, 0),
    );
    gl.useProgram(this.board);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.board, 'uProj'), false, this.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.board, 'uView'), false, this.view);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.board, 'uModel'), false, model);
    gl.uniform1f(gl.getUniformLocation(this.board, 'uBright'), this.weather.rain ? 1.3 : 1.05);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    gl.uniform1i(gl.getUniformLocation(this.board, 'uTex'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.buf.buf);
    const l = gl.getAttribLocation(this.board, 'aPos');
    const u = gl.getAttribLocation(this.board, 'aUv');
    gl.enableVertexAttribArray(l);
    gl.enableVertexAttribArray(u);
    gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(u, 2, gl.FLOAT, false, 20, 12);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    // Posts under the board.
    this.drawMain(b.buf.posts, model);
  }

  drawLines(points, color) {
    const gl = this.gl;
    gl.useProgram(this.line);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.line, 'uProj'), false, this.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.line, 'uView'), false, this.view);
    gl.uniform4fv(gl.getUniformLocation(this.line, 'uColor'), color);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rainBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
    const l = gl.getAttribLocation(this.line, 'aPos');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, points.length / 3);
  }

  drawBirds() {
    const gl = this.gl;
    const verts = [];
    for (const b of this.birds) {
      const a = this.time * b.speed + b.phase;
      const x = b.cx + Math.cos(a) * b.r;
      const z = b.cz + Math.sin(a) * b.r;
      const y = b.cy + Math.sin(this.time * 0.7 + b.phase) * 6;
      const flap = Math.sin(this.time * 9 + b.phase) * 1.6;
      const dir = [-Math.sin(a), 0, Math.cos(a)];
      const side = [-dir[2], 0, dir[0]];
      const tip = (s) => [x + side[0] * 3 * s, y + flap * s, z + side[2] * 3 * s];
      const nose = [x + dir[0] * 2.2, y, z + dir[2] * 2.2];
      const tail = [x - dir[0] * 1.6, y, z - dir[2] * 1.6];
      for (const tri of [[nose, tip(1), tail], [nose, tail, tip(-1)]]) {
        for (const p of tri) verts.push(p[0], p[1], p[2]);
      }
    }
    // Birds as flat dark triangles through the main program's line path:
    // reuse the rain buffer + line program for cheap dark strokes.
    const lines = [];
    for (let i = 0; i < verts.length; i += 9) {
      lines.push(verts[i], verts[i + 1], verts[i + 2], verts[i + 3], verts[i + 4], verts[i + 5]);
      lines.push(verts[i + 3], verts[i + 4], verts[i + 5], verts[i + 6], verts[i + 7], verts[i + 8]);
    }
    this.drawLines(lines, [0.12, 0.1, 0.12, 0.9]);
  }

  // s = { plane, mission, camera: 'chase'|'cockpit'|'flyover', flyoverT, wind }
  render(s, dt) {
    const gl = this.gl;
    this.time += dt;
    const [w, h] = this.resize();
    this.proj = mat4Perspective((62 * Math.PI) / 180, w / h, 0.5, 9000);
    const p = s.plane;
    const fwd = [
      Math.sin(p.yaw) * Math.cos(p.pitch),
      Math.sin(p.pitch),
      -Math.cos(p.yaw) * Math.cos(p.pitch),
    ];
    let eye;
    let look;
    if (s.camera === 'cockpit') {
      // Eye ahead of the nose tip (4.5) and above the fuselage roof (1.05):
      // the old eye sat 0.05 above the livery stripe, so any roll swung the
      // orange stripe into the windscreen.
      eye = [p.pos[0] + fwd[0] * 4.8, p.pos[1] + 1.5, p.pos[2] + fwd[2] * 4.8];
      look = [p.pos[0] + fwd[0] * 60, p.pos[1] + fwd[1] * 60 + 1, p.pos[2] + fwd[2] * 60];
    } else if (s.camera === 'flyover') {
      const a = this.time * 0.25;
      eye = [p.pos[0] + Math.cos(a) * 42, p.pos[1] + 16, p.pos[2] + Math.sin(a) * 42];
      look = p.pos;
    } else {
      const want = [
        p.pos[0] - fwd[0] * 15 + 0, p.pos[1] - fwd[1] * 15 + 4.2, p.pos[2] - fwd[2] * 15,
      ];
      for (let i = 0; i < 3; i += 1) this.eye[i] += (want[i] - this.eye[i]) * Math.min(1, 5 * dt);
      eye = this.eye;
      look = [p.pos[0] + fwd[0] * 26, p.pos[1] + fwd[1] * 26, p.pos[2] + fwd[2] * 26];
    }
    this.view = mat4LookAt(eye, look, [0, 1, 0]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawSky();
    const I = mat4Identity();
    this.drawMain(this.world.terrain, I);
    this.drawMain(this.world.water, I, { water: true });
    this.drawMain(this.world.forest, I);
    this.drawMain(this.world.airfields, I);
    for (const b of this.boards) this.drawBoard(b);
    // Clouds drift east.
    for (const c of this.clouds) {
      const x = ((c.x + this.time * c.drift + 1300) % 2600) - 1300;
      const model = mat4Multiply(
        mat4Translate(mat4Identity(), x, c.y, c.z),
        mat4FromYawPitchRoll(c.yaw, 0, 0),
      );
      const scaled = model.slice();
      scaled[0] *= c.s; scaled[5] *= c.s; scaled[10] *= c.s;
      this.drawMain(this.cloud, scaled);
    }
    // Windsocks point downwind.
    const windAngle = Math.atan2(s.wind ? s.wind[0] : -1, s.wind ? s.wind[1] : 0);
    for (const ws of this.socks) {
      const model = mat4Multiply(
        mat4Translate(mat4Identity(), ws.pos[0], ws.pos[1], ws.pos[2]),
        mat4FromYawPitchRoll(windAngle, 0, 0),
      );
      this.drawMain(this.sock, model);
    }
    // Rings, still to fly.
    if (s.mission) {
      const t = this.time;
      for (const r of s.mission.rings) {
        if (r.taken) continue;
        const model = mat4Multiply(
          mat4Translate(mat4Identity(), r.pos[0], r.pos[1] + Math.sin(t * 1.5 + r.id) * 1.2, r.pos[2]),
          mat4FromYawPitchRoll(0, 0, t * 0.25),
        );
        this.drawMain(this.ring, model);
      }
      // Drop zones: green ground rings.
      for (const z of s.mission.zones) {
        if (z.hit) continue;
        const pulse = 0.7 + 0.3 * Math.sin(t * 3);
        const model = mat4Multiply(
          mat4Translate(mat4Identity(), z.pos[0], z.y + 1, z.pos[1]),
          mat4FromYawPitchRoll(0, 0, 0),
        );
        const scaled = model.slice();
        scaled[0] *= pulse; scaled[10] *= pulse;
        this.drawMain(this.ring, scaled);
      }
      // Fires: flame cones + smoke.
      for (const f of s.mission.fires) {
        if (f.out) continue;
        this.drawMain(this.flame, mat4Translate(mat4Identity(), f.pos[0], f.y, f.pos[1]));
        // Smoke column: rising grey sheets, billboarded to the valley axis.
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        for (let i = 0; i < 5; i += 1) {
          const sy = f.y + 30 + ((this.time * 9 + i * 22) % 110);
          const sway = Math.sin(this.time * 0.8 + i * 2) * 6;
          const k = 0.7 + i * 0.35;
          const sm = mat4Translate(mat4Identity(), f.pos[0] + sway, sy, f.pos[1]);
          sm[0] *= k; sm[5] *= k;
          this.drawMain(this.smokeQuad, sm, { alpha: 0.22 });
        }
        gl.disable(gl.BLEND);
      }
    }
    // The jet.
    const rot = mat4FromYawPitchRoll(p.yaw, p.pitch, p.roll);
    const model = mat4Multiply(mat4Translate(mat4Identity(), p.pos[0], p.pos[1], p.pos[2]), rot);
    this.drawMain(this.jet.body, model);
    if (p.throttle > 0.15) {
      const bs = model.slice();
      const k = 0.7 + p.throttle * 0.9;
      bs[10] *= k;
      this.drawMain(this.jet.burner, bs);
    }
    if (p.gearDown) this.drawMain(this.jet.gear, model);
    this.drawBirds();
    // Rain streaks around the camera in rain weather.
    if (this.weather.rain) {
      const pts = [];
      for (const r of this.rainPts) {
        const x = eye[0] + r[0];
        const y = eye[1] + ((r[1] - this.time * r[3]) % 90);
        const z = eye[2] + r[2];
        pts.push(x, y, z, x - 1.5, y - 7, z);
      }
      this.drawLines(pts, [0.75, 0.8, 0.9, 0.45]);
    }
    return { eye, look };
  }
}
