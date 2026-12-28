'use strict';

// Lot contenu-3 (chantier G&L « décisions ») : « Marquer comme lu » l'Histoire d'un chapitre,
// soumis à une question ; la question tourne ; les questions `histoire` ne sont jamais tirées ;
// l'épilogue n'est jamais servi aux élèves.

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, queryAll, queryOne, execute } = require('../database');
const glSettings = require('../lib/glSettings');
const { signAuthToken } = require('../middleware/requireTeacher');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');
const { buildLorePoolQueryFilters } = require('../lib/glMarkerLoreQuestionPool');
const { orderGatingLinksForReader } = require('../lib/shared/resourceQuestionGatingCore');

const stamp = Date.now();
const short = String(stamp).slice(-7);
const PLATEAU = '9';
const PLATEAU_SANS_LIEN = '8';
const CODES = ['A', 'B', 'C'].map((l) => `LQH${l}${short}`);
const password = 'histoire1';
const chapterIds = [];
let players = [];
let tokens = [];
let guestToken = '';
let adminToken = '';
let epilogueId = null;

function challenge(token, ref = PLATEAU) {
  return request(app)
    .get(`/api/gl/learning/gating/challenge?resourceType=chapter_story&resourceRef=${ref}`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
}

async function firstAsked(token) {
  const res = await challenge(token);
  return res.body.questions.find((q) => !q.already_correct && !q.locked)?.question_code;
}

/** Erreur passée, délai écoulé : la ligne du verrou garde la dernière question manquée. */
async function missedAndExpired(playerId, code) {
  await execute(
    `INSERT INTO gl_resource_gating_cooldowns
       (reader_user_type, reader_user_id, resource_type, resource_ref, question_code,
        locked_until, wrong_question_code, wrong_attempts)
     VALUES ('gl_player', ?, 'chapter_story', ?, '', DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE), ?, 1)
     ON DUPLICATE KEY UPDATE locked_until = VALUES(locked_until),
       wrong_question_code = VALUES(wrong_question_code), wrong_attempts = 1,
       updated_at = DATE_ADD(NOW(), INTERVAL 1 SECOND)`,
    [String(playerId), PLATEAU, code],
  );
}

before(async () => {
  await initSchema();
  glSettings.setGatingCacheForTests({
    enabled: true,
    granularity: 'player',
    defaultMode: 'any',
    defaultRequiredCorrect: 1,
    retryCooldownHours: 1,
    allowedWrongAttempts: 0,
    cooldownScope: 'resource',
    lockMode: 'flow',
    maxQuestionsPerSession: 3,
  });
  for (const [plateau, story] of [
    [PLATEAU, 'Récit du plateau d’essai.'],
    [PLATEAU_SANS_LIEN, 'Récit sans question liée.'],
  ]) {
    const res = await execute(
      `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, order_index, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, NOW(), NOW())`,
      [`histoire-essai-${plateau}-${stamp}`, `Essai ${plateau}`, Number(plateau), story],
    );
    chapterIds.push(Number(res.insertId));
  }
  const epi = await queryOne("SELECT id FROM gl_chapters WHERE slug = 'toundra-arctique' LIMIT 1");
  if (epi) {
    epilogueId = Number(epi.id);
  } else {
    const res = await execute(
      `INSERT INTO gl_chapters (slug, title, story_markdown, order_index, created_at, updated_at)
       VALUES ('toundra-arctique', 'Épilogue — essai', 'Texte réservé au prof.', 99, NOW(), NOW())`,
    );
    epilogueId = Number(res.insertId);
    chapterIds.push(epilogueId);
  }
  for (const [i, code] of CODES.entries()) {
    await execute(
      `INSERT INTO gl_qcm_lore_questions
         (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question,
          choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, statut)
       VALUES (?, 'ch1', 'histoire', ?, 'recit', ?, 'A', 'B', 'C', 'D', 'E', 'A', 'actif')`,
      [code, 100 + i + (stamp % 1000) * 3, `Question ${code} ?`],
    );
    await execute(
      `INSERT IGNORE INTO gl_resource_question_links
         (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status)
       VALUES ('qcm_lore', 'chapter_story', ?, ?, 1, 1, 'manual', 'approved')`,
      [PLATEAU, code],
    );
  }
  const admin = await createGlAdmin({ email: `histoire.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Histoire ${stamp}`, adminId: admin.id });
  for (let i = 0; i < 6; i += 1) {
    const p = await createGlPlayer({
      classId: cls.id,
      pseudo: `hist${i}${stamp}`.slice(0, 40),
      password,
      firstName: 'Hi',
      lastName: `St${i}`,
    });
    players.push(p);
    const login = await request(app)
      .post('/api/gl/auth/login')
      .send({ pseudo: p.pseudo, password });
    tokens.push(login.body.authToken);
  }
  guestToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_guest',
    userId: `guest-${stamp}`,
    roleSlug: 'gl_observateur',
    permissions: ['gl.read'],
    displayName: 'Tablette',
  });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
    displayName: 'Prof',
  });
});

