#!/usr/bin/env python3
"""Migration du classeur Excel « Fichier nids » vers le format de sauvegarde de l'appli.

Usage :
    python migrer.py <fichier.xlsx> [dossier_sortie]

Produit dans le dossier de sortie (par défaut ./sortie) :
    import.json      fichier à charger dans l'appli : Administration > Restaurer
    a_verifier.xlsx  liste des lignes à vérifier ou corriger à la main
    rapport.md       résumé chiffré

Dépendances : openpyxl, pyproj
"""
import datetime as dt
import difflib
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
from pyproj import Transformer

L93_VERS_WGS84 = Transformer.from_crs("EPSG:2154", "EPSG:4326", always_xy=True)
WGS84_VERS_L93 = Transformer.from_crs("EPSG:4326", "EPSG:2154", always_xy=True)

# Emprise large : Saône-et-Loire et départements voisins
LAT_MIN, LAT_MAX, LON_MIN, LON_MAX = 45.9, 47.8, 3.3, 5.8

ESPECES = [
    "Aigle botté", "Autour des palombes", "Bondrée apivore", "Buse variable",
    "Circaète Jean-le-Blanc", "Elanion blanc", "Epervier d'Europe", "Faucon crécerelle",
    "Faucon hobereau", "Grand corbeau", "Milan noir", "Milan royal",
]
# Mots-clés pour retrouver l'espèce dans une remarque (« Supposée => … »)
MOTS_ESPECES = [
    ("milan noir", "Milan noir"), ("milan royal", "Milan royal"), ("autour", "Autour des palombes"),
    ("botte", "Aigle botté"), ("bondree", "Bondrée apivore"), ("buse", "Buse variable"),
    ("circa", "Circaète Jean-le-Blanc"), ("epervier", "Epervier d'Europe"),
    ("crecerelle", "Faucon crécerelle"), ("hobereau", "Faucon hobereau"),
    ("corbeau", "Grand corbeau"), ("elanion", "Elanion blanc"),
]
TAILLES = {
    "petit": "petit", "petit_moyen": "petit_moyen", "moyen": "moyen", "moyen_gros": "moyen_gros",
    "moyen, gros": "moyen_gros", "gros": "gros", "tres gros": "tres_gros",
}
STATUTS_BOIS = {"domanial": "domanial", "communal": "communal", "prive": "prive", "sectionnal": "sectional",
                "sectional": "sectional"}
CODE_RE = re.compile(r"^[A-Z]{4,6}_[a-z]{3,4}_\d{2}(_A\d)?$")

CODES_JEUNES = [12, 14, 16]
CODES_COUPLE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15]

# Périodes sensibles par défaut (à valider par le groupe) : début, fin (MM-JJ), délai mini entre 2 contrôles
PERIODES_SENSIBLES = {
    "Autour des palombes": ("03-15", "05-31", 14),
    "Aigle botté": ("04-15", "06-15", 14),
    "Bondrée apivore": ("05-20", "07-15", 14),
    "Buse variable": ("03-15", "05-31", 14),
    "Circaète Jean-le-Blanc": ("04-01", "06-15", 14),
    "Elanion blanc": ("03-01", "05-31", 14),
    "Epervier d'Europe": ("04-15", "06-15", 14),
    "Faucon crécerelle": ("04-01", "06-15", 14),
    "Faucon hobereau": ("06-01", "07-31", 14),
    "Grand corbeau": ("02-15", "04-30", 14),
    "Milan noir": ("04-01", "06-15", 14),
    "Milan royal": ("03-15", "05-31", 14),
}


MOIS = {"janv": 1, "fevr": 2, "fev": 2, "mars": 3, "avri": 4, "mai": 5, "juin": 6, "juil": 7, "aout": 8,
        "sept": 9, "octo": 10, "nove": 11, "dece": 12}


def sans_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def texte(v):
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return s or None


class Rapport:
    def __init__(self):
        self.lignes = []

    def __call__(self, onglet, code, probleme, detail="", valeur=None, action=""):
        self.lignes.append((onglet, code or "", probleme, detail, "" if valeur is None else str(valeur), action))


