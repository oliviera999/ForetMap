'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const { ouvrirTablette } = require('./helpers/glTenirFixtures');

let adminToken = '';
let playerToken = '';
let gameId = null;
let teamId = null;
const stamp = Date.now();
const codeInBiome = `test-inbiome-${stamp}`;
const codeOutBiome = `test-outbiome-${stamp}`;
const codeFound = `test-found-${stamp}`;

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `gl.access.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe Accès ${stamp}`, adminId: admin.id });
  // Chapitre dédié (évite de muter le chapitre seedé partagé) avec un biome maîtrisé.
  await execute('INSERT INTO gl_chapters (slug, title, order_index) VALUES (?, ?, 900)', [
    `acces-${stamp}`,
    `Chapitre Accès ${stamp}`,
  ]);
  const chapter = await queryOne('SELECT id FROM gl_chapters WHERE slug = ? LIMIT 1', [
    `acces-${stamp}`,
  ]);
  const chapterId = Number(chapter.id);
  const inBiome = 'savane';
  const outBiome = 'toundra';
  await execute(
    'INSERT INTO gl_chapter_biomes (chapter_id, biome_slug, order_index) VALUES (?, ?, 0)',
    [chapterId, inBiome],
  );
  const gameSeed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId,
    createdBy: admin.id,
    teams: [{ name: 'Equipe Accès', type: 'gnome' }],
  });
  gameId = Number(gameSeed.game.id);
  teamId = Number(gameSeed.teams[0].id);
  await execute('UPDATE gl_games SET status = ? WHERE id = ?', ['live', gameId]);

  const player = await createGlPlayer({ classId: cls.id, teamId, pseudo: `access-${stamp}` });
  await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });

  const tokens = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.content.manage', 'gl.settings.manage'],
    playerId: player.id,
    teamId,
  });
  adminToken = tokens.adminToken;
  playerToken = tokens.playerToken;

  const insert = (code, titre, biome) =>
    execute(
      `INSERT INTO gl_lore_feuillets
         (feuillet_code, titre, incipit, idee_cle, texte, texte_accessible, biome_slug, ordre_voyage)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        titre,
        `Incipit ${titre}`,
        `Idée ${titre}`,
        `TEXTE MJ ${titre}`,
        `Accessible ${titre}`,
        biome,
        1,
      ],
    );
  await insert(codeInBiome, 'Feuillet dans le biome', inBiome);
  await insert(codeOutBiome, 'Feuillet hors biome', outBiome);
  await insert(codeFound, 'Feuillet trouvé', inBiome);

  // Le feuillet "found" est découvert par l'équipe.
  await execute(
    `INSERT INTO gl_game_feuillet_states (game_id, team_id, feuillet_code, status, unlocked_via, discovered_at)
     VALUES (?, ?, ?, 'discovered', 'zone', NOW())`,
    [gameId, teamId, codeFound],
  );
});

const listeDeLEleve = async () =>
  (
    await request(app)
      .get('/api/gl/lore/feuillets')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200)
  ).body;

test('Joueur : la liste ne sert que les pages de son carnet, jamais une page qui dort (DEC-180)', async () => {
  const { items } = await listeDeLEleve();
  assert.deepStrictEqual(
    items.map((i) => i.feuilletCode),
    [codeFound],
  );
  assert.ok(!JSON.stringify(items).includes('Feuillet dans le biome'));
  assert.ok(items.every((i) => i.progressStatus !== 'locked'));
});

test('Joueur : la page dit quand elle est arrivée ; la première arrivée compte', async () => {
  const [avant] = (await listeDeLEleve()).items;
  assert.ok(Date.now() - new Date(avant.arriveeLe).getTime() < 3_600_000);
  // La même page, déjà au carnet personnel depuis longtemps : elle n'est pas neuve.
  await execute(
    `INSERT INTO gl_player_feuillet_states (player_id, feuillet_code, status, acquired_at)
     SELECT player_id, ?, 'discovered', '2026-01-05 10:00:00' FROM gl_team_members WHERE team_id = ? LIMIT 1`,
    [codeFound, teamId],
  );
  try {
    const [apres] = (await listeDeLEleve()).items;
    assert.strictEqual(new Date(apres.arriveeLe).getFullYear(), 2026);
    assert.strictEqual(new Date(apres.arriveeLe).getMonth(), 0);
  } finally {
    await execute('DELETE FROM gl_player_feuillet_states WHERE feuillet_code = ?', [codeFound]);
  }
  const prof = await request(app)
    .get('/api/gl/lore/feuillets')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  assert.ok(prof.body.items.every((i) => !('arriveeLe' in i)));
});

test('Joueur sans page : un carnet vide, sans rien annoncer', async () => {
  await execute("UPDATE gl_game_feuillet_states SET status = 'locked' WHERE feuillet_code = ?", [
    codeFound,
  ]);
  try {
    assert.deepStrictEqual(await listeDeLEleve(), { items: [], offreGameId: null });
  } finally {
    await execute(
      "UPDATE gl_game_feuillet_states SET status = 'discovered' WHERE feuillet_code = ?",
      [codeFound],
    );
  }
});

test('Joueur : feuillet trouvé = contenu lisible', async () => {
  const res = await request(app)
    .get('/api/gl/lore/feuillets')
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const found = res.body.items.find((i) => i.feuilletCode === codeFound);
  assert.ok(found);
  assert.strictEqual(found.progressStatus, 'discovered');
  // Chantier « pages » (DEC-172) : l'élève lit le texte de Sélène, et son résumé à part.
  assert.strictEqual(found.texte, 'TEXTE MJ Feuillet trouvé');
  assert.strictEqual(found.texteAccessible, 'Accessible Feuillet trouvé');
  assert.strictEqual(found.displayText, found.texte);
  assert.deepStrictEqual(found.equipeOrigine, { id: teamId, nom: 'Equipe Accès' });
});

test('Joueur : le texte d’une page trouvée n’est jamais coupé, même pâlie', async () => {
  await execute(
    'UPDATE gl_game_feuillet_states SET effacement_pct = 50 WHERE game_id = ? AND feuillet_code = ?',
    [gameId, codeFound],
  );
  try {
    const res = await request(app)
      .get(`/api/gl/lore/feuillets/${codeFound}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    assert.strictEqual(res.body.feuillet.effacementPct, 50);
    assert.strictEqual(res.body.feuillet.texte, 'TEXTE MJ Feuillet trouvé');
    assert.strictEqual(res.body.feuillet.displayText, 'TEXTE MJ Feuillet trouvé');
  } finally {
    await execute(
      'UPDATE gl_game_feuillet_states SET effacement_pct = 0 WHERE game_id = ? AND feuillet_code = ?',
      [gameId, codeFound],
    );
  }
});

