#!/usr/bin/env python3
"""Écrit les consignes Gemini prêtes à coller, un fichier par personnage.

  python3 tools/mascot-packs/planches/prompts.py --sortie dossier

Source unique des fiches, des accessoires et des gestes : corriger ici, puis relancer.
"""
import argparse
import re
from pathlib import Path

BLANC, BLEU = "pure white (#FFFFFF)", "medium blue (#4A90E2)"

GNOME = "a short, stocky gnome about two and a half heads tall, big round pink nose, pointed ears"
LICORNE = ("a small, chubby pony-sized unicorn: short sturdy legs, round belly, short neck, big head, "
           "one spiral horn")
# Pour réparer un geste d'un pack en service : les proportions d'aujourd'hui, sans rien arrondir.
LICORNE_ACTUELLE = "a small unicorn with exactly the proportions of the reference image, one spiral horn"

# préfixe -> fiche. `corrige` : ce que la planche modèle doit changer par rapport à la référence.
FICHES = {
    "gnome": dict(
        nom="Gnome des forêts", fond=BLANC, qui=f"{GNOME}, man, full orange beard",
        tenue="tall straight pointed brick-red hat with three small mushrooms and a fern sprig, "
              "moss-green tunic, brown leather apron with a small trowel in the pocket, brown boots",
        objets=dict(eat="a red apple", climb="a short rope", build="a small cairn of flat stones",
                    forage="a wicker basket of red berries", play="a pine cone",
                    examine="a curled young fern", dig="a small trowel and a heap of brown earth")),
    "gnomeforetf": dict(
        nom="Gnome des forêts (femme)", fond=BLANC,
        qui=f"{GNOME}, woman, no beard, two long ginger braids",
        tenue="tall straight pointed brick-red hat with three small mushrooms and a fern sprig, "
              "moss-green tunic, brown leather apron with a small trowel in the pocket, brown boots",
        objets=dict(eat="a red apple", climb="a short rope", build="a small cairn of flat stones",
                    forage="a wicker basket of red berries", play="a pine cone",
                    examine="a curled young fern", dig="a small trowel and a heap of brown earth")),
    "gnomemont": dict(
        nom="Gnome des montagnes", fond=BLANC, qui=f"{GNOME}, man, full grey beard",
        tenue="floppy purple knitted hat ending with a small brass bell, slate-blue tunic, mustard "
              "yellow cape, brown leather belt and crossbody pouch holding blue crystals, a wooden "
              "walking stick on the back, brown boots",
        objets=dict(eat="a wedge of cheese", climb="a short rope",
                    build="a plain wooden arrow signpost, completely blank, and a mallet",
                    forage="a wicker basket of small white flowers", play="a snowball",
                    examine="a blue crystal on a stone", dig="a pickaxe and a few grey rocks")),
    "gnomemontf": dict(
        nom="Gnome des montagnes (femme)", fond=BLANC,
        qui=f"{GNOME}, woman, no beard, one long ash-blond braid over the shoulder",
        tenue="floppy purple knitted hat ending with a small brass bell, slate-blue tunic, mustard "
              "yellow cape, brown leather belt with two pouches, brown boots",
        objets=dict(eat="a wedge of cheese", climb="a short rope",
                    build="a small cairn of grey stones",
                    forage="a wicker basket of small white flowers", play="a snowball",
                    examine="a blue crystal on a stone", dig="a pickaxe and a few grey rocks")),
    "gnomebest": dict(
        nom="Gnome du bestiaire", fond=BLEU, qui=f"{GNOME}, man, full golden beard",
        tenue="long floppy cream hat with matching cream collar, red tunic with gold trim, brown "
              "leather belt with a small red pouch, cream trousers, curled brown shoes",
        objets=dict(eat="a red apple", climb="a short rope", build="a small cairn of flat stones",
                    forage="a wicker basket of blackberries", play="a red ball",
                    examine="an acorn on a twig", dig="a small heap of brown earth")),
    "gnomebestf": dict(
        nom="Gnome du bestiaire (femme), en option", fond=BLEU, depuis="gnomebest",
        qui=f"{GNOME}, woman, no beard, round freckled cheeks, two thick honey-blond braids",
        tenue="long floppy cream hat with matching cream collar, red tunic with gold trim, brown "
              "leather belt with a small red pouch, cream trousers, curled brown shoes",
        objets=dict(eat="a red apple", climb="a short rope", build="a small cairn of flat stones",
                    forage="a wicker basket of blackberries", play="a red ball",
                    examine="an acorn on a twig", dig="a small heap of brown earth")),
    "gnomeneon": dict(
        nom="Gnome néon", fond=BLANC,
        qui=f"{GNOME}, man, full beard striped pink, turquoise and lilac",
        tenue="floppy night-blue hat with turquoise stitching and tassel, round turquoise goggles on "
              "the hat, night-blue jacket edged with bright turquoise piping, small brown belt pouch, "
              "dark grey trousers, shoes with pink soles",
        objets=dict(eat="a pink doughnut", climb="a short rope",
                    build="a wooden birdhouse with a small solar panel",
                    forage="a wicker basket of blueberries", play="a pink ball",
                    examine="a small blue glass-like plant", dig="a small trowel and a heap of earth")),
    "gnomeneonf": dict(
        nom="Gnome néon (femme)", fond=BLANC,
        qui=f"{GNOME}, woman, no beard, two long braids striped pink, turquoise and lilac",
        tenue="floppy night-blue hat with turquoise stitching and tassel, round turquoise goggles on "
              "the hat, night-blue jacket edged with bright turquoise piping, small brown belt pouch, "
              "dark grey trousers, shoes with pink soles",
        objets=dict(eat="a pink doughnut", climb="a short rope",
                    build="a wooden birdhouse with a small solar panel",
                    forage="a wicker basket of blueberries", play="a pink ball",
                    examine="a small blue glass-like plant", dig="a small trowel and a heap of earth")),
    "licorneciel": dict(
        nom="Licorne aérienne", fond=BLEU, qui=f"{LICORNE}, male, sandy-beige coat, two small wings",
        tenue="short silver-grey and cream mane and tail, tail tip golden, brown leather strap with a "
              "small satchel and one silver feather, brown hooves",
        objets=dict(eat="a tuft of fresh green grass", climb="one small complete fluffy cloud",
                    build="a small wooden birdhouse on a post",
                    forage="a wicker basket of yellow flowers", play="a tiny puff of cloud",
                    examine="a yellow flower", dig="a small heap of brown earth")),
    "licorneairf": dict(
        nom="Licorne aérienne (femelle)", fond=BLEU,
        qui=f"{LICORNE}, female, sandy-beige coat, two small wings",
        tenue="longer silver-grey and cream mane with one braid holding small blue beads, tail tip "
              "golden, brown leather strap with a small satchel and one silver feather, brown hooves",
        objets=dict(eat="a tuft of fresh green grass", climb="one small complete fluffy cloud",
                    build="a small wooden birdhouse on a post",
                    forage="a wicker basket of yellow flowers", play="a tiny puff of cloud",
                    examine="a yellow flower", dig="a small heap of brown earth")),
    "licornebestiaire": dict(
        nom="Licorne du bestiaire", fond=BLEU,
        qui=f"{LICORNE}, male, ivory coat, small goat-like beard",
        tenue="very short upright golden-brown mane, thin tail ending with a golden tuft, red-brown "
              "saddlebag on the back, golden-brown cloven hooves",
        objets=dict(eat="a red apple", climb="one small complete mossy rock",
                    build="a small cairn of flat stones", forage="a wicker basket of red berries",
                    play="a red ball", examine="a curled young fern",
                    dig="a small heap of brown earth")),
    "licornebestf": dict(
        nom="Licorne du bestiaire (femelle)", fond=BLEU,
        qui=f"{LICORNE}, female, ivory coat, small goat-like beard",
        tenue="long wavy cream and honey-blond mane with one small braid tied by a red ribbon, thin "
              "tail ending with a blond tuft, embroidered red-brown saddlebag, brown cloven hooves",
        objets=dict(eat="a red apple", climb="one small complete mossy rock",
                    build="a small cairn of flat stones", forage="a wicker basket of red berries",
                    play="a red ball", examine="a curled young fern",
                    dig="a small heap of brown earth")),
    "licornemer": dict(
        nom="Licorne marine", fond=BLANC,
        qui=f"{LICORNE}, male, teal coat with a few pale spots on the back, small fin-like ears",
        tenue="wavy navy-blue mane and tail, cream horn, brown leather strap with a small satchel and "
              "a white scallop shell, dark blue hooves",
        objets=dict(eat="a ribbon of green seaweed", climb="one small complete grey round rock",
                    build="a small sandcastle", forage="a wicker basket of seashells",
                    play="a red and white beach ball", examine="a large spiral seashell",
                    dig="a small heap of sand")),
    "licornemerf": dict(
        nom="Licorne marine (femelle)", fond=BLANC,
        qui=f"{LICORNE}, female, teal coat with a few pale spots on the back, small fin-like ears",
        tenue="long wavy navy-blue mane and tail with pale turquoise streaks, one braid with a small "
              "orange starfish, cream horn, brown leather strap with a small satchel and a white "
              "scallop shell, dark blue hooves",
        objets=dict(eat="a ribbon of green seaweed", climb="one small complete grey round rock",
                    build="a small sandcastle", forage="a wicker basket of seashells",
                    play="a red and white beach ball", examine="a large spiral seashell",
                    dig="a small heap of sand")),
    "licorneneon": dict(
        nom="Licorne néon", fond=BLANC, qui=f"{LICORNE}, male, night-blue coat",
        tenue="mane and tail striped bright pink and turquoise, pale blue translucent horn, brown "
              "leather strap with a small satchel and a silver diamond-shaped pendant, dark hooves",
        objets=dict(eat="a pink doughnut", climb="one small wooden crate",
                    build="a wooden birdhouse with a small solar panel",
                    forage="a wicker basket of blueberries", play="a pink ball",
                    examine="a small blue glass-like plant", dig="a small heap of brown earth")),
    "licorneneonf": dict(
        nom="Licorne néon (femelle)", fond=BLANC, qui=f"{LICORNE}, female, night-blue coat",
        tenue="very long flowing mane striped bright pink, turquoise and white, with one beaded braid, "
              "same tail, pale blue translucent horn, brown leather strap with a small satchel and a "
              "silver diamond-shaped pendant, dark hooves",
        objets=dict(eat="a pink doughnut", climb="one small wooden crate",
                    build="a wooden birdhouse with a small solar panel",
                    forage="a wicker basket of blueberries", play="a pink ball",
                    examine="a small blue glass-like plant", dig="a small heap of brown earth")),
    "kraavoleur": dict(
        nom="Oiseau noir (le corbeau)", fond=BLANC,
        qui="a plump black raven with a big grey beak, half-closed mischievous yellowish eyes, "
            "blue-black feathers",
        tenue="a thin leather cord around the neck holding a small brass compass, a short yellow "
              "pencil and a small shard of mirror",
        objets=dict(eat="a few bread crumbs", climb="one small wooden crate",
                    build="a nest of twigs", forage="a few small shiny trinkets",
                    play="a blue marble", examine="a pine cone", dig="a small heap of brown earth")),
    "olu": dict(
        nom="Olu, le renard", fond=BLANC,
        qui="an upright young red fox explorer, warm orange fur, cream muzzle, cheeks, belly and tail "
            "tip, dark brown paws, big ears, large expressive brown eyes",
        tenue="khaki canvas backpack with brown leather straps, a rolled sage-green sleeping mat on "
              "top of it, a small brass compass on the chest strap",
        objets=dict(eat="a red apple", climb="a short rope", build="a wooden post and a mallet",
                    forage="a wicker basket of brown chestnuts", play="a pine cone",
                    examine="a curled young fern", dig="a small trowel and a heap of brown earth")),
}


