/**
 * Le paysage sonore d'un milieu : quels sons de la nature jouent, et lesquels se sont tus
 * (pilote du 28/12/2026 ; `docs/AUDIT_SONS_GL_2026-12-28.md`, § 7.2). Pur, testable ; le crochet
 * `useGlPaysageSonore` les joue, `GLProjectionPaysage` les montre.
 *
 * Un milieu = un fond (le vent, qui ne s'arrête jamais) et quatre sons du vivant, tous d'espèces du
 * jeu (`gl_species`) dans ce milieu. L'idée des sons de la Terre et des sons du vivant vient de
 * Bernie Krause (_The Great Animal Orchestra_, 2012).
 *
 * - **Le voile avance** sur les cases du milieu : à chaque quart recouvert, un son de plus se tait.
 *   Le voile n'a pas de son à lui : il retire.
 * - **Une page tient** : un son revient (ou ne se taira pas).
 * - Rien d'autre n'y touche : une erreur, une question passée, un sort ne font taire aucun son.
 * - Aucun corvidé dans aucun fichier : l'oiseau du jeu reste muet.
 *
 * Provenance et licence des fichiers : `data/gl/audio-pack/PISTES.json`, clés `paysage:…`.
 */
import { sortMarkersByPath } from './glBoardPath.js';

const DOSSIER = '/gl/paysage/foret_caducifoliee';

/**
 * Milieu → paysage. `gain` amène chaque fichier à son volume : − 29 LUFS pour le vent, − 27 pour
 * les crapauds, − 23 pour les trois oiseaux. Les boucles durent 29, 31, 37 et 43 secondes : elles
 * ne retombent pas ensemble. Les sons se taisent dans l'ordre de la liste, du plus diurne au plus nocturne.
 * `credit` : la mention que la licence demande, montrée sous « Volumes ».
 */
export const PAYSAGES = Object.freeze({
  foret_caducifoliee: Object.freeze({
    milieu: 'foret_caducifoliee',
    titre: 'Les sons de la forêt',
    fond: Object.freeze({
      cle: 'vent',
      nom: 'Le vent',
      url: `${DOSSIER}/vent.mp3`,
      gain: 0.63,
      // Le fichier contient 20 s qui se répètent exactement, et 1 s de trop : la boucle tourne au
      // milieu, loin des silences que le MP3 ajoute aux deux bouts.
      boucle: Object.freeze({ debut: 0.5, fin: 20.5 }),
    }),
    sons: Object.freeze([
      Object.freeze({
        cle: 'pic-epeiche',
        nom: 'Pic épeiche',
        url: `${DOSSIER}/pic-epeiche.mp3`,
        gain: 1,
        credit: 'Pic épeiche : Markus Krieger, iNaturalist, CC BY 4.0, extrait modifié',
      }),
      Object.freeze({
        cle: 'merle-noir',
        nom: 'Merle noir',
        url: `${DOSSIER}/merle-noir.mp3`,
        gain: 0.76,
      }),
      Object.freeze({
        cle: 'crapaud-commun',
        nom: 'Crapaud commun',
        url: `${DOSSIER}/crapaud-commun.mp3`,
        gain: 0.45,
        credit: 'Crapaud commun : Eric Nobles, British Library, CC BY 4.0, extrait modifié',
      }),
      Object.freeze({
        cle: 'chouette-hulotte',
        nom: 'Chouette hulotte',
        url: `${DOSSIER}/chouette-hulotte.mp3`,
        gain: 0.8,
      }),
    ]),
  }),
});

const slugDe = (marker) => String(marker?.sous_biome_slug ?? '').trim();

/**
 * Combien de sons le voile a fait taire, sans compter les pages : un par quart du milieu
 * recouvert, dès la première case du quart.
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
 *   classe entend le milieu du chapitre qui a un paysage, même si la caravane en est sortie.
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
 * Quand le paysage s'entend : pendant le jeu et le souffle (il prend la place de la musique), et
 * au camp (sous la musique). Hors tour, à l'ouverture et à la clôture, la musique seule.
 */
export function paysageSEntend({ phase = null, auCamp = false } = {}) {
  return auCamp || phase === 'jeu' || phase === 'souffle';
}
