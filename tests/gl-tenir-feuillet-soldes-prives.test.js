'use strict';

/**
 * Page découverte en « Tenir » (audit du 01/12/2026, M18, partie publique seulement).
 *
 * Quand le coût en gemmes d'une page est allumé, l'étude d'une espèce débite l'équipe et
 * l'évènement portait le nouveau solde de chaque membre à toute la partie. Le débit n'est
 * pas modifié. Les soldes restent en base, visibles du prof, et ne sortent plus.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { evenementFeuilletSansSoldesPublics } = require('../lib/glLoreFeuilletEvents');
const { normalizeEventRow } = require('../lib/glGameEvents');
const { redactPrivateEventPayload } = require('../lib/realtime');
const { createTenirGame, setPlayerBourses } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const speciesCode = `SP${String(stamp).slice(-6)}`;
const feuilletCode = `fv${String(stamp).slice(-8)}`;

let ctx;

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('sans débit ou hors « Tenir », la page découverte reste un évènement public', () => {
  const avecSoldes = {
    feuilletCode: 'F1',
    vitality: { vitalityResults: [{ playerId: 1, power: 3 }] },
  };
  assert.equal(evenementFeuilletSansSoldesPublics(avecSoldes, false), avecSoldes);
  const sansDebit = evenementFeuilletSansSoldesPublics({ feuilletCode: 'F1', titre: 'Page' }, true);
  assert.equal(sansDebit.private, undefined);
  assert.equal(sansDebit.feuilletCode, 'F1');
});

before(async () => {
  await initSchema();
  ctx = await createTenirGame({
    stamp,
    settings: { 'gameplay.lore_gemme_costs_enabled': true },
  });
  await execute(
    `INSERT INTO gl_species (
       species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at
     ) VALUES (?, 'toundra', 'faune', 'Espèce d essai', 'Testus privatus', 'actif', NOW(), NOW())`,
    [speciesCode],
  );
  await execute(
    `INSERT INTO gl_lore_feuillets (
       feuillet_code, type, titre, biome_slug, ordre_voyage, ordre_liasse, ordre_recit,
       mode_apparition, effacement, vierge, cout_gemme, gain_coeur,
       lien_canal, lien_ref, statut, created_at, updated_at
     ) VALUES (?, 'feuillet', 'Page d essai', 'toundra', 950, 1, 1, 'boite', 'non', 0, 1, 0,
       'espece', ?, 'actif', NOW(), NOW())`,
    [feuilletCode, speciesCode],
  );
});

test('une autre équipe et la projection ne lisent pas les soldes de la page trouvée', async () => {
  const cible = ctx.players[0];
  const equipe = ctx.players.filter((p) => p.teamId === cible.teamId);
  const autre = ctx.players.find((p) => p.teamId !== cible.teamId);
  assert.ok(equipe.length >= 2);
  assert.ok(autre);
  for (const p of equipe) await setPlayerBourses(p.id, 3, 4);

  const post = await request(app)
    .post(`/api/gl/learning/species/${speciesCode}`)
    .set(auth(cible.token))
    .send({ confirm: true, gameId: ctx.game.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.feuilletRevealed?.feuilletCode, feuilletCode);

  for (const p of equipe) {
    const bourse = await queryOne('SELECT power_points FROM gl_players WHERE id = ? LIMIT 1', [
      p.id,
    ]);
    assert.equal(Number(bourse.power_points), 3, `membre ${p.id} débité d'une gemme`);
  }

  const stocke = await queryOne(
    `SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at
       FROM gl_game_events
      WHERE game_id = ? AND event_type = 'feuillet_discovered'
        AND payload_json LIKE ?
      ORDER BY id DESC LIMIT 1`,
    [ctx.game.id, `%"${feuilletCode}"%`],
  );
  const brut = JSON.parse(stocke.payload_json);
  assert.equal(brut.private, true);
  assert.ok(!brut.publicKeys.includes('vitality'));
  assert.equal(brut.vitality.vitalityResults.length, equipe.length);
  assert.ok(brut.vitality.vitalityResults.every((r) => r.power === 3));

  const proj = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken));
  assert.equal(proj.status, 201, JSON.stringify(proj.body));

  for (const [label, token] of [
    ['autre équipe', autre.token],
    ['projection', proj.body.token],
  ]) {
    const journal = await request(app)
      .get(`/api/gl/journal/games/${ctx.game.id}?limit=80`)
      .set(auth(token));
    assert.equal(journal.status, 200, `${label} : ${JSON.stringify(journal.body?.error || '')}`);
    const evt = journal.body.events.find((e) => e.payload?.feuilletCode === feuilletCode);
    assert.ok(evt, `${label} : la page reste annoncée`);
    assert.equal(evt.payload.redacted, true);
    assert.equal(evt.payload.titre, 'Page d essai');
    assert.ok(!('vitality' in evt.payload), `${label} : pas de soldes`);
    assert.ok(!JSON.stringify(evt).includes('vitalityResults'));

    const etat = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(token));
    assert.equal(etat.status, 200);
    for (const liste of [etat.body.events, etat.body.replay.timeline]) {
      const ligne = liste.find((e) => e.payload?.feuilletCode === feuilletCode);
      assert.ok(ligne, `${label} : page dans l'état`);
      assert.ok(!('vitality' in ligne.payload));
    }
  }

  const mj = await request(app)
    .get(`/api/gl/journal/games/${ctx.game.id}?limit=80`)
    .set(auth(ctx.adminToken));
  const vu = mj.body.events.find((e) => e.payload?.feuilletCode === feuilletCode);
  assert.ok(vu);
  assert.equal(vu.payload.private, true);
  assert.equal(vu.payload.vitality.vitalityResults.length, equipe.length);

  const diffuse = redactPrivateEventPayload(normalizeEventRow(stocke));
  assert.equal(diffuse.payload.redacted, true);
  assert.equal(diffuse.payload.feuilletCode, feuilletCode);
  assert.ok(!('vitality' in diffuse.payload));
});
