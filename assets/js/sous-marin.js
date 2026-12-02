// Le sous-marin CLASSIC en 3D (vrai modele du jeu, assets/model/classic.json + classic.jpg) qui accompagne le visiteur :
// - dans l'ecran d'accueil il flotte a sa place (element #sub-spot), puis il glisse sur le cote et suit le defilement ;
//   opts : sideX/sideY (cote, ecran large), sideXm/sideYm (mobile), sideScale, sideAfter (fraction d'ecran), noSide ;
// - il plonge le nez en bas quand on descend, le leve quand on remonte, se balance, se penche ;
// - son visage LED reprend celui du menu du jeu (SubmarineFace) : grille 25 x 16, memes yeux et memes reactions -
//   il cligne, suit le pointeur des yeux, sourit, s'etonne quand on defile vite, a le vertige, tombe amoureux des
//   boutons des stores, s'endort (zZ) si on ne fait plus rien et se reveille en sursaut.
// Eclairage doux regle sur le menu (jaune franc, peu de reflets). Sans WebGL 2 : image fixe.
import { Renderer, Camera, Transform, Program, Mesh, Geometry, Texture } from './vendor/ogl.mjs';

const GW = 25, GH = 16;
const EYE_W = 8, EYE_H = 10, EYE_ROW = 8, LEFT = 2, RIGHT = 15, CORNER = 3.5;
const COL = {
  eye: [0.30, 1.0, 0.84], happy: [0.30, 1.0, 0.86], sleep: [0.22, 0.62, 0.9],
  love: [1.0, 0.30, 0.55], alert: [1.0, 0.70, 0.15], focus: [1.0, 0.74, 0.25]
};
const P = {
  happy: ['...##...', '..####..', '.##..##.', '##....##'],
  closed: ['#......#', '.######.'],
  x: ['##....##', '###..###', '.######.', '..####..', '..####..', '.######.', '###..###', '##....##'],
  heartBig: ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...'],
  heartSmall: ['.##..##.', '########', '.######.', '..####..', '...##...'],
  exclaim: ['###', '###', '.#.', '.#.', '...', '.#.'],
  smallZ: ['####', '..#.', '.#..', '####'],
  bigZ: ['#####', '...#.', '..#..', '.#...', '#####']
};
const DURATION = { happy: 1.4, wink: 1.0, surprised: 0.9, sleepy: 2.2, love: 1.8, dizzy: 1.1, focus: 1.2 };

// ---------------------------------------------------------------- grille de LED (comme PixelFaceBuffer)
class FaceBuffer {
  constructor() { this.data = new Uint8Array(GW * GH * 4); }
  clear() { this.data.fill(0); }
  set(x, y, c, a = 1) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = ((GH - 1 - y) * GW + x) * 4;   // ligne 0 = haut de la grille
    this.data[i] = Math.max(this.data[i], c[0] * a * 255);
    this.data[i + 1] = Math.max(this.data[i + 1], c[1] * a * 255);
    this.data[i + 2] = Math.max(this.data[i + 2], c[2] * a * 255);
    this.data[i + 3] = 255;
  }
  inRound(i, j, w, h, r) {
    r = Math.min(r, Math.min(w, h) * 0.5);
    const px = i + 0.5, py = j + 0.5;
    const dx = px - Math.min(Math.max(px, r), w - r), dy = py - Math.min(Math.max(py, r), h - r);
    return dx * dx + dy * dy <= r * r + 0.01;
  }
  rounded(left, top, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.inRound(i, j, w, h, CORNER)) this.set(left + i, top + j, c);
  }
  draw(pattern, left, top, c, a = 1) {
    pattern.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#') this.set(left + i, top + j, c, a);
        else if (row[i] === '+') this.set(left + i, top + j, c, a * 0.5);
      }
    });
  }
  slanted(left, top, mirror, c) {
    for (let j = 0; j < EYE_H; j++) for (let i = 0; i < EYE_W; i++) {
      if (!this.inRound(i, j, EYE_W, EYE_H, CORNER)) continue;
      const inner = mirror ? EYE_W - 1 - i : i;
      if (j < (inner - 2) * 0.8) continue;
      this.set(left + i, top + j, c);
    }
  }
}

