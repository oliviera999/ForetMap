#!/usr/bin/env python3
"""Des planches générées (fond uni) au pack de mascotte importable dans le studio.

Dépendances : Pillow et numpy. Mode d'emploi complet : docs/prompts/gl-pack-images/README.md.

  planches.py decouper P05.png --perso gnome --etats wave:4,point:4 --sortie images/gnome
  planches.py deriver  --perso gnome --images images/gnome
  planches.py controler --perso gnome --images images/gnome --sortie controle/gnome.png
  planches.py assembler --perso gnome --images images/gnome --sortie gnome.zip
  planches.py reparer  pack-exporte.zip --images images/gnome --sortie gnome-repare.zip
  planches.py icones   I1.png --grille 3x3 --noms GL_icone_de,GL_icone_lune,... --sortie icones
"""
import argparse
import io
import json
import re
import sys
import zipfile
from collections import OrderedDict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

COTE = 512  # côté d'une image finale
SOL = 0.945  # hauteur du sol dans l'image (242 / 256, comme les packs en service)
MARGE = 0.015
# Hauteur du personnage debout, en part de l'image : celle des packs en service.
HAUTEUR = {"gnome": 0.79, "licorne": 0.73, "corbeau": 0.73, "olu": 0.79}

# état -> (images par seconde, libellé si l'état n'est pas dans la palette du studio)
ETATS = OrderedDict(
    idle=(3, None), walking=(8, None), running=(12, None), talk=(6, None), inspect=(3, None),
    map_read=(2, None), surprise=(5, None), alert=(2, None), angry=(4, None), spin=(8, None),
    happy=(6, None), happy_jump=(7, None), celebrate=(7, None), wave=(6, None), point=(4, None),
    sleep=(2, None), dance=(6, None), eat=(4, None), search=(3, None), sad=(3, None),
    love=(4, None), scared=(5, "Peur"), eureka=(3, "Eurêka"), idle_back=(2, "Repos (de dos)"),
    idle_side=(2, "Repos (de profil)"), dig=(5, "Creuser"), climb=(5, "Grimper"),
    build=(6, "Construire"), forage=(2, "Cueillir"), campfire=(3, "Feu de camp"),
    play=(4, "Jouer"), examine=(2, "Examiner"), treasure=(3, "Trésor"),
)
# `spin` : les huit vues du tour. On y prend le profil (3e) et le dos (5e).
DERIVES = {"idle_side": 2, "idle_back": 4}

# préfixe -> (libellé du pack, silhouette de repli, peuple, famille)
PERSOS = {
    "gnome": ("Gnome des forêts", "gnome", "gnome", "gnome"),
    "gnomeforetf": ("Gnome des forêts (femme)", "gnome", "gnome", "gnome"),
    "gnomemont": ("Gnome des montagnes", "gnome", "gnome", "gnome"),
    "gnomemontf": ("Gnome des montagnes (femme)", "gnome", "gnome", "gnome"),
    "gnomebest": ("Gnome du bestiaire", "gnome", "gnome", "gnome"),
    "gnomebestf": ("Gnome du bestiaire (femme)", "gnome", "gnome", "gnome"),
    "gnomeneon": ("Gnome néon", "gnome", "gnome", "gnome"),
    "gnomeneonf": ("Gnome néon (femme)", "gnome", "gnome", "gnome"),
    "licorneciel": ("Licorne aérienne", "backpackFox", "unicorn", "licorne"),
    "licorneairf": ("Licorne aérienne (femelle)", "backpackFox", "unicorn", "licorne"),
    "licornebestiaire": ("Licorne du bestiaire", "backpackFox", "unicorn", "licorne"),
    "licornebestf": ("Licorne du bestiaire (femelle)", "backpackFox", "unicorn", "licorne"),
    "licornemer": ("Licorne marine", "backpackFox", "unicorn", "licorne"),
    "licornemerf": ("Licorne marine (femelle)", "backpackFox", "unicorn", "licorne"),
    "licorneneon": ("Licorne néon", "backpackFox", "unicorn", "licorne"),
    "licorneneonf": ("Licorne néon (femelle)", "backpackFox", "unicorn", "licorne"),
    "kraavoleur": ("Oiseau noir", "tanBird", None, "corbeau"),
    "olu": ("Olu — pack unifié", "olu", None, "olu"),
}


def arret(message):
    sys.exit(f"ERREUR : {message}")


# --- détourage -------------------------------------------------------------


