// Depth Blitz - site : classement mondial de l'accueil (15/12/2026).
// Lit classement.json (recopié toutes les heures depuis le jeu par .github/scripts/classement.py) et remplit
// le podium 1-2-3 et les places 4 à 10. Tant que classementOuvert est false dans config.js, le panneau reste
// en mode « s'ouvre à la sortie du jeu » ; ?classement=ouvert dans l'adresse l'ouvre quand même (pour vérifier).
// Les pseudos viennent des joueurs : toujours insérés en texte (textContent), jamais en HTML.
(function () {
  var cfg = window.DB_CONFIG || {};
  var forcer = /[?&]classement=ouvert(&|$)/.test(location.search);
  if (!cfg.classementOuvert && !forcer) return;

  function metres(n) {
    var en = document.documentElement.getAttribute("data-lang") === "en";
    return Number(n).toLocaleString(en ? "en-US" : "fr-FR") + " m";
  }

  // Médaillon du joueur (comme dans le Social du jeu : le hublot de son sous-marin, sa couleur, ses yeux) :
  // une case réservée tout de suite, dessinée par assets/js/medaillon.js une fois chargé.
  var aDessiner = [];
  function caseMedaillon(j, classe) {
    var c = document.createElement("canvas");
    c.className = "medaillon";
    c.setAttribute("aria-hidden", "true");
    c.width = 1; c.height = 1;
    aDessiner.push([c, j]);
    if (!classe) return c;
    var s = document.createElement("span");
    s.className = classe;
    s.appendChild(c);
    return s;
  }

  function remplir(panneau, joueurs) {
    joueurs.slice(0, 3).forEach(function (j, i) {
      var place = panneau.querySelector('.podium-place[data-rang="' + (i + 1) + '"]');
      if (!place) return;
      place.insertBefore(caseMedaillon(j), place.querySelector(".podium-nom"));
      place.querySelector(".podium-nom").textContent = j.pseudo;
      place.querySelector(".podium-record").textContent = metres(j.record);
      place.classList.add("occupee");
    });
    var liste = panneau.querySelector(".classement-liste");
    joueurs.slice(3, 10).forEach(function (j, i) {
      var li = document.createElement("li");
      var rang = document.createElement("span");
      rang.className = "cl-rang";
      rang.textContent = String(i + 4);
      var nom = document.createElement("span");
      nom.className = "cl-nom";
      nom.textContent = j.pseudo;
      var rec = document.createElement("span");
      rec.className = "cl-record";
      rec.textContent = metres(j.record);
      li.appendChild(rang);
      li.appendChild(caseMedaillon(j, "cl-med"));
      li.appendChild(nom);
      li.appendChild(rec);
      liste.appendChild(li);
    });
    panneau.classList.remove("ferme");
    panneau.classList.add("ouvert");
    // le panneau a grandi : sur ordinateur, le bloc icône + logo peut descendre un peu (centrés ensemble) ;
    // la scène 3D recalcule la place du sous-marin au-dessus du logo
    window.dispatchEvent(new Event("resize"));
    import(new URL("assets/js/medaillon.js?v=2", document.baseURI).href)
      .then(function (m) { aDessiner.forEach(function (x) { m.dessiner(x[0], x[1]).catch(function () {}); }); })
      .catch(function () { /* sans médaillons : pseudos et records seuls */ });
  }

  function charger() {
    var panneau = document.getElementById("classement");
    if (!panneau || !window.fetch) return;
    // l'adresse change toutes les 10 minutes : le navigateur ne garde pas un vieux classement en cache
    fetch("classement.json?t=" + Math.floor(Date.now() / 600000))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var joueurs = d && d.actif !== false && Array.isArray(d.monde) ? d.monde.filter(function (j) {
          return j && typeof j.pseudo === "string" && typeof j.record === "number" && j.record > 0;
        }) : [];
        if (joueurs.length) remplir(panneau, joueurs);
      })
      .catch(function () { /* pas de classement : le panneau reste en mode « s'ouvre à la sortie » */ });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", charger);
  else charger();
})();
