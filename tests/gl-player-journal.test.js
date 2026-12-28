'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const fs = require('node:fs');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const { getAbsolutePath } = require('../lib/uploads');
const { playerJournalUploadPrefix } = require('../lib/glPlayerJournal');
const { invalidateModulesCache, invalidateGameplayCache } = require('../lib/glSettings');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let playerAId = null;
let playerToken = '';
let mjToken = '';
let playerNoPermToken = '';

before(async () => {
  await initSchema();

  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('modules.player_journal_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.player_journal_max_chars', '500', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.player_journal_max_assets', '2', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateModulesCache();
  invalidateGameplayCache();

  const admin = await createGlAdmin({ email: `mj.journal.${stamp}@ecole.local` });
  const glClass = await createGlClass({ adminId: admin.id, name: `Classe journal ${stamp}` });
  const playerA = await createGlPlayer({ classId: glClass.id, pseudo: `pj-a-${stamp}` });
  const playerB = await createGlPlayer({ classId: glClass.id, pseudo: `pj-b-${stamp}` });
  playerAId = playerA.id;

  const tokens = await signTokens({
    adminId: admin.id,
    playerId: playerA.id,
    playerPseudo: playerA.pseudo,
    adminPermissions: ['gl.read', 'gl.players.manage', 'gl.settings.manage'],
  });
  mjToken = tokens.adminToken;
  playerToken = tokens.playerToken;

  const noPerm = await signTokens({
    playerId: playerB.id,
    playerPseudo: playerB.pseudo,
    playerPermissions: ['gl.read'],
  });
  playerNoPermToken = noPerm.playerToken;
});

test('GET /me — carnet sans article par défaut', async () => {
  const res = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.deepStrictEqual(res.body.articles, []);
  assert.strictEqual(res.body.limits.maxChars, 500);
  assert.strictEqual(res.body.limits.maxAssets, 2);
});

test('POST /me/articles — crée un article (titre optionnel, corps vide accepté)', async () => {
  const res = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: '' })
    .expect(201);
  assert.ok(Number.isFinite(res.body.article.id));
  assert.strictEqual(res.body.article.title, '');
  assert.strictEqual(res.body.article.bodyMarkdown, '');
  assert.ok(res.body.article.createdAt);
});

test('PUT /me/articles/:id — met à jour titre et corps', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ title: 'Ma première entrée', bodyMarkdown: '## Note\n\nTexte.' })
    .expect(201);
  const id = created.body.article.id;

  const res = await request(app)
    .put(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ title: 'Titre modifié', bodyMarkdown: '## Note\n\nTexte enrichi.' })
    .expect(200);
  assert.strictEqual(res.body.article.title, 'Titre modifié');
  assert.ok(res.body.article.bodyMarkdown.includes('enrichi'));
  assert.ok(res.body.article.usage.charCount > 0);
});

test('PUT /me/articles/:id — article d’un autre joueur → 404', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'privé' })
    .expect(201);
  await request(app)
    .put(`/api/gl/player-journal/me/articles/${created.body.article.id}`)
    .set('Authorization', `Bearer ${playerNoPermToken}`)
    .send({ bodyMarkdown: 'intrusion' })
    .expect(404);
});

test('POST /me/articles — refuse dépassement caractères (limite 500)', async () => {
  const res = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'x'.repeat(501) })
    .expect(400);
  assert.match(res.body.error, /trop long/i);
});

test('POST /me/articles/:id/assets — upload illustration', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: '' })
    .expect(201);
  const id = created.body.article.id;

  const res = await request(app)
    .post(`/api/gl/player-journal/me/articles/${id}/assets`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ imageData: PNG_BASE64 })
    .expect(201);
  assert.strictEqual(res.body.asset.url, `/api/gl/player-journal/assets/${res.body.asset.id}/file`);
  // Illustration servie avec le jeton du joueur ; aucun lien lisible sans connexion.
  await request(app).get(res.body.asset.url).expect(401);
  await request(app)
    .get(res.body.asset.url)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual(res.body.usage.assetCount, 1);
});

test('PUT /me/articles/:id — un PUT partiel (titre seul) garde le texte', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'Texte à garder.' })
    .expect(201);
  const id = created.body.article.id;
  const updated = await request(app)
    .put(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ title: 'Titre seul' })
    .expect(200);
  assert.strictEqual(updated.body.article.title, 'Titre seul');
  assert.strictEqual(updated.body.article.bodyMarkdown, 'Texte à garder.');
  const row = await queryOne('SELECT body_markdown FROM gl_player_journal_articles WHERE id = ?', [
    id,
  ]);
  assert.strictEqual(row.body_markdown, 'Texte à garder.');
});