def propage(graine, permis):
    """Étend `graine` à tout ce qui la touche dans `permis` (quatre balayages, jusqu'au repos)."""
    r = graine & permis
    while True:
        avant = int(r.sum())
        for i in range(1, r.shape[0]):
            r[i] |= r[i - 1] & permis[i]
        for i in range(r.shape[0] - 2, -1, -1):
            r[i] |= r[i + 1] & permis[i]
        for i in range(1, r.shape[1]):
            r[:, i] |= r[:, i - 1] & permis[:, i]
        for i in range(r.shape[1] - 2, -1, -1):
            r[:, i] |= r[:, i + 1] & permis[:, i]
        if int(r.sum()) == avant:
            return r


def erode(m, n):
    for _ in range(n):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m


def morceaux(m, pas):
    """Les morceaux d'un masque réduit de `pas` : liste de (taille, étiquette), et la carte."""
    p = m[::pas, ::pas]
    carte = np.zeros(p.shape, int)
    tailles = []
    for y, x in np.argwhere(p):
        if carte[y, x]:
            continue
        k = len(tailles) + 1
        carte[y, x] = k
        pile, n = [(y, x)], 0
        while pile:
            a, b = pile.pop()
            n += 1
            for c in range(max(a - 1, 0), min(a + 2, p.shape[0])):
                for d in range(max(b - 1, 0), min(b + 2, p.shape[1])):
                    if p[c, d] and not carte[c, d]:
                        carte[c, d] = k
                        pile.append((c, d))
        tailles.append(n)
    return tailles, carte


def detoure(image):
    """Retire un fond uni. La couleur du fond est lue sur le bord ; les creux fermés aussi."""
    rgb = np.asarray(image.convert("RGB")).astype(np.float32)
    h, l = rgb.shape[:2]
    bord = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3),
                           rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
    fond = np.median(bord, axis=0)
    ecart = np.sqrt(((bord - fond) ** 2).sum(1))
    if np.mean(ecart > 30) > 0.12:
        arret("le fond n'est pas uni (dégradé, damier ou décor) : refaire la planche.")
    d = np.sqrt(((rgb - fond) ** 2).sum(2))
    permis = d < 34
    graine = np.zeros((h, l), bool)
    graine[0] = graine[-1] = True
    graine[:, 0] = graine[:, -1] = True
    vide = propage(graine, permis)
    # Les creux fermés (entre deux jambes, une anse) : assez grands, et de la couleur du fond. Sur
    # fond blanc on est plus strict : un œil, une barbe ou un croc sont presque blancs aussi.
    blanc = fond.min() > 235
    tres = (d < (12 if blanc else 60)) & ~vide
    pas = 3
    tailles, carte = morceaux(tres, pas)
    mini = max(12, h * l * (0.00012 if blanc else 0.00002) / pas**2)
    grands = np.isin(carte, [i + 1 for i, n in enumerate(tailles) if n >= mini])
    if grands.any():
        g = np.zeros((h, l), bool)
        g[::pas, ::pas] = grands
        vide |= propage(g, d < (34 if blanc else 60))
    # Le halo : au plus trois points de large, tout ce qui touche le vide et tire vers le fond.
    for _ in range(3):
        vide |= ~erode(~vide, 1) & (d < 100)
    plein = ~vide
    # Poussières et étoile de Gemini : tout morceau minuscule s'en va.
    tailles, carte = morceaux(plein, pas)
    if tailles:
        petits = [i + 1 for i, n in enumerate(tailles) if n < max(6, max(tailles) * 0.0015)]
        if petits:
            petit = np.repeat(np.repeat(np.isin(carte, petits), pas, 0), pas, 1)[:h, :l]
            plein &= ~petit
    # Contour : la couleur du bord vient de l'intérieur, sa transparence du mélange avec le fond.
    coeur = erode(plein, 5)
    couleur = np.where(coeur[..., None], rgb, 0)
    poids = coeur.astype(np.float32)
    for _ in range(8):
        s, p = np.zeros_like(couleur), np.zeros_like(poids)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s += np.roll(couleur * poids[..., None], (dy, dx), (0, 1))
            p += np.roll(poids, (dy, dx), (0, 1))
        neuf = (poids == 0) & (p > 0)
        couleur[neuf] = s[neuf] / p[neuf][:, None]
        poids[neuf] = 1
    alpha = plein.astype(np.float32)
    lisiere = plein & ~coeur & (poids > 0)
    v = couleur[lisiere] - fond
    a = ((rgb[lisiere] - fond) * v).sum(1) / np.maximum((v**2).sum(1), 1)
    a = np.clip(a, 0, 1)
    alpha[lisiere] = a
    sortie = rgb.copy()
    franc = np.where(a[:, None] > 0.35, (rgb[lisiere] - (1 - a[:, None]) * fond)
                     / np.maximum(a[:, None], 0.35), couleur[lisiere])
    sortie[lisiere] = np.clip(franc, 0, 255)
    sortie[~plein] = 0
    return Image.fromarray(np.dstack([sortie, alpha * 255]).round().astype(np.uint8), "RGBA")


