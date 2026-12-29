/**
 * Le paysage sonore d'un milieu : quels sons de la nature jouent, et lesquels se sont tus
 * (`docs/AUDIT_SONS_GL_2026-12-28.md`, § 7.2). Pur, testable ; le crochet `useGlPaysageSonore` les
 * joue, `GLProjectionPaysage` les montre.
 *
 * Un milieu = un fond (le vent, qui accompagne chaque passage) et de deux à quatre sons du
 * vivant, tous d'espèces du jeu (`gl_species`) dans ce milieu. Ils passent un par un, de temps à
 * autre, avec la musique (`glPaysageMoteur`). L'idée des sons de la Terre et des sons du vivant
 * vient de Bernie Krause (_The Great Animal Orchestra_, 2012).
 *
 * - **Le voile avance** sur les cases du milieu : un son de plus se tait à chaque
 *   part recouverte (un quart pour quatre sons, un tiers pour trois). Le voile n'a pas de son à
 *   lui : il retire.
 * - **Une page tient** : un son revient (ou ne se taira pas).
 * - Rien d'autre n'y touche : une erreur, une question passée, un sort ne font taire aucun son.
 * - Aucun corvidé dans aucun fichier : l'oiseau du jeu reste muet.
 *
 * Provenance et licence des fichiers : `data/gl/audio-pack/PISTES.json`, clés `paysage:…`.
 */
import { sortMarkersByPath } from './glBoardPath.js';

/** Les mentions que demandent les licences, à la suite du nom de l'auteur. */
const INAT = 'iNaturalist, CC BY 4.0, extrait modifié';
const MUSEE = 'Tierstimmenarchiv Berlin, CC BY-SA 3.0, extrait modifié';

/**
 * Un milieu et ses sons, dans l'ordre où ils se taisent : en gros, du plus diurne au plus nocturne
 * (en toundra, où le jour ou la nuit dure des semaines, l'ordre est un choix du jeu).
 * - fond : `[clé, nom, gain]` ;
 * - son : `[clé, nom, gain, [début, fin] du passage joué (s, neuf secondes au plus), auteur et
 *   mention (si la licence en demande une), mots du nom gardés sur un écran 4:3 (1 par défaut)]`.
 * La clé est le nom du fichier.
 */
function milieu(slug, titre, [cleFond, nomFond, gainFond], sons, dossier = slug) {
  const url = (cle) => `/gl/paysage/${dossier}/${cle}.mp3`;
  return Object.freeze({
    milieu: slug,
    titre,
    fond: Object.freeze({
      cle: cleFond,
      nom: nomFond,
      url: url(cleFond),
      gain: gainFond,
      // Le fichier contient 20 s qui se répètent exactement, et 1 s de trop : la boucle tourne au
      // milieu, loin des silences que le MP3 ajoute aux deux bouts.
      boucle: Object.freeze({ debut: 0.5, fin: 20.5 }),
    }),
    sons: Object.freeze(
      sons.map(([cle, nom, gain, [debut, fin], mention = null, mots = 1]) =>
        Object.freeze({
          cle,
          nom,
          url: url(cle),
          gain,
          // Les cris de l'animal dans le fichier ; le reste (silences, reprises) ne se joue pas.
          passage: Object.freeze({ debut, fin }),
          mots,
          credit: mention && `${nom} : ${mention}`,
        }),
      ),
    ),
  });
}

/**
 * Milieu → paysage. `gain` amène chaque fichier à son volume : autour de − 29 LUFS pour le fond,
 * de − 26 à − 30 pour un son continu ou un milieu calme, de − 22 à − 25 pour un cri bref.
 */
