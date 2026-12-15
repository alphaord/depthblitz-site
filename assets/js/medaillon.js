// Depth Blitz - site : médaillon d'un joueur du classement (15/12/2026), le même que dans le Social du jeu
// (PortholeBadge + shader UI/PortholeBadge) : pas de photo de profil, le joueur est son sous-marin. Le hublot principal
// de son sous-marin vu de face (sa forme dit lequel c'est), un anneau bombé à sa couleur, la vitre sombre avec son
// reflet en croissant, et ses yeux en LED, animés comme au hangar : 12 images par seconde, clignements (1 sur 5 double).
// Yeux : les deux pilules du style Classique sont dessinées ici comme PortholeBadge ; les autres styles sont les images
// faites par le vrai code du jeu (EyeStyles.cs), assets/img/classement/yeux/<id>.png. Formes : hublot-<sm>.png (distance
// signée au bord de la vitre). Tout est exporté du jeu par _Blender/site_menu_cap/exporter_medaillons.py, avec
// medaillon-donnees.js. Pas encore repris : le motif sur l'anneau (couleur unie ici).
// Calcul en couleurs linéaires comme le jeu (projet Unity en Linear), image en sRGB. La partie fixe est calculée une
// fois ; seules les LED sont redessinées. Mouvement réduit demandé : yeux fixes, sans clignement.
import { PLAGE, FORMES, YEUX } from "./medaillon-donnees.js?v=1";

const ANNEAU = 7.5, MARGE = 2.6, ECLAT = 1.2;   // Ring, Margin, _Bright du jeu
const TAILLE = 192;                              // plus grand côté de l'image, en pixels (net jusqu'à 96 px affichés en 2x)
const IMAGES_S = 12, COLONNES = 20;              // PortholeBadge.FrameRate ; images par ligne des fichiers d'yeux
const OUVERTURES = [1, Math.abs(2 * (1 / 12) / 0.22 - 1), Math.abs(2 * (2 / 12) / 0.22 - 1)];   // ouvert, clignement
const DOSSIER = new URL("../img/classement/", import.meta.url);
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const fichiers = {};

function pixels(nom, version) {
  if (!fichiers[nom]) fichiers[nom] = new Promise((ok, ko) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(im, 0, 0);
      ok({ w: c.width, h: c.height, px: x.getImageData(0, 0, c.width, c.height).data });
    };
    im.onerror = ko;
    im.src = new URL(nom + "?v=" + version, DOSSIER).href;
  });
  return fichiers[nom];
}

