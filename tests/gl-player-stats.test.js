'use strict';

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne } = db;
const { applyBourseDeltaTx } = require('../lib/glBourses');
const { invalidateGameplayCache } = require('../lib/glSettings');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');
const {
  applyVitalityChangeEvent,
  applySpellCastEvent,
  applyMarketTrade,
  emptyVitalityFlows,
  buildPlayerStats,
  applyLedgerRows,
  computePlayerCatalogTotals,
  sumCatalogTotals,
  buildClassStats,
} = require('../lib/glPlayerStats');

const stamp = Date.now();
let classId = null;
let gameId = null;
let playerAId = null;
let playerBId = null;
let playerToken = '';
let mjToken = '';

async function setVitalityEnabled(enabled) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.vitality_enabled', ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [JSON.stringify(!!enabled)],
  );
  invalidateGameplayCache();
}

before(async () => {
  await initSchema();
  await setVitalityEnabled(true);

  const admin = await createGlAdmin({
    email: `stats.mj.${stamp}@ecole.local`,
    displayName: 'MJ Stats',
  });
  const cls = await createGlClass({
    name: `Classe Stats ${stamp}`,
    adminId: admin.id,
  });
  classId = Number(cls.id);

  const playerA = await createGlPlayer({
    classId,
    pseudo: `stats-a-${stamp}`,
    healthPoints: 5,
    powerPoints: 4,
  });
  const playerB = await createGlPlayer({
    classId,
    pseudo: `stats-b-${stamp}`,
    healthPoints: 3,
    powerPoints: 3,
  });
  playerAId = Number(playerA.id);
  playerBId = Number(playerB.id);

  const { chapter } = await createGlChapterWithMarker({ slug: `stats-ch-${stamp}` });
  const { game, teams } = await createGlGameWithTeams({
    classId,
    chapterId: chapter.id,
    createdBy: admin.id,
    teams: [{ name: 'Equipe A' }],
  });
  gameId = Number(game.id);
  await assignPlayerToGameTeam({ gameId, teamId: teams[0].id, playerId: playerAId });
  await assignPlayerToGameTeam({ gameId, teamId: teams[0].id, playerId: playerBId });

  await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'mj', ?, 'vitality_change', ?, NOW())`,
    [
      gameId,
      teams[0].id,
      String(admin.id),
      JSON.stringify({
        healthDelta: 2,
        powerDelta: -1,
        results: [{ playerId: playerAId, health: 7, power: 3 }],
      }),
    ],
  );

  await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'team', ?, 'spell_cast', ?, NOW())`,
    [
      gameId,
      teams[0].id,
      String(playerAId),
      JSON.stringify({
        contributions: [{ playerId: playerAId, gems: 1, hearts: 0 }],
      }),
    ],
  );

  await execute(
    `INSERT INTO gl_market_trades
      (class_id, player_low_id, player_high_id, initiator_player_id, status, created_at, updated_at, completed_at)
     VALUES (?, ?, ?, ?, 'completed', NOW(), NOW(), NOW())`,
    [classId, playerAId, playerBId, playerAId],
  );
  const trade = await queryOne(
    'SELECT id FROM gl_market_trades WHERE class_id = ? ORDER BY id DESC LIMIT 1',
    [classId],
  );
  await execute(
    `INSERT INTO gl_market_trade_sides (trade_id, player_id, offer_health, offer_power, accepted)
     VALUES (?, ?, 1, 0, 1), (?, ?, 0, 1, 1)`,
    [trade.id, playerAId, trade.id, playerBId],
  );

  await execute(
    `INSERT INTO gl_learning_acknowledgements
      (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'species', 'SP001', NOW()),
            ('gl_player', ?, 'glossary', 'GL0001', NOW())`,
    [String(playerAId), String(playerAId)],
  );

  const tokens = await signTokens({
    adminId: admin.id,
    playerId: playerAId,
    playerPseudo: playerA.pseudo,
    adminPermissions: ['gl.read', 'gl.players.manage', 'gl.game.manage'],
  });
  mjToken = tokens.adminToken;
  playerToken = tokens.playerToken;
});

