// Scène du menu du jeu (MainMenu.unity) recréée en WebGL 2 pour la page d'accueil :
// ciel (CielMenu), nuages (particules Cloud), mer (CartoonWater + anneau d'écume MenuMousseFlottaison),
// sous-marin CLASSIC jaune (URP Lit, ombres du soleil, reflet du ciel MenuCielReflet), son visage LED (PixelFace),
// la bande holo du hublot (HoloBand) et la lampe rouge du périscope (LampGlow).
// - Le mouvement du sous-marin est celui du jeu, enregistré dans Unity (assets/menu/sousmarin.bin) et rejoué en boucle.
// - Yeux de base : ils suivent le pointeur, clignent ; un clic sur le sous-marin fait les yeux froncés (Focus).
// - En défilant, la caméra descend sous la surface (le sous-marin reste à la surface), l'eau s'assombrit avec la profondeur.
// Rendu comme le projet Unity : espace linéaire, HDR, puis étalonnage du menu (saturation x2) et sortie sRGB.
// Sans WebGL 2 : renvoie null (la page garde son fond dégradé).

const BASE = new URL('../menu/', import.meta.url);
const GW = 25, GH = 16;
const EYE_W = 8, EYE_H = 10, EYE_ROW = 8, LEFT = 2, RIGHT = 15, CORNER = 3.5;
const EYE_COLOR = [0.30, 1.0, 0.84];   // SubmarineFace.eyeColor (texture linéaire : valeur telle quelle)

// ---------------------------------------------------------------- couleurs
const toLin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const toGam = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
const lin = c => c.map(toLin);
// MenuCielReflet.Peinte : couleur désaturée de moitié (en linéaire), rendue en gamma
function peinte(r, g, b) {
  const l = lin([r, g, b]);
  const L = l[0] * 0.2126729 + l[1] * 0.7151522 + l[2] * 0.0721750;
  return l.map(v => toGam(Math.max(0, L + (v - L) * 0.5)));
}

// ---------------------------------------------------------------- maths (repère Unity, main gauche)
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DEG = Math.PI / 180;
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
const qX = deg => [Math.sin(deg * DEG / 2), 0, 0, Math.cos(deg * DEG / 2)];
const qAxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const qInv = q => [-q[0], -q[1], -q[2], q[3]];
function qRot(q, v) {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1; d *= s;
  if (d > 0.9995) { const r = a.map((v, i) => v + (b[i] * s - v) * t); const n = Math.hypot(...r); return r.map(v => v / n); }
  const th = Math.acos(d), k0 = Math.sin((1 - t) * th) / Math.sin(th), k1 = Math.sin(t * th) / Math.sin(th) * s;
  return a.map((v, i) => v * k0 + b[i] * k1);
}
function trs(p, q, s) {
  const [x, y, z, w] = q, m = new Float32Array(16);
  m[0] = (1 - 2 * (y * y + z * z)) * s; m[1] = 2 * (x * y + w * z) * s; m[2] = 2 * (x * z - w * y) * s;
  m[4] = 2 * (x * y - w * z) * s; m[5] = (1 - 2 * (x * x + z * z)) * s; m[6] = 2 * (y * z + w * x) * s;
  m[8] = 2 * (x * z + w * y) * s; m[9] = 2 * (y * z - w * x) * s; m[10] = (1 - 2 * (x * x + y * y)) * s;
  m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; m[15] = 1;
  return m;
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function inv(m) {
  const o = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
const xf = (m, p) => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; };
// Projection d'une caméra qui regarde +z (Unity) ; décentrage (shift) = cadrage sans tourner la caméra
function persp(fovDeg, aspect, n, f, sx, sy) {
  const k = 1 / Math.tan(fovDeg * DEG / 2), m = new Float32Array(16);
  m[0] = k / aspect; m[5] = k; m[8] = sx; m[9] = sy; m[10] = (f + n) / (f - n); m[11] = 1; m[14] = -2 * f * n / (f - n);
  return m;
}

// ---------------------------------------------------------------- grille de LED (PixelFaceBuffer) et yeux (SubmarineFace)
class FaceBuffer {
  constructor() { this.data = new Uint8Array(GW * GH * 4); }
  clear() { this.data.fill(0); }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = ((GH - 1 - y) * GW + x) * 4;   // ligne 0 du dessin = haut de la grille
    for (let k = 0; k < 3; k++) this.data[i + k] = Math.max(this.data[i + k], Math.round(c[k] * 255));
    this.data[i + 3] = 255;
  }
  static inRound(i, j, w, h, r) {
    r = Math.min(r, Math.min(w, h) * 0.5);
    const px = i + 0.5, py = j + 0.5;
    const dx = px - clamp(px, r, w - r), dy = py - clamp(py, r, h - r);
    return dx * dx + dy * dy <= r * r + 0.01;
  }
  bigEye(left, top, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (FaceBuffer.inRound(i, j, w, h, CORNER)) this.set(left + i, top + j, c);
  }
  // SubmarineFace.DrawSlantedEye : coin intérieur du haut coupé en biais (yeux froncés), paupière si open < 1
  slanted(left, top, mirror, c, open) {
    const first = Math.min(EYE_H - 1, Math.floor(EYE_H * (1 - clamp(open, 0, 1))));
    for (let j = first; j < EYE_H; j++) for (let i = 0; i < EYE_W; i++) {
      if (!FaceBuffer.inRound(i, j, EYE_W, EYE_H, CORNER)) continue;
      const inner = mirror ? EYE_W - 1 - i : i;
      if (j < (inner - 2) * 0.8) continue;
      this.set(left + i, top + j, c);
    }
  }
}

// ---------------------------------------------------------------- shaders
const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const GLSL_LIN = 'vec3 toLin(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }\n';
// --- vue en coupe (accueil, opts.coupe) : la mer est coupée par un plan vertical face à la caméra, juste devant le sous-marin.
// Sous la ligne d'eau, on voit l'eau de côté, comme à travers la vitre d'un aquarium (rendu « 2D », mais en 3D).
// uCut : z du plan de coupe (repère de l'eau), 1 si vue en coupe, temps des vagues, densité de l'eau ; uCamW : caméra dans le repère de l'eau.
const GLSL_COUPE = `
uniform mat4 uWInv; uniform vec4 uCut; uniform vec3 uCamW; uniform vec3 uEau[4];
float vagueC(float x, float z, float t){
  return sin(x * 1.4 + t * 2.0) * 0.08 + sin(z * 1.12 + t * 2.4) * 0.048 + sin((x + z) * 0.7 + t * 1.4) * 0.032 + sin((x - z) * 0.84 + t * 3.0) * 0.024;
}
// couleur de l'eau à une profondeur donnée (surface, 4 m, 14 m, abysses)
vec3 eauCol(float d){
  vec3 c = mix(uEau[0], uEau[1], smoothstep(0.0, 4.0, d));
  c = mix(c, uEau[2], smoothstep(3.0, 14.0, d));
  return mix(c, uEau[3], smoothstep(12.0, 34.0, d));
}
// trajet dans l'eau entre le plan de coupe et le point w (monde) ; dc = profondeur sous la vague au plan de coupe (< 0 : dans l'air)
float trajet(vec3 w, out float dc){
  vec3 p = (uWInv * vec4(w, 1.0)).xyz, d = p - uCamW;
  vec3 q = uCamW + d * clamp((uCut.x - uCamW.z) / max(d.z, 1e-4), 0.0, 1.0);
  float a = vagueC(q.x, q.z, uCut.z) - q.y, b = vagueC(p.x, p.z, uCut.z) - p.y;
  dc = a;
  if (a <= 0.0 && b <= 0.0) return 0.0;
  float L = length(p - q);
  if (a > 0.0 && b > 0.0) return L;
  return L * max(a, b) / (abs(a) + abs(b));
}
`;

