'use strict';

/**
 * Mots du lexique joints à une question du récit posée **en partie** (`present-question` puis
 * `qcm/answer`). Ils suivent la même règle que le lexique hors partie : un élève ne reçoit ni
 * un terme `secret`, ni un terme au-dessus de `gameplay.lore_spoiler_max_level`, ni un terme
 * d'un monde qu'il n'a pas atteint. Le prof voit tout.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { invalidateGameplayCache } = require('../lib/glSettings');
const { serializeEventConfig } = require('../lib/glMarkerEventConfig');
const { resolveLoreAudience } = require('../lib/gl/loreAudience');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const suffix = String(stamp).slice(-8);
const SETTING = 'gameplay.lore_spoiler_max_level';
const QUESTION = `LQCM${suffix}`;
const CATEGORIE = `partie-${suffix}`;

const TERMES = {
  ouvert: { code: `LPO${suffix}`, terme: `clairiereouverte${suffix}`, niveau: 'cle', scope: '1' },
  recit: { code: `LPR${suffix}`, terme: `sentierrecit${suffix}`, niveau: 'recit', scope: 'tous' },
  secret: { code: `LPS${suffix}`, terme: `motsecret${suffix}`, niveau: 'secret', scope: 'tous' },
  futur: { code: `LPF${suffix}`, terme: `mondefutur${suffix}`, niveau: 'cle', scope: '3' },
};
const CODES = Object.values(TERMES).map((t) => t.code);
const codesOf = (...keys) => keys.map((k) => TERMES[k].code).sort();

let previousSpoiler;
let tokens;
let gameId;
let teamId;
let markerId;
let chapterId;

async function setSpoiler(value) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [SETTING, JSON.stringify(value)],
  );
  invalidateGameplayCache();
}

before(async () => {
  await initSchema();
  const row = await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [SETTING]);
  previousSpoiler = row ? row.value_json : undefined;
  await setSpoiler('recit');

  const admin = await createGlAdmin({ email: `gl.lexpartie.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe lexique partie ${stamp}`, adminId: admin.id });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `joueur-a-${stamp}` });
  const { chapter } = await createGlChapterWithMarker({ slug: `lexpartie-${stamp}` });
  chapterId = chapter.id;
  await execute('UPDATE gl_chapters SET plateau_number = 1 WHERE id = ?', [chapterId]);

  await execute('INSERT INTO gl_qcm_lore_categories (slug, nom) VALUES (?, ?)', [
    CATEGORIE,
    'Lexique en partie',
  ]);
  await execute(
    `INSERT INTO gl_qcm_lore_scopes (slug, nom, order_index, created_at, updated_at)
     VALUES ('tous', 'Tous', 0, NOW(), NOW()) ON DUPLICATE KEY UPDATE slug = slug`,
  );
  await execute(
    `INSERT INTO gl_qcm_lore_questions
       (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question,
        choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, mots_cles, statut,
        created_at, updated_at)
     VALUES (?, 'tous', ?, 1, 'cle', 'Question du lexique ?', 'Bon', 'B', 'C', 'D', 'E', 'A', ?,
             'actif', NOW(), NOW())`,
    [
      QUESTION,
      CATEGORIE,
      Object.values(TERMES)
        .map((t) => t.terme)
        .join(', '),
    ],
  );
  for (const t of Object.values(TERMES)) {
    await execute(
      `INSERT INTO gl_lore_glossary_terms
         (lore_code, terme, categorie, niveau, definition_courte, chapitre_scope, statut)
       VALUES (?, ?, 'concept', ?, ?, ?, 'actif')`,
      [t.code, t.terme, t.niveau, `Définition ${t.terme}`, t.scope],
    );
  }

  const marker = await queryOne(
    'SELECT id FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY id DESC LIMIT 1',
    [chapterId],
  );
  markerId = Number(marker.id);
  await execute(
    `UPDATE gl_chapter_markers SET event_type = 'question', event_config_json = ? WHERE id = ?`,
    [
      serializeEventConfig({
        version: 1,
        question: { mode: 'fixed', set: 'lore', fixedQuestionCode: QUESTION },
      }),
      markerId,
    ],
  );
  const seed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId,
    createdBy: admin.id,
    status: 'live',
    teams: [{ name: 'Equipe lexique', type: 'gnome' }],
  });
  gameId = Number(seed.game.id);
  teamId = Number(seed.teams[0].id);
  await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [markerId, teamId]);
  tokens = await signTokens({
    adminId: admin.id,
    playerId: player.id,
    playerPseudo: player.pseudo,
    teamId,
    adminPermissions: ['gl.read', 'gl.game.manage', 'gl.event.emit', 'gl.content.manage'],
    playerPermissions: ['gl.read', 'gl.action.request'],
  });
});

after(async () => {
  const marks = CODES.map(() => '?').join(',');
  await execute(`DELETE FROM gl_lore_glossary_terms WHERE lore_code IN (${marks})`, CODES);
  await execute('DELETE FROM gl_qcm_lore_questions WHERE question_code = ?', [QUESTION]);
  await execute('DELETE FROM gl_qcm_lore_categories WHERE slug = ?', [CATEGORIE]);
  if (gameId) await execute('DELETE FROM gl_games WHERE id = ?', [gameId]);
  if (chapterId) await execute('DELETE FROM gl_chapters WHERE id = ?', [chapterId]);
  if (previousSpoiler === undefined) {
    await execute('DELETE FROM gl_settings WHERE `key` = ?', [SETTING]);
  } else {
    await execute('UPDATE gl_settings SET value_json = ? WHERE `key` = ?', [
      previousSpoiler,
      SETTING,
    ]);
  }
  invalidateGameplayCache();
});

/** Présente la question puis y répond juste ; rend les codes joints à chaque étape. */
async function jouer(token, body = {}) {
  const pose = await request(app)
    .post(`/api/gl/games/${gameId}/markers/${markerId}/present-question`)
    .set('Authorization', `Bearer ${token}`)
    .send(body)
    .expect(200);
  const { presentation } = pose.body;
  const choiceId = presentation.choices.find((c) => c.text === 'Bon').id;
  const reponse = await request(app)
    .post(`/api/gl/games/${gameId}/qcm/answer`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      ...body,
      questionCode: QUESTION,
      presentationToken: presentation.presentationToken,
      choiceId,
      markerId,
    })
    .expect(200);
  assert.strictEqual(reponse.body.correct, true);
  const codes = (items) =>
    (items || [])
      .map((t) => t.lore_code)
      .filter((c) => CODES.includes(c))
      .sort();
  return {
    question: codes(presentation.loreGlossaryTerms),
    reponse: codes(reponse.body.loreGlossaryTerms),
    texte: JSON.stringify([pose.body, reponse.body]),
  };
}

