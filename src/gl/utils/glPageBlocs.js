import { decouperEnPhrases } from '../../shared/glPagePhrasesCore.js';

/**
 * Une page de Sélène, prête à se dérouler (chantier « pages », lot feuille-1, `DEC-168`).
 *
 * - **Paragraphes** : les phrases de `glPagePhrasesCore` (les mêmes que le serveur), rangées dans
 *   les paragraphes du texte. La mise en page ne dépend pas de ce que l'on touche : la page se
 *   rend toujours phrase par phrase, boutons ou non.
 * - **Blocs** : ce que découvre un toucher de « Dérouler la suite ». Les paragraphes courts se
 *   regroupent ; une page brève vient d'un bloc ; cinq blocs au plus.
 */

/** Une page plus courte vient d'un bloc. */
export const PAGE_D_UN_BLOC = 400;
/** Blocs d'une page, au plus : le premier est là en ouvrant, les autres se déroulent. */
export const BLOCS_MAX = 5;
/** Un bloc plus court en rejoint un autre. */
const BLOC_MIN = 180;

const SAUT_DE_PARAGRAPHE = /(\n[^\S\n]*\n\s*)/;
const MOT = /[\p{L}\p{N}]/u;

/**
 * @param {unknown} texte
 * @returns {Array<{ segments: Array<{ index: number, brut: string, tete: boolean }>, filet: boolean }>}
 *   `tete` : le premier morceau de sa phrase (une page de deux phrases reste entière, même sur
 *   plusieurs paragraphes) ; `filet` : un paragraphe sans mot (« *** »)
 */
export function paragraphesDeLaPage(texte) {
  const paragraphes = [];
  let courant = [];
  const fermer = () => {
    if (!courant.length) return;
    paragraphes.push({ segments: courant, filet: !courant.some((s) => MOT.test(s.brut)) });
    courant = [];
  };
  for (const { index, brut } of decouperEnPhrases(texte)) {
    let tete = true;
    brut.split(SAUT_DE_PARAGRAPHE).forEach((morceau, i) => {
      if (i % 2 === 1) fermer();
      else if (morceau.trim()) {
        courant.push({ index, brut: morceau, tete });
        tete = false;
      }
    });
  }
  fermer();
  return paragraphes;
}

const longueur = (paragraphes) =>
  paragraphes.reduce((n, p) => n + p.segments.reduce((m, s) => m + s.brut.length, 0), 0);

/**
 * Regroupe les paragraphes en blocs à dérouler : un par paragraphe, sauf les courts, qui rejoignent
 * le plus court de leurs voisins ; de même au-delà de `BLOCS_MAX`.
 * @template {{ segments: Array<{ brut: string }> }} P
 * @param {P[]} paragraphes
 * @returns {P[][]}
 */
export function blocsDeLaPage(paragraphes) {
  if (!paragraphes.length) return [];
  if (longueur(paragraphes) < PAGE_D_UN_BLOC) return [paragraphes];
  const blocs = paragraphes.map((p) => [p]);
  while (blocs.length > 1) {
    const tailles = blocs.map(longueur);
    const petit = tailles.indexOf(Math.min(...tailles));
    if (blocs.length <= BLOCS_MAX && tailles[petit] >= BLOC_MIN) break;
    const versLeHaut =
      petit === blocs.length - 1 || (petit > 0 && tailles[petit - 1] <= tailles[petit + 1]);
    const premier = versLeHaut ? petit - 1 : petit;
    blocs.splice(premier, 2, [...blocs[premier], ...blocs[premier + 1]]);
  }
  return blocs;
}