test('agrégation pure : vitality_change, spell_cast, marché', () => {
  const flows = {};
  applyVitalityChangeEvent(flows, {
    healthDelta: 2,
    powerDelta: -1,
    results: [{ playerId: playerAId }],
  });
  applySpellCastEvent(flows, {
    contributions: [{ playerId: playerAId, gems: 1, hearts: 0 }],
  });
  applyMarketTrade(flows, { player_low_id: playerAId, player_high_id: playerBId }, [
    { player_id: playerAId, offer_health: 1, offer_power: 0 },
    { player_id: playerBId, offer_health: 0, offer_power: 1 },
  ]);
  assert.strictEqual(flows[playerAId].heartsGained, 2);
  assert.strictEqual(flows[playerAId].heartsLost, 1);
  assert.strictEqual(flows[playerAId].gemsGained, 1);
  assert.strictEqual(flows[playerAId].gemsLost, 2);
  assert.strictEqual(flows[playerBId].heartsGained, 1);
  assert.strictEqual(flows[playerBId].gemsLost, 1);
});

test('M24 : la conversion de la migration 373 (cause `migration`) n’est pas un gain de gemmes', () => {
  const flows = {};
  applyLedgerRows(flows, [
    { player_id: 41, cause: 'page_tenue', gain_h: 3, perte_h: 0, gain_g: 0, perte_g: 0 },
    // Ligne écrite par la migration 373 : `delta_health = 0`, `delta_power` = cœurs convertis.
    { player_id: 41, cause: 'migration', gain_h: 0, perte_h: 0, gain_g: 3, perte_g: 0 },
  ]);
  assert.strictEqual(flows[41].heartsGained, 3);
  assert.strictEqual(flows[41].gemsGained, 0);
});

test('emptyVitalityFlows retourne des zéros', () => {
  const f = emptyVitalityFlows();
  assert.deepStrictEqual(f, {
    heartsGained: 0,
    heartsLost: 0,
    gemsGained: 0,
    gemsLost: 0,
  });
});

test('GET /api/gl/stats/me — joueur lit ses stats', async () => {
  const res = await request(app)
    .get('/api/gl/stats/me')
    .set('Authorization', `Bearer ${playerToken}`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.id, playerAId);
  assert.strictEqual(res.body.stats.hearts, 5);
  assert.strictEqual(res.body.stats.gems, 4);
  assert.strictEqual(res.body.stats.hearts_gained, 2);
  assert.strictEqual(res.body.stats.hearts_lost, 1);
  assert.strictEqual(res.body.stats.gems_lost, 2);
  assert.strictEqual(res.body.stats.species_learned, 1);
  assert.strictEqual(res.body.stats.glossary_learned, 1);
  assert.strictEqual(res.body.vitalityEnabled, true);
});

test('GET /api/gl/stats/class — joueur refusé', async () => {
  const res = await request(app)
    .get(`/api/gl/stats/class?class_id=${classId}`)
    .set('Authorization', `Bearer ${playerToken}`);
  assert.strictEqual(res.status, 403);
});

test('GET /api/gl/stats/class — MJ agrège la classe', async () => {
  const res = await request(app)
    .get(`/api/gl/stats/class?class_id=${classId}`)
    .set('Authorization', `Bearer ${mjToken}`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.classId, classId);
  assert.ok(Array.isArray(res.body.players));
  assert.ok(res.body.players.length >= 2);
  const playerA = res.body.players.find((p) => p.id === playerAId);
  assert.ok(playerA);
  assert.strictEqual(playerA.stats.hearts_gained, 2);
  assert.strictEqual(playerA.stats.species_learned, 1);
  assert.ok(res.body.classTotals);
  assert.strictEqual(res.body.classTotals.active_players, res.body.players.length);
});

test('GET /api/gl/stats/me — vitalité désactivée masque le bloc', async () => {
  await setVitalityEnabled(false);
  const res = await request(app)
    .get('/api/gl/stats/me')
    .set('Authorization', `Bearer ${playerToken}`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.vitalityEnabled, false);
  assert.strictEqual(res.body.stats.hearts, undefined);
  assert.strictEqual(res.body.stats.species_learned, 1);
  await setVitalityEnabled(true);
});

