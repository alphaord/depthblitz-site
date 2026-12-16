// Depth Blitz - site : langue FR/EN, reglages (config.js), jauge de profondeur, plancton lumineux.
// Adresse tapée en http:// : on repasse en https:// (le réglage « Enforce HTTPS » de GitHub Pages fait la même chose, en mieux).
if (location.protocol === "http:" && /(^|\.)depthblitz\.fr$/.test(location.hostname)) location.replace("https:" + location.href.slice(5));
(function () {
  var cfg = window.DB_CONFIG || {};
  var root = document.documentElement;

  // ---------- langue ----------
  // Ordre : ?lang=en dans l'adresse (le jeu l'ajoute), puis le choix memorise, puis la langue du navigateur.
  // Accueil et presse ont une adresse par langue (/ et /en/, voir .github/scripts/version_anglaise.py) : html[data-page] = langue
  // de la page, html[data-autre] = la meme page dans l'autre langue. Google recommande une adresse par langue : son robot se
  // presente en anglais, il lisait donc tout le site en anglais. Un robot n'est jamais envoye ailleurs : il lit la page demandee.
  function lire(s) { try { return window[s].getItem("db_lang"); } catch (e) { return null; } }
  function noter(s, v) { try { window[s].setItem("db_lang", v); } catch (e) { } }
  function ok(l) { return l === "fr" || l === "en"; }
  var robot = /[^u]bot|crawl|spider|slurp|inspectiontool|lighthouse|facebookexternalhit|preview/i.test(navigator.userAgent || "");
  var params = new URLSearchParams(location.search);
  var demande = params.get("lang"), page = root.getAttribute("data-page"), autre = root.getAttribute("data-autre");
  if (ok(demande)) noter("sessionStorage", demande);
  var memo = ok(demande) ? demande : lire("sessionStorage");
  if (!ok(memo)) memo = lire("localStorage");
  var navig = robot || (navigator.language || "fr").toLowerCase().indexOf("fr") === 0 ? "fr" : "en";
  var lang = page || (ok(memo) ? memo : navig);
  if (page === "en" && demande !== "fr") noter("sessionStorage", "en");   // les pages legales suivent la meme langue
  // Page francaise demandee par un visiteur qui lit l'anglais : direction /en/. La page anglaise, elle, ne renvoie vers le
  // francais que si l'adresse le demande (?lang=fr).
  var voulue = page === "en" ? (ok(demande) ? demande : "en") : (ok(memo) ? memo : navig);
  if (page && autre && voulue !== page) {
    params.delete("lang");
    var reste = params.toString();
    root.style.visibility = "hidden";
    location.replace(autre + (reste ? "?" + reste : "") + location.hash);
    return;
  }

  function applyLang(l) {
    root.setAttribute("data-lang", l);
    root.setAttribute("lang", l);
    var t = document.querySelector("meta[name='db-title-" + l + "']");
    if (t) document.title = t.content;
    var b = document.querySelector(".lang");
    if (b) b.textContent = l === "fr" ? "EN" : "FR";
    if (b) b.setAttribute("aria-label", l === "fr" ? "Switch to English" : "Passer en français");
  }
  applyLang(lang);

  // ---------- appareil du visiteur : sur iPhone/iPad on met en avant l'App Store, sur Android Google Play ----------
  // (l'iPad recent se declare "Mac" : on le reconnait a l'ecran tactile)
  var ua = navigator.userAgent || "";
  var os = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios"
    : /Android/i.test(ua) ? "android" : "autre";
  root.setAttribute("data-os", os);
  // Mode sortie : des qu'un lien de store est rempli dans config.js, les badges sans lien disparaissent
  // (Apple n'autorise son badge que pour une appli disponible) et « Sortie prochaine » s'efface.
  if (cfg.appStoreUrl || cfg.playStoreUrl || cfg.playPcUrl) root.classList.add("db-sortie");
  // Pre-inscription Google Play : seulement avant la sortie, si le lien est rempli (le badge officiel remplace alors Google Play)
  else if (cfg.preinscriptionUrl) root.classList.add("db-preinscription");

  document.addEventListener("DOMContentLoaded", function () {
    // Une seule langue dans la page la ou le bouton mene a une autre adresse, et pour les robots (sinon Google melange
    // les deux langues dans ses extraits).
    if (page || robot) document.querySelectorAll('body [lang="' + (lang === "fr" ? "en" : "fr") + '"]').forEach(function (e) { e.remove(); });
    applyLang(lang);
    var b = document.querySelector(".lang");
    if (b) b.addEventListener("click", function () {
      var l = lang === "fr" ? "en" : "fr";
      noter("localStorage", l); noter("sessionStorage", l);
      if (page) return;   // accueil, presse : le bouton est un vrai lien vers l'autre adresse
      lang = l;
      applyLang(lang);
    });

    // ---------- reglages : textes et liens ----------
    document.querySelectorAll("[data-cfg]").forEach(function (el) {
      var v = cfg[el.getAttribute("data-cfg")];
      if (v) { el.textContent = v; el.classList.remove("todo"); }
    });
    document.querySelectorAll("[data-cfg-mail]").forEach(function (el) {
      if (cfg.email) { el.setAttribute("href", "mailto:" + cfg.email); el.hidden = false; }
      else if (el.hasAttribute("data-hide-empty")) el.hidden = true;
    });
    document.querySelectorAll("[data-cfg-href]").forEach(function (el) {
      var v = cfg[el.getAttribute("data-cfg-href")];
      if (v) el.setAttribute("href", v);
    });
    document.querySelectorAll("[data-siret]").forEach(function (el) {
      if (cfg.siret) el.textContent = cfg.siret;
    });

    // Badge de pre-inscription : l'image n'est chargee que si le mode est actif (pas de requete inutile sinon)
    if (root.classList.contains("db-preinscription")) {
      document.querySelectorAll(".badge.prereg img[data-src]").forEach(function (im) { im.src = im.getAttribute("data-src"); });
    }

    // Boutons des stores (data-store = cle du lien dans config.js) : actifs seulement quand le lien existe
    document.querySelectorAll("[data-store]").forEach(function (el) {
      var url = cfg[el.getAttribute("data-store")];
      if (url) {
        el.setAttribute("href", url);
        el.removeAttribute("aria-disabled");
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener");
        el.querySelectorAll("[data-soon]").forEach(function (s) { s.hidden = true; });
      } else {
        el.setAttribute("tabindex", "-1");
        el.addEventListener("click", function (e) { e.preventDefault(); });
      }
    });

    // (ancienne page) Bouton Google Play : actif seulement quand le lien existe
    document.querySelectorAll("[data-play]").forEach(function (el) {
      if (cfg.playStoreUrl) {
        el.setAttribute("href", cfg.playStoreUrl);
        el.removeAttribute("aria-disabled");
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener");
        el.querySelectorAll("[data-soon]").forEach(function (s) { s.hidden = true; });
        el.querySelectorAll("[data-live]").forEach(function (s) { s.hidden = false; });
      } else {
        el.addEventListener("click", function (e) { e.preventDefault(); });
      }
    });

    // ---------- visuels de l'accueil : cases vides tant que config.js ne dit pas qu'ils sont prets ----------
    var prets = { captures: !!cfg.capturesPretes };
    document.querySelectorAll(".case[data-visuel]").forEach(function (c) {
      if (!prets[c.getAttribute("data-groupe")]) return;
      var im = new Image();
      im.alt = ""; im.decoding = "async"; im.loading = "lazy";
      im.onload = function () { c.classList.add("pleine"); };
      im.onerror = function () { im.remove(); };
      im.src = "assets/img/" + c.getAttribute("data-visuel");
      c.appendChild(im);
    });

    // ---------- bande-annonce YouTube : rien n'est charge chez YouTube avant le clic ----------
    var ba = document.getElementById("bande-annonce");
    var id = (cfg.bandeAnnonce || "").match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/);
    if (ba && id) {
      var lire = ba.querySelector(".lecture");
      ba.classList.add("prete");
      if (lire) {
        lire.hidden = false;
        lire.addEventListener("click", function () {
          var f = document.createElement("iframe");
          f.src = "https://www.youtube-nocookie.com/embed/" + id[1] + "?autoplay=1&rel=0";
          f.title = "Depth Blitz";
          f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
          f.allowFullscreen = true;
          ba.classList.add("lancee");
          lire.remove();
          ba.appendChild(f);
        });
      }
    }

    var y = document.querySelectorAll("[data-year]");
    y.forEach(function (el) { el.textContent = new Date().getFullYear(); });

    // ---------- jauge de profondeur : de 0 m (haut de page) a 3 000 m (bas) ----------
    var jauge = document.querySelector(".jauge b");
    if (jauge) {
      var fmt = function (n) { return n.toLocaleString(lang === "fr" ? "fr-FR" : "en-US"); };
      var maj = function () {
        var max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
        var m = Math.round(Math.min(1, scrollY / max) * 3000 / 10) * 10;
        jauge.textContent = fmt(m);
      };
      addEventListener("scroll", maj, { passive: true });
      maj();
    }

    // ---------- bulles autour du sous-marin ----------
    document.querySelectorAll("[data-bulles]").forEach(function (box) {
      for (var i = 0; i < 9; i++) {
        var s = document.createElement("span");
        s.className = "bulle";
        var d = 6 + Math.random() * 16;
        s.style.width = s.style.height = d + "px";
        s.style.left = 18 + Math.random() * 64 + "%";
        s.style.bottom = 8 + Math.random() * 30 + "%";
        s.style.animationDelay = (Math.random() * 7).toFixed(2) + "s";
        s.style.animationDuration = (5 + Math.random() * 4).toFixed(2) + "s";
        box.appendChild(s);
      }
    });

    plancton();
  });

  // ---------- plancton bioluminescent (fond) ----------
  function plancton() {
    var c = document.getElementById("plancton");
    if (!c || !c.getContext) return;
    var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var ctx = c.getContext("2d");
    var pts = [], W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
    function size() {
      W = c.clientWidth; H = c.clientHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(90, W * H / 14000));
      pts = [];
      for (var i = 0; i < n; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 2.2, v: 0.08 + Math.random() * 0.3, p: Math.random() * 6.28, h: Math.random() < 0.18 });
    }
    function frame(t) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < pts.length; i++) {
        var q = pts[i];
        if (!reduce) { q.y -= q.v; q.x += Math.sin(t / 1800 + q.p) * 0.15; if (q.y < -6) { q.y = H + 6; q.x = Math.random() * W; } }
        var a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t / 900 + q.p * 3));
        ctx.beginPath();
        ctx.fillStyle = q.h ? "rgba(255,212,59," + a * 0.8 + ")" : "rgba(127,233,255," + a + ")";
        ctx.shadowColor = q.h ? "rgba(255,212,59,0.8)" : "rgba(70,240,216,0.9)";
        ctx.shadowBlur = 8;
        ctx.arc(q.x, q.y, q.r, 0, 6.283);
        ctx.fill();
      }
      if (!reduce) requestAnimationFrame(frame);
    }
    size();
    addEventListener("resize", size);
    requestAnimationFrame(frame);
  }
})();