const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lin = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const SRGB = new Uint8ClampedArray(4097);        // linéaire (0-1 par pas de 1/4096) vers octet sRGB
for (let i = 0; i <= 4096; i++) {
  const c = i / 4096;
  SRGB[i] = Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255);
}
const octet = c => SRGB[(sat(c) * 4096 + 0.5) | 0];
function hexa(h, def) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || "") || /^#?([0-9a-f]{6})$/i.exec(def);
  const n = parseInt(m[1], 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

// PixelFaceBuffer.InRoundedRect
function dansRect(i, j, w, h, r) {
  r = Math.min(r, Math.min(w, h) * 0.5);
  const px = i + 0.5, py = j + 0.5;
  const dx = px - Math.min(Math.max(px, r), w - r), dy = py - Math.min(Math.max(py, r), h - r);
  return dx * dx + dy * dy <= r * r + 0.01;
}

// Grilles des deux pilules (Classique) pour chaque hauteur 1 à 10 : PortholeBadge.DrawEyes, écrasées au clignement.
// Lignes du visage : 0 = haut.
const PILULES = [null];
for (let hauteur = 1; hauteur <= 10; hauteur++) {
  const g = new Uint8Array(25 * 16), haut = 8 - (hauteur >> 1), rayon = Math.min(3.5, hauteur * 0.5);
  for (const gauche of [2, 15])
    for (let j = 0; j < hauteur; j++)
      for (let i = 0; i < 8; i++)
        if (dansRect(i, j, 8, hauteur, rayon)) g[(haut + j) * 25 + gauche + i] = 1;
  PILULES.push(g);
}

const actifs = new Set();
let boucle = 0;
function animer() {
  boucle = 0;
  const t = performance.now() / 1000;
  for (const m of actifs) {
    if (!m.canvas.isConnected) { actifs.delete(m); continue; }
    if (t >= m.prochaine) m.dessinerYeux(t);
  }
  if (actifs.size && !calme.matches) boucle = requestAnimationFrame(animer);
}
calme.addEventListener?.("change", () => { if (!calme.matches && actifs.size && !boucle) boucle = requestAnimationFrame(animer); });

// Dessine le médaillon de j ({ sm, couleur, yeux, motif? }) dans canvas, puis anime ses yeux ; la taille affichée se
// règle en CSS (hauteur). Sous-marin inconnu : rien (comme le jeu).
export async function dessiner(canvas, j) {
  const f = FORMES[j.sm];
  if (!f) { canvas.width = canvas.height = 1; return; }   // case vide carrée : la mise en page ne bouge pas
  const objetYeux = YEUX[j.yeux] || null;                     // inconnu : vitre vide, comme « Aucun »
  const [forme, yeux] = await Promise.all([
    pixels("hublot-" + j.sm + ".png", 1),
    objetYeux && objetYeux.images ? pixels("yeux/" + j.yeux + ".png", 1) : null,
  ]);
  const d0 = new Float32Array(forme.w * forme.h);
  for (let i = 0; i < d0.length; i++) d0[i] = forme.px[i * 4] / 255 * 2 * PLAGE - PLAGE;

  const RM = ANNEAU + MARGE;
  const vue = [f.vitre[0] - RM, f.vitre[1] - RM, f.vitre[2] + RM, f.vitre[3] + RM];
  const vw = vue[2] - vue[0], vh = vue[3] - vue[1];
  const ech = TAILLE / Math.max(vw, vh);
  const W = Math.round(vw * ech), H = Math.round(vh * ech);
  canvas.width = W; canvas.height = H;

  const aire = f.aire, aw = aire[2] - aire[0], ah = aire[3] - aire[1];
  const dist = (x, y) => {
    const u = (x - aire[0]) / aw * forme.w - 0.5, v = (1 - (y - aire[1]) / ah) * forme.h - 0.5;
    const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const g = (i, k) => d0[Math.min(forme.h - 1, Math.max(0, k)) * forme.w + Math.min(forme.w - 1, Math.max(0, i))];
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };
  const peinture = hexa(j.couleur, "#f7d705").map(lin);
  const aa = vw / W * 1.4;
  const cov = d => sat(0.5 - d / aa);
  const L1 = Math.hypot(-0.45, 0.9), L2 = Math.hypot(-0.3, 1);

  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(W, H);
  const out = img.data;
  // pixels des LED : couleur du fond (linéaire, alpha), case du visage, couverture du carré de la LED, halo
  const led = { i: [], r: [], g: [], b: [], a: [], cell: [], couv: [], halo: [] };
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let py = 0; py < H; py++) {
    const y = vue[1] + (1 - (py + 0.5) / H) * vh;
    for (let px = 0; px < W; px++) {
      const x = vue[0] + (px + 0.5) / W * vw;
      const d = dist(x, y);
      let r = 0, g = 0, b = 0, a = 0;
      const over = (cr, cg, cb, ca) => { r = cr * ca + r * (1 - ca); g = cg * ca + g * (1 - ca); b = cb * ca + b * (1 - ca); a = ca + a * (1 - ca); };
      // ombre portée douce, puis contour sombre
      const ds = dist(x - 0.35, y + 0.9);
      over(0.01, 0.03, 0.09, 0.4 * sat((ANNEAU + 1.4 - ds) / 1.6));
      over(0.03, 0.05, 0.12, cov(d - (ANNEAU + 0.9)));
      // anneau bombé, éclairé d'en haut à gauche, reflet fin sur le haut du bombé
      const sA = cov(d - ANNEAU);
      if (sA > 0) {
        let nx = dist(x + 0.5, y) - dist(x - 0.5, y), ny = dist(x, y + 0.5) - dist(x, y - 0.5);
        const nl = Math.max(Math.hypot(nx, ny), 1e-4); nx /= nl; ny /= nl;
        const t = sat(d / ANNEAU);
        const k = 0.92 + 0.32 * ((nx * (t * 2 - 1)) * (-0.45 / L1) + (ny * (t * 2 - 1)) * (0.9 / L1));
        const h = 0.12 * Math.exp(-Math.pow((t - 0.62) / 0.12, 2)) * sat(nx * (-0.3 / L2) + ny * (1 / L2));
        over(peinture[0] * k + h, peinture[1] * k + h, peinture[2] * k + h, sA);
      }
      // vitre presque noire, plus claire en haut, ombrée au bord, reflet en croissant en haut à gauche
      const sV = cov(d);
      const i = (py * W + px) * 4;
      if (sV > 0) {
        const hy = sat((y - vue[1]) / vh);
        const ombre = 0.45 + 0.55 * sat(-d / 2.5);
        const croissant = Math.exp(-Math.pow((-d - 2.2) / 1.0, 2)) * sat((hy - 0.45) / 0.35) * sat(0.5 - x / 40);
        over((0.004 + 0.018 * hy) * ombre + 0.088 * croissant, (0.006 + 0.024 * hy) * ombre + 0.104 * croissant,
             (0.014 + 0.046 * hy) * ombre + 0.128 * croissant, sV);
        // place des LED (case de la grille du visage, gardée dans la vitre)
        const gx = x + 12.5, gy = y + 8, dedans = sat(-d / 0.8);
        if (objetYeux && dedans > 0 && gx >= 0 && gy >= 0 && gx < 25 && gy < 16) {
          const ci = Math.floor(gx), cj = Math.floor(gy);
          const fx = gx - ci - 0.5, fy = gy - cj - 0.5;
          const qx = Math.abs(fx) - 0.41 + 0.14, qy = Math.abs(fy) - 0.41 + 0.14;
          const boite = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.14;
          led.i.push(i); led.r.push(r); led.g.push(g); led.b.push(b); led.a.push(a);
          led.cell.push((15 - cj) * 25 + ci);   // ligne du visage : 0 = haut (texture du jeu : 0 = bas)
          led.couv.push(cov(boite) * dedans);
          led.halo.push(ECLAT * 0.3 * Math.exp(-(fx * fx + fy * fy) * 3) * dedans * sV);
          if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
        }
      }
      if (a > 0.002) {
        out[i] = octet(r / a); out[i + 1] = octet(g / a); out[i + 2] = octet(b / a); out[i + 3] = Math.round(sat(a) * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  canvas.classList.add("pret");
  if (!objetYeux || !led.i.length) return;

  // couleurs des 400 LED d'une image (linéaires, la texture du visage du jeu l'est)
  const couleurs = new Float32Array(400 * 3);
  const pilule = objetYeux.classique ? hexa(objetYeux.classique) : null;
  const n = objetYeux.images || 1;
  const m = {
    canvas, prochaine: 0, clin: -10,
    decalage: Math.random() * 30,                               // PortholeBadge.timeOffset
    clinSuivant: performance.now() / 1000 + 0.5 + Math.random() * 3.5,
    dessinerYeux(t) {
      this.prochaine = t + 1 / IMAGES_S;
      let ouverture = 1;
      if (!calme.matches) {
        // clignements comme au hangar (SubmarineFace) : 1 fois sur 5, double
        if (t >= this.clinSuivant) { this.clin = t; this.clinSuivant = t + (Math.random() < 0.2 ? 0.34 : 2.5 + Math.random() * 3.5); }
        const u = (t - this.clin) / 0.22;
        ouverture = u < 0 || u > 1 ? 1 : Math.abs(u * 2 - 1);
      }
      couleurs.fill(0);
      if (pilule) {
        const g = PILULES[Math.max(1, Math.round(10 * ouverture))];
        for (let c = 0; c < 400; c++)
          if (g[c]) { couleurs[c * 3] = pilule[0]; couleurs[c * 3 + 1] = pilule[1]; couleurs[c * 3 + 2] = pilule[2]; }
      } else {
        // image de la boucle à ce moment, dans la suite de son ouverture (la plus proche des 3 exportées)
        let s = 0;
        for (let k = 1; k < 3; k++) if (Math.abs(OUVERTURES[k] - ouverture) < Math.abs(OUVERTURES[s] - ouverture)) s = k;
        const temps = calme.matches ? this.decalage : t + this.decalage;
        const k = s * n + Math.floor(temps * IMAGES_S) % n;
        const ox = (k % COLONNES) * 25, oy = Math.floor(k / COLONNES) * 16;
        for (let ry = 0; ry < 16; ry++)
          for (let rx = 0; rx < 25; rx++) {
            const p = ((oy + ry) * yeux.w + ox + rx) * 4, c = (ry * 25 + rx) * 3;
            couleurs[c] = yeux.px[p] / 255; couleurs[c + 1] = yeux.px[p + 1] / 255; couleurs[c + 2] = yeux.px[p + 2] / 255;
          }
      }
      for (let q = 0; q < led.i.length; q++) {
        const c = led.cell[q] * 3;
        const lr = couleurs[c], lg = couleurs[c + 1], lb = couleurs[c + 2];
        const i = led.i[q];
        let r = led.r[q], g = led.g[q], b = led.b[q], a = led.a[q];
        const allume = sat(Math.max(lr, lg, lb) * 3);
        if (allume > 0) {
          const ca = led.couv[q] * allume;
          r = (lr * ECLAT + lr * lr * 0.35) * ca + r * (1 - ca);
          g = (lg * ECLAT + lg * lg * 0.35) * ca + g * (1 - ca);
          b = (lb * ECLAT + lb * lb * 0.35) * ca + b * (1 - ca);
          a = ca + a * (1 - ca);
          const h = led.halo[q] * allume;
          r += lr * h; g += lg * h; b += lb * h;
        }
        out[i] = octet(r / a); out[i + 1] = octet(g / a); out[i + 2] = octet(b / a); out[i + 3] = Math.round(sat(a) * 255);
      }
      ctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    },
  };
  m.dessinerYeux(performance.now() / 1000);
  actifs.add(m);   // (mouvement réduit : pas de boucle, elle repart si le réglage change)
  if (!boucle && !calme.matches) boucle = requestAnimationFrame(animer);
}