test('Joueur : ni note d’auteur, ni mode d’apparition, page trouvée ou non ; le prof les garde', async () => {
  // DEC-184 et DEC-188 : le mode d'apparition d'une page peut porter un mot interdit à l'élève.
  await execute(
    "UPDATE gl_lore_feuillets SET mode_apparition = 'corbeau' WHERE feuillet_code IN (?, ?)",
    [codeInBiome, codeFound],
  );
  const PROF_SEUL = ['visageLabel', 'usageNote', 'lienNote', 'modeApparition'];
  const lire = async (token) =>
    (
      await request(app)
        .get('/api/gl/lore/feuillets')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body.items;
  const eleve = await lire(playerToken);
  assert.ok(eleve.length >= 1);
  for (const item of eleve) {
    for (const champ of PROF_SEUL) {
      assert.ok(!(champ in item), `${item.feuilletCode} : ${champ}`);
    }
  }
  for (const code of [codeInBiome, codeFound]) {
    const une = await request(app)
      .get(`/api/gl/lore/feuillets/${code}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    assert.ok(!JSON.stringify(une.body).includes('corbeau'), code);
  }
  // Seulement les pages du test : de vraies pages de Sélène (migration 416) disent « corbeau ».
  const duTest = eleve.filter((i) => i.feuilletCode === codeFound);
  assert.strictEqual(duTest.length, 1);
  assert.ok(!JSON.stringify(duTest).includes('corbeau'));
  const prof = (await lire(adminToken)).find((i) => i.feuilletCode === codeFound);
  for (const champ of PROF_SEUL) assert.ok(champ in prof, champ);
  assert.strictEqual(prof.modeApparition, 'corbeau');
});

test('Joueur : GET :code hors biome → 404, non trouvé dans le biome → aperçu, trouvé → contenu', async () => {
  await request(app)
    .get(`/api/gl/lore/feuillets/${codeOutBiome}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(404);

  const preview = await request(app)
    .get(`/api/gl/lore/feuillets/${codeInBiome}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual(preview.body.feuillet.displayText, null);
  assert.strictEqual(preview.body.feuillet.incipit, 'Incipit Feuillet dans le biome');

  const full = await request(app)
    .get(`/api/gl/lore/feuillets/${codeFound}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  assert.strictEqual(full.body.feuillet.displayText, 'TEXTE MJ Feuillet trouvé');
});

test('Tablette d’équipe : « Lire la page » sert les pages de son équipe, et rien d’autre (DEC-183)', async () => {
  const session = await ouvrirTablette({ gameId, teamId });
  const lire = (chemin) =>
    request(app).get(`/api/gl/lore/${chemin}`).set('Authorization', `Bearer ${session.token}`);
  const page = await lire(`feuillets/${codeFound}`).expect(200);
  assert.strictEqual(page.body.feuillet.texte, 'TEXTE MJ Feuillet trouvé');
  assert.strictEqual(page.body.offreGameId, null);
  assert.strictEqual(page.body.feuillet.discoveredBy, null);
  assert.strictEqual(page.body.feuillet.maPhrase, null);
  // Une page que l'équipe n'a pas : même réponse qu'une page qui n'existe pas, sans aperçu.
  for (const code of [codeInBiome, codeOutBiome, 'page-qui-n-existe-pas']) {
    const refus = await lire(`feuillets/${code}`).expect(404);
    // Affiché sur la feuille d'une tablette : « page », jamais « feuillet » (garde-fou 13).
    assert.strictEqual(refus.body.error, 'Page introuvable');
  }
  // La liste, elle, reste celle d'un compte.
  await lire('feuillets').expect(403);
});

test('MJ : accès intégral, pas de scoping biome ni masquage', async () => {
  const res = await request(app)
    .get('/api/gl/lore/feuillets')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
  const codes = res.body.items.map((i) => i.feuilletCode);
  assert.ok(codes.includes(codeOutBiome), 'MJ voit aussi les feuillets hors biome');
  const item = res.body.items.find((i) => i.feuilletCode === codeInBiome);
  assert.strictEqual(item.texte, 'TEXTE MJ Feuillet dans le biome');
});

test('Réglage plateforme : ajouter idee_cle à l’aperçu le révèle sur les feuillets verrouillés', async () => {
  await request(app)
    .put('/api/gl/admin/settings/gameplay.lore_feuillet_preview_fields')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ value: ['incipit', 'ideeCle'] })
    .expect(200);

  const res = await request(app)
    .get(`/api/gl/lore/feuillets/${codeInBiome}`)
    .set('Authorization', `Bearer ${playerToken}`)
    .expect(200);
  const locked = res.body.feuillet;
  assert.strictEqual(locked.progressStatus, 'locked');
  assert.strictEqual(locked.ideeCle, 'Idée Feuillet dans le biome');
  assert.strictEqual(locked.displayText, null); // le texte reste masqué

  // Restaure le défaut pour ne pas polluer les autres tests.
  await request(app)
    .put('/api/gl/admin/settings/gameplay.lore_feuillet_preview_fields')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ value: ['incipit'] })
    .expect(200);
});
