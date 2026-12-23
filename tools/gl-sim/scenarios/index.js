'use strict';

/**
 * Scénarios du banc (§ 7.4). Un scénario = `{ id, description, classe, effectif, surface,
 * plateaux, seances, reglages, profil?, composition?, parallele?, personas?, prof?,
 * assertions?, crochets? }`. Les variantes de grille et les scénarios composés (`equilibrage`,
 * `badges`, `regression-7nov`) sont décrits dans leurs fichiers.
 */

const base = require('./base');
const equilibrage = require('./equilibrage');
const badges = require('./badges');
const regression = require('./regression-7nov');
const tabletteParallele = require('./tablette-parallele');
const ensembleUnifie = require('./ensemble-unifie');
const multiAppareils = require('./multi-appareils');
const uneMonnaie = require('./une-monnaie');
const trameEquipe = require('./trame-equipe');
const uneVoie = require('./une-voie');

const SCENARIOS = Object.freeze([
  ...base.SCENARIOS,
  equilibrage,
  badges,
  regression,
  tabletteParallele,
  ensembleUnifie,
  multiAppareils,
  uneMonnaie,
  trameEquipe,
  uneVoie,
]);

function trouverScenario(id) {
  return SCENARIOS.find((s) => s.id === String(id)) || null;
}

function listerScenarios() {
  return SCENARIOS.map((s) => ({ id: s.id, description: s.description }));
}

module.exports = { SCENARIOS, trouverScenario, listerScenarios };