def famille(p):
    return "licorne" if p.startswith("licorne") else "gnome" if p.startswith("gnome") else p


# Un geste s'écrit pour des mains ; un sabot ou une aile prend sa place selon l'espèce.
MEMBRE = dict(gnome="one hand", licorne="one front hoof", kraavoleur="one wing", olu="one paw")
DEUX = dict(gnome="both arms", licorne="both front legs", kraavoleur="both wings", olu="both arms")

MARCHE = dict(
    gnome="eight steps of one full walk cycle in profile. Row 1: right leg forward heel touching, "
          "weight on right leg, left leg passing, left leg swinging forward. Row 2: left leg forward "
          "heel touching, weight on left leg, right leg passing, right leg swinging forward. Arms "
          "swing opposite to the legs",
    licorne="eight steps of one full four-beat pony walk in profile. The legs clearly alternate: in "
            "row 2 the other front leg and the other hind leg are the ones moving forward. The head "
            "nods slightly; every pose is a true side view",
    kraavoleur="eight steps of a raven walking in profile, wings folded. Row 1: right foot forward, "
               "weight on it, left foot passing, left foot lifted. Row 2: the same with the left foot "
               "forward. The head bobs forward and back",
)
MARCHE["olu"] = MARCHE["gnome"]
COURSE = dict(
    gnome="eight steps of a fast run in profile, body leaning forward, elbows bent, long strides, and "
          "in poses 3 and 7 both feet are off the ground. Row 2 has the other leg forward",
    licorne="eight steps of a lively pony gallop in profile: gathering, pushing off, stretched out in "
            "the air, landing, then again. In poses 3 and 7 the four hooves are off the ground, mane "
            "and tail streaming back",
    kraavoleur="eight steps of a flight seen in profile, feet tucked under the body, never touching the "
               "ground: wings high, wings half down, wings low, wings coming back up, then again",
)
COURSE["olu"] = COURSE["gnome"]


