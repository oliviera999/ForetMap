import { palierRuleFor } from '../../shared/pedagoVisibilityCore.js';

/**
 * Profondeur du vocabulaire de science montré dans G&L : la règle partagée avec ForetMap
 * (`glossary_depth_max`), lue pour une classe de 6e. G&L ne connaît pas le niveau d'une classe :
 * la 6e est la règle, invité compris. Le prof (MJ, admin) n'a pas de barrière, sauf en « vue
 * joueur », où il voit ce que voit l'élève.
 */
const PLAYER_DEPTH_MAX = palierRuleFor('glossary_depth_max', {
  etape: 'college',
  niveau: 'cycle3',
});

/**
 * @param {boolean} [staff] écran du prof
 * @returns {string|null} `null` = tous les niveaux
 */
export function glGlossaryDepthMax(staff = false) {
  return staff ? null : PLAYER_DEPTH_MAX;
}
