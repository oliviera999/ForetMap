'use strict';

// Fin du voyage : terminer une partie du **dernier plateau** remet d'elle-même la liasse de
// clôture. Depuis la fusion des chapitres 4 et 5 (migration 316), l'année se joue en
// 4 plateaux : c'est le plateau 4 qui clôt le voyage (routes/gl/games/status.js).
// Chantier « décisions », lot contenu-4 : la liasse ne porte plus aucune page du copiste, même
// marquée `offert_cloture` (les notes du copiste ne se lisent que par leur propre route).
// Lot contenu-6 (décision 42) : cela ne vaut plus que pour une partie **classique**. En partie
// « Tenir », la clôture du plateau 4 ne remet rien : la liasse de fin part quand le prof ouvre
// le double fond de la boîte (`POST /api/gl/copiste/ouvrir`).
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlGameWithTeams,
  signTokens,
} = require('./helpers/glFixtures');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const stamp = Date.now();
const CODE_CLOTURE = `fin-clo-${stamp}`.slice(0, 64);
const CODE_COPISTE = `fin-cop-${stamp}`.slice(0, 64);
let adminToken = '';
let adminId = null;
let classId = null;
const chapterIds = [];

async function createChapter(plateau) {
  const slug = `fin-voyage-p${plateau}-${stamp}`;
  await execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, order_index, created_at, updated_at)
     VALUES (?, ?, ?, 0, NOW(), NOW())`,
    [slug, `Fin du voyage P${plateau}`, plateau],
  );
  const row = await queryOne('SELECT id FROM gl_chapters WHERE slug = ?', [slug]);
  chapterIds.push(Number(row.id));
  return Number(row.id);
}

async function endGameOnPlateau(plateau) {
  const chapterId = await createChapter(plateau);
  const { game, teams } = await createGlGameWithTeams({
    classId,
    chapterId,
    createdBy: adminId,
    name: `Partie fin P${plateau} ${stamp}`,
    status: 'live',
    teams: [{ name: `Equipe P${plateau}`, type: 'unicorn' }],
  });
  await request(app)
    .post(`/api/gl/games/${game.id}/end`)
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const etat = (code) =>
    queryOne(
      `SELECT unlocked_via FROM gl_game_feuillet_states
        WHERE game_id = ? AND team_id = ? AND feuillet_code = ?`,
      [game.id, teams[0].id, code],
    );
  return { cloture: await etat(CODE_CLOTURE), copiste: await etat(CODE_COPISTE) };
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `fin.voyage.${stamp}@ecole.local` });
  adminId = admin.id;
  const cls = await createGlClass({ name: `Classe fin du voyage ${stamp}`, adminId: admin.id });
  classId = cls.id;
  const tokens = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.game.manage'],
  });
  adminToken = tokens.adminToken;
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, statut, offert_cloture)
     VALUES (?, 'scene', 'Le mot suspendu', 'actif', 1)`,
    [CODE_CLOTURE],
  );
  await execute(
    `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, statut, offert_cloture)
     VALUES (?, 'copiste', 'Une note du copiste', 'actif', 1)`,
    [CODE_COPISTE],
  );
});

after(async () => {
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?, ?)', [
    CODE_CLOTURE,
    CODE_COPISTE,
  ]);
  for (const id of chapterIds) {
    await execute('DELETE FROM gl_games WHERE chapter_id = ?', [id]);
    await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
  }
});

test('partie classique : terminer le plateau 4 remet la liasse de clôture, sans page du copiste', async () => {
  const { cloture, copiste } = await endGameOnPlateau(4);
  assert.ok(cloture, 'la liasse de clôture doit être remise');
  assert.strictEqual(cloture.unlocked_via, 'cloture');
  assert.strictEqual(copiste ?? null, null, 'une page du copiste ne part plus avec la liasse');
});

test('partie classique : un plateau antérieur ne la remet pas (elle dévoilerait la fin)', async () => {
  const { cloture, copiste } = await endGameOnPlateau(3);
  assert.strictEqual(cloture ?? null, null);
  assert.strictEqual(copiste ?? null, null);
});

test('partie « Tenir » : la clôture du plateau 4 ne remet rien, le double fond remet la liasse', async () => {
  const jeu = await createTenirGame({ plateau: 4, playerCount: 2, stamp: stamp + 1 });
  const prof = { Authorization: `Bearer ${jeu.adminToken}` };
  const remises = (code) =>
    queryAll(
      `SELECT team_id, unlocked_via FROM gl_game_feuillet_states
        WHERE game_id = ? AND feuillet_code = ?`,
      [jeu.game.id, code],
    );
  const ouvrir = (quoi) =>
    request(app).post('/api/gl/copiste/ouvrir').set(prof).send({ gameId: jeu.game.id, quoi });
  try {
    await request(app).post(`/api/gl/games/${jeu.game.id}/end`).set(prof).expect(200);
    assert.deepStrictEqual(await remises(CODE_CLOTURE), [], 'rien à la clôture');

    await ouvrir('enveloppe').expect(200);
    assert.deepStrictEqual(await remises(CODE_CLOTURE), [], 'rien à l’enveloppe');

    await ouvrir('double_fond').expect(200);
    const apres = await remises(CODE_CLOTURE);
    assert.strictEqual(apres.length, jeu.teams.length, 'une fois par équipe');
    assert.ok(apres.every((r) => r.unlocked_via === 'cloture'));
    assert.deepStrictEqual(await remises(CODE_COPISTE), [], 'jamais une page du copiste');

    await ouvrir('double_fond').expect(200);
    assert.strictEqual((await remises(CODE_CLOTURE)).length, jeu.teams.length, 'une seule fois');
  } finally {
    await execute('DELETE FROM gl_games WHERE id = ?', [jeu.game.id]);
  }
});