test('POST /me/articles/:id/assets — envois simultanés : plafond tenu, fichiers distincts, aucun orphelin', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: '' })
    .expect(201);
  const id = created.body.article.id;
  const dir = getAbsolutePath(playerJournalUploadPrefix(playerAId));
  const filesForArticle = () =>
    fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(`${id}-`)) : [];

  const send = () =>
    request(app)
      .post(`/api/gl/player-journal/me/articles/${id}/assets`)
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ imageData: PNG_BASE64 });
  const results = await Promise.all([send(), send(), send(), send(), send(), send()]);
  const accepted = results.filter((r) => r.status === 201);
  const refused = results.filter((r) => r.status === 400);
  // Plafond = 2 (réglage du before) : jamais dépassé, même en envois simultanés.
  assert.strictEqual(accepted.length, 2);
  assert.strictEqual(refused.length, 4);

  const rows = await queryAll(
    'SELECT asset_path FROM gl_player_journal_article_assets WHERE article_id = ?',
    [id],
  );
  assert.strictEqual(rows.length, 2);
  // Chaque ligne pointe un fichier qui lui est propre (aucun écrasement d'un envoi par un autre).
  assert.strictEqual(new Set(rows.map((r) => r.asset_path)).size, 2);
  // Les envois refusés n'ont laissé aucun fichier orphelin sur le disque.
  assert.strictEqual(filesForArticle().length, 2);
});

test('DELETE /me/articles/:id — supprime l’article', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'à supprimer' })
    .expect(201);
  const id = created.body.article.id;
  await request(app)
    .delete(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  await request(app)
    .put(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'x' })
    .expect(404);
});

test('GET /players/:id — MJ lit les articles du joueur', async () => {
  const res = await request(app)
    .get(`/api/gl/player-journal/players/${playerAId}`)
    .set('Authorization', `Bearer ${mjToken}`)
    .expect(200);
  assert.strictEqual(Number(res.body.playerId), Number(playerAId));
  assert.ok(Array.isArray(res.body.articles));
  assert.ok(res.body.articles.length > 0);
});

test('GET /players/:id — joueur sans permission refusé', async () => {
  await request(app)
    .get(`/api/gl/player-journal/players/${playerAId}`)
    .set('Authorization', `Bearer ${playerNoPermToken}`)
    .expect(403);
});

test('POST /me/articles avec encart sort invalide — 400', async () => {
  const body =
    '<aside class="gl-journal-embed" data-gl-embed-type="spell" data-gl-ref="ZZZZ_INVALID"></aside>';
  const res = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: body })
    .expect(400);
  assert.match(res.body.error, /introuvable/i);
});

test('POST /me/articles avec encart module_stub narrative — accepté', async () => {
  const body =
    '<aside class="gl-journal-embed" data-gl-embed-type="module_stub" data-gl-ref="narrative"></aside>';
  const res = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: body })
    .expect(201);
  assert.ok(res.body.article.bodyMarkdown.includes('module_stub'));
});

test('GET /api/gl/auth/config expose playerJournalEnabled', async () => {
  const res = await request(app).get('/api/gl/auth/config').expect(200);
  assert.strictEqual(typeof res.body.modules.playerJournalEnabled, 'boolean');
});

// --- Limites désactivées (0 = illimité) : aucun plafond par article ---
test('limites à 0 = illimité : article long et illustrations multiples acceptés', async () => {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.player_journal_max_chars', '0', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.player_journal_max_assets', '0', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateGameplayCache();

  const meRes = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual(meRes.body.limits.maxChars, 0);
  assert.strictEqual(meRes.body.limits.maxAssets, 0);

  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'y'.repeat(5000) })
    .expect(201);
  assert.strictEqual(created.body.article.usage.charCount, 5000);

  const id = created.body.article.id;
  for (let i = 0; i < 3; i += 1) {
    await request(app)
      .post(`/api/gl/player-journal/me/articles/${id}/assets`)
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ imageData: PNG_BASE64 })
      .expect(201);
  }
});