test('élève en partie : ni terme secret, ni monde à venir, à la question comme à la réponse', async () => {
  const vu = await jouer(tokens.playerToken);
  assert.deepStrictEqual(vu.question, codesOf('ouvert', 'recit'));
  assert.deepStrictEqual(vu.reponse, codesOf('ouvert', 'recit'));
  assert.ok(!vu.texte.includes(TERMES.secret.terme), 'le terme secret est parti vers l’élève');
});

test('élève en partie : le plafond « cle » retire les termes de récit', async () => {
  await setSpoiler('cle');
  try {
    const vu = await jouer(tokens.playerToken);
    assert.deepStrictEqual(vu.question, codesOf('ouvert'));
    assert.deepStrictEqual(vu.reponse, codesOf('ouvert'));
  } finally {
    await setSpoiler('recit');
  }
});

test('prof en partie : tous les termes, comme hors partie', async () => {
  const vu = await jouer(tokens.adminToken, { teamId });
  assert.deepStrictEqual(vu.question, [...CODES].sort());
  assert.deepStrictEqual(vu.reponse, [...CODES].sort());
});

test('tablette d’équipe : le lexique suit le plateau de sa partie', async () => {
  const audience = await resolveLoreAudience(
    { glAuth: { userType: 'gl_guest', teamSession: { gameId } } },
    { loreSpoilerMaxLevel: 'recit' },
  );
  assert.deepStrictEqual(audience, { isMj: false, maxSpoilerLevel: 'recit', maxPlateau: 1 });
});
