'use strict';

/**
 * Effets d'une case du plateau G&L, côté serveur.
 *
 * Les cinq fonctions communes au front et au serveur viennent du miroir généré
 * `lib/shared/glMarkerEffectsCore.js` (source ESM : `src/gl/utils/glMarkerEffects.js`,
 * régénérée par `npm run sync:shared-cores`) ; seule la charge utile d'arrivée, propre au
 * moteur du tour, est écrite ici.
 */

const { resolveMarkerEventConfig } = require('./glMarkerEventConfig');
const { resolveTenirCaseEffet, formatTenirCaseEffet } = require('./shared/glTenirCaseEffetCore');
const {
  resolveTeamPeopleKey,
  resolveMarkerEffects,
  formatEffectDeltaSummary,
  formatMarkerEffectSummary,
  hasApplicableMarkerEffects,
} = require('./shared/glMarkerEffectsCore');

/**
 * Charge utile d'arrivée sur une case (`POST …/present-arrival`, moteur du tour).
 * En mode tenir, `effetMecanique` est `null` et `resolvedEffect` porte les deltas appliqués :
 * l'élève ne lit que la vérité du moteur.
 */
function buildMarkerArrivalPayload(marker, team, options = {}) {
  const teamType = team?.type ?? team?.team_type ?? null;
  const eventConfig = resolveMarkerEventConfig(marker);
  if (options?.tenir) {
    const effet = resolveTenirCaseEffet(marker, teamType, options);
    const resolvedEffect = {
      branch: effet.branch,
      label: effet.label,
      deltaPv: effet.healthDelta,
      deltaGems: effet.powerDelta,
      deltaMove: effet.moveDelta,
      passTurn: effet.passTurn,
      unDeAuProchainTour: effet.unDe,
      tonalite: effet.tonalite,
      sentier: effet.sentier,
    };
    return {
      markerId: Number(marker.id),
      label: marker.label,
      description: marker.description,
      eventType: marker.event_type,
      sousBiomeSlug: marker.sous_biome_slug ?? null,
      effetMecanique: null,
      effectSummary: formatTenirCaseEffet(effet, { peripetie: options.peripetie === true }),
      resolvedEffect,
      eventMeta: eventConfig?.eventMeta ?? null,
      hasEffects: effet.applique,
      passTurn: effet.passTurn,
      unDe: effet.unDe,
      tenir: true,
    };
  }
  const resolved = resolveMarkerEffects(marker, teamType);
  return {
    markerId: Number(marker.id),
    label: marker.label,
    description: marker.description,
    eventType: marker.event_type,
    sousBiomeSlug: marker.sous_biome_slug ?? null,
    effetMecanique: marker.effet_mecanique ?? null,
    effectSummary: formatMarkerEffectSummary(marker, teamType),
    resolvedEffect: resolved,
    eventMeta: eventConfig?.eventMeta ?? null,
    hasEffects: hasApplicableMarkerEffects(marker),
    passTurn: Boolean(resolved?.passTurn),
  };
}

module.exports = {
  resolveTeamPeopleKey,
  resolveMarkerEffects,
  formatEffectDeltaSummary,
  formatMarkerEffectSummary,
  hasApplicableMarkerEffects,
  buildMarkerArrivalPayload,
};
