'use strict';

/**
 * Noyau partagé de composition d'équipes (`lib/shared/teamCompositionCore.js`) : tirages figés
 * à graine égale (Gnomes & Licornes compris), et termes de coût propres à un produit.
 */
require('./helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const core = require('../lib/shared/teamCompositionCore');
const gl = require('../lib/gl/teamComposition');

const POOL = Array.from({ length: 11 }, (_, i) => ({ playerId: i + 1 }));

/** Valeurs relevées sur le moteur d'avant l'extraction : elles ne doivent pas bouger. */
const TIRAGES_G_ET_L = {
  random: [
    [10, 2, 4, 8],
    [3, 7, 11],
    [9, 5, 1, 6],
  ],
  random_memory: [
    [10, 2, 4, 8],
    [3, 7, 11],
    [9, 5, 1, 6],
  ],
  mixed: [
    [4, 9, 2, 8],
    [3, 7, 11],
    [10, 5, 1, 6],
  ],
  roles: [
    [7, 9, 2, 4],
    [8, 10, 11],
    [3, 5, 1, 6],
  ],
  homogeneous: [
    [10, 9, 11, 8],
    [7, 4, 2],
    [3, 5, 1, 6],
  ],
};

test('à graine égale, les résultats de Gnomes & Licornes sont ceux d’avant l’extraction', () => {
  const profiles = new Map(
    POOL.map(({ playerId }) => [
      playerId,
      {
        composite: playerId / 11,
        role: gl.TEAM_ROLES[playerId % 4],
        hearts: playerId % 3,
        gems: playerId % 2,
      },
    ]),
  );
  const draw = (recipe) =>
    gl.computeComposition({
      players: POOL,
      teamCount: 3,
      weights: gl.resolveWeights(recipe, { vitality: 1 }),
      profiles,
      pairHistory: new Map([
        ['1-2', 1],
        ['3-4', 0.8],
      ]),
      locks: { together: [[1, 5]], apart: [[2, 3]] },
      vitalityFloor: 6,
      rng: gl.createSeededRng(gl.seedFromLabel('brume-4172')),
    });
  assert.deepEqual(
    Object.fromEntries(gl.ENGINE_RECIPES.map((r) => [r, draw(r).slots])),
    TIRAGES_G_ET_L,
  );
});

test('le noyau ne connaît ni peuple, ni rôle, ni vitalité', () => {
  const { raw } = core.scoreComposition({ slots: [[1, 2], [3]] });
  assert.deepEqual(Object.keys(raw), ['size', 'repeat', 'inter', 'intra', 'lockViolations']);
});

test('un terme propre à un produit pèse dans la recherche', () => {
  // Coût 1 par équipe sans « capitaine » (identifiants 1 à 3) : trois équipes, un chacune.
  const captains = {
    key: 'captains',
    cost: (team) => (team.some((id) => id <= 3) ? 0 : 1),
  };
  for (let seed = 1; seed <= 20; seed += 1) {
    const { slots, raw } = core.computeComposition({
      players: POOL,
      teamCount: 3,
      weights: { size: 1, captains: 1 },
      profiles: new Map(),
      extraTerms: [captains],
      rng: core.createSeededRng(seed),
    });
    assert.equal(raw.captains, 0, `graine ${seed}`);
    assert.deepEqual(slots.map((s) => s.length).sort(), [3, 4, 4]);
  }
});
