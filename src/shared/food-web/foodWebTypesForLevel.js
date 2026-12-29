import { COLLEGE_INTERACTION_TYPE_ENUM } from '../enums/biodivEnums.js';
import { palierRuleFor, visibilityProfileFor } from '../pedagoVisibilityCore.js';

/**
 * À part de `foodWebProfileModel.js` : le contexte pédagogique la lit dès l'écran de connexion.
 *
 * Types d'interaction montrés dans le réseau trophique. Accepte une étape (`'college'`…) ou
 * l'objet `learner` complet. Au collège : types « scolaires » (`COLLEGE_INTERACTION_TYPE_ENUM`),
 * moins ceux que la règle de palier `foodweb_types_cycle4_only` réserve au cycle 4 (symbiose,
 * compétition masquées en cycle 3, et pour un collégien sans classe connue). Au-delà : tout.
 */
export function foodWebTypesForPedagoLevel(levelOrLearner, allTypes) {
  const list = Array.isArray(allTypes) ? allTypes : [];
  if (visibilityProfileFor(levelOrLearner) !== 'college') return list;
  const hidden = new Set(palierRuleFor('foodweb_types_cycle4_only', levelOrLearner) || []);
  const allowed = new Set(COLLEGE_INTERACTION_TYPE_ENUM.values.filter((type) => !hidden.has(type)));
  return list.filter((t) => allowed.has(String(t || '').trim()));
}