after(async () => {
  glSettings.setGatingCacheForTests(null);
  const ids = players.map((p) => String(p.id));
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    await execute(
      `DELETE FROM gl_learning_acknowledgements WHERE reader_user_id IN (${ph})`,
      ids,
    ).catch(() => {});
    await execute(
      `DELETE FROM gl_resource_gating_cooldowns WHERE reader_user_id IN (${ph})`,
      ids,
    ).catch(() => {});
    await execute(`DELETE FROM gl_qcm_attempts WHERE reader_user_id IN (${ph})`, ids).catch(
      () => {},
    );
    await execute(`DELETE FROM gl_players WHERE id IN (${ph})`, ids).catch(() => {});
  }
  for (const code of CODES) {
    await execute('DELETE FROM gl_resource_question_links WHERE question_code = ?', [code]);
    await execute('DELETE FROM gl_qcm_lore_questions WHERE question_code = ?', [code]);
  }
  for (const id of chapterIds) await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
});

test('élève : refus avant la bonne réponse, accusé après, puis plus aucune question', async () => {
  const [p] = players;
  await request(app)
    .post(`/api/gl/learning/chapter-story/${PLATEAU}`)
    .set('Authorization', `Bearer ${tokens[0]}`)
    .send({ confirm: true })
    .expect(403);
  await execute(
    `INSERT INTO gl_qcm_attempts
       (reader_user_type, reader_user_id, question_dataset, question_code, is_correct, answered_at)
     VALUES ('gl_player', ?, 'qcm_lore', ?, 1, NOW())`,
    [String(p.id), CODES[0]],
  );
  const ok = await request(app)
    .post(`/api/gl/learning/chapter-story/${PLATEAU}`)
    .set('Authorization', `Bearer ${tokens[0]}`)
    .send({ confirm: true })
    .expect(200);
  assert.equal(ok.body.success, true);
  assert.equal(ok.body.target_type, 'chapter_story');
  // Aucune récompense : ni page, ni regard.
  assert.equal(ok.body.feuilletRevealed, undefined);
  assert.equal(ok.body.voyageurGain, undefined);
  const me = await request(app)
    .get('/api/gl/learning/me')
    .set('Authorization', `Bearer ${tokens[0]}`)
    .expect(200);
  assert.deepEqual(me.body.chapter_story_plateaux, [PLATEAU]);
  const again = await challenge(tokens[0]);
  assert.equal(again.body.required, false, 'déjà lu : aucune question');
});