R = Rapport()


# ---------------------------------------------------------------- personnes
class Personnes:
    def __init__(self, liste):
        # liste de (prénom court, nom complet)
        self.complets = {}
        self.prenoms = defaultdict(list)
        for court, complet in liste:
            complet = complet.replace("Lulien", "Julien")  # faute de frappe dans la liste
            prenom, _, nom = complet.partition(" ")
            joli = f"{prenom} {nom.upper()}".strip()
            self.complets[sans_accents(joli)] = joli
            self.prenoms[sans_accents(court)].append(joli)
            self.prenoms[sans_accents(prenom)].append(joli)
        self.tous = sorted(set(self.complets.values()))

    def trouver(self, jeton):
        """Retourne (nom normalisé, connu: bool)."""
        j = re.sub(r"^expertise\s+", "", jeton.strip(), flags=re.I).strip(".").strip()
        if len(j) < 3:
            return None, False
        k = sans_accents(j)
        if k in self.complets:
            return self.complets[k], True
        # "Lionel T", "Didier M", "Frédéric B"
        m = re.match(r"^(\S+)\s+(\w)\.?$", k)
        if m:
            cands = [p for p in set(self.prenoms.get(m.group(1), [])) if sans_accents(p.split(" ", 1)[1]).startswith(m.group(2))]
            if len(cands) == 1:
                return cands[0], True
        cands = sorted(set(self.prenoms.get(k, [])))
        if len(cands) == 1:
            return cands[0], True
        # "Loic Michel" sans accent, etc.
        for kk, v in self.complets.items():
            if kk.replace("-", " ") == k.replace("-", " "):
                return v, True
        return j, False

    def decouper(self, brut):
        if not brut:
            return []
        s = re.sub(r"^\(?sur indication (de|d')\)?\s*", "", str(brut).strip(), flags=re.I)
        jetons = re.split(r"\s+-\s+|/|,|\s+et\s+", s)
        res = []
        for j in jetons:
            # "P. et D. Mallet" → déjà découpé en "P." et "D. Mallet"
            nom, _ = self.trouver(j)
            if nom and nom not in res:
                res.append(nom)
        return res


# ---------------------------------------------------------------- valeurs
def parse_date(v, onglet, code, champ):
    """Retourne (date iso | None, année | None, texte brut si non interprétable)."""
    if v is None:
        return None, None, None
    if isinstance(v, dt.datetime):
        if 1990 <= v.year <= 2030:
            return v.date().isoformat(), v.year, None
        R(onglet, code, f"{champ} invalide", "Date hors plage", v, "Ignorée")
        return None, None, str(v)
    if isinstance(v, (int, float)):
        if 1950 <= v <= 2030:
            return None, int(v), None
        R(onglet, code, f"{champ} invalide", "Nombre non interprétable", v, "Ignorée")
        return None, None, str(v)
    s = str(v).strip()
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", s)
    if m:
        a, b, an = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if a > 12:
            j, mo = a, b
        elif b > 12:
            mo, j = a, b
            R(onglet, code, f"{champ} au format américain", "Interprétée mois/jour", s, f"{an}-{mo:02d}-{j:02d}")
        else:
            j, mo = a, b
        try:
            d = dt.date(an, mo, j)
            return d.isoformat(), an, None
        except ValueError:
            pass
    m = re.match(r"^(\d{1,2})[\s_-]+([a-zéû]+)[\s_-]+(\d{2,4})$", sans_accents(s))
    if m and m.group(2)[:4] in MOIS:
        an = int(m.group(3))
        an = an + 2000 if an < 100 else an
        d = dt.date(an, MOIS[m.group(2)[:4]], int(m.group(1)))
        R(onglet, code, f"{champ} saisie en texte", "Interprétée", s, d.isoformat())
        return d.isoformat(), an, None
    m = re.search(r"(19|20)\d{2}", s)
    R(onglet, code, f"{champ} non interprétable", "Gardée en texte", s, "")
    return None, (int(m.group(0)) if m else None), s