test('M22 : partie avec grand livre — pages tenues, Trame, gain rogné compté à l’effectif ; départ, réserve et remboursements à part', async () => {
  const admin = await createGlAdmin({
    email: `stats.mj.livre.${stamp}@ecole.local`,
    displayName: 'MJ Stats livre',
  });
  const cls = await createGlClass({ name: `Classe Stats livre ${stamp}`, adminId: admin.id });
  const cid = Number(cls.id);
  const joueur = await createGlPlayer({
    classId: cid,
    pseudo: `stats-livre-${stamp}`,
    healthPoints: 0,
    powerPoints: 0,
  });
  const pid = Number(joueur.id);
  const { chapter } = await createGlChapterWithMarker({ slug: `stats-livre-ch-${stamp}` });
  const { game, teams } = await createGlGameWithTeams({
    classId: cid,
    chapterId: chapter.id,
    createdBy: admin.id,
    teams: [{ name: 'Equipe Livre' }],
  });
  const gid = Number(game.id);
  const tid = Number(teams[0].id);
  await assignPlayerToGameTeam({ gameId: gid, teamId: tid, playerId: pid });

  const mouvement = (dg, cause, extra = {}) =>
    db.withTransaction((tx) =>
      applyBourseDeltaTx(tx, { gameId: gid, playerId: pid, dg, cause, ...extra }),
    );
  await mouvement(3, 'depart'); // 3 — bourse de départ : ni gagnée ni dépensée
  await mouvement(2, 'page_tenue'); // 5
  await mouvement(1, 'trame'); // 6
  await mouvement(-2, 'sort_pot'); // 4
  await mouvement(1, 'sort_rembourse'); // 5 — le sort refusé est rendu : dépense nette 1
  await mouvement(-1, 'don'); // 4
  // Gain de 3 rogné au plafond (5) : 1 effectif, le surplus (2) part à la réserve de l'équipe.
  const rogne = await mouvement(3, 'case_positive', { caps: { maxPower: 5 }, reserveTeamId: tid });
  assert.equal(rogne.dgApplied, 1);
  assert.ok(rogne.reserve, 'le surplus est entré à la réserve');
  // Un ancien évènement de vitalité de la même partie ne doit pas être compté en plus du livre.
  await execute(
    `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
     VALUES (?, ?, 'mj', ?, 'vitality_change', ?, NOW())`,
    [
      gid,
      tid,
      String(admin.id),
      JSON.stringify({ healthDelta: 0, powerDelta: 9, results: [{ playerId: pid }] }),
    ],
  );

  const stats = await buildPlayerStats(db, pid, { vitalityEnabled: true });
  assert.equal(stats.stats.gems, 5);
  assert.deepEqual(
    { gagnees: stats.stats.gems_gained, depensees: stats.stats.gems_lost },
    { gagnees: 4, depensees: 2 },
    'gagnées : 2 (pages) + 1 (Trame) + 1 (effectif rogné) ; dépensées : 2 − 1 remboursé + 1 (don)',
  );
  assert.equal(stats.stats.hearts_gained, 0);
  assert.equal(stats.stats.hearts_lost, 0);
});

test('M22 : repli — une partie sans grand livre garde l’ancien calcul (évènements, Marché)', async () => {
  const stats = await buildPlayerStats(db, playerAId, { vitalityEnabled: true });
  assert.equal(stats.stats.hearts_gained, 2);
  assert.equal(stats.stats.hearts_lost, 1);
  assert.equal(stats.stats.gems_gained, 1);
  assert.equal(stats.stats.gems_lost, 2);
});

test('totaux d’un élève : mondes visités, plus ce qu’il a étudié ailleurs', () => {
  const catalog = {
    species: [
      { code: 'A', biomes: ['savane'] },
      { code: 'B', biomes: ['savane'] },
      { code: 'C', biomes: ['sahara'] },
      { code: 'D', biomes: ['mangrove'] },
    ],
    glossary: [
      { code: 'G1', partout: true, biomes: [] },
      { code: 'G2', partout: false, biomes: ['savane', 'sahara'] },
      { code: 'G3', partout: false, biomes: ['mangrove'] },
    ],
    tutorials: [
      { code: '1', chapterId: null },
      { code: '2', chapterId: 7 },
      { code: '3', chapterId: 8 },
    ],
  };
  const worlds = (chapters, biomes) => ({
    chapterIds: new Set(chapters),
    biomeSlugs: new Set(biomes),
  });

  assert.deepStrictEqual(computePlayerCatalogTotals(catalog, worlds([7], ['savane']), {}), {
    species_total: 2,
    glossary_total: 2,
    tutorials_total: 2,
  });
  // Un mot de deux mondes visités ne compte qu'une fois.
  assert.deepStrictEqual(
    computePlayerCatalogTotals(catalog, worlds([7, 8], ['savane', 'sahara']), {}),
    { species_total: 3, glossary_total: 2, tutorials_total: 3 },
  );
  // Étudié hors des mondes visités, ou archivé depuis : jamais « 3 / 2 ».
  assert.strictEqual(
    computePlayerCatalogTotals(catalog, worlds([7], ['savane']), {
      species: new Set(['A', 'D', 'ARCHIVE']),
    }).species_total,
    4,
  );
  // Aucun monde visité : pas de total.
  assert.deepStrictEqual(computePlayerCatalogTotals(catalog, undefined, {}), {
    species_total: null,
    glossary_total: null,
    tutorials_total: 1,
  });
});