export const PAYSAGES = Object.freeze(
  Object.fromEntries(
    [
      milieu(
        'foret_caducifoliee',
        'Les sons de la forêt',
        ['vent', 'Le vent', 0.63],
        [
          ['pic-epeiche', 'Pic épeiche', 1, [4.5, 7], `Markus Krieger, ${INAT}`],
          ['merle-noir', 'Merle noir', 0.76, [3.5, 11]],
          [
            'crapaud-commun',
            'Crapaud commun',
            0.45,
            [5, 12],
            'Eric Nobles, British Library, CC BY 4.0, extrait modifié',
          ],
          ['chouette-hulotte', 'Chouette hulotte', 0.8, [20.5, 28.5]],
        ],
      ),
      milieu(
        'jungle_afc',
        'Les sons de la jungle',
        ['vent-feuilles', 'Le vent', 0.46],
        [
          // Enregistrement d'un calao à casque jaune, cousin d'Afrique de l'Ouest de celui de la
          // jungle (à casque noir) : l'écran dit « Calao », la mention d'origine garde l'espèce.
          ['calao-a-casque-jaune', 'Calao', 0.56, [3.5, 11], `Hans Lütgens, ${MUSEE}`],
          ['chimpanze-commun', 'Chimpanzé commun', 0.63, [8.5, 16.1]],
          ['elephant-de-foret', 'Éléphant de forêt', 0.63, [5.8, 9.2], `Günter Tembrock, ${MUSEE}`],
        ],
      ),
      milieu(
        'savane',
        'Les sons de la savane',
        ['vent-herbes', 'Le vent', 0.47],
        [
          ['zebre-des-plaines', 'Zèbre des plaines', 0.63, [3.5, 8.2]],
          ['gnou-bleu', 'Gnou bleu', 0.71, [4.8, 9.1], `Jono, ${INAT}`],
          ['lion-d-afrique', 'Lion d’Afrique', 0.79, [11.8, 18.5]],
          ['hyene-tachetee', 'Hyène tachetée', 0.63, [4, 13], `i_c_riddell, ${INAT}`],
        ],
      ),
      milieu(
        'sahara',
        'Les sons du désert',
        ['vent-sable', 'Le vent', 0.71],
        [
          ['sirli-du-desert', 'Sirli du désert', 0.63, [2.5, 10.1], `avocat, ${INAT}`],
          ['dromadaire', 'Dromadaire', 0.63, [7.5, 13], `Günter Tembrock, ${MUSEE}`],
          ['fennec', 'Fennec', 0.5, [10.5, 18], `Günter Tembrock, ${MUSEE}`],
        ],
      ),
      milieu(
        'foret_mediterraneenne',
        'Les sons de la forêt',
        ['vent-pins', 'Le vent', 0.58],
        [
          ['cigale-plebeienne', 'Cigale plébéienne', 0.4, [12.5, 21], `Daniela Costa, ${INAT}`],
          ['cerf-elaphe', 'Cerf élaphe', 0.73, [6.5, 13]],
          ['sanglier', 'Sanglier', 0.56, [5.5, 12], `Yves Bas, ${INAT}`],
          ['grand-duc-d-europe', 'Grand-duc d’Europe', 0.71, [4.5, 7], `Yves Bas, ${INAT}`],
        ],
      ),
      milieu(
        'landes',
        'Les sons de la lande',
        ['vent-lande', 'Le vent', 0.69],
        [
          ['fauvette-pitchou', 'Fauvette pitchou', 0.56, [26.5, 32], `Yves Bas, ${INAT}`],
          ['traquet-patre', 'Traquet pâtre', 0.5, [3.5, 11], `Yves Bas, ${INAT}`],
          ['grouse-rouge', 'Grouse rouge', 0.64, [6.5, 10], `Richard Littauer, ${INAT}`],
          ['engoulevent-d-europe', 'Engoulevent d’Europe', 0.4, [17.5, 25.5]],
        ],
      ),
      milieu(
        'taiga',
        'Les sons de la taïga',
        ['vent-epiceas', 'Le vent', 0.65],
        [
          ['grand-tetras', 'Grand tétras', 0.63, [4.5, 11.1], `Christoph Moning, ${INAT}`, 2],
          ['elan', 'Élan', 0.63, [7.5, 14.5], `Linda Lötjönen, ${INAT}`],
          ['loup-gris', 'Loup gris', 0.56, [5.5, 14.5], `Zoe O., ${INAT}`],
        ],
      ),
      milieu(
        'toundra_ete',
        'Les sons de la toundra',
        ['vent-ete', 'Le vent', 0.67],
        [
          ['renne', 'Renne', 0.45, [5.5, 13], `Günter Tembrock, ${MUSEE}`],
          ['lagopede-alpin', 'Lagopède alpin', 0.64, [5.5, 10], `Karl-Heinz Frommolt, ${MUSEE}`],
          ['renard-polaire', 'Renard polaire', 0.63, [7.8, 15], `Karl-Heinz Frommolt, ${MUSEE}`],
          ['harfang-des-neiges', 'Harfang des neiges', 0.56, [7.5, 15.5], `Hans Lütgens, ${MUSEE}`],
        ],
        'toundra',
      ),
      milieu(
        'toundra_hiver',
        'Les sons de la toundra',
        ['vent-neige', 'Le vent', 0.69],
        [
          ['boeuf-musque', 'Bœuf musqué', 0.56, [19.8, 24], `Günter Tembrock, ${MUSEE}`, 2],
          ['renard-polaire', 'Renard polaire', 0.63, [7.8, 15], `Karl-Heinz Frommolt, ${MUSEE}`],
        ],
        'toundra',
      ),
    ].map((p) => [p.milieu, p]),
  ),
);