def parse_nombre_dec(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return float(v)
    if isinstance(v, str):
        s = v.strip().upper().rstrip("NESWO").strip().replace(",", ".")
        try:
            return float(s)
        except ValueError:
            return None
    return None


DMS_RE = re.compile(r"^\s*(\d{1,3})\s*°\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’]?)?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:\"|''|”)?)?\s*([NSEWO])?\s*$", re.I)


def parse_dms(v):
    if not isinstance(v, str):
        return None
    m = DMS_RE.match(v.strip())
    if not m:
        return None
    d = float(m.group(1))
    mi = float(m.group(2).replace(",", ".")) if m.group(2) else 0
    se = float(m.group(3).replace(",", ".")) if m.group(3) else 0
    r = d + mi / 60 + se / 3600
    if m.group(4) and m.group(4).upper() in "SWO" and m.group(4).upper() != "O":
        r = -r
    return r


def dans_emprise(lat, lon):
    return lat is not None and lon is not None and LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX


def distance_m(a, b):
    (la1, lo1), (la2, lo2) = a, b
    k = math.pi / 180
    x = (lo2 - lo1) * k * math.cos((la1 + la2) / 2 * k)
    y = (la2 - la1) * k
    return 6371000 * math.hypot(x, y)


def parse_coords(lat_v, lon_v, x_v, y_v, onglet, code):
    """Retourne (lat, lon) WGS84 arrondis à 6 décimales, ou None."""
    dd = None
    approx = False
    if lat_v is not None or lon_v is not None:
        if isinstance(lat_v, dt.datetime) or isinstance(lon_v, dt.datetime):
            R(onglet, code, "Coordonnée transformée en date par Excel", "La valeur d'origine est perdue",
              f"{lat_v} / {lon_v}", "Coordonnées décimales ignorées")
        else:
            la, lo = parse_nombre_dec(lat_v), parse_nombre_dec(lon_v)
            if la is not None and lo is not None and la > 1000 and lo > 1000:
                # Lambert 93 saisi dans les colonnes décimales
                x_v, y_v = (x_v or la), (y_v or lo)
            else:
                if la is None:
                    la = parse_dms(lat_v)
                if lo is None:
                    lo = parse_dms(lon_v)
                if isinstance(lat_v, str) and isinstance(lon_v, str) and ("°" in lat_v) and not re.search(r"\d+\s*['’]\s*\d", lat_v + lon_v):
                    approx = True
                if la is not None and lo is not None:
                    if not dans_emprise(la, lo) and dans_emprise(lo, la):
                        la, lo = lo, la
                        R(onglet, code, "Latitude et longitude inversées", "", f"{lat_v} / {lon_v}", "Inversées")
                    if dans_emprise(la, lo):
                        dd = (la, lo)
                    else:
                        R(onglet, code, "Coordonnées hors zone", "En dehors de la Bourgogne", f"{lat_v} / {lon_v}", "Ignorées")
                else:
                    R(onglet, code, "Coordonnées illisibles", "", f"{lat_v} / {lon_v}", "Ignorées")
    l93 = None
    x, y = parse_nombre_dec(x_v), parse_nombre_dec(y_v)
    if x is not None and y is not None:
        lo, la = L93_VERS_WGS84.transform(x, y)
        if dans_emprise(la, lo):
            l93 = (la, lo)
        elif dd is None:
            R(onglet, code, "Lambert 93 hors zone", "Chiffre en trop ou manquant ?", f"{x_v} / {y_v}", "Ignoré")
        else:
            R(onglet, code, "Lambert 93 incohérent", "Chiffre en trop ou manquant ?", f"{x_v} / {y_v}",
              "Coordonnées décimales conservées")
    if dd and l93:
        d = distance_m(dd, l93)
        if d > 150:
            R(onglet, code, "Décimal et Lambert 93 en désaccord", f"Écart de {d:.0f} m",
              f"{lat_v} / {lon_v} ; {x_v} / {y_v}", "Coordonnées décimales conservées")
    pt = dd or l93
    if approx and pt:
        R(onglet, code, "Coordonnées approximatives", "Degrés/minutes sans secondes", f"{lat_v} / {lon_v}", "Conservées, à préciser")
    if pt is None:
        return None
    return round(pt[0], 6), round(pt[1], 6)


def parse_effectif(v):
    """Retourne (nombre | None, précision)."""
    if v is None:
        return None, None
    if isinstance(v, (int, float)):
        return int(v), "exact"
    s = str(v).strip().replace(" ", "")
    m = re.match(r"^(>=?|≥)(\d+)$", s)
    if m:
        n = int(m.group(2))
        return (n if m.group(1) in (">=", "≥") else n + 1), "au_moins"
    if s in ("?", ""):
        return None, "incertain"
    try:
        return int(float(s)), "exact"
    except ValueError:
        return None, "incertain"


def parse_oui_non(v):
    s = texte(v)
    if s is None:
        return None
    s = s.upper()
    return s if s in ("O", "N", "NSP") else "NSP"


def espece_dans(remarque):
    if not remarque:
        return None
    k = sans_accents(remarque)
    trouves = [(k.find(mot), esp) for mot, esp in MOTS_ESPECES if mot in k]
    if not trouves:
        return None
    return min(trouves)[1]


def lire_espece_nid(v, remarque, onglet, code):
    """Retourne (espèce, certitude, occupation déduite)."""
    s = texte(v)
    if s in ESPECES:
        return s, "certaine", None
    if s is None or s == "Inconnue":
        return None, "inconnue", None
    if s == "Non occupé":
        return None, "inconnue", "N"
    if s.startswith("Supposée"):
        esp = espece_dans(remarque)
        if esp is None:
            R(onglet, code, "Espèce supposée introuvable", "« Supposée => » mais aucune espèce dans la remarque",
              remarque, "Espèce laissée vide")
            return None, "inconnue", None
        return esp, "supposee", None
    R(onglet, code, "Espèce inconnue de la liste", "", s, "Gardée telle quelle")
    return s, "certaine", None


def cle_code(code):
    m = re.match(r"^([A-Z]+)_([a-z]+)_(\d+)", code)
    return (m.group(1)[:5], m.group(2)[:3], int(m.group(3))) if m else None


def rapprocher(code, homonymes):
    k = cle_code(code)
    if not k:
        return None
    cands = [c for c in homonymes if cle_code(c) == k]
    return cands[0] if len(cands) == 1 else None


# ---------------------------------------------------------------- lecture
def lignes(ws, debut):
    for r in ws.iter_rows(min_row=debut, values_only=True):
        if r[1] and isinstance(r[1], str) and re.match(r"^[A-Z]+_\S+$", r[1].strip()):
            yield r


def main():
    src = Path(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).parent / "sortie")
    out.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.load_workbook(src, data_only=True)
    maintenant = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

    # Listes de référence
    gl = wb["Gestion des listes"]
    essences, personnes_brutes = [], []
    for r in gl.iter_rows(min_row=2, values_only=True):
        if r[2] and r[3]:
            essences.append({"code": str(r[3]).strip(), "nom": str(r[2]).strip()})
        if r[8] and r[9]:
            personnes_brutes.append((str(r[8]).strip(), str(r[9]).strip()))
    P = Personnes(personnes_brutes)
    codes_essences = {e["code"] for e in essences}

    nids, coords, etats, observations = {}, {}, {}, {}
    hors_liste = Counter()

    def construire_nid(code, onglet, commune, lieu, bois, statut, parcelle, lat, lon, x, y, arbre, decouvreur,
                       date_dec, taille, hauteur, topo, orient, lierre, occ, derniere, espece, remarque, archive_note,
                       a_controler):
        remarque = texte(remarque)
        if not CODE_RE.match(code):
            R(onglet, code, "Code de nid hors convention", "Attendu COMMU_boi_01", code, "Conservé")
        iso, annee, brut = parse_date(date_dec, onglet, code, "Date de découverte")
        esp, cert, occ_deduite = lire_espece_nid(espece, remarque, onglet, code)
        t = texte(taille)
        taille_n = TAILLES.get(sans_accents(t)) if t else None
        if t and not taille_n:
            R(onglet, code, "Taille non reconnue", "", t, "Ignorée")
        sb = texte(statut)
        statut_n = STATUTS_BOIS.get(sans_accents(sb)) if sb else None
        if sb and not statut_n and sb != "?":
            R(onglet, code, "Statut de boisement non reconnu", "", sb, "Ignoré")
        der = None
        if isinstance(derniere, (int, float)):
            if 1990 <= derniere <= 2030:
                der = int(derniere)
            else:
                R(onglet, code, "Dernière année d'occupation invalide", "", derniere, "Ignorée")
        a = texte(arbre)
        if a and a not in codes_essences:
            R(onglet, code, "Essence non reconnue", "", a, "Gardée telle quelle")
        decs = P.decouper(decouvreur)
        for d in decs:
            if d not in P.tous:
                hors_liste[d] += 1
        auteur = next((d for d in decs if d in P.tous), None)
        hauteur_n = parse_nombre_dec(hauteur)
        pt = parse_coords(lat, lon, x, y, onglet, code)

        if archive_note is not None:
            note = texte(archive_note)
            etat = "disparu" if note and "dispar" in sans_accents(note) else "archive"
            commentaire = note
        else:
            etat, commentaire = "present", None
            k = sans_accents(remarque or "")
            if pt is None and re.search(r"rechercher|non trouve|a chercher", k):
                etat = "a_rechercher"
            elif re.search(r"n'existe plus|disparu|plus de nid|delabre", k):
                R(onglet, code, "La remarque évoque un nid disparu ou dégradé", "", remarque, "Laissé « en place », à vérifier")
        if pt is None and etat not in ("a_rechercher", "disparu", "archive"):
            R(onglet, code, "Nid sans coordonnées", "", None, "Importé sans position")

        nid = {
            "code": code,
            "commune": texte(commune),
            "lieuDit": texte(lieu),
            "boisement": texte(bois),
            "statutBoisement": statut_n,
            "parcelle": texte(parcelle),
            "arbre": a,
            "decouvreurs": decs,
            "decouvreurTexte": texte(decouvreur),
            "dateDecouverte": iso,
            "anneeDecouverte": annee,
            "dateDecouverteTexte": brut,
            "taille": taille_n,
            "hauteurM": hauteur_n,
            "topographie": texte(topo),
            "orientation": texte(orient),
            "lierre": parse_oui_non(lierre),
            "occupationDecouverte": parse_oui_non(occ) or occ_deduite,
            "espece": esp,
            "certitudeEspece": cert,
            "derniereOccupationImport": der,
            "remarque": remarque,
            "aControler": bool(a_controler),
            "etat": etat,
            "etatDate": maintenant[:10],
            "etatCommentaire": commentaire,
            "aCoordonnees": pt is not None,
            "createdBy": None,
            "auteurImport": auteur,
            "createdAt": maintenant,
            "updatedAt": maintenant,
            "updatedBy": None,
        }
        return nid, pt, etat, commentaire

    # Base active puis archives ; codes réutilisés → suffixe _A1, _A2…
    brutes = []
    ws = wb["Base de données des nids"]
    for r in lignes(ws, 6):
        brutes.append(("Base de données des nids", r[1].strip(), dict(
            commune=r[2], lieu=r[3], bois=r[4], statut=r[5], parcelle=r[6], lat=r[7], lon=r[8], x=r[9], y=r[10],
            arbre=r[11], decouvreur=r[12], date_dec=r[13], taille=r[14], hauteur=r[15], topo=r[16], orient=r[17],
            lierre=r[18], occ=r[19], derniere=r[20], espece=r[21], remarque=r[22], archive_note=None,
            a_controler=any(isinstance(c, str) and "ctrl" in c.lower() for c in r[23:]))))
    ws = wb["Nids archivés"]
    for r in lignes(ws, 6):
        brutes.append(("Nids archivés", r[1].strip(), dict(
            commune=r[2], lieu=r[3], bois=r[4], statut=r[5], parcelle=None, lat=r[6], lon=r[7], x=r[8], y=r[9],
            arbre=r[10], decouvreur=r[11], date_dec=r[12], taille=r[13], hauteur=r[14], topo=None, orient=None,
            lierre=None, occ=r[15], derniere=r[16], espece=r[17], remarque=r[18], archive_note=r[19] or "",
            a_controler=False)))

    vus = Counter()
    homonymes = defaultdict(list)  # code d'origine → [(code final, année découverte)]
    for onglet, code, d in brutes:
        vus[code] += 1
        final = code if vus[code] == 1 else f"{code}_A{vus[code] - 1}"
        if final != code:
            R(onglet, code, "Code de nid déjà utilisé", "Un autre nid porte le même code", code, f"Renommé {final}")
        nid, pt, etat, commentaire = construire_nid(final, onglet, **d)
        nid["code"] = final
        nids[final] = nid
        homonymes[code].append((final, nid["anneeDecouverte"] or 0))
        if pt:
            coords[final] = {"lat": pt[0], "lon": pt[1], "precisionM": None, "source": "import",
                             "createdBy": None, "updatedAt": maintenant}
        etats[f"imp_{final}"] = {"nidId": final, "etat": etat, "date": maintenant[:10],
                                 "commentaire": commentaire or "État initial (import du fichier Excel)",
                                 "par": "Import", "createdBy": None, "createdAt": maintenant}

    # Observations (onglets « Suivi des nids_AAAA »)
    for nom in wb.sheetnames:
        m = re.match(r"Suivi des nids_(\d{4})", nom)
        if not m:
            continue
        annee_onglet = int(m.group(1))
        n = 0
        for r in lignes(wb[nom], 4):
            n += 1
            code = r[1].strip()
            iso, annee, brut = parse_date(r[5], nom, code, "Date du contrôle")
            if annee and annee != annee_onglet:
                R(nom, code, "Date hors de l'année de l'onglet", "", r[5], "Date conservée")
            annee = annee or annee_onglet
            if not iso:
                R(nom, code, "Contrôle sans date", "Seule l'année est connue", None, f"Année {annee_onglet}")
            cands = homonymes.get(code)
            if not cands:
                proche = rapprocher(code, homonymes)
                if proche:
                    R(nom, code, "Contrôle rattaché à un code proche", f"Code saisi différent de la base", code,
                      f"Rattaché à {proche}, à vérifier")
                    cands = homonymes[proche]
            if not cands:
                sugg = difflib.get_close_matches(code, list(homonymes), n=3, cutoff=0.7)
                R(nom, code, "Contrôle d'un nid absent de la base", "Ni dans la base, ni dans les archives",
                  code + (f" (codes proches : {', '.join(sugg)})" if sugg else ""),
                  "Non importé : créer ou corriger le nid puis ressaisir")
                continue
            if len(cands) == 1:
                nid_id = cands[0][0]
            else:
                # Le plus récent nid découvert au plus tard l'année du contrôle
                ok = [c for c in cands if c[1] <= annee] or cands
                nid_id = max(ok, key=lambda c: c[1])[0]
                R(nom, code, "Contrôle d'un code partagé par plusieurs nids", f"Rattaché à {nid_id}",
                  ", ".join(c[0] for c in cands), "À vérifier")
            ir_brut = r[6]
            ir, non_occupe = None, False
            if isinstance(ir_brut, (int, float)):
                ir = int(ir_brut)
            elif isinstance(ir_brut, str):
                s = ir_brut.strip()
                if s.strip("-") == "":
                    non_occupe = True
                elif s.isdigit():
                    ir = int(s)
                else:
                    R(nom, code, "Indice de reproduction illisible", "", s, "Ignoré")
            if ir is not None and not 1 <= ir <= 16:
                R(nom, code, "Indice de reproduction hors 1–16", "", ir, "Ignoré")
                ir = None
            esp_brute = texte(r[3])
            esp = esp_brute if esp_brute in ESPECES else None
            if esp_brute == "Non occupé":
                non_occupe = True
            elif esp_brute and esp_brute not in ESPECES and esp_brute != "Inconnue":
                R(nom, code, "Espèce de contrôle non reconnue", "", esp_brute, "Ignorée")
            remarque = texte(r[9])
            couple = texte(r[2])
            if couple:
                remarque = (remarque + " — " if remarque else "") + f"[ancien ID couple : {couple}]"
            obs_brut = texte(r[4])
            observateurs = P.decouper(obs_brut) if obs_brut else []
            np_, npp = parse_effectif(r[7])
            nj, njp = parse_effectif(r[8])
            if npp == "incertain" or njp == "incertain":
                R(nom, code, "Effectif saisi en texte", "", f"{r[7]} / {r[8]}",
                  f"Poussins {np_} ({npp}), jeunes {nj} ({njp})")
            observations[f"imp_{annee_onglet}_{n:03d}"] = {
                "nidId": nid_id,
                "date": iso,
                "annee": annee,
                "observateurs": observateurs,
                "espece": esp,
                "indiceRepro": ir,
                "nonOccupe": non_occupe,
                "nbPoussins": np_,
                "nbPoussinsPrecision": npp,
                "nbJeunesEnvol": nj,
                "nbJeunesEnvolPrecision": njp,
                "remarque": remarque,
                "createdBy": None,
                "auteurImport": next((o for o in observateurs if o in P.tous), None),
                "createdAt": maintenant,
                "updatedAt": maintenant,
                "updatedBy": None,
            }

    config = {
        "especes": ESPECES,
        "essences": essences,
        "personnes": P.tous,
        "codesJeunes": CODES_JEUNES,
        "codesCouple": CODES_COUPLE,
        "nonRevusAnnees": 2,
        "periodesSensibles": {e: {"debut": d, "fin": f, "delaiJours": j} for e, (d, f, j) in PERIODES_SENSIBLES.items()},
    }
    dump = {
        "format": "suivi-nids-sauvegarde",
        "version": 1,
        "exporteLe": maintenant,
        "source": src.name,
        "collections": {
            "nids": nids, "coords": coords, "etats": etats, "observations": observations,
            "config": {"app": config},
        },
    }
    (out / "import.json").write_text(json.dumps(dump, ensure_ascii=False, indent=1), encoding="utf-8")

    # Fichier à vérifier
    wbo = openpyxl.Workbook()
    wso = wbo.active
    wso.title = "À vérifier"
    wso.append(["Onglet d'origine", "Nid", "Problème", "Détail", "Valeur d'origine", "Ce que l'import a fait"])
    for l in sorted(R.lignes, key=lambda l: (l[2], l[0], l[1])):
        wso.append(list(l))
    for col, w in zip("ABCDEF", (24, 18, 42, 36, 50, 40)):
        wso.column_dimensions[col].width = w
    wso.auto_filter.ref = wso.dimensions
    wso.freeze_panes = "A2"
    wbo.save(out / "a_verifier.xlsx")

    # Rapport
    par_type = Counter(l[2] for l in R.lignes)
    etats_c = Counter(n["etat"] for n in nids.values())
    md = [f"# Rapport de migration — {src.name}", "", f"Généré le {maintenant}", "",
          "## Importé", "",
          f"- Nids : **{len(nids)}** (" + ", ".join(f"{k} : {v}" for k, v in etats_c.most_common()) + ")",
          f"- Nids avec coordonnées : **{len(coords)}**",
          f"- Contrôles : **{len(observations)}**",
          f"- Personnes connues : {len(P.tous)}", "",
          f"## À vérifier : {len(R.lignes)} lignes (détail dans a_verifier.xlsx)", ""]
    md += [f"- {k} : {v}" for k, v in par_type.most_common()]
    if hors_liste:
        md += ["", "## Découvreurs absents de la liste des personnes", ""]
        md += [f"- {k} ({v})" for k, v in hors_liste.most_common()]
    (out / "rapport.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md))


if __name__ == "__main__":
    main()