def planches(p):
    f, o = famille(p), FICHES[p]["objets"]
    m, d = MEMBRE[f], DEUX[f]
    neutre = "pose 1 is the neutral standing pose, upright, full height"
    couche = "lying down, legs folded" if f == "licorne" else "sitting on the ground"
    if f == "kraavoleur":
        couche = "crouched on the ground, feathers fluffed"
    saut = "in poses 2 and 3 the feet are clearly off the ground"
    return [
        ("P01", "idle:4,talk:4", [
            f"quiet breathing. {neutre}; chest slightly raised; a small glance to the side; eyes "
            "closed (a blink). The feet never move",
            "talking to someone. Mouth closed; mouth half open; mouth wide open with "
            f"{m} slightly raised; friendly smile"]),
        ("P02", "walking:4+4", [MARCHE[f]]),
        ("P03", "running:4+4", [COURSE[f]]),
        ("P04", "spin:4+4", [
            "a turnaround, standing still, the same neutral pose seen from eight angles. Row 1: front; "
            "three-quarter facing right; exact right profile; three-quarter back facing right. Row 2: "
            "exact back; three-quarter back facing left; exact left profile; three-quarter facing left"]),
        ("P05", "wave:4,point:4", [
            f"greeting. {neutre}; {m} rising; {m} raised high, leaning one way; {m} raised high, "
            "leaning the other way",
            f"showing something far away on the right. Looking right; {m} rising; {m} stretched "
            "out to the right; same with an encouraging smile"]),
        ("P06", "happy:4,happy_jump:4", [
            f"laughing with joy, feet on the ground. {neutre}; big smile; laughing, eyes closed; "
            "still laughing, body leaning back",
            f"a jump for joy. Knees bent, ready; leaping with {d} up; at the highest point, eyes "
            f"closed; landing, knees bent. Feet: {saut}"]),
        ("P07", "celebrate:4,dance:4", [
            f"celebrating a success. {neutre}; {d} opening wide; {d} raised, proud big smile; a "
            "small victory pose",
            "a funny little dance, four clearly different poses: swaying left; swaying right; "
            "turning on one foot; ending with an open flourish"]),
        ("P08", "surprise:4,alert:4", [
            f"surprised. {neutre}; eyes widening; mouth open, body leaning back; relieved smile",
            "paying attention to a sound, facing right. Head turning; head raised, listening; body "
            "stretched, very still; looking over the shoulder"]),
        ("P09", "scared:4,angry:4", [
            f"a little afraid, never in pain. {neutre}; shoulders up; huddled, hiding the face; one "
            "eye opening to look",
            "grumpy in a comical way, never threatening. Frowning; cheeks puffed; stamping one "
            "foot; turning the head away, sulking"]),
        ("P10", "sad:4,love:4", [
            f"sad. {neutre}; head lowering; head down, shoulders low; a small sigh",
            f"tender and grateful. Soft smile; {d} brought to the chest; eyes closed, head tilted; "
            "warm smile, eyes open"]),
        ("P11", "eat:4,sleep:4", [
            f"eating {o['eat']}. {neutre}, looking at the food; first bite; chewing, cheeks full; "
            "happy, the food finished",
            f"sleeping, {couche}, eyes closed. Four very close poses of slow breathing: body "
            "low; slightly higher; highest; slightly lower"]),
        ("P12", "inspect:4,map_read:4", [
            f"looking closely at the ground. {neutre}; bending down; nose near the ground"
            + (", looking through a brass magnifying glass" if f in ("gnome", "olu") else "")
            + "; standing up again, thoughtful",
            "reading an old parchment map that shows only tiny drawn hills and trees. "
            + ("Unfolding it; holding it open; following a path on it with one finger; looking up, "
               "decided" if f in ("gnome", "olu") else
               "The map lies flat on the ground: looking down at it; head tilted; touching it with "
               f"{m}; looking up, decided")]),
        ("P13", "search:4,eureka:4", [
            f"searching the horizon. {neutre}; looking left; {m} above the eyes, looking right; "
            "standing taller to see farther",
            "having an idea, shown by the face and body only. Thinking, puzzled; eyes widening; "
            f"{m} raised in triumph; delighted smile"]),
        ("P14", "examine:4,dig:4", [
            f"studying {o['examine']}, placed on the ground at the right, without eating it or "
            f"touching it with the mouth. {neutre}; leaning toward it; very close, curious; nodding, "
            "pleased",
            f"digging: {o['dig']} at the right. Looking at the spot; digging down; earth moving "
            "aside; looking into the small hole"]),
        ("P15", "build:4,climb:4", [
            f"building {o['build']}, placed at the right. {neutre}, holding a piece; placing it; "
            "adjusting it; admiring the finished work",
            f"climbing {o['climb']}. "
            + ("The rope is only as tall as the character. " if "rope" in o["climb"] else
               "It comes no higher than the knees and is drawn complete, with nothing cut off. ")
            + "At the foot, looking up; first grip; halfway; at the top, happy"]),
        ("P16", "forage:4,campfire:4", [
            f"gathering, with {o['forage']} on the ground at the right. {neutre}, looking at it; "
            "bending down; dropping a find in; happy, everything gathered",
            f"resting, {couche}, beside a very small campfire on the right. Looking at the flames; "
            f"{d} toward the warmth; eyes closed; a contented smile. The light on the character does "
            "not change"]),
        ("P17", "play:4,treasure:4", [
            f"playing with {o['play']}. {neutre}, holding it; tossing it a little above the head; "
            "looking up at it; catching it, laughing",
            "finding a small closed wooden chest placed at the right. Seeing it; opening it; amazed "
            "look inside; closing it gently, delighted"]),
    ]