// ---------------------------------------------------------------- shaders
const hullVertex = `#version 300 es
in vec3 position; in vec3 normal; in vec2 uv;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
out vec2 vUv; out vec3 vN; out vec3 vW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// Teint du menu : couleur de la texture presque pleine, ombrage doux, petit reflet large, bord cyan des abysses.
const hullFragment = `#version 300 es
precision highp float;
uniform sampler2D tMap; uniform vec3 cameraPosition; uniform vec3 uKey; uniform vec3 uSky; uniform vec3 uGround;
uniform vec3 uRim; uniform float uSpec; uniform float uDepthTint;
in vec2 vUv; in vec3 vN; in vec3 vW; out vec4 color;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  vec3 alb = texture(tMap, vUv).rgb;
  float wrap = clamp((dot(n, uKey) + 0.45) / 1.45, 0.0, 1.0);
  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
  vec3 c = alb * (amb + wrap * 0.42);
  vec3 h = normalize(uKey + v);
  c += pow(max(dot(n, h), 0.0), 36.0) * uSpec;
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c += uRim * fr * 0.28;
  c = mix(c, c * vec3(0.78, 0.9, 1.05), uDepthTint);
  color = vec4(c, 1.0);
}`;
const faceVertex = `#version 300 es
in vec3 position; in vec3 uv;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
out vec3 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Port de PixelFace.shader : LED arrondies, halo, LED eteintes, fondu elliptique ; additif.
const faceFragment = `#version 300 es
precision highp float;
uniform sampler2D tFace; uniform vec2 uGrid; uniform float uBright; uniform float uFill; uniform float uRound;
uniform float uGlow; uniform float uEdge; uniform vec3 uOff;
in vec3 vUv; out vec4 color;
vec3 cellAt(ivec2 c) {
  if (c.x < 0 || c.y < 0 || c.x >= int(uGrid.x) || c.y >= int(uGrid.y)) return vec3(0.0);
  return texelFetch(tFace, c, 0).rgb;
}
void main() {
  vec2 grid = vUv.xy * uGrid;
  ivec2 cell = ivec2(floor(grid));
  vec2 f = fract(grid) - 0.5;
  vec3 here = cellAt(cell);
  vec2 q = abs(f) - (uFill * 0.5 - uRound);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound;
  float aa = max(fwidth(grid.x), fwidth(grid.y)) * 0.75;
  float px = 1.0 - smoothstep(-aa, aa, d);
  vec3 halo = vec3(0.0);
  for (int oy = -1; oy <= 1; oy++) for (int ox = -1; ox <= 1; ox++) {
    vec3 n = cellAt(cell + ivec2(ox, oy));
    vec2 delta = vec2(float(ox), float(oy)) - f;
    halo += n * exp(-dot(delta, delta) * 1.9);
  }
  vec2 e = (vUv.xy - 0.5) * 2.0;
  float mask = 1.0 - smoothstep(1.0 - uEdge, 1.0, length(e));
  float lit = clamp(dot(here, vec3(0.34, 0.33, 0.33)) * 3.0, 0.0, 1.0);
  vec3 c = here * px;
  c += here * here * px * 0.35;
  c += halo * (uGlow * 0.3) * mask;
  c += uOff * px * (1.0 - lit) * mask;
  c *= uBright * (1.0 - clamp(vUv.z, 0.0, 1.0));
  color = vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- outils
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
const qAxis = (x, y, z, ang) => { const s = Math.sin(ang / 2); return [x * s, y * s, z * s, Math.cos(ang / 2)]; };
// ressort amorti (suivi doux, avec un peu d'elan)
function spring(st, target, k, d, dt) { st.v += ((target - st.x) * k - st.v * d) * dt; st.x += st.v * dt; return st.x; }

export async function mountSubmarine(canvas, spot, fallbackSrc, opts = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new Renderer({ canvas, alpha: true, antialias: true, dpr: Math.min(2, devicePixelRatio || 1) }); } catch (e) { renderer = null; }
  if (!renderer || !renderer.isWebgl2) return fallback();
  const gl = renderer.gl;
  gl.clearColor(0, 0, 0, 0);

  let data;
  try {
    // classic.json = le fichier binaire de l'export (en-tete JSON + tableaux) en base64 (tous les hebergeurs le servent)
    const pack = await (await fetch(new URL('../model/classic.json', import.meta.url))).json();
    const bin = atob(pack.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const buf = bytes.buffer;
    const n = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const floats = new Float32Array(buf, 4 + n, head.floats);
    const shorts = new Uint16Array(buf, 4 + n + head.floats * 4, head.shorts);
    const F = k => floats.subarray(head[k][0], head[k][0] + head[k][1]);
    const S = k => shorts.subarray(head[k][0], head[k][0] + head[k][1]);
    data = { head, F, S };
  } catch (e) { return fallback(); }

  const img = new Image();
  img.src = new URL('../model/classic.jpg', import.meta.url).href;
  try { await img.decode(); } catch (e) { return fallback(); }

  const camera = new Camera(gl, { fov: 30, near: 0.1, far: 50 });
  camera.position.set(0, 0, 8);
  const scene = new Transform();
  const sub = new Transform();
  sub.setParent(scene);

  const hullGeo = new Geometry(gl, {
    position: { size: 3, data: data.F('hullPos') }, normal: { size: 3, data: data.F('hullNor') },
    uv: { size: 2, data: data.F('hullUv') }, index: { data: data.S('hullIdx') }
  });
  const tex = new Texture(gl, { image: img, generateMipmaps: true });
  const hullProg = new Program(gl, {
    vertex: hullVertex, fragment: hullFragment, cullFace: gl.BACK,
    uniforms: {
      tMap: { value: tex }, uKey: { value: [-0.35, 0.75, 0.56] }, uSky: { value: [0.86, 0.9, 0.98] }, uGround: { value: [0.5, 0.58, 0.72] },
      uRim: { value: [0.35, 0.9, 1.0] }, uSpec: { value: 0.1 }, uDepthTint: { value: 0 }
    }
  });
  const hull = new Mesh(gl, { geometry: hullGeo, program: hullProg });
  hull.setParent(sub);

  const buffer = new FaceBuffer();
  const faceTex = new Texture(gl, { image: buffer.data, width: GW, height: GH, generateMipmaps: false, minFilter: gl.NEAREST, magFilter: gl.NEAREST, flipY: false });
  const fp = data.head.face;
  const faceGeo = new Geometry(gl, { position: { size: 3, data: data.F('facePos') }, uv: { size: 3, data: data.F('faceUv') }, index: { data: data.S('faceIdx') } });
  const faceProg = new Program(gl, {
    vertex: faceVertex, fragment: faceFragment, transparent: true, depthWrite: false, cullFace: null,
    uniforms: {
      tFace: { value: faceTex }, uGrid: { value: [GW, GH] }, uBright: { value: fp.brightness }, uFill: { value: fp.fill },
      uRound: { value: fp.roundness }, uGlow: { value: fp.glow }, uEdge: { value: fp.edgeFade }, uOff: { value: fp.off }
    }
  });
  faceProg.setBlendFunc(gl.ONE, gl.ONE);
  const face = new Mesh(gl, { geometry: faceGeo, program: faceProg, renderOrder: 1 });
  face.onBeforeRender(() => { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); });
  face.onAfterRender(() => gl.disable(gl.POLYGON_OFFSET_FILL));
  face.setParent(sub);

  // ------------------------------------------------------------ humeur et regard (comme SubmarineFace)
  let t0 = performance.now() / 1000, now = 0;
  let mood = 'idle', moodStart = 0, moodDur = 0, bootStart = 0;
  let nextBlink = 1.6, blinkStart = -9, nextGaze = 1.2, lastActivity = 0, nextSpont = 12;
  const gaze = { x: 0, y: 0 }, gazeTarget = { x: 0, y: 0 };
  let pointer = null, pointerAt = -9, bottomHappy = false;
  const setMood = (m, d) => { mood = m; moodStart = now; moodDur = d ?? DURATION[m] ?? 0; };
  const asleep = () => mood === 'sleepy' || mood === 'sleeping';
  const activity = () => {
    lastActivity = now;
    if (asleep()) setMood('surprised');
  };
  setMood('happy', 1.6);

  const blinkOpen = () => {
    if (now >= nextBlink) { blinkStart = now; nextBlink = now + 2.2 + Math.random() * 3.3; }
    const b = (now - blinkStart) / 0.16;
    return b >= 0 && b < 1 ? Math.abs(b * 2 - 1) : 1;
  };
  const bootOpen = () => clamp((now - bootStart - 0.15) / 0.6, 0.1, 1);

  function drawFace() {
    buffer.clear();
    const lx = Math.round(gaze.x * 2), ly = Math.round(gaze.y * 1.5);
    const mt = now - moodStart;
    const round = (h, sx, sy, c) => { const top = EYE_ROW - Math.floor(h / 2) + sy; buffer.rounded(LEFT + sx, top, EYE_W, h, c); buffer.rounded(RIGHT + sx, top, EYE_W, h, c); };
    switch (mood) {
      case 'idle': round(Math.max(1, Math.round(EYE_H * Math.min(blinkOpen(), bootOpen()))), lx, ly, COL.eye); break;
      case 'happy': { const b = Math.floor(mt * 7) % 2; const top = EYE_ROW - 2 + ly - b; buffer.draw(P.happy, LEFT + lx, top, COL.happy); buffer.draw(P.happy, RIGHT + lx, top, COL.happy); break; }
      case 'wink': buffer.rounded(LEFT + lx, EYE_ROW - EYE_H / 2 + ly, EYE_W, EYE_H, COL.eye); buffer.draw(P.happy, RIGHT + lx, EYE_ROW - 2 + ly, COL.happy); break;
      case 'surprised': round(EYE_H + 2, 0, 0, COL.eye); buffer.draw(P.exclaim, (GW - 3) >> 1, 3, COL.alert, 0.9 + 0.1 * Math.sin(now * 30)); break;
      case 'sleepy': {
        const u = clamp(mt / DURATION.sleepy, 0, 1);
        const h = Math.max(1, Math.round(EYE_H * (1 - clamp(u * 1.4, 0, 1))));
        const c = COL.eye.map((v, i) => lerp(v, COL.sleep[i], u));
        const bottom = EYE_ROW + EYE_H / 2;
        buffer.rounded(LEFT, bottom - h, EYE_W, h, c); buffer.rounded(RIGHT, bottom - h, EYE_W, h, c); break;
      }
      case 'sleeping': {
        const top = EYE_ROW + 2 + (Math.sin(mt * 2.6) > 0.2 ? 1 : 0);
        buffer.draw(P.closed, LEFT, top, COL.sleep); buffer.draw(P.closed, RIGHT, top, COL.sleep);
        const cyc = mt % 3.4, fade = cyc > 2.8 ? clamp((3.4 - cyc) / 0.6, 0, 1) : 1;
        if (cyc > 0.5) buffer.draw(P.smallZ, 15, 5, COL.sleep, fade);
        if (cyc > 1.3) buffer.draw(P.bigZ, 19, 0, COL.sleep, fade);
        break;
      }
      case 'love': { const hp = Math.floor(mt * 5) % 2 === 0 ? P.heartBig : P.heartSmall; const top = EYE_ROW - (hp.length >> 1); buffer.draw(hp, LEFT, top, COL.love); buffer.draw(hp, RIGHT, top, COL.love); break; }
      case 'focus': buffer.slanted(LEFT, EYE_ROW - EYE_H / 2, false, COL.focus); buffer.slanted(RIGHT, EYE_ROW - EYE_H / 2, true, COL.focus); break;
      case 'dizzy': { const w = Math.floor(mt * 12) % 2; const top = EYE_ROW - 4; buffer.draw(P.x, LEFT, top + w, COL.eye); buffer.draw(P.x, RIGHT, top + 1 - w, COL.eye); break; }
    }
    faceTex.image = buffer.data;
    faceTex.needsUpdate = true;
  }

  function updateMood(scrollVel, atBottom) {
    if (mood !== 'idle' && mood !== 'sleeping' && moodDur > 0 && now - moodStart >= moodDur) {
      if (mood === 'sleepy') setMood('sleeping', 0);
      else if (mood === 'surprised' || mood === 'love' || mood === 'dizzy') setMood('happy');
      else setMood('idle', 0);
    }
    const speed = Math.abs(scrollVel);
    if (speed > 5200 && mood !== 'dizzy') setMood('dizzy');
    else if (speed > 2600 && (mood === 'idle' || mood === 'happy' || mood === 'wink')) setMood('surprised');
    if (atBottom && !bottomHappy && (mood === 'idle' || mood === 'wink')) { bottomHappy = true; setMood('happy'); }
    if (!atBottom) bottomHappy = false;
    if (mood === 'idle' && now - lastActivity > 14) setMood('sleepy');
    if (mood === 'idle' && now > nextSpont) { nextSpont = now + 10 + Math.random() * 8; setMood(Math.random() < 0.55 ? 'happy' : 'wink'); }
  }

  // ------------------------------------------------------------ evenements
  addEventListener('pointermove', e => { pointer = { x: e.clientX, y: e.clientY }; pointerAt = now; activity(); }, { passive: true });
  addEventListener('pointerdown', () => activity(), { passive: true });
  addEventListener('keydown', () => activity());
  addEventListener('db-sub', e => {
    activity();
    if (e.detail === 'love' && !asleep()) setMood('love');
    else if (e.detail === 'happy') setMood('happy');
    else if (DURATION[e.detail] && !asleep()) setMood(e.detail);   // surprised, focus, wink, dizzy...
  });

  // ------------------------------------------------------------ boucle
  const st = { x: { x: 0.5, v: 0 }, y: { x: 0.5, v: 0 }, r: { x: 120, v: 0 }, pitch: { x: 0, v: 0 }, yaw: { x: -0.95, v: 0 }, roll: { x: 0, v: 0 } };
  let lastScroll = scrollY, scrollVel = 0, last = performance.now(), first = true;

  function resize() { renderer.setSize(innerWidth, innerHeight); camera.perspective({ aspect: innerWidth / innerHeight }); }
  addEventListener('resize', resize);
  resize();

  function frame(tms) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (tms - last) / 1000));
    last = tms;
    now = tms / 1000 - t0;
    const vw = innerWidth, vh = innerHeight;

    // defilement : vitesse lissee (px/s)
    const sy = scrollY;
    const raw = (sy - lastScroll) / dt;
    lastScroll = sy;
    scrollVel = lerp(scrollVel, raw, 1 - Math.exp(-dt * 10));
    if (Math.abs(raw) > 30) activity();
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const atBottom = sy >= maxScroll - 4;

    // place : dans l'accueil (#sub-spot), puis sur le cote
    const wide = vw >= 860;
    const r = spot.getBoundingClientRect();
    const heroX = (r.left + r.width / 2) / vw, heroY = (r.top + r.height / 2) / vh;
    const heroR = Math.min(r.width, r.height) * 0.72;
    const sideX = wide ? (opts.sideX ?? 0.87) : (opts.sideXm ?? 0.84), sideY = wide ? (opts.sideY ?? 0.55) : (opts.sideYm ?? 0.88);
    const sideR = (wide ? Math.min(vw, vh) * 0.2 : vw * 0.17) * (opts.sideScale ?? 1);
    const k = opts.noSide ? 0 : smooth(sy / (vh * (opts.sideAfter ?? 0.55)));
    const tx = lerp(heroX, sideX, k), ty = lerp(clamp(heroY, -0.2, 1.2), sideY, k), tr = lerp(heroR, sideR, k);
    if (first) { st.x.x = tx; st.y.x = ty; st.r.x = tr; first = false; }
    const sx = spring(st.x, tx, 40, 11, dt), syv = spring(st.y, ty, 40, 11, dt), sr = spring(st.r, tr, 50, 13, dt);

    // pose : plonge / remonte avec le defilement, regarde le contenu quand il est sur le cote, se balance
    const amp = reduce ? 0.3 : 1;
    const pitchT = 0.16 + clamp(scrollVel / 1800, -1, 1) * 0.55 * amp + Math.sin(now * 1.3) * 0.05 * amp;
    const yawT = lerp(-0.95, -Math.PI / 2 - 0.75, k) + Math.sin(now * 0.55) * 0.18 * amp + (pointer ? clamp((pointer.x / vw - sx) * 0.6, -0.3, 0.3) * amp : 0);
    const rollT = clamp(-st.x.v * 2.2, -0.35, 0.35) + Math.sin(now * 0.9) * 0.05 * amp;
    const pitch = spring(st.pitch, pitchT, 30, 8, dt), yaw = spring(st.yaw, yawT, 22, 7, dt), roll = spring(st.roll, rollT, 30, 8, dt);

    // ecran -> monde (plan z = 0)
    const halfH = Math.tan((30 * Math.PI / 180) / 2) * 8, halfW = halfH * vw / vh;
    const bob = Math.sin(now * 1.6) * 0.035 * amp;
    const scale = sr / (vh / 2) * halfH;
    sub.position.set((sx * 2 - 1) * halfW, -(syv * 2 - 1) * halfH + bob * scale * 2, 0);
    sub.scale.set(scale, scale, scale);
    const q = qMul(qAxis(1, 0, 0, pitch), qMul(qAxis(0, 0, 1, roll), qAxis(0, 1, 0, yaw)));
    sub.quaternion.set(q[0], q[1], q[2], q[3]);
    hullProg.uniforms.uDepthTint.value = clamp(sy / maxScroll, 0, 1) * 0.6;

    // regard : le pointeur, sinon la direction du defilement, sinon un coup d'oeil au hasard
    if (Math.abs(scrollVel) > 160) { gazeTarget.x = 0; gazeTarget.y = clamp(scrollVel / 900, -1, 1); }
    else if (pointer && now - pointerAt < 3) {
      const px = pointer.x / vw - sx, py = pointer.y / vh - syv;
      gazeTarget.x = clamp(-px * 3, -1, 1); gazeTarget.y = clamp(py * 3, -1, 1);
    } else if (now > nextGaze) {
      nextGaze = now + 1.3 + Math.random() * 2.3;
      gazeTarget.x = Math.random() < 0.4 ? 0 : (Math.random() * 2 - 1); gazeTarget.y = (Math.random() * 2 - 1) * 0.5;
    }
    gaze.x += clamp(gazeTarget.x - gaze.x, -9 * dt, 9 * dt);
    gaze.y += clamp(gazeTarget.y - gaze.y, -9 * dt, 9 * dt);

    updateMood(scrollVel, atBottom);
    drawFace();
    renderer.render({ scene, camera });
  }
  requestAnimationFrame(frame);
  // screen() : position du sous-marin a l'ecran (px) et son rayon, pour faire partir les tirs de lui
  return { setMood, screen: () => ({ x: st.x.x * innerWidth, y: st.y.x * innerHeight, r: st.r.x }) };

  function fallback() {
    canvas.remove();
    if (spot && fallbackSrc) {
      const im = document.createElement('img');
      im.src = fallbackSrc; im.alt = ''; im.className = 'sub-fallback';
      spot.appendChild(im);
    }
    return null;
  }
}
