/**
 * Réseau trophique — helpers purs de la vue liste et des formulaires de gestion (sortis de
 * `FoodWebView.jsx`, chantier collège, flux C3).
 */

import {
  DEFAULT_EVIDENCE_LEVEL,
  INTERACTION_TYPES,
  POLLINATION_TYPE,
} from '../../shared/foodWebTypes.js';

export { describeRow, groupRowsByType } from '../../shared/food-web/foodWebRows.js';

/** Formulaire vide d'ajout d'une interaction. */
export const EMPTY_INTERACTION_FORM = Object.freeze({
  fromId: '',
  toId: '',
  type: INTERACTION_TYPES[0],
  description: '',
  evidenceLevel: DEFAULT_EVIDENCE_LEVEL,
  pollinationEfficacy: '',
  sourceRef: '',
});

/**
 * Corps de requête commun à la création et à la modification.
 *
 * L'efficacité de pollinisation n'est envoyée que pour une pollinisation : le serveur refuse
 * la combinaison (une « efficacité » sur une prédation ne veut rien dire), et un champ resté
 * rempli après un changement de type ferait échouer l'enregistrement sans que rien à l'écran
 * ne l'explique.
 */
export function interactionPayload(form) {
  return {
    to_id: form.toId ? Number(form.toId) : null,
    interaction_type: form.type,
    description: form.description.trim() || null,
    evidence_level: form.evidenceLevel || DEFAULT_EVIDENCE_LEVEL,
    pollination_efficacy:
      form.type === POLLINATION_TYPE && form.pollinationEfficacy ? form.pollinationEfficacy : null,
    source_ref: form.sourceRef.trim() || null,
  };
}

/** Formulaire de modification pré-rempli à partir d'une ligne de `/api/food-web`. */
export function editFormFromRow(row) {
  return {
    id: row.id,
    fromId: row.from_id,
    toId: row.to_id == null ? '' : String(row.to_id),
    type: row.interaction_type,
    description: row.description || '',
    evidenceLevel: row.evidence_level || DEFAULT_EVIDENCE_LEVEL,
    pollinationEfficacy: row.pollination_efficacy || '',
    sourceRef: row.source_ref || '',
  };
}

/** Options d'espèces triées par nom (formulaires de gestion). */
export function speciesOptionsFromPlants(plants) {
  return (Array.isArray(plants) ? plants : [])
    .map((p) => ({ id: Number(p.id), name: p.name, emoji: p.emoji || '' }))
    .filter((p) => Number.isFinite(p.id) && p.id > 0)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
}