STYLE = """Style: painted storybook illustration, soft brush shading, warm light, thin dark-brown outline, exactly the
style of the reference image. Clean, sharp, high definition, readable at a very small size."""


def commun(p, actuel=False):
    f = FICHES[p]
    qui = f['qui'].replace(LICORNE, LICORNE_ACTUELLE) if actuel else f['qui']
    return f"""Character, identical in every pose: {qui}.
Always with: {f['tenue']}. Nothing appears, disappears or changes from one pose to the next.
{STYLE}
Layout: the whole body is visible in every pose, nothing is cut off. Same character size and same head size in all
the poses. In each row the feet stand on the same invisible horizontal line. Wide empty space between the poses and
between the two rows: no pose touches another one. The character faces right unless told otherwise.
Background: one flat uniform {f['fond']} colour everywhere, including between the legs. No checkerboard, no gradient,
no ground, no cast shadow, no glow, no outline around the character.
Forbidden: any text, letter, number or label; frames or grid lines; hearts, stars, light bulbs, "zzz", sweat drops,
motion lines or any floating symbol; any other character; any object that is not listed."""


def modele(p):
    licorne = famille(p) == "licorne"
    return f"""Using the attached picture as the only reference, draw a character model sheet, in high definition, landscape 16:9.
One single row of four full-body views of the same character, standing in a calm neutral pose, from left to right:
front, three-quarter facing right, exact right profile, exact back.
{commun(p)}""" + ("\nChange compared with the reference: shorter legs, rounder belly and shorter neck, the build of a "
                    "small sturdy pony." if licorne else "") + (
        "\nChange compared with the reference: this is a woman of the same people, with the face and hair described "
        "above and no beard." if FICHES[p].get("depuis") else "")