const slugDe = (marker) => String(marker?.sous_biome_slug ?? '').trim();

/**
 * Combien de sons le voile a fait taire, sans compter les pages : un par part du milieu
 * recouverte, dès la première case de la part. Il y a autant de parts que de sons.
 * @param {object[]} markers les cases du chapitre
 * @param {string} milieu slug du milieu
 * @param {number} voile rang de la dernière case recouverte (−1 : aucune)
 * @param {number} total nombre de sons du milieu
 */
export function sonsRetiresParLeVoile(markers, milieu, voile, total) {
  let cases = 0;
  let recouvertes = 0;
  sortMarkersByPath(Array.isArray(markers) ? markers : []).forEach((m, rang) => {
    if (slugDe(m) !== milieu) return;
    cases += 1;
    if (rang <= Number(voile)) recouvertes += 1;
  });
  return cases ? Math.ceil((total * recouvertes) / cases) : 0;
}

/**
 * Le paysage du moment, ou `null` si le milieu n'en a pas.
 * @param {{ biomeSlug?: string|null, markers?: object[], voile?: number, tenues?: number,
 *   auCamp?: boolean }} entree `biomeSlug` : le milieu de la case la plus avancée ; au camp, la
 *   classe entend ce milieu-là, ou le premier du chapitre qui a un paysage.
 * @returns {{ milieu: string, titre: string, fond: object, sons: (object & { sEntend: boolean })[] }|null}
 */
export function paysageDuMoment({
  biomeSlug = null,
  markers = [],
  voile = -1,
  tenues = 0,
  auCamp = false,
} = {}) {
  let paysage = PAYSAGES[String(biomeSlug || '')] || null;
  if (!paysage && auCamp) {
    paysage = (Array.isArray(markers) ? markers : []).map((m) => PAYSAGES[slugDe(m)]).find(Boolean);
  }
  if (!paysage) return null;
  const total = paysage.sons.length;
  const retires = sonsRetiresParLeVoile(markers, paysage.milieu, voile, total);
  const tus = Math.max(0, retires - Math.max(0, Math.floor(Number(tenues) || 0)));
  return {
    milieu: paysage.milieu,
    titre: paysage.titre,
    fond: paysage.fond,
    sons: paysage.sons.map((son, i) => ({ ...son, sEntend: i >= tus })),
  };
}

/**
 * Quand le paysage s'entend, avec la musique : pendant le jeu et le souffle, et au camp. Hors tour, à l'ouverture et à la clôture, la musique seule.
 */
export function paysageSEntend({ phase = null, auCamp = false } = {}) {
  return auCamp || phase === 'jeu' || phase === 'souffle';
}