// --- Import d'éléments du site (appris) dans le carnet ---
test('import d’un élément appris (page de contenu) → carnet + retrait', async () => {
  const slug = `test-page-${stamp}`;
  await execute(
    `INSERT INTO gl_content_pages (slug, title, body_markdown)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [slug, 'Page test', '# Bienvenue'],
  );

  // Sans marquage « appris » → 403
  await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: slug })
    .expect(403);

  // Ressource inexistante → 404
  await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: `nope-${stamp}` })
    .expect(404);

  // Marquage « appris » (accusé enregistré en base)
  await execute(
    `INSERT INTO gl_learning_acknowledgements
       (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'content_page', ?, NOW())
     ON DUPLICATE KEY UPDATE acknowledged_at = NOW()`,
    [String(playerAId), slug],
  );

  // Import accepté
  const imp = await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: slug, title: 'Page test' })
    .expect(201);
  assert.strictEqual(imp.body.import.resourceType, 'content_page');
  assert.strictEqual(imp.body.import.title, 'Page test');

  // Présent dans le carnet
  const me = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok(Array.isArray(me.body.imports));
  assert.ok(
    me.body.imports.some((i) => i.resourceType === 'content_page' && i.resourceRef === slug),
  );

  // Retrait
  await request(app)
    .delete(`/api/gl/player-journal/me/imports/${imp.body.import.id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
});

test('GET /me/imports/refs — refs légères (type + ref) reflètent l’état importé', async () => {
  const slug = `test-refs-${stamp}`;
  await execute(
    `INSERT INTO gl_content_pages (slug, title, body_markdown)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [slug, 'Page refs', '# Refs'],
  );

  // Avant import : absent de la liste des refs
  const before = await request(app)
    .get('/api/gl/player-journal/me/imports/refs')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok(Array.isArray(before.body.refs));
  assert.ok(
    !before.body.refs.some((r) => r.resourceType === 'content_page' && r.resourceRef === slug),
  );

  await execute(
    `INSERT INTO gl_learning_acknowledgements
       (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'content_page', ?, NOW())
     ON DUPLICATE KEY UPDATE acknowledged_at = NOW()`,
    [String(playerAId), slug],
  );
  const imp = await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: slug })
    .expect(201);

  // Après import : présent dans les refs (sans titre ni article, réponse légère)
  const after = await request(app)
    .get('/api/gl/player-journal/me/imports/refs')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.ok(
    after.body.refs.some((r) => r.resourceType === 'content_page' && r.resourceRef === slug),
  );

  await request(app)
    .delete(`/api/gl/player-journal/me/imports/${imp.body.import.id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
});

test('POST /embeds/resolve — titre réel des encarts (espèce + module_stub)', async () => {
  const speciesCode = `EMB${stamp}`.slice(0, 64);
  await execute(
    `INSERT INTO gl_species (
      species_code, biome_slug, type, nom_commun, nom_scientifique,
      description_courte, photo_url, statut, created_at, updated_at
    ) VALUES (?, 'savane', 'faune', 'Renard des encarts', 'Vulpes embedii',
      ?, ?, 'actif', NOW(), NOW())`,
    [speciesCode, 'Petit canidé rusé des savanes.', 'https://cdn.example.com/renard.jpg'],
  );

  const res = await request(app)
    .post('/api/gl/player-journal/embeds/resolve')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({
      embeds: [
        { type: 'species', ref: speciesCode },
        { type: 'module_stub', ref: 'narrative' },
        { type: 'species', ref: `absent-${stamp}` },
      ],
    })
    .expect(200);

  assert.strictEqual(res.body.titles[`species|${speciesCode}`], 'Renard des encarts');
  assert.strictEqual(res.body.titles['module_stub|narrative'], 'Module narratif (à venir)');
  // Ref introuvable : omise (repli client sur « type · ref »)
  assert.ok(!(`species|absent-${stamp}` in res.body.titles));

  assert.ok(res.body.cards);
  assert.strictEqual(res.body.cards[`species|${speciesCode}`].title, 'Renard des encarts');
  assert.strictEqual(res.body.cards[`species|${speciesCode}`].label, 'Espèce');
  assert.strictEqual(
    res.body.cards[`species|${speciesCode}`].imageUrl,
    'https://cdn.example.com/renard.jpg',
  );
  assert.strictEqual(
    res.body.cards[`species|${speciesCode}`].excerpt,
    'Petit canidé rusé des savanes.',
  );
  assert.strictEqual(res.body.cards['module_stub|narrative'].label, 'Module');
  assert.strictEqual(res.body.cards['module_stub|narrative'].excerpt, null);

  await execute('DELETE FROM gl_species WHERE species_code = ?', [speciesCode]).catch(() => {});
});

test('A.3 — import ecosystem : slug non enregistré (gl_biomes) refusé (404)', async () => {
  // Slug bien formé mais absent de gl_biomes → resourceExists doit renvoyer faux.
  await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'ecosystem', resourceRef: `zzz-not-a-biome-${stamp}` })
    .expect(404);

  // Biome réel (savane) : resourceExists passe → on est bloqué plus loin (403 non appris),
  // ce qui prouve que la validation d'existence a réussi.
  await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'ecosystem', resourceRef: 'savane' })
    .expect(403);
});

