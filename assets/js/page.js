// Pages de texte (confidentialite, contact, mentions legales, conditions, credits, presse, 404) : le meme fond que le site
// (PatternWaves sur l'eau, qui s'assombrit en descendant) et l'en-tete qui prend un fond plein des qu'on descend.
import { mountPatternWaves } from './patternwaves.js?v=4';

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = document.getElementById('vagues');
let waves = null;
try {
  if (el && !calme) waves = mountPatternWaves(el, {
    preset: 'ocean', color: '#c9f6ff', backgroundColor: 'transparent', fade: 'none', depth: 0.75, contrast: 1.45, shine: 1.25,
    spacing: 10, opacity: 0.6, interactive: false
  });
} catch (e) { waves = null; }   // pas de WebGL : le fond bleu suffit

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
const fondHaut = [18, 100, 180], fondBas = [4, 18, 46], vagueHaut = [201, 246, 255], vagueBas = [70, 200, 210];
const barre = document.querySelector('.barre');
let prochain = 0;
function maj() {
  prochain = 0;
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const p = Math.min(1, Math.max(0, scrollY / max));
  document.body.style.setProperty('--fond', hex(mix(fondHaut, fondBas, p)));
  document.body.style.setProperty('--lumiere', (1 - p).toFixed(3));
  if (waves) waves.set({ color: hex(mix(vagueHaut, vagueBas, p)), opacity: 0.6 - 0.25 * p });
  if (barre) barre.classList.toggle('pleine', scrollY > 12);
}
addEventListener('scroll', () => { if (!prochain) prochain = requestAnimationFrame(maj); }, { passive: true });
maj();