# --- découpe ---------------------------------------------------------------


def plages(occupe):
    """Les suites de vrais d'une ligne : [(début, fin exclue)]."""
    b = np.flatnonzero(np.diff(np.concatenate([[0], occupe.astype(int), [0]])))
    return list(zip(b[::2], b[1::2]))


def separe(occupe, n, quoi):
    """Coupe en `n` groupes aux `n - 1` plus larges vides."""
    p = plages(occupe)
    if len(p) < n:
        arret(f"{len(p)} {quoi} trouvées, {n} attendues : deux dessins se touchent, ou il en "
              "manque. Refaire la planche en demandant plus d'espace.")
    vides = sorted(range(len(p) - 1), key=lambda i: p[i + 1][0] - p[i][1], reverse=True)[: n - 1]
    groupes, debut = [], 0
    for i in sorted(vides) + [len(p) - 1]:
        groupes.append((p[debut][0], p[i][1]))
        debut = i + 1
    return groupes


def range_en_cases(image, rangees):
    """rangees : nombre de dessins de chaque rangée. Rend les boîtes, rangée par rangée."""
    a = np.asarray(image.getchannel("A")) > 60
    cases = []
    for (haut, bas), n in zip(separe(a.any(1), len(rangees), "rangées"), rangees):
        bande = a[haut:bas]
        ligne = []
        for g, d in separe(bande.any(0), n, "poses dans une rangée"):
            ys = np.flatnonzero(bande[:, g:d].any(1))
            ligne.append((int(g), int(haut + ys[0]), int(d), int(haut + ys[-1] + 1)))
        cases.append(ligne)
    return cases


def axe(alpha):
    """Milieu du haut du corps : il ne bouge pas quand les jambes ou la queue bougent."""
    h = max(1, int(alpha.shape[0] * 0.6))
    p = alpha[:h].astype(np.float32).sum(0)
    return float((p * np.arange(len(p))).sum() / max(p.sum(), 1))


def lit_etats(texte):
    liste = []
    for mot in texte.split(","):
        nom, _, n = mot.partition(":")
        if nom not in ETATS:
            arret(f"état inconnu : {nom}")
        liste.append((nom, [int(x) for x in n.split("+")] if n else [4]))
    return liste


def decouper(o):
    """`--etats wave:4,point:4` : une rangée par état ; `walking:4+4` : un état sur deux rangées."""
    famille = PERSOS[o.perso][3]
    etats = lit_etats(o.etats)
    image = detoure(Image.open(o.planche))
    rangees = [n for _, r in etats for n in r]
    cases = range_en_cases(image, rangees)
    # L'échelle : la première pose de la rangée témoin est debout, les pieds au sol.
    t = cases[o.temoin - 1][0]
    debout = o.debout or (t[3] - t[1]) / o.part
    k = HAUTEUR[famille] * COTE / debout
    sortie = Path(o.sortie)
    sortie.mkdir(parents=True, exist_ok=True)
    haut_max, i_rangee, faites = SOL * COTE - MARGE * COTE, 0, 0
    for nom, r in etats:
        lignes = cases[i_rangee : i_rangee + len(r)]
        i_rangee += len(r)
        # Un décor plus grand que l'image réduit toute l'animation, jamais une seule pose.
        q = k
        for ligne in lignes:
            sol = max(c[3] for c in ligne)
            q = min(q, haut_max / max(sol - c[1] for c in ligne),
                    (1 - 2 * MARGE) * COTE / max(c[2] - c[0] for c in ligne))
        if q < k * 0.98:
            print(f"  {nom} : réduit à {q / k:.0%} pour tenir dans l'image (décor trop grand ?)")
        for vieux in sortie.glob(f"{o.perso}_{nom}_[0-9][0-9].*"):
            vieux.unlink()
        i = 0
        for ligne in lignes:
            sol = max(c[3] for c in ligne)
            for g, h, d, b in ligne:
                bout = image.crop((g, h, d, b))
                cx = axe(np.asarray(bout.getchannel("A"))) * q
                l2, h2 = max(1, round((d - g) * q)), max(1, round((b - h) * q))
                bout = bout.resize((l2, h2), Image.LANCZOS)
                x = round(COTE / 2 - cx)
                x = min(max(x, round(MARGE * COTE)), round(COTE * (1 - MARGE)) - l2)
                y = round(SOL * COTE - (sol - h) * q)
                case = Image.new("RGBA", (COTE, COTE))
                case.paste(bout, (x, y))
                case.save(sortie / f"{o.perso}_{nom}_{i:02}.webp", quality=88, method=4)
                i += 1
                faites += 1
        if len({b[3] - b[1] for b in lignes[0]}) == 1 and len(lignes[0]) > 2:
            print(f"  {nom} : toutes les poses ont la même hauteur, vérifier qu'elles diffèrent")
    print(f"{o.perso} : {faites} images dans {sortie}")


