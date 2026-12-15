#!/usr/bin/env python3
"""Copie le haut du classement de Depth Blitz dans classement.json, que lit la page d'accueil.

Lancé toutes les heures par GitHub Actions (.github/workflows/classement.yml), ou à la main :
    python .github/scripts/classement.py classement.json

Comment il lit :
  - il ouvre une session anonyme Firebase, comme le jeu au premier lancement, avec la clé publique
    de l'appli (la même que dans le jeu, ce n'est pas un secret : Firebase la protège par ses règles) ;
  - il lit les 10 meilleurs records de tous les temps (le classement Global du jeu, pas l'hebdomadaire),
    dans le même ordre que le jeu (record décroissant, puis le premier arrivé), et cache les joueurs
    bannis comme le jeu ;
  - il supprime la session anonyme à la fin, pour ne pas laisser de compte vide derrière lui.
Sortent seulement le pseudo, le record et le médaillon du joueur, comme dans le Social du jeu : son sous-marin, la
couleur de son anneau, son motif et ses yeux, lus comme le jeu (LeaderboardEntry) avec looks.json, le catalogue du
jeu exporté par _Blender/site_menu_cap/exporter_medaillons.py. Rien d'autre du profil. Environ 12 lectures Firestore par passage.
Si la liste n'a pas bougé, le fichier n'est pas réécrit (donc pas de nouvelle version du site).
En cas d'erreur, l'ancien fichier reste tel quel et le script sort en erreur.

Python 3.8+ sans module à installer.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

PROJET = "depth-blitz-53153"
CLE_PUBLIQUE = "AIzaSyCB0RpOqnvTOA_YrDAxuIJjqJ5V9-RzyfY"  # clé de l'appli (google-services.json), publique
TOP = 10
BASE = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % PROJET
AUTH = "https://identitytoolkit.googleapis.com/v1/accounts:"
SOUS_MARINS = ("classic", "ecto", "burbo", "omega", "ultra", "future", "spedo")

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "looks.json"), encoding="utf-8") as _f:
    LOOKS = json.load(_f)


M32 = 0xFFFFFFFF
YEUX, MOTIF, COULEUR = 1, 4, 5   # CustomizationSlot du jeu
CHAMP = {COULEUR: "couleur", MOTIF: "motif", YEUX: "yeux"}
LISTE = {COULEUR: "couleurs", MOTIF: "motifs", YEUX: "yeux"}


def empreinte(cle, graine):
    """LeaderboardEntry.Hash : FNV sur les caractères (UTF-16, comme une string C#) de l'identifiant du joueur."""
    h = graine
    octets = cle.encode("utf-16-le")
    for i in range(0, len(octets), 2):
        h = ((h ^ (octets[i] | octets[i + 1] << 8)) * 16777619) & M32
    return h


def melange(h):
    """LeaderboardEntry.Mix."""
    h ^= h >> 16
    h = (h * 0x7feb352d) & M32
    h ^= h >> 15
    h = (h * 0x846ca68b) & M32
    return h ^ (h >> 16)


def objet(look, sm, emplacement, uid):
    """LeaderboardEntry.LookItem pour Couleurs, Motifs ou Yeux : l'objet donné par le profil s'il existe dans le
    catalogue à cet emplacement, sinon l'objet d'origine du sous-marin (Motifs : aucun) ; sans look du tout, un look
    fixe tiré de l'identifiant du joueur (3 fois sur 10 la couleur d'origine, 3 fois sur 10 sans motif)."""
    defaut = LOOKS["sousMarins"][sm].get({COULEUR: "couleurDefaut", YEUX: "yeuxDefaut"}.get(emplacement, ""))
    if look is not None:
        ident = look.get(CHAMP[emplacement])
        if isinstance(ident, str) and ident:
            return ident if ident in LOOKS[LISTE[emplacement]] else defaut
        return defaut
    sel = (2166136261 ^ ((emplacement + 1) * 0x9E3779B9)) & M32
    if emplacement != YEUX and melange(empreinte(uid, sel ^ 0x5bd1e995)) % 10 < 3:
        return None
    objets = LOOKS["sousMarins"][sm][LISTE[emplacement]]
    return objets[melange(empreinte(uid, sel)) % len(objets)] if objets else None


def medaillon(champs, uid):
    """Le médaillon du joueur comme dans le jeu (PortholeBadge, via LeaderboardEntry) : son sous-marin (à défaut un
    sous-marin fixe tiré de son identifiant), la couleur de son anneau (sans couleur : celle d'origine), son motif et
    ses yeux. Un sous-marin inconnu : pas de médaillon, comme dans le jeu."""
    sm = valeur(champs.get("sm"))
    if not isinstance(sm, str) or not sm:
        sm = SOUS_MARINS[empreinte(uid, 2166136261) % len(SOUS_MARINS)]
    if sm not in SOUS_MARINS:
        return {}
    look = valeur(champs.get("look"))
    look = look if isinstance(look, dict) else None
    couleur = objet(look, sm, COULEUR, uid) or LOOKS["sousMarins"][sm]["couleurDefaut"]
    resultat = {"sm": sm, "couleur": LOOKS["couleurs"][couleur], "yeux": objet(look, sm, YEUX, uid)}
    motif = objet(look, sm, MOTIF, uid)
    if motif:
        resultat["motif"] = motif
    return resultat


def appel(url, corps=None, jeton=None, methode=None):
    donnees = None if corps is None else json.dumps(corps).encode("utf-8")
    req = urllib.request.Request(url, data=donnees, method=methode or ("POST" if donnees is not None else "GET"))
    req.add_header("Content-Type", "application/json")
    if jeton:
        req.add_header("Authorization", "Bearer " + jeton)
    try:
        with urllib.request.urlopen(req, timeout=30) as rep:
            return json.loads(rep.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:400]
        raise RuntimeError("%s %s : %s" % (e.code, url.split("?")[0], detail))


def valeur(v):
    """Valeur Firestore (REST) vers Python."""
    if v is None:
        return None
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return float(v["doubleValue"])
    if "stringValue" in v:
        return v["stringValue"]
    if "arrayValue" in v:
        return [valeur(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: valeur(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return None


def lire_top(jeton, parent, bannis):
    requete = {
        "structuredQuery": {
            "from": [{"collectionId": "joueurs"}],
            "where": {"fieldFilter": {"field": {"fieldPath": "record"}, "op": "GREATER_THAN",
                                      "value": {"integerValue": "0"}}},
            "orderBy": [
                {"field": {"fieldPath": "record"}, "direction": "DESCENDING"},
                {"field": {"fieldPath": "recordLe"}, "direction": "ASCENDING"},
            ],
            # quelques lignes de plus pour remplacer les bannis masqués, comme le jeu
            "limit": TOP + min(len(bannis), 50),
            "select": {"fields": [{"fieldPath": "pseudo"}, {"fieldPath": "record"}, {"fieldPath": "sm"}, {"fieldPath": "look"}]},
        }
    }
    lignes = appel(parent + ":runQuery", requete, jeton)
    top = []
    for ligne in lignes:
        doc = ligne.get("document")
        if not doc:
            continue
        uid = doc["name"].rsplit("/", 1)[-1]
        if uid in bannis:
            continue
        champs = doc.get("fields", {})
        record = valeur(champs.get("record"))
        if not record or record <= 0:
            continue
        pseudo = str(valeur(champs.get("pseudo")) or "?")
        ligne_top = {"rang": len(top) + 1, "pseudo": pseudo[:24], "record": int(record)}
        ligne_top.update(medaillon(champs, uid))
        top.append(ligne_top)
        if len(top) >= TOP:
            break
    return top


def main():
    sortie = sys.argv[1] if len(sys.argv) > 1 else "classement.json"
    maintenant = datetime.now(timezone.utc)

    session = appel(AUTH + "signUp?key=" + CLE_PUBLIQUE, {"returnSecureToken": True})
    jeton = session["idToken"]
    try:
        bannis = set()
        try:
            doc = appel(BASE + "/config/bannis", jeton=jeton)
            bannis = set(x for x in (valeur(doc.get("fields", {}).get("ids")) or []) if isinstance(x, str))
        except RuntimeError as e:
            if not str(e).startswith("404"):
                raise
        actif = True
        try:
            doc = appel(BASE + "/config/jeu", jeton=jeton)
            v = doc.get("fields", {}).get("classementActif")
            if v is not None and "booleanValue" in v:
                actif = bool(v["booleanValue"])
        except RuntimeError as e:
            if not str(e).startswith("404"):
                raise
        monde = lire_top(jeton, BASE, bannis)
    finally:
        try:
            appel(AUTH + "delete?key=" + CLE_PUBLIQUE, {"idToken": jeton})
        except RuntimeError as e:
            print("session anonyme non supprimée :", e, file=sys.stderr)

    nouveau = {
        "majLe": maintenant.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "actif": actif,
        "monde": monde,
    }
    if os.path.exists(sortie):
        try:
            with open(sortie, encoding="utf-8") as f:
                ancien = json.load(f)
            if all(ancien.get(k) == nouveau[k] for k in ("actif", "monde")):
                print("classement inchangé (%d joueurs)" % len(monde))
                return
        except (OSError, ValueError):
            pass
    temp = sortie + ".tmp"
    with open(temp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(nouveau, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(temp, sortie)
    print("classement écrit : %d joueurs" % len(monde))


if __name__ == "__main__":
    main()
