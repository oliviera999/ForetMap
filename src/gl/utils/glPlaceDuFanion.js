/**
 * Où flotte le fanion qui porte un nom : là où il ne cache le visage d'aucune autre mascotte.
 * Fonctions pures, en px de l'image du plateau au repos, `y` vers le bas.
 */

/** Le visage d'un personnage : la moitié haute de sa silhouette, chapeau et corne compris. */
const VISAGE_BAS = 0.45;
const VISAGE_LARGEUR = 0.9;
/** La hampe monte par pas, jusqu'à deux fois et quart la hauteur du pion. */
const PAS = 0.1;
const HAMPE_MAX = 2.25;
/** Plus que la hampe la plus longue : le côté ne change que si monter ne suffit pas. */
const COUT_DU_COTE = 1.5;

/**
 * Le rectangle du visage d'un pion.
 * @param {{ x: number, pied: number, largeur: number, hauteur: number }} pion milieu et ligne des
 *   pieds
 */
export function visageDuPion({ x, pied, largeur, hauteur }) {
  return {
    gauche: x - (largeur * VISAGE_LARGEUR) / 2,
    droite: x + (largeur * VISAGE_LARGEUR) / 2,
    haut: pied - hauteur,
    bas: pied - hauteur * VISAGE_BAS,
  };
}

/** Surface commune de deux rectangles. */
function recouvrement(a, b) {
  const l = Math.min(a.droite, b.droite) - Math.max(a.gauche, b.gauche);
  const h = Math.min(a.bas, b.bas) - Math.max(a.haut, b.haut);
  return l > 0 && h > 0 ? l * h : 0;
}

/**
 * La hampe et le côté qui cachent le moins de visages ; à égalité, la hampe la plus courte et le
 * côté habituel. Changer de côté coûte plus que monter : le fanion ne saute pas d'un bord
 * à l'autre quand un pion voisin avance.
 *
 * @param {object} options
 * @param {Array<{ vers: 'gauche'|'droite', x: number, largeur: number, hauteur: number }>} options.cotes
 *   côtés possibles, l'habituel d'abord : pied de la hampe et taille du tissu
 * @param {number} options.pied ligne des pieds du pion
 * @param {number} options.pionPx hauteur du pion
 * @param {number} options.hampe hampe habituelle
 * @param {number} options.hampeMax hampe qui touche la bordure peinte du haut
 * @param {Array<ReturnType<typeof visageDuPion>>} options.visages ceux des autres équipes
 * @returns {{ vers: 'gauche'|'droite', hampe: number }}
 */
export function placerLeFanion({ cotes, pied, pionPx, hampe, hampeMax, visages }) {
  const plafond = Math.max(hampe, Math.min(hampeMax, pionPx * HAMPE_MAX));
  let meilleur = null;
  cotes.forEach((cote, i) => {
    for (let h = hampe; h <= plafond + 0.01; h += pionPx * PAS) {
      const tissu = {
        gauche: cote.vers === 'gauche' ? cote.x - cote.largeur : cote.x,
        droite: cote.vers === 'gauche' ? cote.x : cote.x + cote.largeur,
        haut: pied - h,
        bas: pied - h + cote.hauteur,
      };
      const cache = visages.reduce((total, v) => total + recouvrement(tissu, v), 0);
      const cout = (cache / (pionPx * pionPx)) * 100 + (h - hampe) / pionPx + i * COUT_DU_COTE;
      if (!meilleur || cout < meilleur.cout - 1e-9) {
        meilleur = { cout, vers: cote.vers, hampe: h };
      }
    }
  });
  return { vers: meilleur.vers, hampe: meilleur.hampe };
}