def une_planche(p, lignes, actuel=False):
    if len(lignes) == 1:
        corps = f"Eight poses, in two rows of four, read left to right then top to bottom: {lignes[0]}."
        boucle = "" if "turnaround" in lignes[0] else ", and pose 8 loops back to pose 1"
    else:
        corps = ("Eight poses, in two rows of four.\n"
                 f"Row 1, four successive poses, left to right: {lignes[0]}.\n"
                 f"Row 2, four successive poses, left to right: {lignes[1]}.")
        boucle = ", and in each row pose 4 leads back to pose 1"
    reference = "picture" if actuel else "model sheet"
    return f"""Using the attached {reference} as the only reference, draw one sprite sheet of this exact character, in high
definition, landscape 16:9. {corps}
Consecutive poses are clearly different from each other{boucle}.
{commun(p, actuel)}"""


def part(p, code):
    """La première pose n'est pas tout à fait à la hauteur debout quand on court ou qu'on vole."""
    if code != "P03":
        return ""
    return " --part " + dict(gnome="0.94", licorne="0.95", olu="0.97").get(famille(p), "1.1")


def ecrit(p, dossier):
    f = FICHES[p]
    bloc = "```"
    t = [f"# {f['nom']} (`{p}`)", "",
         f"Référence à joindre pour la planche modèle : `references/{f.get('depuis', p)}.png`. Ensuite, joindre **seulement** la "
         "planche modèle validée.", "",
         "## P00 : planche modèle", "", bloc + "text", modele(p), bloc, ""]
    for code, etats, lignes in planches(p):
        t += [f"## {code} : {etats.replace(',', ', ')}", "", bloc + "text",
              une_planche(p, lignes), bloc, "",
              bloc + "bash",
              f"python3 outils/planches.py decouper recu/{p}-{code}.png --perso {p} --etats {etats} "
              f"--sortie images/{p}{part(p, code)}", bloc, ""]
    t += ["## Pour finir", "", bloc + "bash",
          f"python3 outils/planches.py deriver --perso {p} --images images/{p}",
          f"python3 outils/planches.py controler --perso {p} --images images/{p} "
          f"--sortie controle/{p}.png --gif controle/{p}.gif",
          f"python3 outils/planches.py assembler --perso {p} --images images/{p} --sortie livrables/{p}.zip",
          bloc, ""]
    (dossier / f"{p}.md").write_text("\n".join(t), encoding="utf-8")