// --- Épinglage des entrées (articles + imports) ---
test('PUT /me/articles/:id/pin — épingle puis désépingle un article (reflété dans GET /me)', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ title: 'À épingler', bodyMarkdown: 'Contenu' })
    .expect(201);
  const id = created.body.article.id;
  // Par défaut : non épinglé.
  assert.strictEqual(created.body.article.pinned, false);

  // Épingle.
  const pinRes = await request(app)
    .put(`/api/gl/player-journal/me/articles/${id}/pin`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ pinned: true })
    .expect(200);
  assert.strictEqual(pinRes.body.ok, true);
  assert.strictEqual(pinRes.body.pinned, true);

  // GET /me reflète pinned:true.
  const me = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found = me.body.articles.find((a) => a.id === id);
  assert.ok(found);
  assert.strictEqual(found.pinned, true);

  // Désépingle.
  const unpinRes = await request(app)
    .put(`/api/gl/player-journal/me/articles/${id}/pin`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ pinned: false })
    .expect(200);
  assert.strictEqual(unpinRes.body.pinned, false);

  const me2 = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found2 = me2.body.articles.find((a) => a.id === id);
  assert.strictEqual(found2.pinned, false);
});

test('PUT /me/articles/:id/pin — article d’un autre joueur → 404', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'privé pin' })
    .expect(201);
  await request(app)
    .put(`/api/gl/player-journal/me/articles/${created.body.article.id}/pin`)
    .set('Authorization', `Bearer ${playerNoPermToken}`)
    .send({ pinned: true })
    .expect(404);
});

test('PUT /me/articles/:id/pin — pinned non booléen → 400', async () => {
  const created = await request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ bodyMarkdown: 'pin invalide' })
    .expect(201);
  await request(app)
    .put(`/api/gl/player-journal/me/articles/${created.body.article.id}/pin`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ pinned: 'yes' })
    .expect(400);
});