// --- coque (Universal Render Pipeline/Lit : metallic 0.221, smoothness 1 depuis le 10/12), ombre du soleil, reflet MenuCielReflet
const HULL_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv;
uniform mat4 uModel, uVP;
out vec3 vW; out vec3 vN; out vec2 vUv;
void main(){ vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; vN = mat3(uModel) * aNor; vUv = aUv; gl_Position = uVP * w; }`;
const HULL_FS = HEAD + GLSL_LIN + GLSL_COUPE + `
uniform sampler2D uTex; uniform highp sampler2DShadow uShadow; uniform mat4 uLightVP;
uniform vec3 uCam, uL, uLightCol, uAmb; uniform float uEnv, uTexel;
uniform vec3 uSky[4]; uniform vec3 uSea[2];
uniform vec4 uUnder;
in vec3 vW; in vec3 vN; in vec2 vUv; out vec4 o;
vec3 envDir(float y){
  if (y < 0.0) return mix(uSea[0], uSea[1], sqrt(-y));
  float h = sqrt(y);
  if (h <= 0.15) return mix(uSky[0], uSky[1], smoothstep(0.0, 1.0, h / 0.15));
  if (h <= 0.55) return mix(uSky[1], uSky[2], smoothstep(0.0, 1.0, (h - 0.15) / 0.4));
  return mix(uSky[2], uSky[3], smoothstep(0.0, 1.0, (h - 0.55) / 0.45));
}
// cubemap 64 px lu au niveau de mip de la rugosité : flou proportionnel à la rugosité (lissé 1 = reflet net)
vec3 envBlur(vec3 r, float pr){
  float a = asin(clamp(r.y, -1.0, 1.0)), s = pr / 0.638;
  vec3 c = vec3(0.0);
  c += toLin(envDir(sin(a - 0.7 * s))) * 0.12; c += toLin(envDir(sin(a - 0.35 * s))) * 0.22; c += toLin(envDir(sin(a))) * 0.32;
  c += toLin(envDir(sin(a + 0.35 * s))) * 0.22; c += toLin(envDir(sin(a + 0.7 * s))) * 0.12;
  return c;
}
void main(){
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(uCam - vW);
  vec3 alb = texture(uTex, vUv).rgb;
  // Sous-marin-classic_sans_ailerons.mat (réglé par Paul le 10/12) : Metallic 0.221, Smoothness 1
  const float metallic = 0.221, smoothness = 1.0;
  float omr = 0.96 * (1.0 - metallic), refl = 1.0 - omr;
  vec3 diff = alb * omr, spec = mix(vec3(0.04), alb, metallic);
  float pr = 1.0 - smoothness, r = max(pr * pr, 0.0078125), r2 = max(r * r, 6.103515625e-5);
  float grazing = clamp(smoothness + refl, 0.0, 1.0);
  // ombre (soft shadows : PCF 3 x 3 sur une carte avec comparaison)
  vec4 ls = uLightVP * vec4(vW + n * uTexel * 1.5, 1.0);
  vec3 sc = ls.xyz / ls.w * 0.5 + 0.5;
  float sh = 1.0;
  if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) {
    float ts = 1.0 / float(textureSize(uShadow, 0).x);
    sh = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sh += texture(uShadow, vec3(sc.xy + vec2(x, y) * ts * 1.3, sc.z - 0.0015));
    sh /= 9.0;
  }
  // GI : ambiance plate + reflet du ciel
  vec3 R = reflect(-V, n);
  float NoV = clamp(dot(n, V), 0.0, 1.0);
  float fres = pow(1.0 - NoV, 4.0);
  vec3 c = uAmb * diff;
  c += (1.0 / (r2 + 1.0)) * envBlur(R, pr) * uEnv * mix(spec, vec3(grazing), fres);
  // soleil (BRDF URP ; plafond 100 comme URP sur mobile, sinon le reflet du lissé 1 n'est qu'un point infini)
  float NoL = clamp(dot(n, uL), 0.0, 1.0);
  vec3 H = normalize(uL + V);
  float NoH = clamp(dot(n, H), 0.0, 1.0), LoH = clamp(dot(uL, H), 0.0, 1.0);
  float d = NoH * NoH * (r2 - 1.0) + 1.00001;
  float st = min(r2 / ((d * d) * max(0.1, LoH * LoH) * (r * 4.0 + 2.0)), 100.0);
  c += (diff + spec * st) * uLightCol * (sh * NoL);
  if (uCut.y > 0.5) {
    float dc, L = trajet(vW, dc);
    if (L > 0.0) c = mix(c, eauCol(max(dc, 0.0)), 1.0 - exp(-(0.2 + L * uCut.w)));
  } else if (uUnder.a > 0.0) c = mix(c, uUnder.rgb, 1.0 - exp(-length(uCam - vW) * uUnder.a));
  o = vec4(c, 1.0);
}`;
const DEPTH_VS = HEAD + `
layout(location=0) in vec3 aPos; uniform mat4 uModel, uVP;
void main(){ gl_Position = uVP * uModel * vec4(aPos, 1.0); }`;
const DEPTH_FS = HEAD + 'out vec4 o; void main(){ o = vec4(1.0); }';

// --- plein écran (ciel, fond sous l'eau, étalonnage)
const FULL_VS = HEAD + `
out vec2 vNdc;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vNdc = p; gl_Position = vec4(p, 1.0, 1.0); }`;
// CielMenu : quad (0, 2, 10) de 20 x 12 ; prolongé hors du quad (écrans larges) en bloquant u pour le dégradé
const SKY_FS = HEAD + GLSL_COUPE + `
uniform sampler2D uHalo, uStreak; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uTime;
uniform float uUnderBg; uniform vec4 uUnder; uniform vec3 uUnderHi, uUnderDeep, uWaterUp, uFarSea; uniform float uNearSurf;
in vec2 vNdc; out vec4 o;
void main(){
  vec4 fp = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(fp.xyz / fp.w - uCam);
  if (uCut.y > 0.5) {
    // vue en coupe : le rayon traverse le plan de coupe ; sous la vague = l'eau vue de côté
    vec3 dw = mat3(uWInv) * rd;
    vec3 q = uCamW + dw * ((uCut.x - uCamW.z) / max(dw.z, 1e-4));
    float d = vagueC(q.x, q.z, uCut.z) - q.y;
    float aa = max(fwidth(d), 1e-5);
    if (d > 0.0) {
      vec3 c = eauCol(d);
      // rayons de lumière obliques qui descendent de la surface, et clarté juste sous l'eau
      float kx = q.x * 0.5 + d * 0.3;
      float rays = pow(0.5 + 0.5 * sin(kx * 2.2 + uTime * 0.35), 4.0) * (0.55 + 0.45 * sin(kx * 5.1 - uTime * 0.5));
      c += uUnderHi * (rays * 0.14 + 0.08 * exp(-d * 3.0)) * exp(-d * 0.2);
      // liseré d'écume sur le bord de la coupe (la ligne d'eau)
      c = mix(c, vec3(1.0), (1.0 - smoothstep(aa * 1.2, aa * 3.2, d)) * 0.85);
      o = vec4(c, 1.0);
      return;
    }
    if (dw.y < 0.0) { o = vec4(uFarSea, 1.0); return; }   // mer au loin, au-delà du maillage
  }
  if (uUnderBg > 0.5) {
    float up = dot(rd, uWaterUp);
    vec3 c = mix(uUnderDeep, uUnder.rgb, smoothstep(-0.85, 0.0, up)); // à l'horizontale = brouillard de la surface (pas de ligne)
    c = mix(c, uUnderHi, smoothstep(0.25, 1.0, up) * 0.55 * uNearSurf);
    float k = rd.x / (max(up, 0.0) + 0.4);
    float rays = pow(0.5 + 0.5 * sin(k * 6.0 + uTime * 0.35), 3.0) * (0.55 + 0.45 * sin(k * 15.0 - uTime * 0.5));
    c += uUnderHi * rays * smoothstep(-0.1, 0.9, up) * 0.18 * uNearSurf;
    o = vec4(c, 1.0);
    return;
  }
  float t = (10.0 - uCam.z) / max(rd.z, 1e-3);
  vec3 P = uCam + rd * t;
  vec2 uv = vec2((P.x + 10.0) / 20.0, (P.y + 4.0) / 12.0);
  vec3 col = texture(uHalo, clamp(uv, 0.0, 1.0)).rgb;
  float h = (uv.y - 0.111) / (0.763 - 0.111);
  float d = 1.0 / (max(h, 0.0) + 0.18);
  float x = (uv.x - 0.5) * d * 0.8, y = d * 0.45;
  float tt = uTime * 0.0022;
  float a = texture(uStreak, vec2(x + fract(tt), y)).r;
  float b = texture(uStreak, vec2(x * 1.7 + fract(tt * 1.35) + 0.37, y * 1.6 + 0.21)).r;
  float s = smoothstep(0.12, 0.75, a * 0.8 + b * 0.45);
  float mask = smoothstep(0.04, 0.16, h);
  col = mix(col, vec3(1.0), s * 0.55 * mask);
  o = vec4(col, 1.0);
}`;
const POST_FS = HEAD + `
uniform sampler2D uSrc; in vec2 vNdc; out vec4 o;
vec3 toGam(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = clamp(texture(uSrc, vNdc * 0.5 + 0.5).rgb, 0.0, 1.0);
  float L = dot(c, vec3(0.2126729, 0.7151522, 0.0721750));
  c = clamp(L + (c - L) * 2.0, 0.0, 1.0);   // Color Adjustments du menu : saturation +100
  o = vec4(toGam(c), 1.0);
}`;

// --- nuages : particules « Vertical Billboard », URP Particles/Unlit (alpha), émission 0.066
const CLOUD_VS = HEAD + `
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aInst; layout(location=2) in float aAlpha;
uniform mat4 uVP; uniform vec3 uRight;
out vec2 vUv; out float vA; out vec3 vW;
void main(){ vec3 w = aInst.xyz + uRight * aCorner.x * aInst.w + vec3(0.0, aCorner.y * aInst.w, 0.0); vUv = aCorner + 0.5; vA = aAlpha; vW = w; gl_Position = uVP * vec4(w, 1.0); }`;
const CLOUD_FS = HEAD + GLSL_COUPE + `
uniform sampler2D uTex; in vec2 vUv; in float vA; in vec3 vW; out vec4 o;
void main(){
  if (uCut.y > 0.5) { // en coupe : pas de nuage sous la ligne d'eau
    float dc; trajet(vW, dc);
    vec3 p = (uWInv * vec4(vW, 1.0)).xyz;
    if (dc > 0.0 || p.y < vagueC(p.x, p.z, uCut.z)) discard;
  }
  vec4 t = texture(uTex, vUv); o = vec4(t.rgb + 0.00557, t.a * vA);
}`;

// --- mer : port de CartoonWater.shader (valeurs de WaterMaterial.mat) + vue de dessous
const WATER_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=2) in vec2 aUv;
uniform mat4 uModel, uVP; uniform float uTime;
out vec2 vUv; out vec2 vXZ; out vec3 vW; out float vEyeZ;
float wave(float x, float z, float t){
  return sin(x * 1.4 + t * 2.0) * 0.08 + sin(z * 1.4 * 0.8 + t * 2.0 * 1.2) * 0.08 * 0.6
       + sin((x + z) * 1.4 * 0.5 + t * 2.0 * 0.7) * 0.08 * 0.4 + sin((x - z) * 1.4 * 0.6 + t * 2.0 * 1.5) * 0.08 * 0.3;
}
void main(){
  vec3 p = aPos; p.y += wave(p.x, p.z, uTime);
  vec4 w = uModel * vec4(p, 1.0);
  vec4 c = uVP * w;
  vUv = aUv; vXZ = aPos.xz; vW = w.xyz; vEyeZ = c.w; gl_Position = c;
}`;
const WATER_FS = HEAD + GLSL_COUPE + `
uniform float uTime, uBelow; uniform vec3 uCam, uVCam; uniform mat3 uRotW;
uniform sampler2D uDepth; uniform vec2 uScreen, uNF;
uniform vec3 uDeep, uShallow, uCrest, uLineCol, uFresCol, uSunCol, uFogCol;
uniform vec4 uSubEllipse; uniform vec2 uSubAxis; uniform float uRingFade; uniform vec3 uRingLip;
uniform vec4 uUnder; uniform vec3 uUnderHi;
in vec2 vUv; in vec2 vXZ; in vec3 vW; in float vEyeZ; out vec4 o;
#define TWO_PI 6.28318530718
#define WH 0.08
#define WF 1.4
#define WS 2.0
vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453123); }
float voro(vec2 p){
  vec2 cell = floor(p), f = fract(p); float m = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 nb = vec2(x, y); vec2 df = nb + hash2(cell + nb) - f; m = min(m, dot(df, df)); }
  return sqrt(m);
}
vec2 voroF12(vec2 p, float t){
  vec2 cell = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 nb = vec2(x, y); vec2 h = hash2(cell + nb);
    vec2 df = nb + 0.5 + 0.45 * sin(t + TWO_PI * h) - f; float d = dot(df, df);
    d2 = min(d2, max(d1, d)); d1 = min(d1, d);
  }
  return vec2(sqrt(d1), sqrt(d2));
}
float wave(float x, float z, float t){
  return sin(x * WF + t * WS) * WH + sin(z * WF * 0.8 + t * WS * 1.2) * WH * 0.6
       + sin((x + z) * WF * 0.5 + t * WS * 0.7) * WH * 0.4 + sin((x - z) * WF * 0.6 + t * WS * 1.5) * WH * 0.3;
}
vec3 waveN(float x, float z, float t){
  float p1 = x * WF + t * WS, p2 = z * WF * 0.8 + t * WS * 1.2, p3 = (x + z) * WF * 0.5 + t * WS * 0.7, p4 = (x - z) * WF * 0.6 + t * WS * 1.5;
  float d1 = cos(p1) * WH * WF, d2 = cos(p2) * WH * 0.6 * (WF * 0.8), d3 = cos(p3) * WH * 0.4 * (WF * 0.5), d4 = cos(p4) * WH * 0.3 * (WF * 0.6);
  return normalize(vec3(-(d1 + d3 + d4), 1.0, -(d2 + d3 - d4)));
}
float lineMask(vec2 wxz, float t, float dist, float crest){
  vec2 lp = wxz * 1.2;
  lp += 0.4 * 0.35 * vec2(sin(lp.y * 1.7 + t * 0.9), cos(lp.x * 1.3 + t * 0.7));
  vec2 f12 = voroF12(lp, t * 0.8);
  float edge = f12.y - f12.x;
  float aa = max(length(fwidth(wxz)) * 1.2, 0.0001);
  vec2 raw = wxz * 1.2;
  float br = sin(raw.x * 0.9 + t * 0.35) * sin(raw.y * 0.7 - t * 0.25 + 1.3) * 0.5 + 0.5;
  float lw = 0.06 * (0.35 + 1.1 * smoothstep(0.25, 0.85, br));
  return 1.0 - smoothstep(lw - aa, lw + aa, edge);
}
void main(){
  if (uCut.y > 0.5 && vXZ.y < uCut.x) discard;   // vue en coupe : pas de mer devant le plan de coupe
  float t = uTime;
  vec3 V = normalize(uCam - vW);
  float dist = length(uCam - vW);
  vec3 Vs = normalize(uVCam - vW);
  float ds = length(uVCam - vW);
  float tw = wave(vXZ.x, vXZ.y, t);
  float wv = tw / (WH * 2.3) * 0.5 + 0.5;
  vec3 n = normalize(uRotW * waveN(vXZ.x, vXZ.y, t));
  float crest = smoothstep(0.45, 1.0, wv);
  float below = uBelow, cutD = 0.0;
  if (uCut.y > 0.5) { trajet(vW, cutD); below = step(0.0, cutD); } // en coupe : vue de dessous si le rayon est entré dans l'eau par la coupe
  if (below > 0.5) { // caméra sous la surface (décidé une fois pour toute la mer : au loin, la pente des vagues ferait des tirets)
    // vue de dessous : fenêtre de Snell claire, reflet total plus sombre autour, réseau de lumière des vagues
    vec3 fc = uUnder.rgb; float fd = dist, fk = uUnder.a * 0.8;
    if (uCut.y > 0.5) { float dc; fd = trajet(vW, dc); fc = eauCol(max(dc, 0.0)); fk = uCut.w * 0.5; } // en coupe : l'eau traversée depuis la coupe
    float c = clamp(dot(-n, V), 0.0, 1.0);
    float win = smoothstep(0.5, 0.78, c);
    vec3 col = mix(fc * 1.35 + 0.015, uUnderHi, win);
    float lf = 1.0 - clamp(fd / 12.0, 0.0, 1.0);
    col += uUnderHi * lineMask(vW.xz * 1.7, t, dist, crest) * 0.24 * lf * lf; // réseau plus fin et plus doux
    col = mix(col, fc, 1.0 - exp(-fd * fk));
    o = vec4(col, 1.0);
    return;
  }
  vec3 col = mix(uDeep, uShallow, vUv.y);
  float trough = clamp(1.0 - wv * 2.0, 0.0, 1.0);
  col *= 1.0 - trough * 1.0;
  col = mix(col, uCrest, crest * 0.321);
  float r1 = sin(vXZ.x * 6.0 + t * 3.0 * 2.0) * 0.5 + 0.5, r2 = sin(vXZ.y * 6.0 * 0.8 + t * 3.0 * 1.5) * 0.5 + 0.5, r3 = sin((vXZ.x + vXZ.y) * 6.0 * 0.6 + t * 3.0) * 0.5 + 0.5;
  col += r1 * r2 * r3 * 0.07;
  float lineFade = 1.0 - clamp(ds / 18.0, 0.0, 1.0);
  if (lineFade > 0.001) col = mix(col, uLineCol, lineMask(vW.xz, t, ds, crest) * 0.062 * lineFade * mix(0.55, 1.0, crest));
  float fr = pow(1.0 - clamp(dot(n, Vs), 0.0, 1.0), 3.0);
  vec3 fa = clamp(uFresCol * (fr * 3.0), 0.0, 1.0);
  col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - fa);
  vec3 ld = normalize(vec3(0.5, 1.0, 0.3));
  float ndh = max(dot(n, normalize(ld + Vs)), 0.0);
  float sp = pow(ndh, 64.0), spAA = max(fwidth(sp), 0.002);
  col += vec3(1.0) * smoothstep(0.75 - spAA, 0.75 + spAA, sp) * 0.6;
  float ss = pow(ndh, 256.0), ssAA = max(fwidth(ss), 0.002);
  col += uSunCol * smoothstep(0.92 - ssAA, 0.92 + ssAA, ss) * 2.0;
  const float bc = 0.35;
  float cf = smoothstep(0.95, 1.03, wv);
  if (cf > 0.001) {
    vec2 cuv = vW.xz * 3.0 * 0.6 + t * 0.5 * 0.8;
    float cb = smoothstep(bc + 0.4, bc - 0.4, voro(cuv));
    float fm = clamp(cf * clamp(0.4 + 0.6 * cb, 0.0, 1.0), 0.0, 1.0);
    col = mix(col, vec3(1.0), fm);
    col += step(voro(cuv * 6.0 + vec2(t * 0.3, -t * 0.2)), 0.3) * fm * 0.116;
  }
  if (uRingFade > 0.001) {
    vec2 rq = vXZ - uSubEllipse.xy;
    rq = vec2(dot(rq, uSubAxis), dot(rq, vec2(-uSubAxis.y, uSubAxis.x)));
    vec2 rr = max(uSubEllipse.zw, 0.05);
    float k0 = length(rq / rr), k1 = length(rq / (rr * rr));
    float rd = k0 * (k0 - 1.0) / max(k1, 1e-4);
    float ang = atan(rq.y / rr.y, rq.x / rr.x);
    float raa = max(fwidth(rd), 1e-4);
    float rw = 0.24 + 0.05 * sin(ang * 7.0 + t * 1.3) + 0.05 * 0.6 * sin(ang * 13.0 - t * 0.9);
    float ring = 1.0 - smoothstep(rw - raa, rw + raa, rd);
    float lip = (1.0 - smoothstep(rw + 0.06 - raa, rw + 0.06 + raa, rd)) * (1.0 - ring);
    col = mix(col, uRingLip, lip * 0.9 * uRingFade);
    col = mix(col, vec3(1.0), ring * uRingFade);
  }
  // écume au contact du sous-marin (profondeur de la scène opaque)
  float raw = texture(uDepth, gl_FragCoord.xy / uScreen).r;
  float zn = raw * 2.0 - 1.0;
  float sceneZ = 2.0 * uNF.x * uNF.y / ((uNF.y + uNF.x) - zn * (uNF.y - uNF.x));
  float inter = 1.0 - clamp((sceneZ - vEyeZ) / 1.3, 0.0, 1.0);
  if (inter > 0.001) {
    float core = pow(inter, 0.8);
    float bs = mix(5.0, 0.7, clamp(inter, 0.0, 1.0));
    vec2 fuv = vW.xz * (3.0 * bs) + t * 0.5;
    float bn = min(voro(fuv), voro(fuv * 2.3 - t * 0.5 * 0.6) * 1.15);
    float band = clamp(inter * 1.6, 0.0, 1.0) - core;
    float bm = smoothstep(bc + 0.4, bc - 0.4, bn) * clamp(band, 0.0, 1.0);
    float foam = clamp(core + bm, 0.0, 1.0);
    col = mix(col, vec3(1.0), foam);
    col += step(voro(fuv * 6.0 + vec2(t * 0.3, -t * 0.2)), 0.3) * foam * 0.116;
  }
  col = mix(col, uFogCol, clamp((ds - 8.0) / 12.0, 0.0, 1.0));
  o = vec4(col, 1.0);
}`;