# Les gestes à refaire tout de suite dans les packs en service, et pourquoi.
REPARATIONS = [
    ("gnomeforetf", "P12", "chapeau coupé net au-dessus de la carte ; triangle orange aux pieds quand elle observe"),
    ("gnomemont", "P15", "« TRAIL » écrit en anglais sur le panneau ; pieds coupés"),
    ("licorneciel", "P11", "elle mange une étoile : on dirait un gain du jeu"),
    ("licorneciel", "P15", "nuage coupé net à droite ; pointe de la corne coupée"),
    ("licorneairf", "P11", "elle mange une étoile : on dirait un gain du jeu"),
    ("licorneairf", "P15", "nuage coupé à droite"),
    ("licornebestiaire", "P15", "rocher coupé net à droite"),
    ("licorneneon", "P15", "corne coupée en haut de la caisse"),
    ("licornemer", "P15", "corne coupée en haut du rocher"),
    ("licornemerf", "P02", "le bleu change quand elle marche"),
    ("olu", "P02", "les jambes n'alternent pas"),
    ("olu", "P03", "il court comme il marche"),
]


def reparations(dossier):
    bloc = "```"
    t = ["# Étape 1 : les douze planches qui réparent les packs en service", "",
         "Ici, joindre `references/<personnage>.png` (**pas** de planche modèle) : le geste refait doit ressembler "
         "aux gestes qu'on garde.", ""]
    for p, code, defaut in REPARATIONS:
        etats, lignes = next((e, l) for c, e, l in planches(p) if c == code)
        t += [f"## {FICHES[p]['nom']}, {code}", "", f"Défaut : {defaut}. Joindre `references/{p}.png`.", "",
              bloc + "text", une_planche(p, lignes, actuel=True), bloc, "", bloc + "bash",
              f"python3 outils/planches.py decouper recu/{p}-{code}.png --perso {p} --etats {etats} "
              f"--sortie reparations/{p}{part(p, code)}", bloc, ""]
    t += ["## Remettre les gestes dans les packs", "",
          "Pour chaque personnage : exporter son pack du studio (« Exporter ZIP »), puis :", "",
          bloc + "bash", "python3 outils/planches.py reparer pack-exporte.zip --perso gnomemont "
          "--images reparations/gnomemont --sortie livrables/gnomemont-repare.zip", bloc, "",
          "Importer le ZIP obtenu en **remplaçant** le même pack : les équipes gardent leur mascotte.", ""]
    (dossier / "00-reparations.md").write_text("\n".join(t), encoding="utf-8")


