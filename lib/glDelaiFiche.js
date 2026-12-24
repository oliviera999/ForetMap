'use strict';

/**
 * « Tenir à deux » — délai d'attente après une mauvaise réponse à une fiche (ensemble unifié,
 * M23). Le conditionnement « marquer comme acquis » pose un verrou de nouvelle tentative
 * (`lib/learningGatingCooldown.js`).
 *
 * Quand le mode « Tenir » est actif, le réglage `gameplay.tenir_delai_fiche_secondes` (défaut 0)
 * prime sur toutes les couches de la politique de conditionnement G&L : à 0, plus aucun délai,
 * et « Seconde chance » n'a plus d'objet. Une valeur > 0 est le délai exact, en secondes
 * (`DEC-193` : dix minutes) ; ForêtMap, lui, compte en heures entières.
 */

const { getGameplaySettings } = require('./glSettings');

/**
 * Secondes imposées au conditionnement G&L, ou `null` quand le mode « Tenir » est coupé (la
 * politique de conditionnement s'applique alors telle quelle). Même calcul que
 * `lib/glSettings.js › getGlGatingSiteSettings`, servi au moteur.
 * @returns {Promise<number|null>}
 */
async function delaiFicheForceSecondes() {
  const gameplay = await getGameplaySettings();
  if (gameplay?.tenirEnabled !== true) return null;
  return Math.max(0, Math.trunc(Number(gameplay.tenirDelaiFicheSecondes) || 0));
}

/** Un délai est-il en vigueur pour les fiches G&L ? (`true` hors mode « Tenir » : inconnu ici.) */
async function delaiFicheActif() {
  const force = await delaiFicheForceSecondes();
  return force == null ? true : force > 0;
}

module.exports = { delaiFicheForceSecondes, delaiFicheActif };