test('PUT /me/imports/:id/pin — épingle un import (reflété dans GET /me) + 404 autre joueur', async () => {
  const slug = `pin-page-${stamp}`;
  await execute(
    `INSERT INTO gl_content_pages (slug, title, body_markdown)
     VALUES (?, 'Page à épingler', '# Pin')
     ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [slug],
  );
  await execute(
    `INSERT INTO gl_learning_acknowledgements
       (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'content_page', ?, NOW())
     ON DUPLICATE KEY UPDATE acknowledged_at = NOW()`,
    [String(playerAId), slug],
  );
  const imp = await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: slug })
    .expect(201);
  const importId = imp.body.import.id;

  // Épingle.
  const pinRes = await request(app)
    .put(`/api/gl/player-journal/me/imports/${importId}/pin`)
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ pinned: true })
    .expect(200);
  assert.strictEqual(pinRes.body.ok, true);
  assert.strictEqual(pinRes.body.pinned, true);

  // GET /me reflète pinned:true sur l'import.
  const me = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found = me.body.imports.find((i) => i.id === importId);
  assert.ok(found);
  assert.strictEqual(found.pinned, true);

  // Import d'un autre joueur → 404.
  await request(app)
    .put(`/api/gl/player-journal/me/imports/${importId}/pin`)
    .set('Authorization', `Bearer ${playerNoPermToken}`)
    .send({ pinned: true })
    .expect(404);

  await request(app)
    .delete(`/api/gl/player-journal/me/imports/${importId}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
});

test('A.4 — titre d’import résolu à l’affichage (renommage de la source)', async () => {
  const slug = `a4-page-${stamp}`;
  await execute(
    `INSERT INTO gl_content_pages (slug, title, body_markdown)
     VALUES (?, 'Titre A4 initial', '# A4')
     ON DUPLICATE KEY UPDATE title = VALUES(title)`,
    [slug],
  );
  await execute(
    `INSERT INTO gl_learning_acknowledgements
       (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'content_page', ?, NOW())
     ON DUPLICATE KEY UPDATE acknowledged_at = NOW()`,
    [String(playerAId), slug],
  );
  const imp = await request(app)
    .post('/api/gl/player-journal/me/imports')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ resourceType: 'content_page', resourceRef: slug })
    .expect(201);

  // La source est renommée après l'import…
  await execute('UPDATE gl_content_pages SET title = ? WHERE slug = ?', ['Titre A4 renommé', slug]);

  // …le carnet affiche le titre COURANT (résolu à l'affichage), pas le titre figé.
  const me = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found = me.body.imports.find(
    (i) => i.resourceType === 'content_page' && i.resourceRef === slug,
  );
  assert.ok(found);
  assert.strictEqual(found.title, 'Titre A4 renommé');

  // Repli sur le titre figé si la source disparaît.
  await execute('DELETE FROM gl_content_pages WHERE slug = ?', [slug]);
  const me2 = await request(app)
    .get('/api/gl/player-journal/me')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found2 = me2.body.imports.find(
    (i) => i.resourceType === 'content_page' && i.resourceRef === slug,
  );
  assert.ok(found2);
  assert.ok(found2.title && found2.title.length > 0); // titre figé conservé

  await request(app)
    .delete(`/api/gl/player-journal/me/imports/${imp.body.import.id}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
});

// --- « +1 regard du loin » de « Mon journal » (chantier G&L « décisions », contenu-5.5) ---
// Règle existante (lib/glVoyageur.js) : au plus 2 articles d'au moins 40 caractères par semaine.

const CORPS_40 = 'Une page de mon journal, quarante signes.'; // 41 caractères
const CORPS_39 = 'x'.repeat(39);

async function newJournalPlayerToken(tag) {
  const admin = await createGlAdmin({ email: `mj.journal.gain.${tag}.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe gain ${tag} ${stamp}` });
  const player = await createGlPlayer({ classId: cls.id, pseudo: `pj-gain-${tag}-${stamp}` });
  return (await signTokens({ playerId: player.id, playerPseudo: player.pseudo })).playerToken;
}

function postArticle(token, bodyMarkdown) {
  return request(app)
    .post('/api/gl/player-journal/me/articles')
    .set('Authorization', `Bearer ${token}`)
    .send({ bodyMarkdown });
}

function putArticle(token, id, bodyMarkdown) {
  return request(app)
    .put(`/api/gl/player-journal/me/articles/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ bodyMarkdown });
}

async function setVoyageurModule(value) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('modules.voyageur_enabled', ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [value ? 'true' : 'false'],
  );
  invalidateModulesCache();
}

test('journal « +1 » : vide → rien ; 40 caractères → voyageurGain ; réenregistré → rien ; 3e article → rien', async () => {
  assert.ok(CORPS_40.length >= 40);
  await setVoyageurModule(true);
  const token = await newJournalPlayerToken('a');

  const vide = await postArticle(token, '').expect(201);
  assert.ok(!('voyageurGain' in vide.body), 'article vide : pas de gain');

  const rempli = await putArticle(token, vide.body.article.id, CORPS_40).expect(200);
  assert.deepStrictEqual(rempli.body.voyageurGain, { proche: 0, loin: 1 });

  const encore = await putArticle(token, vide.body.article.id, CORPS_40).expect(200);
  assert.ok(!('voyageurGain' in encore.body), 'réenregistré : pas de nouveau gain');

  const deuxieme = await postArticle(token, CORPS_40).expect(201);
  assert.deepStrictEqual(deuxieme.body.voyageurGain, { proche: 0, loin: 1 });

  const troisieme = await postArticle(token, CORPS_40).expect(201);
  assert.ok(!('voyageurGain' in troisieme.body), 'troisième article de la semaine : pas de gain');
});

test('journal « +1 » : module du voyageur éteint → rien ; 39 caractères → rien', async () => {
  const tokenEteint = await newJournalPlayerToken('b');
  await setVoyageurModule(false);
  try {
    const res = await postArticle(tokenEteint, CORPS_40).expect(201);
    assert.ok(!('voyageurGain' in res.body), 'module éteint : pas de gain');
  } finally {
    await setVoyageurModule(true);
  }

  const tokenCourt = await newJournalPlayerToken('c');
  const court = await postArticle(tokenCourt, CORPS_39).expect(201);
  assert.ok(!('voyageurGain' in court.body), '39 caractères : pas de gain');
});

