/**
 * Le cadrage du plateau : quelle part de la peinture peut sortir du cadre pour que la carte le
 * remplisse. Fonctions PURES (aucun React, aucune mesure du DOM) ; tout est en % de l'image, les
 * boîtes en px.
 *
 * Les quatre plateaux portent, dans leur image, une bordure de pierre peinte, une plaque de titre
 * et (plateaux 1 à 3) une bande transparente à droite et en bas : 9 à 17 % de la surface sans rien
 * à jouer. `CADRES_PEINTS` dit où finit cette bordure. Un plateau inconnu, ou une image déposée
 * par le prof (`map_image_url`), garde son image entière.
 */

/**
 * Bords de la peinture utile, en % de l'image (mesurés sur `data/gl/medias-mondes`). Le haut
 * s'arrête sous la plaque de titre, qui descend plus bas que la bordure.
 */
export const CADRES_PEINTS = Object.freeze({
  1: Object.freeze({ x0: 4.4, y0: 10.2, x1: 94.4, y1: 90.4 }),
  2: Object.freeze({ x0: 3.9, y0: 12.5, x1: 94.6, y1: 91.6 }),
  3: Object.freeze({ x0: 4.3, y0: 12.5, x1: 94.6, y1: 91.6 }),
  4: Object.freeze({ x0: 2.9, y0: 9.9, x1: 97.1, y1: 94.5 }),
});

export const IMAGE_ENTIERE = Object.freeze({ x0: 0, y0: 0, x1: 100, y1: 100 });

/** Une case déborde de son centre : sa pierre, son pion et son fanion doivent rester visibles. */
const MARGE_DE_CASE = 4;

/**
 * La part de l'image qui doit rester visible : la peinture sans sa bordure, élargie si une case
 * s'en approche (un prof peut déplacer une case dans l'éditeur).
 * @param {{ plateau?: number|null, imageDeposee?: boolean, markers?: Array<object> }} options
 * @returns {{ x0: number, y0: number, x1: number, y1: number }}
 */
export function zoneUtile({ plateau, imageDeposee = false, markers = [] } = {}) {
  const cadre = imageDeposee ? null : CADRES_PEINTS[Number(plateau)];
  if (!cadre) return IMAGE_ENTIERE;
  const zone = { ...cadre };
  for (const m of Array.isArray(markers) ? markers : []) {
    const x = Number(m?.x_pct);
    const y = Number(m?.y_pct);
    if (m?.x_pct == null || m?.y_pct == null || !Number.isFinite(x) || !Number.isFinite(y))
      continue;
    zone.x0 = Math.max(0, Math.min(zone.x0, x - MARGE_DE_CASE));
    zone.y0 = Math.max(0, Math.min(zone.y0, y - MARGE_DE_CASE));
    zone.x1 = Math.min(100, Math.max(zone.x1, x + MARGE_DE_CASE));
    zone.y1 = Math.min(100, Math.max(zone.y1, y + MARGE_DE_CASE));
  }
  return zone;
}

/** Le rapport largeur / hauteur de la zone utile, pour donner sa forme à un cadre. */
export function rapportUtile(zone, image) {
  const l = ((zone.x1 - zone.x0) / 100) * (Number(image?.largeur) || 0);
  const h = ((zone.y1 - zone.y0) / 100) * (Number(image?.hauteur) || 0);
  return l > 0 && h > 0 ? l / h : 0;
}

/**
 * De combien agrandir l'image, posée en `contain` (`fit`, en px) dans son cadre.
 *
 * - `entiere` : la zone utile tient tout entière et touche deux bords du cadre ;
 * - `remplie` : la zone utile couvre le cadre, plus aucune bande vide ; ce qui dépasse se fait
 *   glisser. `rognageMax` borne l'agrandissement par rapport à `entiere` (un cadre debout ne doit
 *   pas réduire la carte à un trou de serrure).
 *
 * @param {{ cadre: { w: number, h: number }, fit: { width: number, height: number },
 *   zone: object, rognageMax?: number }} options
 * @returns {{ entiere: number, remplie: number }} facteurs (≥ 1) ; 1 et 1 sans mesure
 */
export function echellesDeCadrage({ cadre, fit, zone, rognageMax = Infinity }) {
  const w = Number(cadre?.w) || 0;
  const h = Number(cadre?.h) || 0;
  const l = ((zone.x1 - zone.x0) / 100) * (Number(fit?.width) || 0);
  const ht = ((zone.y1 - zone.y0) / 100) * (Number(fit?.height) || 0);
  if (!(w > 0) || !(h > 0) || !(l > 0) || !(ht > 0)) return { entiere: 1, remplie: 1 };
  const entiere = Math.max(1, Math.min(w / l, h / ht));
  const couvre = Math.max(w / l, h / ht);
  return { entiere, remplie: Math.max(entiere, Math.min(couvre, entiere * rognageMax)) };
}

/**
 * Le point de l'image (en %) à mettre au centre du cadre : le plus près possible de `cible` (le
 * pion suivi), sans montrer la bordure peinte tant que la zone utile suffit à couvrir le cadre.
 *
 * @param {{ cadre: { w: number, h: number }, fit: { width: number, height: number },
 *   zone: object, echelle: number, cible?: { xp: number, yp: number }|null }} options
 * @returns {{ xp: number, yp: number }}
 */
export function centreDeCadrage({ cadre, fit, zone, echelle, cible = null }) {
  const axe = (debut, fin, taillePx, cadrePx, voulu) => {
    const milieu = (debut + fin) / 2;
    const image = taillePx * echelle;
    if (!(image > 0) || !(cadrePx > 0)) return milieu;
    const demi = ((cadrePx / image) * 100) / 2;
    if (demi * 2 >= fin - debut || !Number.isFinite(voulu)) return milieu;
    return Math.max(debut + demi, Math.min(fin - demi, voulu));
  };
  return {
    xp: axe(zone.x0, zone.x1, Number(fit?.width), Number(cadre?.w), Number(cible?.xp ?? NaN)),
    yp: axe(zone.y0, zone.y1, Number(fit?.height), Number(cadre?.h), Number(cible?.yp ?? NaN)),
  };
}
