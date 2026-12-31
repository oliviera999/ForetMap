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

/** Hauteur du personnage d'un pion (chapeau et corne compris) pour 1 de large. */
export const PION_HAUTEUR = 1.125;
/** Largeur d'un pion : 8 % du plateau au moins, et jamais moins de 36 px. */
const PION_PART_DU_PLATEAU = 0.08;
const PION_MIN_PX = 36;
/** Un pion fait deux cases de large, jusqu'à 72 px : le personnage est haut de 2,25 cases. */
const PION_EN_CASES = 2;
const PION_MAX_PX = 72;
/** À la projection, jamais moins de 56 px : on le lit du fond de la salle. */
const PION_MIN_PROJECTION_PX = 56;
/** L'équipe nommée (celle de l'écran, sinon celle qui joue) : un peu plus grande que les autres. */
export const AGRANDISSEMENT_NOMMEE = 1.15;

/** La largeur d'un pion, proportionnée aux cases ; 0 tant que le plateau n'est pas mesuré. */
export function largeurDuPion({ plateau, diametreDeCase, projection = false }) {
  const largeur = Number(plateau?.largeur) || 0;
  if (!(largeur > 0)) return 0;
  const part = largeur * PION_PART_DU_PLATEAU;
  if (projection) return Math.max(part, PION_MIN_PROJECTION_PX);
  const enCases = diametreDeCase > 0 ? diametreDeCase * PION_EN_CASES : PION_MAX_PX;
  return Math.max(part, PION_MIN_PX, Math.min(PION_MAX_PX, enCases));
}

/** En agrandissant la carte, un personnage ne dépasse pas cette hauteur à l'écran (px). */
const PERSONNAGE_MAX_PX = 96;
/** … et un pion ne grossit jamais plus que cela, si petit soit-il au départ. */
const ZOOM_MAX_DU_PION = 2.5;
const ZOOM_MIN_DU_PION = 1.2;

/**
 * Jusqu'à quel zoom un pion grandit avec la carte (`--gl-pion-zoom-max`) : au-delà, il garde sa
 * taille à l'écran. La carte rognée est déjà agrandie au repos : sans cette borne, quatre pions
 * cachent le départ d'une tablette. À la projection, on lit de loin : la borne haute seule.
 */
export function zoomMaxDuPion({ largeurPx, projection = false }) {
  if (projection || !(largeurPx > 0)) return ZOOM_MAX_DU_PION;
  const voulu = PERSONNAGE_MAX_PX / (largeurPx * PION_HAUTEUR);
  return Math.round(Math.min(ZOOM_MAX_DU_PION, Math.max(ZOOM_MIN_DU_PION, voulu)) * 100) / 100;
}

/** Un dessin plus large que haut ne déborde pas de plus d'un quart de son pion. */
const DESSIN_LARGEUR_MAX = 1.25;

/**
 * Place de l'image d'une mascotte dans son pion : le personnage lui-même (`cadre.dessin`, mesuré
 * par le serveur dans la première image de repos) a la hauteur du pion, ses pieds sur la ligne du
 * bas, son milieu au milieu. L'image entière déborde, sans être coupée : les autres poses gardent
 * leur échelle. Sans mesure (`null`), l'image tient entière dans le pion.
 *
 * @param {{ cadre?: object|null, largeurPx: number, echelle?: number }} options `echelle` : le
 *   `displayScale` du pack, que le moteur applique autour du milieu du bas de l'image
 * @returns {{ largeur: number, hauteur: number, gauche: number, bas: number }|null} en px
 */
export function placeDuDessin({ cadre, largeurPx, echelle = 1 }) {
  const d = cadre?.dessin;
  if (!(largeurPx > 0) || !(d?.h > 0) || !(d?.l > 0) || !(cadre.largeur > 0)) return null;
  const k = Math.min((largeurPx * PION_HAUTEUR) / d.h, (largeurPx * DESSIN_LARGEUR_MAX) / d.l);
  const s = echelle > 0 ? echelle : 1;
  const px = (n) => Math.round(n * 100) / 100;
  return {
    largeur: px((cadre.largeur * k) / s),
    hauteur: px((cadre.hauteur * k) / s),
    gauche: px(largeurPx / 2 - (d.x + d.l / 2) * k + (cadre.largeur * k * (1 - 1 / s)) / 2),
    bas: px(-(cadre.hauteur - d.y - d.h) * k),
  };
}

/** Part du haut de l'image où la peinture porte sa bordure : aucune tête n'y monte. */
export const HAUT_DE_LA_PEINTURE = 0.08;
/** Un pion descend de cette part de sa hauteur au plus : ses pieds restent contre sa case. */
const DESCENTE_MAX = 0.4;
/** Quatre pions sur deux rangs, au départ des mondes 2 à 4 : un peu plus. */
const DESCENTE_MAX_EN_GROUPE = 0.55;

/**
 * De combien descend un pion posé sur une case du haut, pour que sa tête reste dans la peinture
 * (0 partout ailleurs). `piedPx` et `hautPx` : la ligne des pieds et la limite, depuis le haut.
 * `fond` : la hauteur du rang de derrière (`eventailDesPions`) ; tout le groupe descend ensemble.
 */
export function descenteDuPion({ piedPx, hauteurPx, hautPx, fond = 0 }) {
  const manque = hautPx - (piedPx - hauteurPx * (1 + fond));
  if (!(manque > 0)) return 0;
  const max = fond > 0 ? DESCENTE_MAX_EN_GROUPE : DESCENTE_MAX;
  return Math.round(Math.min(manque, hauteurPx * max));
}