test('journal « +1 » : image seule, encart seul → rien ; 40 caractères écrits autour → voyageurGain', async () => {
  const token = await newJournalPlayerToken('texte');
  const encart =
    '<aside class="gl-journal-embed" data-gl-embed-type="module_stub" data-gl-ref="narrative"></aside>';

  const seul = await postArticle(token, encart).expect(201);
  assert.ok(seul.body.article.bodyMarkdown.length >= 40);
  assert.ok(!('voyageurGain' in seul.body), 'encart seul : pas de gain');

  const id = seul.body.article.id;
  const asset = await request(app)
    .post(`/api/gl/player-journal/me/articles/${id}/assets`)
    .set('Authorization', `Bearer ${token}`)
    .send({ imageData: PNG_BASE64 })
    .expect(201);
  const img = `<img src="${asset.body.asset.url}" alt="Mon dessin de la mare" />`;
  const image = await putArticle(token, id, img).expect(200);
  assert.match(image.body.article.bodyMarkdown, /<img /, 'image gardée dans le texte');
  assert.ok(!('voyageurGain' in image.body), 'image seule : pas de gain');

  const court = await putArticle(token, id, `${img}\n\n${CORPS_39}\n\n${encart}`).expect(200);
  assert.ok(!('voyageurGain' in court.body), '39 caractères écrits : pas de gain');

  const ecrit = await putArticle(token, id, `${img}\n\n${CORPS_39}x\n\n${encart}`).expect(200);
  assert.deepStrictEqual(ecrit.body.voyageurGain, { proche: 0, loin: 1 });
});

// --- Encart dont l'élément a disparu : l'article reste enregistrable ---

const glEmbed = (type, ref) =>
  `<aside class="gl-journal-embed" data-gl-embed-type="${type}" data-gl-ref="${ref}"></aside>`;

async function insertSpecies(code, nom) {
  await execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at)
     VALUES (?, 'savane', 'faune', ?, 'Testus testus', 'actif', NOW(), NOW())`,
    [code, nom],
  );
}

test('PUT /me/articles/:id — encart déjà enregistré, espèce supprimée : l’article s’enregistre', async () => {
  const code = `DEL${stamp}`;
  await insertSpecies(code, 'Espèce éphémère');
  const encart = glEmbed('species', code);
  const created = await postArticle(playerToken, `Vu ce matin.\n\n${encart}`).expect(201);
  const id = created.body.article.id;
  await execute('DELETE FROM gl_species WHERE species_code = ?', [code]);

  const suite = await putArticle(playerToken, id, `Vu ce matin, puis ce soir.\n\n${encart}`).expect(
    200,
  );
  assert.match(suite.body.article.bodyMarkdown, /puis ce soir/);
  assert.ok(suite.body.article.bodyMarkdown.includes(code), 'encart conservé');

  // Un exemplaire de plus, ou un autre encart fautif : nouveaux, donc contrôlés comme avant.
  const double = await putArticle(playerToken, id, `${encart}\n\n${encart}`).expect(400);
  assert.match(double.body.error, /introuvable/i);
  const autre = await putArticle(
    playerToken,
    id,
    `${encart}\n\n${glEmbed('species', `NOPE${stamp}`)}`,
  ).expect(400);
  assert.match(autre.body.error, /introuvable/i);
  await putArticle(playerToken, id, `${encart}${glEmbed('inconnu', 'x')}`).expect(400);
  await putArticle(playerToken, id, `${encart}${glEmbed('chapter', 'abc')}`).expect(400);

  // L'écran : référence omise (repli de l'encart), jamais une erreur.
  const res = await request(app)
    .post('/api/gl/player-journal/embeds/resolve')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ embeds: [{ type: 'species', ref: code }, { type: 'chapter', ref: 'abc' }, null] })
    .expect(200);
  assert.deepStrictEqual(res.body, { titles: {}, cards: {} });

  // Retiré puis enregistré : l'encart n'est plus « déjà présent ».
  await putArticle(playerToken, id, 'Sans encart.').expect(200);
  await putArticle(playerToken, id, encart).expect(400);
});

test('embeds/resolve — espèce archivée : omise, sans son contenu', async () => {
  const code = `ARC${stamp}`;
  await insertSpecies(code, 'Espèce archivée');
  await execute("UPDATE gl_species SET statut = 'archive' WHERE species_code = ?", [code]);
  const res = await request(app)
    .post('/api/gl/player-journal/embeds/resolve')
    .set('Authorization', `Bearer ${playerToken}`)
    .send({ embeds: [{ type: 'species', ref: code }] })
    .expect(200);
  assert.deepStrictEqual(res.body, { titles: {}, cards: {} });
  await execute('DELETE FROM gl_species WHERE species_code = ?', [code]);
});