ICONES = Path(__file__).resolve().parents[3] / "data/gl/medias-table/ICONES_A_FAIRE.md"


def icones(dossier):
    noms = re.findall(r"^\| `(GL_icone_\w+)` \| ([^|]+?) \|", ICONES.read_text(encoding="utf-8"), re.M)
    bloc = "```"
    t = [f"# Les {len(noms)} icônes peintes à faire", "",
         "Neuf icônes par image : six images au lieu de quarante-huit. Une seule conversation Gemini, "
         "`references/gemme.png` jointe à **chaque** demande.", ""]
    for i in range(0, len(noms), 9):
        lot = noms[i : i + 9]
        n = i // 9 + 1
        rangs = -(-len(lot) // 3)
        sujets = "\n".join(f"{k + 1}. {x.split(' : ', 1)[-1]}" for k, (_, x) in enumerate(lot))
        t += [f"## I{n}", "", bloc + "text",
              f"""L'image jointe donne le style, et seulement le style : même trait, même lumière, même palette de laiton et de bois.
Dessine {len(lot)} petites icônes peintes, en haute définition, rangées en {rangs} lignes de 3 au plus, lues de gauche à droite puis
de haut en bas :
{sujets}
Chaque icône montre une seule chose, avec un contour franc, lisible à 20 pixels. Toutes ont la même taille. Un large
espace vide les sépare : aucune n'en touche une autre.
Fond : un blanc uni (#FFFFFF) partout. Pas de damier, pas de dégradé, pas d'ombre portée, pas de cadre.
Interdit : tout texte, lettre ou chiffre ; tout visage, œil ou bouche, sauf un œil s'il est demandé ; tout oiseau.""",
              bloc, "", bloc + "bash",
              f"python3 outils/planches.py icones recu/I{n}.png --grille {rangs}x3 --sortie livrables/icones "
              f"--noms {','.join(k for k, _ in lot)}", bloc, ""]
    (dossier / "icones.md").write_text("\n".join(t), encoding="utf-8")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    a.add_argument("--sortie", required=True)
    d = Path(a.parse_args().sortie)
    d.mkdir(parents=True, exist_ok=True)
    for p in FICHES:
        ecrit(p, d)
    reparations(d)
    icones(d)
    print(f"{len(FICHES)} personnages, {len(FICHES) * 18} consignes dans {d}")


if __name__ == "__main__":
    main()
