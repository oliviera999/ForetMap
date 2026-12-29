'use strict';

/**
 * Contrat commun des révisions d'édition (ForetMap : compteur, `lib/editRevision.js` ; G&L :
 * empreinte du contenu, `lib/glEditRevision.js`). Aucune table ici : chaque produit garde les
 * siennes. Un corps peut porter `expected_revision` ; périmée, elle vaut un 409
 * `{ error, code: 'edit_conflict', current_revision }` et rien n'est écrit.
 */

const EDIT_CONFLICT_CODE = 'edit_conflict';
const EDIT_CONFLICT_MESSAGE =
  'Cette fiche a été modifiée par quelqu’un d’autre depuis que vous l’avez ouverte.';

/**
 * Révision attendue lue dans le corps.
 * @returns {number|null|undefined} entier ≥ 0, `null` si absente, `undefined` si invalide
 */
function readExpectedRevision(body) {
  const raw = body && typeof body === 'object' ? body.expected_revision : undefined;
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** Corps sans le champ de contrôle, pour les services qui valident les clés reçues. */
function withoutRevisionField(body) {
  if (!body || typeof body !== 'object' || !('expected_revision' in body)) return body;
  const { expected_revision: _ignored, ...rest } = body;
  return rest;
}

/** Refus d'une révision illisible (400). */
function invalidRevisionError() {
  return { status: 400, body: { error: 'expected_revision invalide' } };
}

/** Refus d'une révision périmée (409). */
function editConflictError(currentRevision) {
  return {
    status: 409,
    body: {
      error: EDIT_CONFLICT_MESSAGE,
      code: EDIT_CONFLICT_CODE,
      current_revision: currentRevision,
    },
  };
}

module.exports = {
  EDIT_CONFLICT_CODE,
  EDIT_CONFLICT_MESSAGE,
  readExpectedRevision,
  withoutRevisionField,
  invalidRevisionError,
  editConflictError,
};
