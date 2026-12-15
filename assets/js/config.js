// ============================================================================================================
//  DEPTH BLITZ - REGLAGES DU SITE : c'est le SEUL fichier a remplir. Laisser "" tant que ce n'est pas connu :
//  le site affiche alors un texte "a venir" a la place (et le bouton Google Play reste en "Bientot").
// ============================================================================================================
window.DB_CONFIG = {
  // Adresse e-mail de contact / support (affichee sur Contact, Confidentialite, Mentions legales).
  email: "contact@depthblitz.fr",

  // Liens des stores, une fois le jeu publie : chaque bouton de l'accueil passe de "Bientot" a actif tout seul.
  playStoreUrl: "",          // Google Play (ex. "https://play.google.com/store/apps/details?id=...")
  appStoreUrl: "",           // App Store (ex. "https://apps.apple.com/app/id...")
  playPcUrl: "",             // Google Play Jeux sur PC (ex. "https://play.google.com/store/apps/details?id=...&hl=fr" ou la page Play Games)
  // Avant la sortie seulement : lien de la page Google Play quand la pre-inscription est ouverte dans la Play Console.
  // Il faut aussi deposer les 2 badges officiels « Preinscription » dans assets/img/badges/ (voir index.html).
  preinscriptionUrl: "",

  // Classement mondial de l'accueil : false = « Le classement s'ouvre a la sortie du jeu ». Mettre true a la sortie.
  // Les scores viennent de classement.json, recopie toutes les heures depuis le jeu (.github/scripts/classement.py).
  // Pour le voir avant : ajouter ?classement=ouvert a l'adresse de la page.
  classementOuvert: false,

  // Visuels de l'accueil : tant que c'est false / vide, le site affiche des cases vides a la place.
  // Captures : deposer assets/img/captures/capture-1.jpg ... capture-6.jpg (portrait 1080x1920, les memes que sur le store), puis mettre true.
  capturesPretes: false,
  // Mondes : deposer assets/img/mondes/monde-1.jpg (Aphotia), monde-2.jpg (Bathysis), monde-3.jpg (Catabyssia), en paysage (1600x1000 par ex.), puis mettre true.
  mondesPrets: false,
  // Bande-annonce : lien YouTube (https://youtu.be/... ou https://www.youtube.com/watch?v=...). La video ne se charge qu'au clic.
  bandeAnnonce: "",

  // Mentions legales (obligatoires en France pour un site edite par un entrepreneur) :
  editorName: "Paul Pouyadoux",            // nom et prenom de l'entrepreneur (ou nom commercial)
  editorStatus: "Entrepreneur individuel (micro-entreprise)",
  editorAddress: "8 bis rue Abel, 75012 Paris, France",         // adresse declaree (une domiciliation convient)
  siret: "132 584 590 00013 (RCS Paris 132 584 590)",                 // laisser vide tant que le numero n'est pas attribue -> "en cours d'immatriculation"
  publicationDirector: "Paul Pouyadoux",   // en general la meme personne que editorName

  // Hebergeur du site (change si tu n'utilises pas GitHub Pages).
  hostName: "GitHub, Inc. (GitHub Pages)",
  hostAddress: "88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA",
  hostSite: "https://pages.github.com",

  // Date de mise a jour des pages legales.
  lastUpdate: "13/12/2026",
};
