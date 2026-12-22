'use strict';

/**
 * Le prologue, cœur pur `src/shared/glPrologueCore.js` (chantier « pages », lot voies-1, étape 5,
 * DEC-167) : chaque page la veille de s'en servir, la table cumulée, le camp.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../lib/shared/glPrologueCore');
const { ESCALIER_DERNIERE_SEANCE } = require('../lib/shared/glTenirEscalierCore');
const { seanceParJours } = require('../lib/glEscalier');

const IV = (n) => `ep-IV-0${n}`;

test('huit pages, chacune une seule fois, la huitième au camp seulement', () => {
  assert.equal(core.PROLOGUE_PAGES.length, 8);
  assert.deepEqual([...core.PROLOGUE_PAGES].sort(), [1, 2, 3, 4, 5, 6, 7, 8].map(IV));
  assert.ok(!core.pagesDuPrologue({ seance: 99 }).includes(IV(8)));
  assert.equal(core.pagesDuPrologue({ auCamp: true }).at(-1), IV(8));
});

test('marche par marche : 01, 05, 02 et 03, 06, 04, 07 — cumulé, dans l’ordre d’arrivée', () => {
  const attendu = [[1], [5], [2, 3], [6], [4], [7]].map((l) => l.map(IV));
  attendu.forEach((pages, i) => {
    assert.deepEqual(core.pagesDuPrologue({ seance: i + 1 }), attendu.slice(0, i + 1).flat());
    assert.ok(pages.length <= 2);
  });
});

test('une séance absente ou illisible ne donne rien', () => {
  assert.deepEqual(core.pagesDuPrologue(), []);
  assert.deepEqual(core.pagesDuPrologue({ seance: 0 }), []);
  assert.deepEqual(core.pagesDuPrologue({ seance: 'x' }), []);
});

test('la sixième séance : l’escalier est monté, un autre jour', () => {
  const dernier = ESCALIER_DERNIERE_SEANCE;
  assert.equal(core.PROLOGUE_DERNIERE_SEANCE, dernier + 1);
  assert.equal(core.seanceDuPrologue({ pas: 3, dernier, autreJour: true }), 3);
  assert.equal(core.seanceDuPrologue({ pas: dernier, dernier, autreJour: false }), dernier);
  assert.equal(core.seanceDuPrologue({ pas: dernier, dernier, autreJour: true }), dernier + 1);
  assert.equal(core.seanceDuPrologue({ pas: null, dernier }), 1);
});

test('l’escalier garde son plafond : la séance de plus ne sert qu’au prologue', () => {
  const jour = 24 * 3600;
  assert.equal(
    seanceParJours([1, 2, 3, 4, 5, 6, 7].map((n) => n * jour)),
    ESCALIER_DERNIERE_SEANCE,
  );
});