// --- visage LED : port de PixelFace.shader (additif)
const FACE_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=2) in vec3 aUv;
uniform mat4 uModel, uVP; out vec3 vUv; out vec3 vW;
void main(){ vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; vUv = aUv; gl_Position = uVP * w; }`;
const FACE_FS = HEAD + GLSL_COUPE + `
uniform sampler2D uFace; uniform vec3 uCam; uniform vec4 uUnder;
in vec3 vUv; in vec3 vW; out vec4 o;
vec3 cellAt(ivec2 c){ if (c.x < 0 || c.y < 0 || c.x >= ${GW} || c.y >= ${GH}) return vec3(0.0); return texelFetch(uFace, c, 0).rgb; }
void main(){
  vec2 grid = vUv.xy * vec2(${GW}.0, ${GH}.0);
  ivec2 cell = ivec2(floor(grid));
  vec2 f = fract(grid) - 0.5;
  vec3 here = cellAt(cell);
  vec2 q = abs(f) - (0.82 * 0.5 - 0.14);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.14;
  float aa = max(fwidth(grid.x), fwidth(grid.y)) * 0.75;
  float px = 1.0 - smoothstep(-aa, aa, d);
  vec3 halo = vec3(0.0);
  for (int oy = -1; oy <= 1; oy++) for (int ox = -1; ox <= 1; ox++) {
    vec3 nb = cellAt(cell + ivec2(ox, oy)); vec2 dl = vec2(ox, oy) - f; halo += nb * exp(-dot(dl, dl) * 1.9);
  }
  vec2 e = (vUv.xy - 0.5) * 2.0;
  float mask = 1.0 - smoothstep(1.0 - 0.3, 1.0, length(e));
  float lit = clamp(dot(here, vec3(0.34, 0.33, 0.33)) * 3.0, 0.0, 1.0);
  vec3 c = here * px + here * here * px * 0.35 + halo * (0.8 * 0.3) * mask + vec3(0.04, 0.2, 0.18) * px * (1.0 - lit) * mask;
  c *= 1.15 * (1.0 - clamp(vUv.z, 0.0, 1.0));
  if (uCut.y > 0.5) { float dc, L = trajet(vW, dc); if (L > 0.0) c *= exp(-(0.2 + L * uCut.w)); }
  else if (uUnder.a > 0.0) c *= exp(-length(uCam - vW) * uUnder.a);
  o = vec4(c, 1.0);
}`;

// --- bande du hublot : port de HoloBand.shader, mode hologramme, style des yeux de base
const BAND_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aUv;
uniform mat4 uModel, uVP; out vec2 vPos; out vec2 vUv; out vec3 vW;
void main(){ vPos = aPos.yz; vUv = aUv; vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; gl_Position = uVP * w; }`;
const BAND_FS = HEAD + GLSL_COUPE + `
uniform sampler2D uEdges, uGlass; uniform float uT, uLevel; uniform vec3 uColor, uCam; uniform vec4 uUnder;
in vec2 vPos; in vec2 vUv; in vec3 vW; out vec4 o;
// _YRange du matériau BandeHolo_classic : (début de la plage en Y, 1 / largeur)
const float CELL = 0.0002, YMIN = -0.0035116551, YR = 141.59181;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 edges(float y){ return textureLod(uEdges, vec2(clamp((y - YMIN) * YR, 0.0, 1.0), 0.5), 0.0).rg; }
float glass(vec2 uv){ vec3 t = texture(uGlass, uv).rgb; return 1.0 - smoothstep(0.12, 0.35, max(t.r, max(t.g, t.b))); }
void main(){
  float y = vPos.x, z = vPos.y;
  vec2 g = vPos / CELL;
  float aag = max(fwidth(g.x), fwidth(g.y)) * 0.75;
  vec2 e = edges(y);
  float aa = fwidth(z) + 0.5 * fwidth(y);
  float edge = smoothstep(-aa, aa, z - e.y) * clamp((e.x - e.y) / (2.0 * aa), 0.0, 1.0) * glass(vUv);
  vec2 cell = floor(g + 0.5), f = g - cell;
  vec2 ec = edges(cell.x * CELL);
  float cz = cell.y * CELL;
  float r = (ec.x - cz) / CELL;
  float inside = clamp(r + 0.5, 0.0, 1.0) * step(-0.6, r) * edge;
  if (inside <= 0.0) { o = vec4(0.0); return; }
  vec2 q = abs(f) - (0.82 * 0.5 - 0.14);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.14;
  float shape = (1.0 - smoothstep(-aag, aag, d)) * inside;
  float w = pow(0.5 + 0.5 * sin(cell.x * 0.3 - uT * 1.6), 10.0);
  float per = 2.0 + 3.0 * hash(cell + 2.1);
  float k = uT / per + hash(cell + 3.7), ph = fract(k);
  float spark = step(hash(cell + floor(k) * 0.37), 0.03) * exp(-ph * 5.0) * smoothstep(0.0, 0.05, ph);
  float lit = 1.0 + w + 0.6 * spark, wh = 0.6 * spark;
  vec3 here = uColor * lit;
  vec3 emis = (here + here * here * 0.35 + 0.35 * wh) * shape + here * (0.8 * 0.5 * 0.3 * 1.69) * (0.85 + 0.15 * exp(-dot(f, f) * 1.9)) * inside;
  emis *= 0.35 * 1.15 * uLevel;
  if (uCut.y > 0.5) { float dc, L = trajet(vW, dc); if (L > 0.0) emis *= exp(-(0.2 + L * uCut.w)); }
  else if (uUnder.a > 0.0) emis *= exp(-length(uCam - vW) * uUnder.a);
  o = vec4(emis, 0.0);
}`;