def deriver(o):
    d = Path(o.images)
    for nom, rang in DERIVES.items():
        source = d / f"{o.perso}_spin_{rang:02}.webp"
        if not source.exists():
            arret(f"il manque {source.name} (planche du tour)")
        (d / f"{o.perso}_{nom}_00.webp").write_bytes(source.read_bytes())
    print("profil et dos repris de la planche du tour")


def fichiers(d, perso):
    trouve = OrderedDict((e, []) for e in ETATS)
    for f in sorted(Path(d).glob(f"{perso}_*.*")):
        m = re.fullmatch(rf"{re.escape(perso)}_([a-z_]+)_(\d\d)\.(webp|png)", f.name)
        if m and m[1] in trouve:
            trouve[m[1]].append(f)
    return OrderedDict((e, l) for e, l in trouve.items() if l)


def controler(o):
    """Une rangée par geste, sur vert de carte : tout se compare d'un coup d'œil."""
    f = fichiers(o.images, o.perso)
    if not f:
        arret("aucune image trouvée")
    c, marge = 150, 90
    p = Image.new("RGB", (marge + c * max(len(l) for l in f.values()), c * len(f)), "#8fa38a")
    d = ImageDraw.Draw(p)
    for j, (nom, liste) in enumerate(f.items()):
        d.text((4, j * c + c // 2), nom, fill="white")
        for i, chemin in enumerate(liste):
            im = Image.open(chemin).convert("RGBA").resize((c, c), Image.LANCZOS)
            p.paste(im, (marge + i * c, j * c), im)
    Path(o.sortie).parent.mkdir(parents=True, exist_ok=True)
    p.save(o.sortie)
    if o.gif:
        images = []
        for nom, liste in f.items():
            for t in range(max(6, len(liste))):
                g = Image.new("RGB", (256, 256), "#8fa38a")
                im = Image.open(liste[t % len(liste)]).convert("RGBA").resize((256, 256))
                g.paste(im, (0, 0), im)
                ImageDraw.Draw(g).text((6, 6), nom, fill="white")
                images.append((g, 1000 // ETATS[nom][0]))
        images[0][0].save(o.gif, save_all=True, append_images=[g for g, _ in images[1:]],
                          duration=[t for _, t in images], loop=0)
    manque = [e for e in ETATS if e not in f]
    print(f"{o.perso} : {len(f)} gestes sur {len(ETATS)}"
          + (f" ; il manque : {', '.join(manque)}" if manque else " ; complet"))


# --- archives --------------------------------------------------------------


def ecrit_zip(sortie, manifeste, pack, images):
    total = sum(len(v) for v in images.values())
    if len(images) > 198 or total > 48e6:
        arret(f"{len(images)} images, {total / 1e6:.0f} Mo : le studio refuse au-delà de 200 / 50 Mo")
    with zipfile.ZipFile(sortie, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifeste, ensure_ascii=False, indent=2))
        z.writestr("pack.json", json.dumps(pack, ensure_ascii=False, indent=2))
        for nom, contenu in images.items():
            z.writestr(f"assets/{nom}", contenu)
    print(f"{sortie} : {len(images)} images, {total / 1e6:.1f} Mo")


def assembler(o):
    libelle, silhouette, peuple, _ = PERSOS[o.perso]
    f = fichiers(o.images, o.perso)
    manque = [e for e in ETATS if e not in f]
    if manque and not o.incomplet:
        arret(f"il manque {', '.join(manque)} (--incomplet pour assembler quand même)")
    ident = re.sub(r"[^a-z0-9]+", "-", f"gl-{o.perso}-hd")
    pack = {
        "mascotPackVersion": 2, "id": ident, "label": o.libelle or libelle,
        "renderer": "sprite_cut", "framesBase": "./assets/", "frameWidth": COTE,
        "frameHeight": COTE, "pixelated": False, "displayScale": 1,
        "fallbackSilhouette": silhouette,
        "stateFrames": {e: {"files": [x.name for x in l], "fps": ETATS[e][0]}
                        for e, l in f.items()},
        "customStates": [{"key": e, "label": ETATS[e][1]} for e in f if ETATS[e][1]],
    }
    if peuple:
        pack["type"] = peuple
    manifeste = {
        "format": "foretmap-mascot-pack-archive", "formatVersion": 1, "variant": "visit",
        "statesForm": "stateFrames",
        "source": {"catalog_id": ident, "label": pack["label"], "generator": "planches.py"},
        "warnings": [],
    }
    ecrit_zip(o.sortie, manifeste, pack,
              OrderedDict((x.name, x.read_bytes()) for l in f.values() for x in l))


def reparer(o):
    """Remplace des gestes dans un ZIP exporté du studio ; tout le reste ne bouge pas."""
    with zipfile.ZipFile(o.zip) as z:
        lu = {n: z.read(n) for n in z.namelist() if not n.endswith("/")}
    pack, manifeste = json.loads(lu["pack.json"]), json.loads(lu["manifest.json"])
    if "stateFrames" not in pack:
        arret("exporter avec « Exporter ZIP » (pas la forme states[])")
    images = OrderedDict((n.split("/", 1)[1], v) for n, v in lu.items() if n.startswith("assets/"))
    cote = int(pack["frameWidth"])
    faits = []
    for geste, liste in fichiers(o.images, o.perso).items():
        noms = []
        for x in liste:
            nom = f"{o.perso}_{geste}_v2_{x.stem[-2:]}.webp"
            t = io.BytesIO()
            Image.open(x).convert("RGBA").resize((cote, cote), Image.LANCZOS).save(
                t, "WEBP", quality=90, method=4)
            images[nom] = t.getvalue()
            noms.append(nom)
        pack["stateFrames"][geste] = {"files": noms, "fps": ETATS[geste][0]}
        faits.append(geste)
    if not faits:
        arret("aucun geste à remplacer")
    servies = {Path(n).name for s in pack["stateFrames"].values() for n in s["files"]}
    images = OrderedDict((n, v) for n, v in images.items() if n in servies)
    ecrit_zip(o.sortie, manifeste, pack, images)
    print("gestes remplacés :", ", ".join(faits))


def icones(o):
    r, c = (int(x) for x in o.grille.split("x"))
    noms = [n.strip() for n in o.noms.split(",")]
    image = detoure(Image.open(o.planche))
    rangees = [min(c, len(noms) - i * c) for i in range(r) if len(noms) > i * c]
    cases = [b for ligne in range_en_cases(image, rangees) for b in ligne]
    Path(o.sortie).mkdir(parents=True, exist_ok=True)
    for nom, boite in zip(noms, cases):
        bout = image.crop(boite)
        k = COTE * 0.8 / max(bout.size)
        bout = bout.resize((round(bout.width * k), round(bout.height * k)), Image.LANCZOS)
        case = Image.new("RGBA", (COTE, COTE))
        case.paste(bout, ((COTE - bout.width) // 2, (COTE - bout.height) // 2))
        case.save(Path(o.sortie) / f"{nom}.webp", quality=85, method=4)
    print(f"{len(cases)} icônes dans {o.sortie}")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    s = a.add_subparsers(dest="ordre", required=True)

    def ordre(nom, f, perso=True, images=True, sortie=True):
        p = s.add_parser(nom)
        p.set_defaults(f=f)
        if perso:
            p.add_argument("--perso", required=True, choices=list(PERSOS))
        if images:
            p.add_argument("--images", required=True)
        if sortie:
            p.add_argument("--sortie", required=True)
        return p

    p = ordre("decouper", decouper, images=False)
    p.add_argument("planche")
    p.add_argument("--etats", required=True)
    p.add_argument("--temoin", type=int, default=1, help="rangée dont la 1re pose est debout")
    p.add_argument("--debout", type=float, help="hauteur debout en pixels, si aucune pose ne l'est")
    p.add_argument("--part", type=float, default=1.0,
                   help="hauteur de la 1re pose par rapport à la hauteur debout (course : 0.95)")
    ordre("deriver", deriver, sortie=False)
    ordre("controler", controler).add_argument("--gif")
    p = ordre("assembler", assembler)
    p.add_argument("--libelle")
    p.add_argument("--incomplet", action="store_true")
    ordre("reparer", reparer).add_argument("zip")
    p = ordre("icones", icones, perso=False, images=False)
    p.add_argument("planche")
    p.add_argument("--grille", default="3x3")
    p.add_argument("--noms", required=True)
    o = a.parse_args()
    o.f(o)


if __name__ == "__main__":
    main()
