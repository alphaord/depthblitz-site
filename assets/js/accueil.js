// Accueil : décor 3D, fond de repli, en-tête et barre « Télécharger » du mobile.
// Fond : la scène 3D du menu du jeu (assets/js/menu-scene.js), en vue en coupe (15/12) : la caméra du menu du jeu (le
// sous-marin en 3D, la mer un peu vue de dessus) ; il flotte en haut au milieu, sur l'eau, et on voit l'eau dessous en coupe.
// Un clic dessus = yeux froncés, ses yeux suivent la souris.
// Cadrage : la zone que le sous-marin entier remplit (fractions de l'écran, en haut de page) ; la scène en tire
// le zoom, si bien qu'il garde la même place quel que soit le format.
// Ordinateur : en haut au milieu de la page (15/12, Paulo : au milieu, même avec le classement à droite).
// Mobile et tablette : entre la barre et le logo.
const ordi = matchMedia('(min-width: 761px) and (min-aspect-ratio: 5/4)');
const tete = document.querySelector('.barre');
const logo = document.querySelector('.hero-titre');  // la rangée icône + logo, pas l'image (son animation d'entrée la décale)
const cadrage = (vw, vh) => {
  const haut = tete.getBoundingClientRect().bottom;
  const r = logo.getBoundingClientRect();
  const bas = r.top + scrollY;
  if (!ordi.matches) return { box: [0.05, (haut + 6) / vh, 0.95, Math.max(haut + 120, bas - 8) / vh], fill: [0.82, 0.94] };
  return { box: [0.3, 0.025, 0.7, Math.max(vh * 0.2, bas - 14) / vh], fill: [0.9, 0.97] };
};
import('./menu-scene.js?v=5')
  .then(m => m.mountMenuScene(document.getElementById('scene-menu'), { framing: cadrage, coupe: true }))
  .catch(() => null);

// Repli (pas de WebGL 2) : le dégradé ciel/mer s'éteint et le fond s'assombrit en descendant.
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
const fondHaut = [0, 140, 230], fondBas = [4, 18, 46];
let prochain = 0;
function profondeur() {
  prochain = 0;
  const p = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
  document.body.style.setProperty('--fond', hex(mix(fondHaut, fondBas, p)));
  document.body.style.setProperty('--lumiere', Math.max(0, 1 - scrollY / innerHeight).toFixed(3));
}
addEventListener('scroll', () => { if (!prochain) prochain = requestAnimationFrame(profondeur); }, { passive: true });
profondeur();

// En-tête : fond plein dès qu'on a quitté le haut de page
const barre = document.querySelector('.barre');
const majBarre = () => barre.classList.toggle('pleine', scrollY > 12);
addEventListener('scroll', majBarre, { passive: true });
majBarre();

// Mobile : la barre « Télécharger » apparaît quand les badges du hero ne sont plus visibles
// (elle se cache aussi quand le pied de page est à l'écran)
const dl = document.getElementById('dl-mobile');
const zones = ['stores-haut', 'pied'].map(id => document.getElementById(id));
const majDl = () => {
  dl.hidden = zones.some(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
};
addEventListener('scroll', majDl, { passive: true });
addEventListener('resize', majDl);
majDl();
