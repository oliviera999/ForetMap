'use strict';

/**
 * Audit du 01/12/2026, S21 (décision du prof du 01/12) — un jour hors trimestre est rattaché au
 * trimestre qui précède. `periodBounds('trimestre', …)` rendait `null` pendant les vacances
 * (26/12, 20/07) : la limite d'Esquive (1 par trimestre et par élève) se repliait sur la partie
 * en cours, et un lancement du 15/12 dans une autre partie ne comptait plus. Désormais le
 * trimestre k court de son début à la veille du début du suivant ; T3, jusqu'à la veille de T1
 * de l'année suivante. `trimestreOf` (fenêtre `trimestre_3`, but de l'année) ne change pas.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const glClock = require('../lib/glClock');
const { periodBounds } = require('../lib/glSpellFenetres');
const { trimestreOf } = require('../lib/glTenir');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

const TRIMESTRES = { 1: ['09-01', '12-20'], 2: ['01-05', '03-31'], 3: ['04-01', '07-10'] };
const resolved = { trimestres: TRIMESTRES };
const local = (iso) => new Date(`${iso}T00:00:00`);
const bornes = (iso) => {
  const b = periodBounds('trimestre', new Date(`${iso}T10:00:00`), resolved);
  return b && { start: b.start.getTime(), end: b.end.getTime() };
};
const attendu = (start, end) => ({ start: local(start).getTime(), end: local(end).getTime() });

before(async () => {
  await db.initSchema();
});

after(() => {
  glClock.resetSim();
});

test('S21 : 26/12 (vacances de Noël) → trimestre 1, jusqu’à la veille du trimestre 2', () => {
  assert.equal(
    trimestreOf(new Date('2026-12-26T10:00:00'), resolved),
    null,
    'trimestreOf inchangé',
  );
  assert.deepEqual(bornes('2026-12-26'), attendu('2026-09-01', '2027-01-05'));
});

test('S21 : un lancement du 15/12 compte jusqu’au 04/01 inclus, pas jusqu’au 20/12', () => {
  assert.deepEqual(bornes('2026-12-15'), attendu('2026-09-01', '2027-01-05'));
  assert.deepEqual(bornes('2027-01-04'), attendu('2026-09-01', '2027-01-05'));
  assert.deepEqual(bornes('2027-01-05'), attendu('2027-01-05', '2027-04-01'));
});

test('S21 : 20/07 (vacances d’été) → trimestre 3, jusqu’à la veille du trimestre 1 suivant', () => {
  assert.equal(
    trimestreOf(new Date('2027-07-20T10:00:00'), resolved),
    null,
    'trimestreOf inchangé',
  );
  assert.deepEqual(bornes('2027-07-20'), attendu('2027-04-01', '2027-09-01'));
  assert.deepEqual(bornes('2027-08-31'), attendu('2027-04-01', '2027-09-01'));
  assert.deepEqual(bornes('2027-09-01'), attendu('2027-09-01', '2028-01-05'));
  // Les autres jours de l'année, les bornes ne bougent qu'à la fin (veille du suivant).
  assert.deepEqual(bornes('2027-02-10'), attendu('2027-01-05', '2027-04-01'));
});

test('S21 : Esquive le 26/12 après un lancement le 15/12 dans une autre partie → 409 SPELL_LIMITE', async () => {
  // Esquive (SL010) : 1 par trimestre et par élève, toutes parties confondues ; fenêtre du camp.
  const c = await createTenirGame({ stamp: `vac-${Date.now()}`, plateau: 3 });
  const autre = await createTenirGame({ stamp: `vac-autre-${Date.now()}`, plateau: 2 });
  const eleve = c.players[0];
  await setPlayerBourses(eleve.id, 5, 5);
  // Le pot `cast` du 15/12 : `cast_at` posé explicitement (le lancement l'écrit par `NOW()`).
  await db.execute(
    `INSERT INTO gl_spell_cast_drafts
       (game_id, team_id, spell_code, status, created_by_actor_type, created_by_actor_id,
        cast_at, cast_round_number, player_id)
     VALUES (?, ?, 'SL010', 'cast', 'player', ?, '2026-12-15 10:00:00', 1, ?)`,
    [autre.game.id, autre.teams[0].id, String(eleve.id), eleve.id],
  );
  glClock.setSimNow('2026-12-26T10:00:00Z');
  try {
    const r = await request(app)
      .post(`/api/gl/games/${c.game.id}/spell-casts/drafts`)
      .set({ Authorization: `Bearer ${eleve.token}` })
      .send({ spellCode: 'SL010', teamId: eleve.teamId });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.code, 'SPELL_LIMITE');
  } finally {
    glClock.resetSim();
  }
});
