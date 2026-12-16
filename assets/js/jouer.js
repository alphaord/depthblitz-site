// Lien unique depthblitz.fr/jouer : envoi vers le store du téléphone, puis code ami de l'invitation.
(function () {
  var c = window.DB_CONFIG || {}, ua = navigator.userAgent || "";
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var cible = ios ? c.appStoreUrl : /Android/i.test(ua) ? c.playStoreUrl : "";
  if (cible) location.replace(cible);
})();

document.addEventListener("DOMContentLoaded", function () {
  var code = (new URLSearchParams(location.search).get("c") || "").replace(/\D/g, "").slice(0, 12);
  if (!code) return;
  document.getElementById("code-ami-val").textContent = code;
  document.getElementById("code-ami").hidden = false;
  var b = document.getElementById("code-ami-copier");
  b.addEventListener("click", function () {
    var ok = function () { b.classList.add("copie"); setTimeout(function () { b.classList.remove("copie"); }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, function () {});
  });
});
