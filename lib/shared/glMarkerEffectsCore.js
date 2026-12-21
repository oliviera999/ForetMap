/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/gl/utils/glMarkerEffects.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Effets d'une case du plateau G&L (branche par peuple, deltas, résumé affiché).
 *
 * Source de vérité : ce module ESM. Miroir CJS `lib/shared/glMarkerEffectsCore.js`, généré par
 * `npm run sync:shared-cores` (enchaîné par le build) ; `lib/glMarkerEffects.js` le réexporte
 * et y ajoute la charge utile d'arrivée, propre au serveur.
 */
const { isEffectMarker } = require('./glMarkerEventConfigCore');
const {
  peopleKeyOf,
  resolveMarkerBranchCore,
  resolveTenirCaseEffet,
  formatTenirCaseEffet,
} = require('./glTenirCaseEffetCore');

function resolveTeamPeopleKey(teamType) {
  return peopleKeyOf(teamType);
}

function resolveMarkerEffects(marker, teamType) {
  return resolveMarkerBranchCore(marker, teamType);
}

function formatEffectDeltaSummary(effect) {
  if (!effect) return '';
  const parts = [];
  if (effect.deltaPv) {
    parts.push(
      `${effect.deltaPv > 0 ? '+' : ''}${effect.deltaPv} cœur${Math.abs(effect.deltaPv) > 1 ? 's' : ''}`,
    );
  }
  if (effect.deltaGems) {
    parts.push(
      `${effect.deltaGems > 0 ? '+' : ''}${effect.deltaGems} gemme${Math.abs(effect.deltaGems) > 1 ? 's' : ''}`,
    );
  }
  if (effect.deltaMove) {
    parts.push(
      `${effect.deltaMove > 0 ? '+' : ''}${effect.deltaMove} case${Math.abs(effect.deltaMove) > 1 ? 's' : ''}`,
    );
  }
  if (effect.passTurn) parts.push('passe le tour');
  return parts.join(', ');
}

/**
 * Résumé de l'effet d'une case pour une équipe.
 *
 * - Jeu classique (sans option `tenir`) : texte d'auteur `effet_mecanique` + libellé de la
 *   branche + deltas, inchangé.
 * - **Mode « Tenir à deux »** (`options.tenir`) : le texte est **calculé depuis l'effet
 *   réellement appliqué** (`src/shared/glTenirCaseEffetCore.js`) et n'est jamais lu dans
 *   `effet_mecanique`, champ d'auteur réservé au studio de plateau.
 *
 * @param {object} marker
 * @param {string|null} teamType
 * @param {{ tenir?: boolean, casesPositives?: string, sentierActif?: boolean, peripetie?: boolean }} [options]
 */
function formatMarkerEffectSummary(marker, teamType, options = {}) {
  if (options?.tenir) {
    return formatTenirCaseEffet(resolveTenirCaseEffet(marker, teamType, options), {
      peripetie: options.peripetie === true,
    });
  }
  const lines = [];
  const mecanique = String(marker?.effet_mecanique || '').trim();
  if (mecanique) lines.push(mecanique);

  const resolved = resolveMarkerEffects(marker, teamType);
  if (resolved?.label) lines.push(resolved.label);
  const deltaText = formatEffectDeltaSummary(resolved);
  if (deltaText && !lines.some((l) => l.includes(deltaText))) {
    lines.push(deltaText);
  }
  return lines.filter(Boolean).join(' — ');
}

function hasApplicableMarkerEffects(marker) {
  if (!marker) return false;
  if (String(marker.effet_mecanique || '').trim()) return true;
  return isEffectMarker(marker);
}

function shouldPresentMarkerOnArrival(marker) {
  if (!marker) return false;
  return isEffectMarker(marker) || hasApplicableMarkerEffects(marker);
}

module.exports = {
  resolveTeamPeopleKey,
  resolveMarkerEffects,
  formatEffectDeltaSummary,
  formatMarkerEffectSummary,
  hasApplicableMarkerEffects,
  shouldPresentMarkerOnArrival,
};
