/**
 * Statut UICN (Liste rouge) pédagogique des fiches biodiversité (UI).
 * Aligné sur l’ENUM SQL `plants.iucn_status` ; valeurs et libellés viennent du
 * référentiel partagé, comme `lib/plantIucnStatus.js`.
 */

import { IUCN_STATUS_ENUM } from '../shared/enums/biodivEnums.js';

export const IUCN_STATUS_VALUES = IUCN_STATUS_ENUM.values;

export const IUCN_STATUS_LABELS = IUCN_STATUS_ENUM.labels;

const IUCN_STATUS_SET = new Set(IUCN_STATUS_VALUES);
/** Code en tête d’un libellé (« VU — Vulnérable »). */
const IUCN_CODE_PREFIX = new RegExp(`^(${IUCN_STATUS_VALUES.join('|')})\\b`);

export function normalizeIucnStatus(value) {
  if (value == null) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  const upper = raw.toUpperCase();
  if (IUCN_STATUS_SET.has(upper)) return upper;
  const codePrefix = upper.match(IUCN_CODE_PREFIX);
  return codePrefix ? codePrefix[1] : '';
}

export function iucnStatusLabel(value) {
  const canonical = normalizeIucnStatus(value);
  return canonical ? IUCN_STATUS_LABELS[canonical] : '';
}

export function iucnStatusBadgeLabel(value) {
  const canonical = normalizeIucnStatus(value);
  return canonical ? `UICN ${canonical}` : '';
}