test('totaux de la classe : somme des totaux des élèves', () => {
  const row = (total, learned) => ({
    stats: { species_learned: learned, glossary_learned: 0, tutorials_read: 0 },
    catalogTotals: { species_total: total, glossary_total: null, tutorials_total: 0 },
  });
  assert.deepStrictEqual(sumCatalogTotals([row(49, 3), row(98, 1), row(null, 2)]), {
    species_total: 149,
    glossary_total: null,
    tutorials_total: 0,
  });
});

test('stats : les totaux suivent les parties jouées par chaque élève, brouillon exclu', async () => {
  const admin = await createGlAdmin({
    email: `stats.mondes.${stamp}@ecole.local`,
    displayName: 'MJ Mondes',
  });
  const cls = await createGlClass({ name: `Classe Mondes ${stamp}`, adminId: admin.id });
  const cid = Number(cls.id);
  const joueurs = [];
  for (const lettre of ['a', 'b', 'c']) {
    const p = await createGlPlayer({ classId: cid, pseudo: `joueur-${lettre}-${stamp}` });
    joueurs.push(Number(p.id));
  }
  const [ancien, arrive, sansPartie] = joueurs;

  // Trois mondes : 2, 3 et 4 espèces ; le troisième n'est joué qu'en brouillon.
  const mondes = [];
  for (const [i, nbEspeces] of [2, 3, 4].entries()) {
    const slug = `st${i}_${stamp}`;
    await execute('INSERT INTO gl_biomes (slug, nom, order_index) VALUES (?, ?, 999)', [
      slug,
      `Biome ${slug}`,
    ]);
    for (let n = 0; n < nbEspeces; n += 1) {
      await execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, statut)
         VALUES (?, ?, 'flore', ?, 'actif')`,
        [`T${stamp}${i}${n}`, slug, `Plante ${i}${n}`],
      );
    }
    const { chapter } = await createGlChapterWithMarker({
      slug: `stats-monde-${i}-${stamp}`,
      biomeSlugs: [slug],
    });
    const { game, teams } = await createGlGameWithTeams({
      classId: cid,
      chapterId: chapter.id,
      createdBy: admin.id,
      name: `Partie monde ${i} ${stamp}`,
      status: ['ended', 'live', 'draft'][i],
      teams: [{ name: 'Equipe' }],
    });
    mondes.push({ gameId: game.id, teamId: teams[0].id });
  }
  for (const monde of mondes) await assignPlayerToGameTeam({ ...monde, playerId: ancien });
  await assignPlayerToGameTeam({ ...mondes[1], playerId: arrive });
  await execute(
    `INSERT INTO gl_learning_acknowledgements
      (reader_user_type, reader_user_id, target_type, target_code, acknowledged_at)
     VALUES ('gl_player', ?, 'species', ?, NOW())`,
    [String(ancien), `T${stamp}00`],
  );

  const total = async (id) => (await buildPlayerStats(db, id)).catalogTotals;
  assert.strictEqual((await total(ancien)).species_total, 5);
  assert.strictEqual((await total(arrive)).species_total, 3);
  assert.strictEqual((await total(sansPartie)).species_total, null);
  assert.strictEqual((await total(sansPartie)).glossary_total, null);

  const classe = await buildClassStats(db, cid);
  assert.strictEqual(classe.classTotals.species_learned, 1);
  assert.strictEqual(classe.classTotals.catalog.species_total, 8);
  const ligne = classe.players.find((p) => p.id === arrive);
  assert.strictEqual(ligne.catalogTotals.species_total, 3);
});
