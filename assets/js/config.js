// ============================================================================================================
//  DEPTH BLITZ - REGLAGES DU SITE : c'est le SEUL fichier a remplir. Laisser "" tant que ce n'est pas connu :
//  le site affiche alors un texte "a venir" a la place (et le bouton Google Play reste en "Bientot").
// ============================================================================================================
window.DB_CONFIG = {
  // Adresse e-mail de contact / support (affichee sur Contact, Confidentialite, Mentions legales).
  email: "",

  // Liens des stores, une fois le jeu publie : chaque bouton de l'accueil passe de "Bientot" a actif tout seul.
  playStoreUrl: "",          // Google Play (ex. "https://play.google.com/store/apps/details?id=...")
  appStoreUrl: "",           // App Store (ex. "https://apps.apple.com/app/id...")
  playPcUrl: "",             // Google Play Jeux sur PC (ex. "https://play.google.com/store/apps/details?id=...&hl=fr" ou la page Play Games)

  // Mentions legales (obligatoires en France pour un site edite par un entrepreneur) :
  editorName: "",            // nom et prenom de l'entrepreneur (ou nom commercial)
  editorStatus: "Entrepreneur individuel (micro-entreprise)",
  editorAddress: "",         // adresse declaree (une domiciliation convient)
  siret: "",                 // laisser vide tant que le numero n'est pas attribue -> "en cours d'immatriculation"
  publicationDirector: "",   // en general la meme personne que editorName

  // Hebergeur du site (change si tu n'utilises pas GitHub Pages).
  hostName: "GitHub, Inc. (GitHub Pages)",
  hostAddress: "88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA",
  hostSite: "https://pages.github.com",

  // Date de mise a jour des pages legales.
  lastUpdate: "24/11/2026",
};
