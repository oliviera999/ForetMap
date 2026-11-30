'use strict';

/**
 * Les notes du copiste (`gl_lore_feuillets.type = 'copiste'`) ne sortent par aucun chemin du
 * carnet (lot contenu-4, étape 3). Elles existent en base ; elles ne se liront que par leur propre
 * route (lot contenu-6). Ce test ferme, une à une :
 *
 *  - le groupe de pages d'un chapitre (Trame, repli de l'étude, repli de la consultation,
 *    présentation par un joueur) ;
 *  - les liasses d'ouverture et de clôture ;
 *  - le lien direct d'une consultation ;
 *  - les routes du carnet qui servent une page à un élève ou écrivent un état d'équipe.
 *
 * La note d'essai est posée dans le cas le plus défavorable : biome et plateau du chapitre joué,
 * marquée pour les deux liasses, liée à une zone, tenable. Le prof, lui, continue de tout lire.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne, queryAll } = require('../database');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const {
  resolveChapterFeuilletPool,
  isFeuilletInChapterPool,
} = require('../lib/glFeuilletChapterPool');
const { loadBundleFeuillets, grantFeuilletBundleForGame } = require('../lib/glFeuilletBundleGrant');
const { awardFeuilletFromConsultation } = require('../lib/glFeuilletAcquisition');

const db = { queryOne, queryAll, execute };
const stamp = Date.now();
// Biome propre au run : le groupe de pages d'un chapitre est un OU (biome / plateau / pays).
const biomeSlug = `copb${stamp}`.slice(0, 64);
const NOTE = `cop-essai-${stamp}`;
const TEMOIN = `page-essai-${stamp}`;
const LIEN_REF = `LIEN${String(stamp).slice(-8)}`;
const TEXTE_NOTE = `note d'essai du copiste ${stamp}, jamais servie`;

let chapterId = null;
let gameId = null;
let teamId = null;
let zoneId = null;
let playerId = null;
let playerToken = '';
let adminToken = '';

const etatNote = () =>
  queryOne(
    'SELECT status FROM gl_game_feuillet_states WHERE game_id = ? AND team_id = ? AND feuillet_code = ?',
    [gameId, teamId, NOTE],
  );
const joueur = (req) => req.set('Authorization', `Bearer ${playerToken}`);
const prof = (req) => req.set('Authorization', `Bearer ${adminToken}`);

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `gl.copiste.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe Copiste ${stamp}`, adminId: admin.id });
  await execute('INSERT IGNORE INTO gl_biomes (slug, nom, order_index) VALUES (?, ?, 992)', [
    biomeSlug,
    `Biome Copiste ${stamp}`,
  ]);
  await execute(
    'INSERT INTO gl_chapters (slug, title, plateau_number, order_index) VALUES (?, ?, 4, 903)',
    [`copiste-${stamp}`, `Chapitre Copiste ${stamp}`],
  );
  chapterId = Number(
    (await queryOne('SELECT id FROM gl_chapters WHERE slug = ? LIMIT 1', [`copiste-${stamp}`])).id,
  );
  await execute(
    'INSERT INTO gl_chapter_biomes (chapter_id, biome_slug, order_index) VALUES (?, ?, 0)',
    [chapterId, biomeSlug],
  );
  const zone = await execute(
    'INSERT INTO gl_kingdom_zones (chapter_id, label, points_json) VALUES (?, ?, ?)',
    [chapterId, `Zone Copiste ${stamp}`, '[]'],
  );
  zoneId = Number(zone.insertId);

  const colonnes =
    '(feuillet_code, type, liasse, titre, incipit, texte, biome_slug, plateau_number, kingdom_zone_id, tenir, lien_canal, lien_ref, offert_ouverture, offert_cloture, statut)';
  // La note d'essai : tout ce qui ferait entrer une page ordinaire partout.
  await execute(
    `INSERT INTO gl_lore_feuillets ${colonnes}
     VALUES (?, 'copiste', 'copiste-p4', 'Note d''essai', ?, ?, ?, 4, ?, 'oui', 'glossaire', ?, 1, 1, 'actif')`,
    [NOTE, TEXTE_NOTE, TEXTE_NOTE, biomeSlug, zoneId, LIEN_REF],
  );
  // Le témoin : une page du carnet, dans les mêmes conditions, qui passe partout.
  await execute(
    `INSERT INTO gl_lore_feuillets ${colonnes}
     VALUES (?, 'feuillet', NULL, 'Page témoin', 'Incipit témoin', 'Texte témoin', ?, 4, ?, 'oui', NULL, NULL, 1, 1, 'actif')`,
    [TEMOIN, biomeSlug, zoneId],
  );

  const gameSeed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId,
    createdBy: admin.id,
    teams: [{ name: 'Equipe Copiste', type: 'gnome' }],
  });
  gameId = Number(gameSeed.game.id);
  teamId = Number(gameSeed.teams[0].id);
  await execute('UPDATE gl_games SET status = ? WHERE id = ?', ['live', gameId]);
  const player = await createGlPlayer({ classId: cls.id, teamId, pseudo: `copiste-${stamp}` });
  playerId = player.id;
  await assignPlayerToGameTeam({ gameId, teamId, playerId: player.id });
  const tokens = await signTokens({
    adminId: admin.id,
    adminPermissions: ['gl.read', 'gl.game.manage', 'gl.content.manage', 'gl.settings.manage'],
    playerId: player.id,
    teamId,
  });
  adminToken = tokens.adminToken;
  playerToken = tokens.playerToken;
});

after(async () => {
  await execute('DELETE FROM gl_games WHERE id = ?', [gameId]).catch(() => {});
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?, ?)', [NOTE, TEMOIN]);
  await execute('DELETE FROM gl_kingdom_zones WHERE id = ?', [zoneId]).catch(() => {});
  await execute('DELETE FROM gl_chapters WHERE id = ?', [chapterId]).catch(() => {});
  await execute('DELETE FROM gl_biomes WHERE slug = ?', [biomeSlug]).catch(() => {});
});

test('groupe de pages du chapitre : la page témoin y est, la note du copiste jamais', async () => {
  const codes = (await resolveChapterFeuilletPool(db, { chapterId })).map((f) =>
    String(f.feuillet_code),
  );
  assert.ok(codes.includes(TEMOIN), 'la page témoin est dans le groupe');
  assert.ok(!codes.includes(NOTE), 'une note du copiste est sortie du groupe');

  assert.equal(await isFeuilletInChapterPool(db, { chapterId, feuilletCode: TEMOIN }), true);
  // Ni par le groupe (biome, plateau), ni par le lot d'ouverture (`offert_ouverture = 1`).
  assert.equal(await isFeuilletInChapterPool(db, { chapterId, feuilletCode: NOTE }), false);
});

test('aucun chapitre de la base ne propose une page du copiste', async () => {
  const chapitres = await queryAll('SELECT id FROM gl_chapters');
  for (const { id } of chapitres) {
    const pages = await resolveChapterFeuilletPool(db, { chapterId: Number(id) });
    const copiste = pages.filter((p) => p.type === 'copiste').map((p) => p.feuillet_code);
    assert.deepEqual(copiste, [], `chapitre ${id}`);
  }
});

test('liasses d’ouverture et de clôture : aucune page du copiste, même marquée', async () => {
  for (const liasse of ['ouverture', 'cloture']) {
    const pages = await loadBundleFeuillets(db, liasse);
    const codes = pages.map((f) => String(f.feuillet_code));
    assert.ok(codes.includes(TEMOIN), `${liasse} : la page témoin est remise`);
    assert.ok(!codes.includes(NOTE), `${liasse} : la note du copiste n'est pas remise`);
    assert.deepEqual(
      pages.filter((f) => f.type === 'copiste'),
      [],
      `${liasse} : aucune page du copiste`,
    );
    await grantFeuilletBundleForGame(db, { gameId, bundle: liasse, actorId: '1' });
  }
  assert.equal((await etatNote()) ?? null, null, 'aucun état d’équipe pour la note');
});

test('remise à la main de la liasse de fin par le prof : toujours sans page du copiste', async () => {
  const res = await prof(request(app).post(`/api/gl/lore/games/${gameId}/liasses/cloture`)).send(
    {},
  );
  assert.equal(res.status, 200);
  assert.equal((await etatNote()) ?? null, null);
});

test('consultation : le lien direct ne donne pas une note du copiste', async () => {
  const page = await awardFeuilletFromConsultation(db, {
    gameId,
    teamId,
    chapterId,
    source: 'glossary',
    sourceRef: LIEN_REF,
    playerId,
    playerName: 'Essai',
  });
  assert.notEqual(page?.feuilletCode ?? null, NOTE, 'la note liée n’est pas attribuée');
  assert.equal((await etatNote()) ?? null, null);
});

test('carnet, élève : la note n’est ni listée ni lisible par son code (404)', async () => {
  const liste = await joueur(request(app).get('/api/gl/lore/feuillets')).expect(200);
  const codes = liste.body.items.map((i) => i.feuilletCode);
  assert.ok(codes.includes(TEMOIN), 'la page témoin est listée (biome joué)');
  assert.ok(!codes.includes(NOTE), 'la note du copiste n’est pas listée');
  assert.ok(!JSON.stringify(liste.body).includes(TEXTE_NOTE), 'le texte de la note ne sort pas');

  await joueur(request(app).get(`/api/gl/lore/feuillets/${NOTE}`)).expect(404);
  await joueur(request(app).get(`/api/gl/lore/feuillets/${TEMOIN}`)).expect(200);
});

test('carnet, élève : une des 45 notes posées par la migration répond 404', async (t) => {
  const note = await queryOne(
    "SELECT feuillet_code FROM gl_lore_feuillets WHERE feuillet_code = 'cop-p1-01' AND statut = 'actif'",
  );
  if (!note) {
    t.skip('notes du copiste absentes de cette base');
    return;
  }
  await joueur(request(app).get('/api/gl/lore/feuillets/cop-p1-01')).expect(404);
  const liste = await joueur(request(app).get('/api/gl/lore/feuillets')).expect(200);
  assert.deepEqual(
    liste.body.items.filter((i) => String(i.feuilletCode).startsWith('cop-')),
    [],
  );
});

test('présentation par code : refusée à l’élève (404) comme au prof (409), sans état d’équipe', async () => {
  const eleve = await joueur(
    request(app).post(`/api/gl/lore/games/${gameId}/feuillets/${NOTE}/present`),
  ).send({ teamId });
  assert.equal(eleve.status, 404);
  assert.ok(!JSON.stringify(eleve.body).includes(TEXTE_NOTE));

  const mj = await prof(
    request(app).post(`/api/gl/lore/games/${gameId}/feuillets/${NOTE}/present`),
  ).send({ teamId });
  assert.equal(mj.status, 409);
  assert.equal((await etatNote()) ?? null, null);

  const evenements = await queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'feuillet_discovered' AND payload_json LIKE ?",
    [gameId, `%${NOTE}%`],
  );
  assert.deepEqual(evenements, [], 'aucun évènement ne pousse la note aux tablettes');
});

test('« lu » et « tenu » : aucun état d’équipe ne naît pour une note, prof compris', async () => {
  for (const geste of ['read', 'hold']) {
    const eleve = await joueur(
      request(app).post(`/api/gl/lore/games/${gameId}/feuillets/${NOTE}/${geste}`),
    ).send({ teamId });
    assert.equal(eleve.status, 409, `${geste}, élève`);
    const mj = await prof(
      request(app).post(`/api/gl/lore/games/${gameId}/feuillets/${NOTE}/${geste}`),
    ).send({ teamId });
    assert.equal(mj.status, 409, `${geste}, prof`);
  }
  assert.equal((await etatNote()) ?? null, null);
});

test('candidats d’une zone : la note liée à la zone n’est pas proposée à l’élève', async () => {
  const eleve = await joueur(
    request(app).get(`/api/gl/lore/games/${gameId}/zones/${zoneId}/feuillets`),
  ).expect(200);
  const codes = eleve.body.items.map((i) => i.feuilletCode);
  assert.ok(codes.includes(TEMOIN), 'la page témoin est candidate');
  assert.ok(!codes.includes(NOTE), 'la note du copiste ne l’est pas');
});

test('même avec un état d’équipe forcé en base, le carnet ne sert pas la note à l’élève', async () => {
  await execute(
    `INSERT INTO gl_game_feuillet_states (game_id, team_id, feuillet_code, status, unlocked_via, discovered_at)
     VALUES (?, ?, ?, 'read', 'story', NOW())`,
    [gameId, teamId, NOTE],
  );
  try {
    const liste = await joueur(request(app).get('/api/gl/lore/feuillets')).expect(200);
    assert.ok(!liste.body.items.some((i) => i.feuilletCode === NOTE));
    assert.ok(!JSON.stringify(liste.body).includes(TEXTE_NOTE));
    await joueur(request(app).get(`/api/gl/lore/feuillets/${NOTE}`)).expect(404);
  } finally {
    await execute(
      'DELETE FROM gl_game_feuillet_states WHERE game_id = ? AND team_id = ? AND feuillet_code = ?',
      [gameId, teamId, NOTE],
    );
  }
});

test('le prof continue de tout lire : liste et page par son code', async () => {
  const page = await prof(request(app).get(`/api/gl/lore/feuillets/${NOTE}`)).expect(200);
  assert.equal(page.body.feuillet.feuilletCode, NOTE);
  assert.equal(page.body.feuillet.texte, TEXTE_NOTE);

  const liste = await prof(request(app).get('/api/gl/lore/feuillets?liasse=copiste-p4')).expect(
    200,
  );
  assert.ok(liste.body.items.some((i) => i.feuilletCode === NOTE));
});
