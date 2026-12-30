/**
 * La taille des cases du chemin, bornée par l'écart réel entre cases voisines (audit d'interface
 * du 30/12/2026, B3). Fonctions pures : les cases sont en % de l'image, le plateau en px à l'écran
 * au repos ; le zoom agrandit ensuite le calque entier, donc l'écart et la case ensemble.
 */

/**
 * La pierre gravée remplit 94 % de son image (ombre et bord transparent autour) : l'image peut
 * dépasser l'écart de 6 %, deux pierres voisines se touchent alors sans se recouvrir.
 */
export const DEPASSEMENT_IMAGE = 1.06;
/** Deux cases posées presque au même point (erreur de saisie) : jamais moins de cette part. */
const PART_MIN = 0.6;

const mediane = (valeurs) => [...valeurs].sort((a, b) => a - b)[Math.floor(valeurs.length / 2)];

/**
 * L'écart de chaque case à sa plus proche voisine, en px.
 * @param {Array<{ x_pct: number, y_pct: number }>} markers
 * @param {{ largeur: number, hauteur: number }} plateau image affichée, en px
 * @returns {number[]} dans l'ordre des cases ; vide si le plateau n'est pas mesuré ou s'il y a
 *   moins de deux cases
 */
export function ecartsEntreCases(markers, { largeur, hauteur } = {}) {
  const cases = Array.isArray(markers) ? markers : [];
  if (cases.length < 2 || !(largeur > 0) || !(hauteur > 0)) return [];
  const points = cases.map((m) => [
    (Number(m?.x_pct) / 100) * largeur,
    (Number(m?.y_pct) / 100) * hauteur,
  ]);
  return points.map((p, i) =>
    points.reduce((min, q, j) => {
      const d = i === j ? Infinity : Math.hypot(p[0] - q[0], p[1] - q[1]);
      return d < min ? d : min;
    }, Infinity),
  );
}

/**
 * Le plus grand diamètre de chaque case, en px à l'écran. Les cases ont presque toutes la même
 * taille (l'écart médian) ; seule une case plus serrée que les autres est plus petite. La taille
 * réglée (repères, écran tactile, « taille du texte ») s'applique tant qu'elle tient dessous.
 *
 * @returns {{ commun: number, parCase: Map<number, number> }} `commun` 0 : rien à borner
 */
export function diametresMaxDesCases(markers, plateau) {
  const ecarts = ecartsEntreCases(markers, plateau);
  if (!ecarts.length || !ecarts.every(Number.isFinite)) return { commun: 0, parCase: new Map() };
  const commun = mediane(ecarts) * DEPASSEMENT_IMAGE;
  return {
    commun,
    parCase: new Map(
      ecarts.map((ecart, i) => [
        Number(markers[i].id),
        Math.min(commun, Math.max(ecart * DEPASSEMENT_IMAGE, commun * PART_MIN)),
      ]),
    ),
  };
}

/** Largeur d'un pion : 7 % du plateau au moins, et jamais moins de 32 px. */
const PION_PART_DU_PLATEAU = 0.07;
const PION_MIN_PX = 32;
/** Un pion fait 1,8 case de large, jusqu'à 64 px (la taille d'avant). */
const PION_EN_CASES = 1.8;
const PION_MAX_PX = 64;
/** À la projection, jamais moins de 48 px : on le lit du fond de la salle. */
const PION_MIN_PROJECTION_PX = 48;

/** La largeur d'un pion, proportionnée aux cases ; 0 tant que le plateau n'est pas mesuré. */
export function largeurDuPion({ plateau, diametreDeCase, projection = false }) {
  const largeur = Number(plateau?.largeur) || 0;
  if (!(largeur > 0)) return 0;
  const part = largeur * PION_PART_DU_PLATEAU;
  if (projection) return Math.max(part, PION_MIN_PROJECTION_PX);
  const enCases = diametreDeCase > 0 ? diametreDeCase * PION_EN_CASES : PION_MAX_PX;
  return Math.max(part, PION_MIN_PX, Math.min(PION_MAX_PX, enCases));
}