// --- lampe du périscope : port de LampGlow.shader (cœur posé sur la lampe + halo face caméra), additif
const LAMP_VS = HEAD + `
layout(location=0) in vec2 aCorner;
uniform mat4 uVP, uView, uProj; uniform vec3 uCenter, uAxX, uAxY, uNormal, uCam; uniform float uBill, uRadius, uPull;
out vec2 vP; out float vFacing;
void main(){
  vec2 c = aCorner * 2.0 - 1.0;
  vFacing = clamp((dot(normalize(uNormal), normalize(uCam - uCenter)) + 0.15) * 2.5, 0.0, 1.0);
  vP = c;
  if (uBill > 0.5) { vec4 cv = uView * vec4(uCenter, 1.0); cv.z -= uPull; cv.xy += c * uRadius; gl_Position = uProj * cv; }
  else gl_Position = uVP * vec4(uCenter + uAxX * c.x + uAxY * c.y, 1.0);
}`;
const LAMP_FS = HEAD + `
uniform vec3 uColor, uCore; uniform float uBill, uIntensity, uStreak, uFade;
in vec2 vP; in float vFacing; out vec4 o;
void main(){
  float r = length(vP); vec3 c;
  if (uBill > 0.5) {
    float halo = exp(-r * r * 14.0) * 0.55 + pow(clamp(1.0 - r, 0.0, 1.0), 2.4) * 0.45;
    float streak = exp(-abs(vP.y) * 38.0) * pow(clamp(1.0 - abs(vP.x), 0.0, 1.0), 1.6) * uStreak;
    c = uColor * (halo + streak);
  } else {
    c = mix(uCore, uColor, clamp(r * r, 0.0, 1.0)) * (1.0 - smoothstep(0.78, 1.0, r));
  }
  o = vec4(c * uIntensity * vFacing * uFade, 1.0);
}`;

// --- particules en suspension sous l'eau
const MOTE_VS = HEAD + GLSL_COUPE + `
uniform mat4 uVP; uniform vec3 uCenter, uBox, uUp; uniform float uTime, uPx, uPlane; uniform vec2 uFadeD;
out float vA;
float h(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
void main(){
  float i = float(gl_VertexID);
  vec3 p = vec3(h(i), h(i + 17.3), h(i + 41.9)) * uBox;
  p += uUp * uTime * (0.03 + 0.08 * h(i + 7.0));
  p.x += sin(uTime * 0.3 + i) * 0.15;
  vec3 rel = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 w = uCenter + rel;
  vec4 c = uVP * vec4(w, 1.0);
  gl_Position = c;
  float d = max(c.w, 0.2);
  gl_PointSize = uPx * (0.01 + 0.018 * h(i + 3.0)) / d;
  float below;
  if (uCut.y > 0.5) { vec3 pw = (uWInv * vec4(w, 1.0)).xyz; below = smoothstep(0.0, 0.3, vagueC(pw.x, pw.z, uCut.z) - pw.y) * step(uCut.x + 0.2, pw.z); }
  else below = smoothstep(0.0, 0.3, uPlane - dot(w, uUp));
  vA = below * (1.0 - smoothstep(uFadeD.x, uFadeD.y, d)) * (0.35 + 0.65 * h(i + 9.0));
}`;
const MOTE_FS = HEAD + `
uniform vec3 uCol; in float vA; out vec4 o;
void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.0) * vA; o = vec4(uCol * a, 1.0); }`;