test('invité et prof : 403, la validation se fait depuis un compte d’élève', async () => {
  // Invité (ou tablette d'équipe) : refusé ; le prof reçoit la phrase de la décision.
  await request(app)
    .post(`/api/gl/learning/chapter-story/${PLATEAU}`)
    .set('Authorization', `Bearer ${guestToken}`)
    .send({ confirm: true })
    .expect(403);
  const res = await request(app)
    .post(`/api/gl/learning/chapter-story/${PLATEAU}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ confirm: true })
    .expect(403);
  assert.equal(res.body.error, "Chacune et chacun valide l'histoire depuis son compte.");
});

test('plateau inconnu : 404 ; plateau sans lien : validé sans question', async () => {
  await request(app)
    .post('/api/gl/learning/chapter-story/77')
    .set('Authorization', `Bearer ${tokens[1]}`)
    .send({ confirm: true })
    .expect(404);
  await request(app)
    .post(`/api/gl/learning/chapter-story/${PLATEAU_SANS_LIEN}`)
    .set('Authorization', `Bearer ${tokens[1]}`)
    .send({ confirm: true })
    .expect(200);
});

test('rotation : même question pour un même lecteur, ordres différents d’un élève à l’autre', async () => {
  const a1 = await firstAsked(tokens[2]);
  const a2 = await firstAsked(tokens[2]);
  assert.equal(a1, a2);
  const orders = new Set();
  for (const token of tokens.slice(1)) {
    const res = await challenge(token);
    orders.add(res.body.questions.map((q) => q.question_code).join(','));
  }
  assert.ok(orders.size > 1, 'au moins deux ordres différents sur cinq élèves');
});

test('rotation : après une erreur et le délai, une autre question ; trois erreurs → trois questions', async () => {
  const p = players[3];
  const seen = [];
  for (let i = 0; i < 3; i += 1) {
    const asked = await firstAsked(tokens[3]);
    assert.ok(asked);
    assert.ok(!seen.includes(asked), `question ${asked} déjà posée`);
    seen.push(asked);
    await missedAndExpired(p.id, asked);
  }
  assert.equal(new Set(seen).size, 3);
});

test('rotation (cœur) : un poids plus fort passe devant', () => {
  const links = [
    { question_code: 'Q1', weight: 1 },
    { question_code: 'Q2', weight: 2 },
    { question_code: 'Q3', weight: 1 },
  ];
  for (const seed of ['a', 'b', 'c', 'd']) {
    assert.equal(orderGatingLinksForReader(links, { seed })[0].question_code, 'Q2');
  }
  const after = orderGatingLinksForReader(links, { seed: 'a', lastMissedCode: 'Q2' });
  assert.notEqual(after[0].question_code, 'Q2');
});

test('tirages : une question histoire n’est ni dans le pool des cases ni dans la liste des élèves', async () => {
  const { sql, params } = buildLorePoolQueryFilters({}, ['ch1']);
  const rows = await queryAll(sql, params);
  assert.ok(!rows.some((r) => CODES.includes(r.question_code)), 'pool des cases');
  const asPlayer = await request(app)
    .get('/api/gl/lore/qcm/questions?chapitreSlug=ch1')
    .set('Authorization', `Bearer ${tokens[4]}`)
    .expect(200);
  const list = asPlayer.body.items || asPlayer.body.questions || asPlayer.body;
  assert.ok(!list.some((q) => q.categorie_slug === 'histoire'), 'liste servie aux élèves');
  const asStaff = await request(app)
    .get('/api/gl/lore/qcm/questions?chapitreSlug=ch1&categorieSlug=histoire')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const staffList = asStaff.body.items || asStaff.body.questions || asStaff.body;
  assert.ok(
    staffList.some((q) => CODES.includes(q.question_code)),
    'le staff les voit',
  );
});

test('épilogue : récit vide pour un élève, fermé au visiteur, entier pour le prof', async () => {
  const full = await queryOne('SELECT story_markdown FROM gl_chapters WHERE id = ?', [epilogueId]);
  const eleve = await request(app)
    .get('/api/gl/chapters/toundra-arctique')
    .set('Authorization', `Bearer ${tokens[5]}`)
    .expect(200);
  assert.equal(eleve.body.chapter.story_markdown, '');
  // Audit « Découvrir sans compte » du 28/12/2026 (D6) : ni titre, ni grimoire, ni repères.
  const visiteur = await request(app)
    .get('/api/gl/chapters/toundra-arctique')
    .set('Authorization', `Bearer ${guestToken}`)
    .expect(403);
  assert.equal(visiteur.body.guestBlocked, true);
  const prof = await request(app)
    .get('/api/gl/chapters/toundra-arctique')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.equal(prof.body.chapter.story_markdown, full.story_markdown);
});
