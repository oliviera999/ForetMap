/**
 * Profondeur du vocabulaire de science montré dans G&L : celle de la règle `glossary_depth_max` de
 * ForetMap pour une classe de 6e. G&L ne connaît pas le niveau d'une classe : la 6e est la règle,
 * invité compris. Le prof (MJ, admin) n'a pas de barrière, sauf en « vue joueur », où il voit ce
 * que voit l'élève.
 *
 * Valeur écrite ici : lire la table de visibilité ajoutait 12 Ko au premier écran de la tablette.
 * `tests/glossary-depth-core.test.js` vérifie qu'elle suit la règle partagée.
 */
const PLAYER_DEPTH_MAX = 'base';

/**
 * @param {boolean} [staff] écran du prof
 * @returns {string|null} `null` = tous les niveaux
 */
export function glGlossaryDepthMax(staff = false) {
  return staff ? null : PLAYER_DEPTH_MAX;
}
