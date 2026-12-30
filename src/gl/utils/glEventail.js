/**
 * Les pions d'une même case s'écartent en éventail (chantier « corrections visuelles », étape 2) :
 * au départ, quatre pions se superposaient et celui de l'équipe qui joue était caché. Fonction
 * pure, la même à la projection, sur la tablette et sur le compte d'un élève.
 */

/** L'écart d'un pion, en part de sa largeur : assez pour lire quatre pions et quatre fanions. */
export const ECART_EVENTAIL = 0.38;

/**
 * Place de chaque pion autour du centre de sa case, en parts de la largeur du pion (`x` vers la
 * droite, `y` vers le haut). Deux pions : côte à côte. Au-delà : deux rangs, celui de derrière un
 * peu plus haut. L'équipe active est toujours au rang de devant, la dernière dessinée ; celle de
 * l'écran y est aussi. Le fanion qui porte un nom (celle de l'écran, sinon l'active) est au bout
 * de son rang, du côté où il flotte : il ne couvre pas les fanions des autres.
 *
 * Une équipe seule sur sa case, ou hors du chemin, reste au centre.
 *
 * @param {Array<{ id: number, position_marker_id?: number|null }>} teams dans l'ordre d'affichage
 * @param {number|null} [activeId] équipe qui a la main
 * @param {{ ecranId?: number|null, versLaGauche?: (markerId: number) => boolean }} [options]
 *   équipe de l'écran ; cases dont les fanions flottent vers la gauche
 * @returns {Map<number, { x: number, y: number, rang: 0|1, fond: number }>} `rang` 1 : devant ;
 *   `fond` : hauteur du rang de derrière, la même pour tout le groupe (0 : un seul rang)
 */
export function eventailDesPions(
  teams,
  activeId = null,
  { ecranId = null, versLaGauche = null } = {},
) {
  const parCase = new Map();
  for (const t of Array.isArray(teams) ? teams : []) {
    if (t?.id == null || t.position_marker_id == null) continue;
    const cle = Number(t.position_marker_id);
    parCase.set(cle, [...(parCase.get(cle) || []), Number(t.id)]);
  }
  const places = new Map();
  // En dernier (rang de devant, au bout) : l'équipe active, puis celle de l'écran.
  const poids = (id) =>
    (activeId != null && id === Number(activeId) ? 1 : 0) +
    (ecranId != null && id === Number(ecranId) ? 2 : 0);
  for (const [markerId, ids] of parCase) {
    if (ids.length < 2) continue;
    const sens = versLaGauche?.(markerId) ? -1 : 1;
    const ordre = [...ids].sort((a, b) => poids(a) - poids(b));
    const derriere = ordre.length > 2 ? Math.ceil(ordre.length / 2) : 0;
    const poser = (rangee, rang) => {
      rangee.forEach((id, i) => {
        places.set(id, {
          x: (i * 2 - (rangee.length - 1)) * ECART_EVENTAIL * sens || 0,
          y: rang === 0 ? ECART_EVENTAIL : 0,
          rang,
          fond: derriere > 0 ? ECART_EVENTAIL : 0,
        });
      });
    };
    poser(ordre.slice(0, derriere), 0);
    poser(ordre.slice(derriere), 1);
  }
  return places;
}