// ---------------------------------------------------------------- montage
export async function mountMenuScene(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const floatRT = !!gl.getExtension('EXT_color_buffer_float');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 01/01/2027 : bords lissés (MSAA 4x) sur la scène, sinon le sous-marin est crénelé sur téléphone
  const colorFmt = floatRT ? gl.RGBA16F : gl.RGBA8;
  let MSAA = 0;
  try {
    const s = gl.getInternalformatParameter(gl.RENDERBUFFER, colorFmt, gl.SAMPLES);
    if (s && s.length) MSAA = Math.min(4, Math.max(...s));
  } catch (e) { MSAA = 0; }
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');

  // ---- chargement
  const img = name => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = rej; i.src = new URL(name, BASE).href; });
  let ab, images;
  try {
    [ab, images] = await Promise.all([
      fetch(new URL('sousmarin.bin', BASE)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
      Promise.all(['coque.jpg', 'ciel_halo.png', 'ciel_trainees.png', 'nuage.png'].map(img))
    ]);
  } catch (e) { return null; }
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== 0x314d4244) return null;   // "DBM1"
  const jlen = dv.getInt32(4, true);
  const pack = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, jlen)));
  const B = 8 + jlen;

  // ---- programmes
  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    const u = name => (name in loc ? loc[name] : (loc[name] = gl.getUniformLocation(p, name)));
    return { p, u };
  }
  let P;
  try {
    P = {
      hull: program(HULL_VS, HULL_FS), depth: program(DEPTH_VS, DEPTH_FS), sky: program(FULL_VS, SKY_FS), post: program(FULL_VS, POST_FS),
      cloud: program(CLOUD_VS, CLOUD_FS), water: program(WATER_VS, WATER_FS), face: program(FACE_VS, FACE_FS),
      band: program(BAND_VS, BAND_FS), lamp: program(LAMP_VS, LAMP_FS), mote: program(MOTE_VS, MOTE_FS)
    };
  } catch (e) { console.warn('[menu-scene]', e.message); return null; }

  // ---- maillages
  function vao(attrs, index) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const a of attrs) {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(a.loc); gl.vertexAttribPointer(a.loc, a.size, a.type ?? gl.FLOAT, !!a.norm, a.stride ?? 0, 0);
      if (a.div) gl.vertexAttribDivisor(a.loc, a.div);
      if (a.keep) a.keep.buf = b;
    }
    if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    return v;
  }
  const meshes = {};
  for (const [name, m] of Object.entries(pack.meshes)) {
    const attrs = [{ loc: 0, size: 3, data: new Float32Array(ab, B + m.pos, m.v * 3) }];
    if (m.nor != null) attrs.push({ loc: 1, size: 3, type: gl.BYTE, norm: true, stride: 4, data: new Int8Array(ab, B + m.nor, m.v * 4) });
    if (m.uv != null) attrs.push({ loc: 2, size: m.uvc, data: new Float32Array(ab, B + m.uv, m.v * m.uvc) });
    const idx = m.i32 ? new Uint32Array(ab, B + m.idx, m.i) : new Uint16Array(ab, B + m.idx, m.i);
    meshes[name] = { vao: vao(attrs, idx), count: m.i, type: m.i32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, pos: new Float32Array(ab, B + m.pos, m.v * 3), uv: m.uv != null ? new Float32Array(ab, B + m.uv, m.v * m.uvc) : null, uvc: m.uvc };
  }
  // mer : grille de WaterMesh (50 m, 80 cases en profondeur) élargie sur les côtés pour les écrans larges
  {
    const NX = 192, NZ = 80, SX = 120, SZ = 50;
    const pos = new Float32Array((NX + 1) * (NZ + 1) * 3), uv = new Float32Array((NX + 1) * (NZ + 1) * 2), idx = new Uint16Array(NX * NZ * 6);
    for (let z = 0, i = 0; z <= NZ; z++) for (let x = 0; x <= NX; x++, i++) {
      pos[i * 3] = (x / NX - 0.5) * SX; pos[i * 3 + 2] = (z / NZ - 0.5) * SZ;
      uv[i * 2] = x / NX; uv[i * 2 + 1] = z / NZ;
    }
    for (let z = 0, t = 0; z < NZ; z++) for (let x = 0; x < NX; x++, t += 6) {
      const v = z * (NX + 1) + x;
      idx.set([v, v + NX + 1, v + 1, v + 1, v + NX + 1, v + NX + 2], t);
    }
    meshes.water = { vao: vao([{ loc: 0, size: 3, data: pos }, { loc: 2, size: 2, data: uv }], idx), count: idx.length, type: gl.UNSIGNED_SHORT };
  }
  const quad = vao([{ loc: 0, size: 2, data: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]) }], new Uint16Array([0, 1, 2, 2, 1, 3]));
  const empty = gl.createVertexArray();
  // nuages : coin (±0,5) + instance (position, taille) + alpha
  const cloudInst = new Float32Array(32 * 4), cloudAlpha = new Float32Array(32);
  const cloudKeep = {}, cloudKeepA = {};
  const cloudVao = vao([
    { loc: 0, size: 2, data: new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]) },
    { loc: 1, size: 4, data: cloudInst, div: 1, keep: cloudKeep },
    { loc: 2, size: 1, data: cloudAlpha, div: 1, keep: cloudKeepA }
  ], new Uint16Array([0, 1, 2, 2, 1, 3]));

  // ---- textures
  function texImage(im, srgb, alpha, opt = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // SRGB8 ne peut pas recevoir de mipmaps (format non « rendable ») : une texture sRGB à mipmaps passe en SRGB8_ALPHA8
    const rgba = alpha || (srgb && opt.mips);
    const internal = rgba ? (srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8) : (srgb ? gl.SRGB8 : gl.RGB8);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, rgba ? gl.RGBA : gl.RGB, gl.UNSIGNED_BYTE, im);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const wrap = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (opt.mips) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.fine ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST);
      if (opt.fine && anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
    }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }
  const T = {
    // coque 2048 px réduite à l'écran : mipmaps + anisotrope, sinon elle scintille et se pixelise sur téléphone
    hull: texImage(images[0], true, false, { mips: true, fine: true }),
    halo: texImage(images[1], true, false),
    streak: texImage(images[2], false, false, { repeat: true, mips: true }),
    cloud: texImage(images[3], true, true)
  };
  T.edges = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.edges);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, pack.edges.w, 1, 0, gl.RG, gl.HALF_FLOAT, new Uint16Array(ab, B + pack.edges.at, pack.edges.w * 2));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const face = new FaceBuffer();
  T.face = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.face);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, face.data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  // ---- carte d'ombre du soleil
  const SHADOW = 1536;
  T.shadow = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.shadow);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shadowFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.shadow, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // ---- cibles de rendu (HDR) à la taille de l'écran
  // drawFbo = là où la scène se dessine : le tampon MSAA s'il existe (résolu dans sceneTex avant l'étalonnage), sinon sceneFbo
  let W = 0, H = 0, sceneFbo, sceneTex, sceneDepth = null, copyFbo, copyTex, msFbo = null, msColor = null, msDepth = null, drawFbo;
  function freeMsaa() {
    if (msFbo) { gl.deleteFramebuffer(msFbo); gl.deleteRenderbuffer(msColor); gl.deleteRenderbuffer(msDepth); }
    msFbo = msColor = msDepth = null;
  }
  function targets(w, h) {
    if (sceneFbo) { gl.deleteFramebuffer(sceneFbo); gl.deleteTexture(sceneTex); if (sceneDepth) gl.deleteRenderbuffer(sceneDepth); gl.deleteFramebuffer(copyFbo); gl.deleteTexture(copyTex); freeMsaa(); sceneDepth = null; }
    sceneTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, colorFmt, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (MSAA) {
      msColor = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msColor);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MSAA, colorFmt, w, h);
      msDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msDepth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MSAA, gl.DEPTH_COMPONENT24, w, h);
      msFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msColor);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msDepth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { freeMsaa(); MSAA = 0; }
    }
    sceneFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    if (!MSAA) {
      sceneDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, sceneDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sceneDepth);
    }
    drawFbo = MSAA ? msFbo : sceneFbo;
    copyTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, copyTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    copyFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, copyFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, copyTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    W = w; H = h;
  }

  // ---- scène fixe (valeurs relevées dans MainMenu.unity)
  const NEAR = 0.05, FAR = 120, FOV = 60;
  const VCAM_EAU = new Float32Array([0, 0, 0]);
  const CAM0 = { p: [0, 1.7, -2.9], pitch: 15 };
  const waterQ = qX(18), waterP = [0, 0.4, 0];
  const waterM = trs(waterP, waterQ, 1), waterInv = inv(waterM);
  const waterUp = qRot(waterQ, [0, 1, 0]);
  const rotW = new Float32Array([...trs([0, 0, 0], waterQ, 1).slice(0, 3), ...trs([0, 0, 0], waterQ, 1).slice(4, 7), ...trs([0, 0, 0], waterQ, 1).slice(8, 11)]);
  const lightFwd = [-0.3214, -0.7660, 0.5567];
  const L = lightFwd.map(v => -v);
  const amb = lin([0.9387, 0.9490, 1.0]);
  const skyC = [peinte(0.62, 0.89, 1), peinte(0.52, 0.85, 1), peinte(0.38, 0.78, 0.99), peinte(0.27, 0.71, 0.98)];
  const seaC = [peinte(0.62, 0.84, 1), peinte(0.25, 0.58, 0.95)];
  const clearLin = lin([0.1176, 0.3922, 0.7843]);
  const WC = {
    uDeep: lin([0, 0.5955162, 1]), uShallow: [0, 0, 0], uCrest: lin([0.55, 0.95, 1]), uLineCol: lin([0, 0.8952413, 0.9529412]),
    uFresCol: lin([0, 0.35134554, 1]), uSunCol: lin([1, 0.95, 0.8]), uFogCol: lin([0.41866997, 0.5482171, 0.7826165]), uRingLip: lin([0.8, 0.97, 1])
  };
  const lampRed = lin([1, 0.02, 0.01]), lampCore = lin([1, 0.03, 0.02]);
  // sous l'eau : couleurs choisies pour rester dans l'esprit de la zone 1 (eau claire) puis s'assombrir
  const UW = { top: lin([0.16, 0.62, 0.86]), deep: lin([0.015, 0.09, 0.2]), abyss: lin([0.004, 0.02, 0.055]), hi: lin([0.62, 0.93, 1.0]) };

  // ---- mouvement enregistré (t, position, rotation, rotation de l'hélice)
  const mv = new Float32Array(ab, B + pack.motion.at, pack.motion.rows * 12);
  const rows = pack.motion.rows, T_END = mv[(rows - 1) * 12], BLEND = 1.5, LOOP = T_END - BLEND;
  function sampleAt(t) {
    let lo = 0, hi = rows - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (mv[m * 12] <= t) lo = m; else hi = m; }
    const a = lo * 12, b = hi * 12, k = clamp((t - mv[a]) / Math.max(1e-5, mv[b] - mv[a]), 0, 1);
    return {
      p: [lerp(mv[a + 1], mv[b + 1], k), lerp(mv[a + 2], mv[b + 2], k), lerp(mv[a + 3], mv[b + 3], k)],
      q: qSlerp([mv[a + 4], mv[a + 5], mv[a + 6], mv[a + 7]], [mv[b + 4], mv[b + 5], mv[b + 6], mv[b + 7]], k)
    };
  }
  // boucle sans saut : les BLEND dernières secondes se fondent dans le début
  function pose(t) {
    const u = ((t % LOOP) + LOOP) % LOOP;
    const s = sampleAt(u);
    if (u >= BLEND) return s;
    const e = sampleAt(u + LOOP), w = smooth(0, 1, u / BLEND);
    return { p: s.p.map((v, i) => lerp(e.p[i], v, w)), q: qSlerp(e.q, s.q, w) };
  }
  // hélice : rotation autour de son axe, vitesse mesurée sur l'enregistrement
  let spinAxis = [1, 0, 0], omega = 0;
  {
    const ang = i => { const o = i * 12 + 8; const s = Math.hypot(mv[o], mv[o + 1], mv[o + 2]); return 2 * Math.atan2(s * Math.sign(mv[o] || 1), mv[o + 3]); };
    const o = 8; const s = Math.hypot(mv[o], mv[o + 1], mv[o + 2]) || 1;
    spinAxis = [mv[o] / s, mv[o + 1] / s, mv[o + 2] / s];
    if (spinAxis[0] < 0) spinAxis = spinAxis.map(v => -v);
    let total = 0, prev = ang(0);
    for (let i = 1; i < rows; i++) { const a = ang(i); let d = a - prev; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; total += d; prev = a; }
    omega = total / T_END;
  }
  const HELICE = [-0.00752, 0, -0.00269];
  const rqExportAngle = 2 * Math.atan2(0.91718, -0.39848);
  // lampe du périscope (Lights_classic/Lamp_0) : cœur et halo dans l'espace du modèle
  const coreC = [0.002634, 0, 0.00745], haloC = [0.00258, 0, 0.00745];
  // anneau d'écume : ligne de flottaison mesurée du classic (MenuMousseFlottaison)
  const RING = { c: [0.00250, -0.00033, -0.00533], ra: 0.770, rb: 0.618 };
  let ringFade = 1;

  // points du visage pour le regard (centre, +u, +v) et de la coque pour le clic
  function nearestUv(u, v) {
    const m = meshes.Face; let best = 0, bd = 1e9;
    for (let i = 0; i < m.uv.length / m.uvc; i++) {
      if (m.uv[i * m.uvc + 2] > 0.01) continue;
      const d = (m.uv[i * m.uvc] - u) ** 2 + (m.uv[i * m.uvc + 1] - v) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return [m.pos[best * 3], m.pos[best * 3 + 1], m.pos[best * 3 + 2]];
  }
  const faceRef = [nearestUv(0.5, 0.5), nearestUv(0.75, 0.5), nearestUv(0.5, 0.75)];
  const hullPts = [];
  for (let i = 0; i < meshes.Model.pos.length / 3; i += 53) hullPts.push([meshes.Model.pos[i * 3], meshes.Model.pos[i * 3 + 1], meshes.Model.pos[i * 3 + 2]]);
  // cadrage : coque + hélice
  const boxPts = hullPts.slice();
  for (let i = 0; i < meshes.Pales.pos.length / 3; i += 17) boxPts.push([meshes.Pales.pos[i * 3], meshes.Pales.pos[i * 3 + 1], meshes.Pales.pos[i * 3 + 2]]);

  // ---- vue en coupe (opts.coupe, accueil depuis le 15/12) : la caméra regarde le sous-marin de côté, de loin et au ras de l'eau,
  // avec un champ étroit (presque sans perspective : rendu « 2D »). La mer est coupée juste devant le sous-marin.
  const COUPE = !!opts.coupe;
  const toWater = w => qRot(qInv(waterQ), [w[0] - waterP[0], w[1] - waterP[1], w[2] - waterP[2]]);
  const toWorld = p => qRot(waterQ, p).map((v, i) => v + waterP[i]);
  // emprise du sous-marin (coque + hélice) dans le repère de l'eau, sur toute la boucle du menu
  const SUBW = { mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9] };
  for (let k = 0; k < 16; k++) {
    const ps = pose(k * LOOP / 16), M = trs(ps.p, ps.q, 100);
    for (const p of boxPts) { const w = toWater(xf(M, p)); for (let i = 0; i < 3; i++) { SUBW.mn[i] = Math.min(SUBW.mn[i], w[i]); SUBW.mx[i] = Math.max(SUBW.mx[i], w[i]); } }
  }
  SUBW.c = SUBW.mn.map((v, i) => (v + SUBW.mx[i]) / 2);
  // D : distance caméra-sous-marin ; h : hauteur de la caméra au-dessus de l'eau ; pitch : vers le bas (négatif : vers le
  // haut) ; fov : champ vertical de base ; zCut : plan de coupe ; dens : densité de l'eau (voile sur la partie immergée) ;
  // vit : vitesse de descente de la caméra par rapport au défilement de la page (< 1 : le fond défile un peu moins vite)
  // Caméra : celle du menu du jeu, à la même place par rapport à l'eau (0,34 m au-dessus, 3,16 m devant, 3° vers le
  // haut, champ 60°) : le sous-marin en vraie 3D comme au menu (15/12, Paulo : en coupe de loin, à 20°, il faisait plat).
  const CAM_EAU = qRot(qInv(waterQ), CAM0.p.map((v, i) => v - waterP[i]));
  const CP = { D: SUBW.c[2] - CAM_EAU[2], h: CAM_EAU[1], fov: FOV, pitch: CAM0.pitch - 18, zCut: SUBW.mn[2] - 0.12, dens: 0.5, vit: 0.85 };
  // couleurs de l'eau vue en coupe (linéaires, avant la saturation x2 du menu) : surface, 4 m, 14 m, abysses
  const EAU = new Float32Array([0.238, 0.5075, 0.684, 0.0452, 0.0827, 0.255, 0.0142, 0.0249, 0.0798, 0.0019, 0.0031, 0.008]);
  const vagueJS = (x, z, tt) => Math.sin(x * 1.4 + tt * 2) * 0.08 + Math.sin(z * 1.12 + tt * 2.4) * 0.048 + Math.sin((x + z) * 0.7 + tt * 1.4) * 0.032 + Math.sin((x - z) * 0.84 + tt * 3) * 0.024;
  // même calcul que trajet() des shaders : longueur d'eau traversée entre la coupe et le point w
  function trajetJS(w, camW, tt) {
    const p = toWater(w), d = p.map((v, i) => v - camW[i]);
    const k = clamp((CP.zCut - camW[2]) / Math.max(d[2], 1e-4), 0, 1);
    const q = camW.map((v, i) => v + d[i] * k);
    const a = vagueJS(q[0], q[2], tt) - q[1], b = vagueJS(p[0], p[2], tt) - p[1];
    if (a <= 0 && b <= 0) return 0;
    const L = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    return a > 0 && b > 0 ? L : L * Math.max(a, b) / (Math.abs(a) + Math.abs(b));
  }
  let perScreen = 5, kNow = 1;   // hauteur de monde par écran au niveau du sous-marin ; 1 / tan(demi-champ)

  // nuages : les 15 du menu à l'instant relevé, puis le même émetteur (boîte x 2,5..7,5, y 2,5..3,5, z 2,5..5,5)
  const DUMP = [[-3.1169, 3.2009, 3.5988, 4.2578], [-7.9531, 3.0475, 5.1166, 5.9152], [-7.3875, 2.7069, 3.6127, 5.9866], [-7.5583, 2.7264, 2.5143, 5.5020],
    [-6.9445, 3.4183, 4.4774, 2.2510], [0.9896, 3.2620, 3.1557, 2.7752], [-1.7744, 2.5893, 4.1573, 2.5706], [-0.2783, 2.8213, 4.0117, 4.5659],
    [-5.0480, 2.7565, 4.9372, 5.8218], [-6.7649, 3.3528, 3.1403, 5.5916], [-3.6992, 2.5227, 3.8989, 2.6557], [1.6637, 3.4343, 4.6908, 4.8785],
    [3.0464, 2.9592, 2.5080, 4.6117], [5.2896, 2.5872, 2.9896, 3.5390], [3.7136, 3.3034, 4.6643, 1.7955]];
  const clouds = DUMP.map(([x, y, z, s]) => ({ x, y, z, s, a: 1 }));
  const cloudSpeed = s => lerp(0.08, 0.18, clamp((s - 6) / (2 - 6), 0, 1));
  // en coupe : la même couche de nuages, posée plus loin et plus bas, dans la bande de ciel au-dessus de la ligne d'eau
  // (hauteur et taille réglées au redimensionnement, selon la hauteur de cette bande)
  const CL = { z: 9, y0: 1, ky: 0.3, ks: 0.3 };
  const cloudDist = z => CP.D + CL.z + (z - 2.5) * 1.2;
  const cloudW = c => COUPE ? toWorld([c.x, CL.y0 + (c.y - 2.5) * CL.ky, SUBW.c[2] + CL.z + (c.z - 2.5) * 1.2]) : [c.x, c.y, c.z];
  let nextCloud = 4 + Math.random() * 8, cloudsFilled = false;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- état
  let vw = 1, vh = 1, aspect = 1, shift = [0, 0], scale = 1, zoom = 1, scaleCap = Infinity;
  let scrollY0 = 0, pointer = null, pointerTouch = false, pointerAt = -99;
  let mood = 'idle', moodStart = 0, nextBlink = 1.2, blinkStart = -9, nextGaze = 1.5;
  const gaze = { x: 0, y: 0 }, gazeT = { x: 0, y: 0 };
  let lastSub = null, lastVP = null, lastCam = null;
  const t0 = performance.now();
  let now = 0, last = 0, frozenT = 6;

  function cameraAt(s, maxS = 3) {
    if (COUPE) {
      // vue en coupe : la caméra du menu, face au sous-marin ; en défilant, elle descend tout droit avec la page
      const y = CP.h - Math.max(0, s) * perScreen * CP.vit;
      const pw = [SUBW.c[0], y, SUBW.c[2] - CP.D];
      return { pos: toWorld(pw), q: qMul(waterQ, qX(CP.pitch)), depth: -y, dive: smooth(0, 1, s), deeper: 0, pw };
    }
    // s = défilement / hauteur d'écran : la caméra reste au menu, puis passe sous la surface et descend.
    // La descente suit la longueur de la page : vers 10 m de fond tout en bas, quel que soit l'écran.
    const d = smooth(0.22, 1.15, s);
    const deeper = Math.max(0, s - 1.15) / Math.max(0.5, maxS - 1.15) * 2.8;
    // repère de l'eau : caméra du menu = (0, 0,34, -3,16), 3° vers le haut par rapport à la surface penchée.
    // En plongeant, la caméra descend tout droit (pas de glissement de côté) et finit un peu tournée vers le bas :
    // le sous-marin, resté en surface, sort par le haut de l'écran avant que le contenu n'arrive sous lui.
    const p0 = qRot(qInv(waterQ), CAM0.p.map((v, i) => v - waterP[i]));
    const p1 = [p0[0], -3.0 - deeper * 2.6, p0[2]];
    const pw = [lerp(p0[0], p1[0], d), lerp(p0[1], p1[1], d), lerp(p0[2], p1[2], d)];
    const pitchW = lerp(CAM0.pitch - 18, 8, d);
    const pos = qRot(waterQ, pw).map((v, i) => v + waterP[i]);
    return { pos, q: qX(18 + pitchW), depth: -pw[1], dive: d, deeper };
  }
  function viewProj(cam, sx, sy) {
    const view = inv(trs(cam.pos, cam.q, 1));
    // FOV vertical d'Unity (60°) ; sur un écran plus étroit que 9:16, on garde la largeur du 9:16
    // (sinon le sous-marin déborde sur les téléphones allongés)
    // puis le zoom du cadrage (le sous-marin remplit sa zone de l'écran)
    const proj = persp(fovNow(), aspect, NEAR, FAR, sx, sy);
    return { view, proj, vp: mul(proj, view) };
  }
  function fovNow() { return 2 * Math.atan(Math.tan((COUPE ? CP.fov : FOV) * DEG / 2) * (aspect < 9 / 16 ? (9 / 16) / aspect : 1) / zoom) / DEG; }
  function resize() {
    vw = Math.max(1, innerWidth); vh = Math.max(1, innerHeight); aspect = vw / vh;
    // définition de l'écran (plafond 2 : au-delà l'œil ne voit plus la différence). Elle ne baisse que si l'appareil
    // n'arrive plus à suivre (scaleCap, posé par la mesure des images : adapt()), jamais sous 1 pixel par pixel CSS.
    // Avant le 01/01/2027 : 0,8 × l'écran partout, d'où un sous-marin flou et pixelisé sur téléphone.
    const dpr = Math.min(devicePixelRatio || 1, 2);
    scale = Math.max(Math.min(1, dpr), Math.min(dpr, scaleCap));
    const w = Math.round(vw * scale), h = Math.round(vh * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (w !== W || h !== H) targets(w, h);
    // cadrage (décentrage + zoom, la caméra ne tourne pas) : soit le sous-marin au point voulu de l'écran,
    // soit sa partie hors de l'eau remplit une zone de l'écran (box : x0, y0, x1, y1 en fractions, y vers le bas ;
    // fill : part de la largeur et de la hauteur de la zone), sur toute la boucle du menu (il tangue)
    const f = opts.framing ? opts.framing(vw, vh) : { x: 0.5, y: 0.5 };
    zoom = 1;
    const base = viewProj(cameraAt(0), 0, 0);
    if (f.box) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let k = 0; k < 16; k++) {
        const ps = pose(k * LOOP / 16), M = trs(ps.p, ps.q, 100);
        for (const p of boxPts) {
          const w = xf(M, p);
          if (!COUPE && toWater(w)[1] < -0.04) continue;   // sous l'eau : caché (en coupe, tout le sous-marin se voit)
          const c = xf(base.vp, w);
          if (c[3] <= 0) continue;
          x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]);
        }
      }
      const [bx0, by0, bx1, by1] = f.box, [fx, fy] = f.fill || [1, 1];
      const zx0 = bx0 * 2 - 1, zx1 = bx1 * 2 - 1, zy0 = 1 - by1 * 2, zy1 = 1 - by0 * 2;
      zoom = clamp(Math.min((zx1 - zx0) * fx / (x1 - x0), (zy1 - zy0) * fy / (y1 - y0)), COUPE ? 0.4 : 0.7, COUPE ? 3 : 2.5);
      shift = [(zx0 + zx1) / 2 - (x0 + x1) / 2 * zoom, (zy0 + zy1) / 2 - (y0 + y1) / 2 * zoom];
    } else {
      const c = xf(base.vp, [-0.08, 0.72, 1.0]);
      shift = [(f.x * 2 - 1) - c[0], (1 - f.y * 2) - c[1]];
    }
    kNow = 1 / Math.tan(fovNow() * DEG / 2);
    perScreen = 2 * CP.D / kNow;
    if (COUPE) {
      // bande de ciel au-dessus de la ligne d'eau, à la distance des nuages : ils y passent, coupés par le haut de l'écran
      const hs = cloudDist(4) * (1 - shift[1]) / kNow + CP.h;
      CL.y0 = hs * 0.62; CL.ky = hs * 0.25; CL.ks = hs / 3.2;
    }
  }

  function setMood(m) { mood = m; moodStart = now; }
  function blinkOpen() {
    if (now >= nextBlink) { blinkStart = now; nextBlink = now + (Math.random() < 0.2 ? 0.34 : rnd(2.2, 5.5)); }
    const u = (now - blinkStart) / 0.22;
    return u < 0 || u > 1 ? 1 : Math.abs(u * 2 - 1);
  }
  const bootOpen = () => clamp((now - 0.15) / 0.5, 0, 1);
  function drawFace() {
    face.clear();
    const open = Math.min(blinkOpen(), bootOpen());
    if (mood === 'focus') {
      face.slanted(LEFT, EYE_ROW - EYE_H / 2, false, EYE_COLOR, open);
      face.slanted(RIGHT, EYE_ROW - EYE_H / 2, true, EYE_COLOR, open);
    } else {
      const h = Math.max(1, Math.round(EYE_H * open));
      const lx = Math.round(gaze.x * 2), ly = Math.round(gaze.y * 1.5);
      const top = EYE_ROW - Math.floor(h / 2) + ly;
      face.bigEye(LEFT + lx, top, EYE_W, h, EYE_COLOR);
      face.bigEye(RIGHT + lx, top, EYE_W, h, EYE_COLOR);
    }
    gl.bindTexture(gl.TEXTURE_2D, T.face);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.UNSIGNED_BYTE, face.data);
    return open;
  }
  const toScreen = (vp, p) => { const c = xf(vp, p); return c[3] > 0 ? [(c[0] * 0.5 + 0.5) * vw, (0.5 - c[1] * 0.5) * vh] : null; };
  function overSub(x, y) {
    if (!lastSub || !lastVP) return false;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of hullPts) { const s = toScreen(lastVP, xf(lastSub, p)); if (!s) continue; x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[0]); y1 = Math.max(y1, s[1]); }
    const mx = (x1 - x0) * 0.08, my = (y1 - y0) * 0.08;
    return x > x0 + mx && x < x1 - mx && y > y0 + my && y < y1 - my;
  }

  // ---- événements
  const onMove = e => { pointer = { x: e.clientX, y: e.clientY }; pointerTouch = e.pointerType === 'touch'; pointerAt = now; if (reduce) kick(); };
  const isUi = el => !!(el && el.closest && el.closest('a, button, input, select, textarea, label, summary, [role="button"], .barre, .dl-mobile'));
  const onDown = e => {
    onMove(e);
    if (isUi(e.target)) return;
    if (overSub(e.clientX, e.clientY)) { setMood('focus'); kick(); }
  };
  const onHover = e => { if (e.pointerType === 'mouse') document.documentElement.classList.toggle('sur-sousmarin', !isUi(e.target) && overSub(e.clientX, e.clientY)); };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointermove', onHover, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  addEventListener('resize', () => { perf.hold = 1; resize(); kick(); });
  addEventListener('scroll', () => kick(), { passive: true });

  // ---- définition adaptative (01/01/2027) : durée moyenne des images, par tranches d'une seconde.
  // Sous ~45 images/s : un cran plus bas (définition -15 % ; au plancher de 1 pixel par pixel CSS, le lissage MSAA
  // saute en dernier). Après quelques secondes à 60 : un cran plus haut ; si ça retombe aussitôt, l'essai suivant
  // attend deux fois plus. 30 images/s bien réguliers : soit la cadence est imposée (économie d'énergie), soit
  // l'appareil est juste trop lent (l'image attend la 2e synchro) : on essaie un cran plus bas ; si rien ne change,
  // on remet la définition et on ne retente que plus tard (30 s, puis 60, 120, 240).
  const perf = { n: 0, sum: 0, dur: 0, at30: 0, good: 0, wait: 4, up: -99, hold: 1.5, probe: null, nextProbe: 0, probeWait: 30 };
  function lower(floor) {
    if (scale > floor + 0.01) scaleCap = Math.max(floor, scale * 0.85);
    else if (MSAA) { MSAA = 0; W = 0; }   // W = 0 : les cibles sont refaites sans tampon multi-échantillons
    else return false;
    resize(); perf.hold = 0.5;
    return true;
  }
  function adapt(ms) {
    if (reduce) return;
    if (!(ms > 0) || ms > 250) { perf.n = perf.sum = perf.dur = perf.at30 = 0; return; }
    if (perf.hold > 0) { perf.hold -= ms / 1000; return; }
    perf.n++; perf.sum += ms; perf.dur += ms; if (Math.abs(ms - 33.3) < 4) perf.at30++;
    if (perf.dur < 1000) return;
    const avg = perf.sum / perf.n, steady30 = perf.at30 >= perf.n * 0.85;
    perf.n = perf.sum = perf.dur = perf.at30 = 0;
    const dpr = Math.min(devicePixelRatio || 1, 2), floor = Math.min(1, dpr);
    if (steady30) {
      perf.good = 0;
      if (perf.probe) {   // un cran plus bas n'a rien changé : cadence imposée, on remet comme avant
        const p = perf.probe; perf.probe = null;
        scaleCap = p.cap; if (p.msaa !== MSAA) { MSAA = p.msaa; W = 0; }
        perf.nextProbe = now + perf.probeWait; perf.probeWait = Math.min(240, perf.probeWait * 2);
        resize(); perf.hold = 0.5;
      } else if (now - perf.up < 3) {   // la montée vient de faire tomber à 30 : on redescend
        perf.wait = Math.min(32, perf.wait * 2); lower(floor);
      } else if (now >= perf.nextProbe) {   // essai franc (≈ 2 crans) ; s'il rend 60, la remontée retrouve le bon réglage
        const p = { cap: scaleCap, msaa: MSAA };
        if (scale > floor + 0.01) { scaleCap = Math.max(floor, scale * 0.7); resize(); perf.hold = 0.5; perf.probe = p; }
        else if (lower(floor)) perf.probe = p;
      }
      return;
    }
    perf.probe = null;   // l'essai a donné plus que 30 images/s (ou aucun essai en cours) : on garde
    if (avg > 22) {
      perf.good = 0;
      if (now - perf.up < 3) perf.wait = Math.min(32, perf.wait * 2);
      lower(floor);
    } else if (avg < 18.5) {
      if (scale < dpr - 0.01 && ++perf.good >= perf.wait) {
        perf.good = 0; perf.up = now;
        scaleCap = scale * 1.15 >= dpr - 0.01 ? Infinity : scale * 1.15; resize(); perf.hold = 0.5;
      }
    } else perf.good = 0;
  }

  // ---- rendu d'une image
  const u = (prog, name) => prog.u(name);
  function frame(tms) {
    raf = 0;
    const rawMs = tms - last;
    const dt = Math.min(0.05, Math.max(0, rawMs / 1000));
    last = tms;
    now = (tms - t0) / 1000;
    const t = reduce ? frozenT : now + 6;   // temps « Unity » (les vagues, le ciel)
    if (!reduce) raf = requestAnimationFrame(frame);
    adapt(rawMs);

    // regard : le pointeur (souris), sinon des coups d'œil au hasard comme au menu
    const s = scrollY / vh;
    const cam = cameraAt(s, (document.documentElement.scrollHeight - vh) / vh);
    const vpS = viewProj(cam, shift[0], shift[1]);
    const ps = reduce ? pose(6) : pose(t);
    const subM = trs(ps.p, ps.q, 100);
    lastSub = subM; lastVP = vpS.vp; lastCam = cam;
    const fc = toScreen(vpS.vp, xf(subM, faceRef[0])), fu = toScreen(vpS.vp, xf(subM, faceRef[1])), fv = toScreen(vpS.vp, xf(subM, faceRef[2]));
    if (pointer && fc && fu && fv && (!pointerTouch || now - pointerAt < 2.5)) {
      const du = [fu[0] - fc[0], fu[1] - fc[1]], dvv = [fv[0] - fc[0], fv[1] - fc[1]];
      const nu = Math.hypot(...du) || 1, nv = Math.hypot(...dvv) || 1;
      const d = [pointer.x - fc[0], pointer.y - fc[1]];
      const reach = vh / 3.5;
      gazeT.x = clamp((d[0] * du[0] + d[1] * du[1]) / nu / reach, -1, 1);
      gazeT.y = clamp(-(d[0] * dvv[0] + d[1] * dvv[1]) / nv / reach, -1, 1);
    } else if (now > nextGaze) {
      nextGaze = now + rnd(1.3, 3.6);
      gazeT.x = Math.random() < 0.4 ? 0 : rnd(-1, 1); gazeT.y = rnd(-0.5, 0.5);
    }
    const step = 9 * (dt || 0.016);
    gaze.x += clamp(gazeT.x - gaze.x, -step, step); gaze.y += clamp(gazeT.y - gaze.y, -step, step);
    if (mood === 'focus' && now - moodStart > 2.6) setMood('idle');
    const open = drawFace();

    // nuages : vitesse selon la taille, apparition hors de l'écran à droite, disparition hors de l'écran à gauche
    const camRight = qRot(cam.q, [1, 0, 0]); camRight[1] = 0;
    { const n = Math.hypot(...camRight) || 1; camRight[0] /= n; camRight[2] /= n; }
    const base = viewProj(cameraAt(0), shift[0], shift[1]);
    const edgeX = (z, side) => { // x monde du bord gauche/droit de l'écran à la profondeur z, hauteur des nuages
      if (COUPE) return SUBW.c[0] + cloudDist(z) * (side - shift[0]) * aspect / kNow;
      const ip = inv(base.vp); const a = xf(ip, [side, 0.6, 0.98]); const cpos = CAM0.p;
      const k = (z - cpos[2]) / (a[2] - cpos[2]); return cpos[0] + (a[0] - cpos[0]) * k;
    };
    if (!cloudsFilled) {
      cloudsFilled = true;
      const lx = edgeX(4, -1), rx = edgeX(4, 1);
      for (let x = -8 - 2.2; x > lx - 3; x -= rnd(1.6, 3.2)) clouds.push({ x, y: rnd(2.5, 3.5), z: rnd(2.5, 5.5), s: rnd(1, 6), a: 1 });
      for (let x = 7.5; x < rx + 3; x += rnd(1.6, 3.2)) clouds.push({ x, y: rnd(2.5, 3.5), z: rnd(2.5, 5.5), s: rnd(1, 6), a: 1 });
    }
    if (!reduce) {
      for (const c of clouds) c.x -= cloudSpeed(c.s) * dt;
      for (let i = clouds.length - 1; i >= 0; i--) { const c = clouds[i]; if (c.x + c.s * 0.5 < Math.min(-8, edgeX(c.z, -1)) - 0.5) clouds.splice(i, 1); }
      nextCloud -= dt;
      if (nextCloud <= 0 && clouds.length < 30) {
        nextCloud = rnd(5, 15);
        const z = rnd(2.5, 5.5), sz = rnd(1, 6);
        clouds.push({ x: Math.max(rnd(2.5, 7.5), edgeX(z, 1) + sz * 0.5 + 0.3), y: rnd(2.5, 3.5), z, s: sz, a: 1 });
      }
    }

    // ombre : caméra orthographique du soleil autour du sous-marin
    const center = xf(subM, [0.001, 0, 0]);
    let ax = [0, 1, 0], zf = lightFwd;
    let xr = [ax[1] * zf[2] - ax[2] * zf[1], ax[2] * zf[0] - ax[0] * zf[2], ax[0] * zf[1] - ax[1] * zf[0]];
    { const n = Math.hypot(...xr); xr = xr.map(v => v / n); }
    const yu = [zf[1] * xr[2] - zf[2] * xr[1], zf[2] * xr[0] - zf[0] * xr[2], zf[0] * xr[1] - zf[1] * xr[0]];
    const R = 1.3, eye = center.map((v, i) => v - zf[i] * 4);
    const lv = new Float32Array([xr[0], yu[0], zf[0], 0, xr[1], yu[1], zf[1], 0, xr[2], yu[2], zf[2], 0,
      -(xr[0] * eye[0] + xr[1] * eye[1] + xr[2] * eye[2]), -(yu[0] * eye[0] + yu[1] * eye[1] + yu[2] * eye[2]), -(zf[0] * eye[0] + zf[1] * eye[1] + zf[2] * eye[2]), 1]);
    const lo = new Float32Array(16); lo[0] = 1 / R; lo[5] = 1 / R; lo[10] = 2 / 7; lo[14] = -1 - 2 * 0.5 / 7; lo[15] = 1;
    const lightVP = mul(lo, lv);

    // hélice
    const spin = qAxis(spinAxis, omega * (reduce ? 6 : t) - rqExportAngle + 0.751);
    const hel = mul(mul(subM, trs(HELICE, [0, 0, 0, 1], 1)), mul(trs([0, 0, 0], spin, 1), trs(HELICE.map(v => -v), [0, 0, 0, 1], 1)));

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.frontFace(gl.CW);

    // 1. ombre
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(P.depth.p);
    gl.uniformMatrix4fv(u(P.depth, 'uVP'), false, lightVP);
    for (const [m, M] of [[meshes.Model, subM], [meshes.Rotor, hel], [meshes.Pales, hel]]) {
      gl.uniformMatrix4fv(u(P.depth, 'uModel'), false, M);
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
    }

    // 2. scène opaque (coque, moyeu, pales)
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);
    gl.viewport(0, 0, W, H);
    gl.clearColor(clearLin[0], clearLin[1], clearLin[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

    const underCam = cam.depth > -0.25 && (() => { // caméra sous la surface (avec la vague au-dessus d'elle)
      const pw = qRot(qInv(waterQ), cam.pos.map((v, i) => v - waterP[i]));
      const x = pw[0], z = pw[2], tt = t;
      const w = Math.sin(x * 1.4 + tt * 2) * 0.08 + Math.sin(z * 1.12 + tt * 2.4) * 0.048 + Math.sin((x + z) * 0.7 + tt * 1.4) * 0.032 + Math.sin((x - z) * 0.84 + tt * 3) * 0.024;
      return pw[1] < w;
    })();
    const dep = cam.depth;
    const fogCol = UW.top.map((v, i) => lerp(lerp(v, UW.deep[i], smooth(0.5, 9, dep)), UW.abyss[i], smooth(9, 26, dep)));
    const fogDen = underCam ? lerp(0.11, 0.22, smooth(1, 12, dep)) : 0;
    const under = [...fogCol, fogDen];
    const nearSurf = 1 - smooth(2, 14, dep);
    // uniformes de la vue en coupe (sans effet quand COUPE est faux : uCut.y = 0)
    const camW = toWater(cam.pos);
    const coupeU = prog => {
      gl.uniformMatrix4fv(u(prog, 'uWInv'), false, waterInv);
      gl.uniform4f(u(prog, 'uCut'), CP.zCut, COUPE ? 1 : 0, t, CP.dens);
      gl.uniform3fv(u(prog, 'uCamW'), camW);
      gl.uniform3fv(u(prog, 'uEau'), EAU);
    };

    gl.useProgram(P.hull.p);
    coupeU(P.hull);
    gl.uniformMatrix4fv(u(P.hull, 'uVP'), false, vpS.vp);
    gl.uniformMatrix4fv(u(P.hull, 'uLightVP'), false, lightVP);
    gl.uniform3fv(u(P.hull, 'uCam'), cam.pos);
    gl.uniform3fv(u(P.hull, 'uL'), L);
    gl.uniform3f(u(P.hull, 'uLightCol'), 2, 2, 2);
    gl.uniform3fv(u(P.hull, 'uAmb'), amb);
    gl.uniform1f(u(P.hull, 'uEnv'), 0.7);
    gl.uniform1f(u(P.hull, 'uTexel'), (2 * R) / SHADOW);
    gl.uniform3fv(u(P.hull, 'uSky'), skyC.flat());
    gl.uniform3fv(u(P.hull, 'uSea'), seaC.flat());
    gl.uniform4fv(u(P.hull, 'uUnder'), under);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.hull); gl.uniform1i(u(P.hull, 'uTex'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.shadow); gl.uniform1i(u(P.hull, 'uShadow'), 1);
    for (const [m, M] of [[meshes.Model, subM], [meshes.Rotor, hel], [meshes.Pales, hel]]) {
      gl.uniformMatrix4fv(u(P.hull, 'uModel'), false, M);
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);

    // copie de la profondeur opaque (_CameraDepthTexture) pour l'écume de l'eau
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyFbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);

    // 3. transparents, dans l'ordre d'Unity : ciel, nuages, bande du hublot, mer, visage, lampe
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.useProgram(P.sky.p);
    coupeU(P.sky);
    gl.uniform3fv(u(P.sky, 'uFarSea'), WC.uFogCol);
    gl.uniformMatrix4fv(u(P.sky, 'uInvVP'), false, inv(vpS.vp));
    gl.uniform3fv(u(P.sky, 'uCam'), cam.pos);
    gl.uniform1f(u(P.sky, 'uTime'), t);
    gl.uniform1f(u(P.sky, 'uUnderBg'), underCam && !COUPE ? 1 : 0);
    gl.uniform4fv(u(P.sky, 'uUnder'), under);
    gl.uniform3fv(u(P.sky, 'uUnderHi'), UW.hi);
    gl.uniform3fv(u(P.sky, 'uUnderDeep'), UW.deep.map((v, i) => lerp(v, UW.abyss[i], smooth(4, 20, dep))));
    gl.uniform3fv(u(P.sky, 'uWaterUp'), waterUp);
    gl.uniform1f(u(P.sky, 'uNearSurf'), nearSurf);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.halo); gl.uniform1i(u(P.sky, 'uHalo'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.streak); gl.uniform1i(u(P.sky, 'uStreak'), 1);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    if (COUPE || !underCam || cam.dive < 0.6) {
      const n = Math.min(clouds.length, 32);
      for (let i = 0; i < n; i++) { const c = clouds[i]; cloudInst.set([...cloudW(c), COUPE ? c.s * CL.ks : c.s], i * 4); cloudAlpha[i] = c.a; }
      gl.bindBuffer(gl.ARRAY_BUFFER, cloudKeep.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloudInst.subarray(0, n * 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, cloudKeepA.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloudAlpha.subarray(0, n));
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.cloud.p);
      coupeU(P.cloud);
      gl.uniformMatrix4fv(u(P.cloud, 'uVP'), false, vpS.vp);
      gl.uniform3fv(u(P.cloud, 'uRight'), camRight);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.cloud); gl.uniform1i(u(P.cloud, 'uTex'), 0);
      gl.bindVertexArray(cloudVao); gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, n);
    }

    // bande holo (Blend One OneMinusSrcAlpha, alpha 0 : additive), dessinée avant la mer comme dans Unity
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);
    gl.useProgram(P.band.p);
    coupeU(P.band);
    gl.uniformMatrix4fv(u(P.band, 'uVP'), false, vpS.vp);
    gl.uniformMatrix4fv(u(P.band, 'uModel'), false, subM);
    gl.uniform1f(u(P.band, 'uT'), t);
    gl.uniform1f(u(P.band, 'uLevel'), mood === 'focus' ? open : open);
    gl.uniform3fv(u(P.band, 'uColor'), EYE_COLOR);
    gl.uniform3fv(u(P.band, 'uCam'), cam.pos);
    gl.uniform4fv(u(P.band, 'uUnder'), under);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.edges); gl.uniform1i(u(P.band, 'uEdges'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.hull); gl.uniform1i(u(P.band, 'uGlass'), 1);
    gl.bindVertexArray(meshes.BandeHolo.vao); gl.drawElements(gl.TRIANGLES, meshes.BandeHolo.count, meshes.BandeHolo.type, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);

    // mer
    const cw = xf(waterInv, xf(subM, RING.c));
    const axW = qRot(qInv(waterQ), qRot(ps.q, [1, 0, 0]));
    let ax2 = [axW[0], axW[2]]; { const n = Math.hypot(...ax2); ax2 = n > 1e-6 ? ax2.map(v => v / n) : [1, 0]; }
    const target = 1 - smooth(0, 1, clamp((Math.abs(cw[1]) - 0.22) / (0.5 - 0.22), 0, 1));
    ringFade += clamp(target - ringFade, -5 * dt, 5 * dt);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.water.p);
    coupeU(P.water);
    gl.uniformMatrix4fv(u(P.water, 'uModel'), false, waterM);
    gl.uniformMatrix4fv(u(P.water, 'uVP'), false, vpS.vp);
    gl.uniformMatrix3fv(u(P.water, 'uRotW'), false, rotW);
    gl.uniform1f(u(P.water, 'uTime'), t);
    gl.uniform3fv(u(P.water, 'uCam'), cam.pos);
    gl.uniform1f(u(P.water, 'uBelow'), underCam ? 1 : 0);
    // Mesuré sur la capture Unity : l'eau du menu s'y éclaire comme si la caméra était à l'origine
    // (fresnel quasi saturé, pas de dégradé). On garde ce rendu, pas la formule « juste ».
    gl.uniform3fv(u(P.water, 'uVCam'), VCAM_EAU);
    gl.uniform2f(u(P.water, 'uScreen'), W, H);
    gl.uniform2f(u(P.water, 'uNF'), NEAR, FAR);
    for (const k in WC) gl.uniform3fv(u(P.water, k), WC[k]);
    gl.uniform4f(u(P.water, 'uSubEllipse'), cw[0], cw[2], RING.ra, RING.rb);
    gl.uniform2fv(u(P.water, 'uSubAxis'), ax2);
    gl.uniform1f(u(P.water, 'uRingFade'), ringFade);
    gl.uniform4fv(u(P.water, 'uUnder'), under[3] > 0 ? under : [...fogCol, 0.11]);
    gl.uniform3fv(u(P.water, 'uUnderHi'), UW.hi.map(v => v * (0.35 + 0.65 * nearSurf)));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, copyTex); gl.uniform1i(u(P.water, 'uDepth'), 0);
    gl.bindVertexArray(meshes.water.vao); gl.drawElements(gl.TRIANGLES, meshes.water.count, meshes.water.type, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);

    // visage et lampe : au-dessus de la surface, donc cachés quand la caméra est sous l'eau
    // (l'eau n'écrit pas la profondeur : sans ce test ils transparaîtraient à travers elle)
    // (en coupe, ils restent dessinés : l'eau traversée les atténue, comme la coque)
    if (COUPE || !underCam) {
    // visage (additif, collé à la vitre)
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);
    gl.useProgram(P.face.p);
    coupeU(P.face);
    gl.uniformMatrix4fv(u(P.face, 'uVP'), false, vpS.vp);
    gl.uniformMatrix4fv(u(P.face, 'uModel'), false, subM);
    gl.uniform3fv(u(P.face, 'uCam'), cam.pos);
    gl.uniform4fv(u(P.face, 'uUnder'), under);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.face); gl.uniform1i(u(P.face, 'uFace'), 0);
    gl.bindVertexArray(meshes.Face.vao); gl.drawElements(gl.TRIANGLES, meshes.Face.count, meshes.Face.type, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // lampe rouge du périscope (cœur posé + halo face caméra, respiration lente)
    gl.useProgram(P.lamp.p);
    const lampL = COUPE ? trajetJS(xf(subM, haloC).slice(0, 3), camW, t) : 0;
    const lampFade = COUPE ? (lampL > 0 ? Math.exp(-(0.2 + lampL * CP.dens)) : 1) : underCam ? Math.exp(-dep * 0.35) : 1;
    const nrm = qRot(ps.q, [1, 0, 0]);
    gl.uniformMatrix4fv(u(P.lamp, 'uVP'), false, vpS.vp);
    gl.uniformMatrix4fv(u(P.lamp, 'uView'), false, vpS.view);
    gl.uniformMatrix4fv(u(P.lamp, 'uProj'), false, vpS.proj);
    gl.uniform3fv(u(P.lamp, 'uCam'), cam.pos);
    gl.uniform3fv(u(P.lamp, 'uNormal'), nrm);
    gl.uniform3fv(u(P.lamp, 'uColor'), lampRed);
    gl.uniform1f(u(P.lamp, 'uFade'), lampFade);
    gl.bindVertexArray(quad);
    const cc = xf(subM, coreC).slice(0, 3);
    gl.uniform3fv(u(P.lamp, 'uCenter'), cc);
    gl.uniform3fv(u(P.lamp, 'uAxX'), qRot(ps.q, [0, 0.045, 0]));
    gl.uniform3fv(u(P.lamp, 'uAxY'), qRot(ps.q, [0, 0, 0.045]));
    gl.uniform3fv(u(P.lamp, 'uCore'), lampCore);
    gl.uniform1f(u(P.lamp, 'uBill'), 0);
    gl.uniform1f(u(P.lamp, 'uIntensity'), 2.2 * 1.1);
    gl.uniform1f(u(P.lamp, 'uStreak'), 0.35);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    gl.uniform3fv(u(P.lamp, 'uCenter'), xf(subM, haloC).slice(0, 3));
    gl.uniform1f(u(P.lamp, 'uBill'), 1);
    gl.uniform1f(u(P.lamp, 'uRadius'), 0.17);
    gl.uniform1f(u(P.lamp, 'uPull'), 0.102);
    gl.uniform1f(u(P.lamp, 'uIntensity'), 2.2 * (1 + 0.08 * Math.sin(t * 1.3 * Math.PI * 2)));
    gl.uniform1f(u(P.lamp, 'uStreak'), 0.15);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    }

    // particules en suspension (sous l'eau seulement)
    // (en coupe : dans l'eau derrière la coupe, autour de ce que voit la caméra, à la taille qu'elles auraient avec le champ du menu)
    if (underCam || COUPE) {
      gl.blendFunc(gl.ONE, gl.ONE); // additif (le visage, qui le réglait avant, n'est plus dessiné sous l'eau)
      gl.useProgram(P.mote.p);
      coupeU(P.mote);
      gl.uniformMatrix4fv(u(P.mote, 'uVP'), false, vpS.vp);
      gl.uniform3fv(u(P.mote, 'uCenter'), COUPE ? toWorld([camW[0], camW[1] - CP.D * shift[1] / kNow, CP.zCut + 5]) : cam.pos);
      gl.uniform3fv(u(P.mote, 'uBox'), COUPE ? [18, 2 * CP.D / kNow + 2, 10] : [10, 7, 10]);
      gl.uniform2fv(u(P.mote, 'uFadeD'), COUPE ? [CP.D + 3, CP.D + 10] : [4, 9]);
      gl.uniform3fv(u(P.mote, 'uUp'), waterUp);
      gl.uniform1f(u(P.mote, 'uTime'), t);
      gl.uniform1f(u(P.mote, 'uPx'), H * 1.2 * (COUPE ? kNow * Math.tan(30 * DEG) : 1));
      gl.uniform1f(u(P.mote, 'uPlane'), waterUp[0] * waterP[0] + waterUp[1] * waterP[1] + waterUp[2] * waterP[2] - 0.1);
      gl.uniform3fv(u(P.mote, 'uCol'), UW.hi.map(v => v * (0.25 + 0.5 * nearSurf)));
      gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, COUPE ? 320 : 160);
    }

    // 4. étalonnage (saturation x2) et sortie sRGB
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (MSAA) {   // bords lissés : les 4 échantillons fondus dans sceneTex
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(P.post.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.uniform1i(u(P.post, 'uSrc'), 0);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    if (opts.onFrame) opts.onFrame({ underwater: underCam, depth: dep, dive: cam.dive });
  }

  let raf = 0;
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); kick(); } });
  resize();
  last = performance.now();
  kick();
  canvas.classList.add('pret');

  return {
    focus() { setMood('focus'); kick(); },
    // position du sous-marin à l'écran (px), pour la page
    sub() { if (!lastSub || !lastVP) return null; return toScreen(lastVP, xf(lastSub, [0.001, 0, 0])); }
  };
}
