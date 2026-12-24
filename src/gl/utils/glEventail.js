/**
 * Les pions d'une même case s'écartent en éventail (chantier « corrections visuelles », étape 2) :
 * au départ, quatre pions se superposaient et celui de l'équipe qui joue était caché. Fonction
 * pure, la même à la projection, sur la tablette et sur le compte d'un élève.
 */

/** L'écart d'un pion, en part de sa largeur. */
export const ECART_EVENTAIL = 0.28;

/**
 * Place de chaque pion autour du centre de sa case, en parts de la largeur du pion (`x` vers la
 * droite, `y` vers le haut). Deux pions : côte à côte. Au-delà : deux rangs, celui de derrière un
 * peu plus haut. L'équipe active est toujours au rang de devant, la dernière dessinée.
 *
 * Une équipe seule sur sa case, ou hors du chemin, reste au centre.
 *
 * @param {Array<{ id: number, position_marker_id?: number|null }>} teams dans l'ordre d'affichage
 * @param {number|null} [activeId] équipe qui a la main
 * @returns {Map<number, { x: number, y: number, rang: 0|1 }>} `rang` 1 : devant
 */
export function eventailDesPions(teams, activeId = null) {
  const parCase = new Map();
  for (const t of Array.isArray(teams) ? teams : []) {
    if (t?.id == null || t.position_marker_id == null) continue;
    const cle = Number(t.position_marker_id);
    parCase.set(cle, [...(parCase.get(cle) || []), Number(t.id)]);
  }
  const places = new Map();
  for (const ids of parCase.values()) {
    if (ids.length < 2) continue;
    // L'équipe active en dernier : au rang de devant, et par-dessus ses voisines.
    const ordre = [...ids].sort(
      (a, b) => Number(a === Number(activeId)) - Number(b === Number(activeId)),
    );
    const derriere = ordre.length > 2 ? Math.ceil(ordre.length / 2) : 0;
    const poser = (rangee, rang) => {
      rangee.forEach((id, i) => {
        places.set(id, {
          x: (i * 2 - (rangee.length - 1)) * ECART_EVENTAIL,
          y: rang === 0 ? ECART_EVENTAIL : 0,
          rang,
        });
      });
    };
    poser(ordre.slice(0, derriere), 0);
    poser(ordre.slice(derriere), 1);
  }
  return places;
}
