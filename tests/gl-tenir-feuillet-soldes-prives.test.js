'use strict';

/**
 * Pages trouvées en « Tenir » : aucune gemme, aucun solde (audit du 01/12/2026, M18 et M20).
 *
 * - M18 : en « Tenir », une page ne coûte jamais de gemme, même avec le réglage
 *   `gameplay.lore_gemme_costs_enabled` allumé (étude d'espèce, consultation du glossaire,
 *   présentation de page). Tout évènement de page qui porte une clé `vitality` est privé :
 *   le prof le relit, une autre équipe et la projection voient la page, pas les bourses.
 *   Le jeu classique garde son débit et son évènement public.
 * - M20 : une page révélée pour une équipe sans membre s'écrit, sans débit, au lieu d'un
 *   400 `TEAM_EMPTY` qui perdait la page après l'écriture de l'acquis.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { evenementFeuilletSansSoldesPublics } = require('../lib/glLoreFeuilletEvents');
const { normalizeEventRow } = require('../lib/glGameEvents');
const { redactPrivateEventPayload } = require('../lib/realtime');
const {
  createTenirGame,
  setPlayerBourses,
  readPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const {
  createGlClass,
  createGlPlayer,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const court = String(stamp).slice(-6);
const speciesCode = `SP${court}`;
const feuilletCode = `fv${String(stamp).slice(-8)}`;

let ctx;
let classique;

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

/** Espèce active et page `lien_canal = 'espece'` qui coûte une gemme. */
async function creerEspeceEtPage(espece, page) {
  await execute(
    `INSERT INTO gl_species (
       species_code, biome_slug, type, nom_commun, nom_scientifique, statut, created_at, updated_at
     ) VALUES (?, 'toundra', 'faune', 'Espèce d essai', 'Testus privatus', 'actif', NOW(), NOW())`,
    [espece],
  );
  await creerPage(page, 'espece', espece);
}

async function creerPage(page, canal, ref) {
  await execute(
    `INSERT INTO gl_lore_feuillets (
       feuillet_code, type, titre, biome_slug, ordre_voyage, ordre_liasse, ordre_recit,
       mode_apparition, effacement, vierge, cout_gemme, gain_coeur,
       lien_canal, lien_ref, statut, created_at, updated_at
     ) VALUES (?, 'feuillet', 'Page d essai', 'toundra', 950, 1, 1, 'boite', 'non', 0, 1, 0,
       ?, ?, 'actif', NOW(), NOW())`,
    [page, canal, ref],
  );
}

async function evenementStocke(gameId, page) {
  return queryOne(
    `SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at
       FROM gl_game_events
      WHERE game_id = ? AND event_type = 'feuillet_discovered'
        AND payload_json LIKE ?
      ORDER BY id DESC LIMIT 1`,
    [gameId, `%"${page}"%`],
  );
}

async function bourses(joueurs) {
  return Promise.all(joueurs.map((p) => readPlayerBourses(p.id)));
}

/** Une autre équipe et la projection voient la page annoncée, jamais ses soldes. */
async function verifierSoldesInvisibles(page, autreToken) {
  const proj = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken));
  assert.equal(proj.status, 201, JSON.stringify(proj.body));

  for (const [label, token] of [
    ['autre équipe', autreToken],
    ['projection', proj.body.token],
  ]) {
    const journal = await request(app)
      .get(`/api/gl/journal/games/${ctx.game.id}?limit=80`)
      .set(auth(token));
    assert.equal(journal.status, 200, `${label} : ${JSON.stringify(journal.body?.error || '')}`);
    const evt = journal.body.events.find((e) => e.payload?.feuilletCode === page);
    assert.ok(evt, `${label} : la page reste annoncée`);
    assert.equal(evt.payload.redacted, true, `${label} : évènement expurgé`);
    assert.equal(evt.payload.titre, 'Page d essai');
    assert.ok(!('vitality' in evt.payload), `${label} : pas de soldes`);
    assert.ok(!JSON.stringify(evt).includes('vitalityResults'));

    const etat = await request(app).get(`/api/gl/games/${ctx.game.id}`).set(auth(token));
    assert.equal(etat.status, 200);
    for (const liste of [etat.body.events, etat.body.replay.timeline]) {
      const ligne = liste.find((e) => e.payload?.feuilletCode === page);
      assert.ok(ligne, `${label} : page dans l'état`);
      assert.ok(!('vitality' in ligne.payload));
    }
  }

  const mj = await request(app)
    .get(`/api/gl/journal/games/${ctx.game.id}?limit=80`)
    .set(auth(ctx.adminToken));
  const vu = mj.body.events.find((e) => e.payload?.feuilletCode === page);
  assert.ok(vu, 'le prof relit la page');
  assert.equal(vu.payload.private, true);
  assert.ok('vitality' in vu.payload, 'le prof relit le payload complet');
}

test('évènement de page : privé en « Tenir » dès qu’il porte une clé vitality, public sinon', () => {
  const avecSoldes = {
    feuilletCode: 'F1',
    vitality: { vitalityResults: [{ playerId: 1, power: 3 }] },
  };
  // Jeu classique : inchangé.
  assert.equal(evenementFeuilletSansSoldesPublics(avecSoldes, false), avecSoldes);
  // « Tenir », sans clé vitality : rien à cacher.
  const sansCle = evenementFeuilletSansSoldesPublics({ feuilletCode: 'F1', titre: 'Page' }, true);
  assert.equal(sansCle.private, undefined);
  assert.equal(sansCle.feuilletCode, 'F1');
  // « Tenir », clé vitality sans soldes (aucun débit) : privée quand même, sans condition.
  for (const vitality of [{ healthDelta: 0, powerDelta: 0, vitalityResults: null }, null]) {
    const prive = evenementFeuilletSansSoldesPublics({ feuilletCode: 'F1', vitality }, true);
    assert.equal(prive.private, true);
    assert.deepEqual(prive.publicKeys, ['feuilletCode']);
  }
  const prive = evenementFeuilletSansSoldesPublics(avecSoldes, true);
  assert.equal(prive.private, true);
  assert.ok(!prive.publicKeys.includes('vitality'));
});

before(async () => {
  await initSchema();
  // Éteint par défaut (chantier « pages », DEC-175) : la consultation d'un terme se teste allumée.
  await setGlSetting('gameplay.lore_feuillet_acquisition_enabled', true);
  ctx = await createTenirGame({
    stamp,
    settings: { 'gameplay.lore_gemme_costs_enabled': true },
  });
  await creerEspeceEtPage(speciesCode, feuilletCode);

  // Partie de jeu classique (sans `tenir_profil`) : deux joueurs en équipe A, un en B, C vide.
  const cls = await createGlClass({
    name: `Classe classique ${stamp}`,
    school: 'Ecole Test',
    adminId: ctx.admin.id,
  });
  const seed = await createGlGameWithTeams({
    classId: cls.id,
    chapterId: ctx.chapter.id,
    name: `Partie classique ${stamp}`,
    createdBy: ctx.admin.id,
    status: 'live',
    teams: [
      { name: 'Classique A', type: 'gnome' },
      { name: 'Classique B', type: 'unicorn' },
      { name: 'Classique vide', type: 'gnome' },
    ],
  });
  const joueurs = [];
  for (const [i, team] of [seed.teams[0], seed.teams[0], seed.teams[1]].entries()) {
    const pseudo = `classique-${i}-${stamp}`;
    const player = await createGlPlayer({ classId: cls.id, pseudo });
    await assignPlayerToGameTeam({ gameId: seed.game.id, teamId: team.id, playerId: player.id });
    const { playerToken } = await signTokens({
      playerId: player.id,
      playerPseudo: pseudo,
      teamId: team.id,
    });
    joueurs.push({ id: Number(player.id), teamId: Number(team.id), token: playerToken });
  }
  classique = { game: seed.game, teams: seed.teams, players: joueurs };
});

after(async () => {
  await setGlSetting('gameplay.lore_gemme_costs_enabled', false);
  await setGlSetting('gameplay.lore_feuillet_acquisition_enabled', false);
});

test('« Tenir », coût allumé : étudier une espèce ne débite aucune gemme ; les soldes ne sortent pas', async () => {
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

  for (const b of await bourses(equipe)) {
    assert.equal(b.power, 4, 'aucune gemme débitée en « Tenir »');
  }

  const stocke = await evenementStocke(ctx.game.id, feuilletCode);
  const brut = JSON.parse(stocke.payload_json);
  assert.equal(brut.private, true);
  assert.ok(!brut.publicKeys.includes('vitality'));
  assert.equal(brut.vitality.powerDelta, 0);

  await verifierSoldesInvisibles(feuilletCode, autre.token);

  const diffuse = redactPrivateEventPayload(normalizeEventRow(stocke));
  assert.equal(diffuse.payload.redacted, true);
  assert.equal(diffuse.payload.feuilletCode, feuilletCode);
  assert.ok(!('vitality' in diffuse.payload));
});

test('« Tenir », coût allumé : consulter un terme du glossaire ne débite rien ; évènement privé', async () => {
  const terme = `GZ${court}`;
  const page = `fg${String(stamp).slice(-8)}`;
  await execute(
    `INSERT INTO gl_glossary_terms (glossary_code, terme, categorie, statut, created_at, updated_at)
     VALUES (?, 'Terme d essai', 'essai', 'actif', NOW(), NOW())`,
    [terme],
  );
  await creerPage(page, 'glossaire', terme);

  const cible = ctx.players[1];
  const equipe = ctx.players.filter((p) => p.teamId === cible.teamId);
  const autre = ctx.players.find((p) => p.teamId !== cible.teamId);
  for (const p of equipe) await setPlayerBourses(p.id, 3, 4);

  const post = await request(app)
    .post(`/api/gl/learning/glossary/${terme}`)
    .set(auth(cible.token))
    .send({ confirm: true, gameId: ctx.game.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.feuilletRevealed?.feuilletCode, page);

  for (const b of await bourses(equipe)) {
    assert.equal(b.power, 4, 'aucune gemme débitée en « Tenir »');
  }

  const brut = JSON.parse((await evenementStocke(ctx.game.id, page)).payload_json);
  assert.equal(brut.private, true, 'la consultation reconnaît la partie « Tenir »');
  assert.ok(!brut.publicKeys.includes('vitality'));

  await verifierSoldesInvisibles(page, autre.token);
});

test('« Tenir », coût allumé : présenter une page à une équipe ne débite rien ; évènement privé', async () => {
  const page = `fp${String(stamp).slice(-8)}`;
  await creerPage(page, null, null);
  const team = ctx.teams[2];
  const equipe = ctx.players.filter((p) => p.teamId === Number(team.id));
  const autre = ctx.players.find((p) => p.teamId !== Number(team.id));
  for (const p of equipe) await setPlayerBourses(p.id, 3, 4);

  const post = await request(app)
    .post(`/api/gl/lore/games/${ctx.game.id}/feuillets/${page}/present`)
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.vitality.powerDelta, 0);

  for (const b of await bourses(equipe)) {
    assert.equal(b.power, 4, 'aucune gemme débitée en « Tenir »');
  }
  const brut = JSON.parse((await evenementStocke(ctx.game.id, page)).payload_json);
  assert.equal(brut.private, true);
  await verifierSoldesInvisibles(page, autre.token);
});

test('jeu classique, coût allumé : l’étude débite l’équipe et l’évènement reste public', async () => {
  const espece = `SC${court}`;
  const page = `fc${String(stamp).slice(-8)}`;
  await creerEspeceEtPage(espece, page);
  const [cible] = classique.players;
  const equipe = classique.players.filter((p) => p.teamId === cible.teamId);
  for (const p of equipe) await setPlayerBourses(p.id, 3, 4);

  const post = await request(app)
    .post(`/api/gl/learning/species/${espece}`)
    .set(auth(cible.token))
    .send({ confirm: true, gameId: classique.game.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.feuilletRevealed?.feuilletCode, page);

  for (const b of await bourses(equipe)) assert.equal(b.power, 3, 'une gemme débitée');

  const brut = JSON.parse((await evenementStocke(classique.game.id, page)).payload_json);
  assert.equal(brut.private, undefined, 'évènement public en jeu classique');
  assert.equal(brut.vitality.vitalityResults.length, equipe.length);
});

test('M20 — jeu classique : le prof fait étudier une espèce pour une équipe vide → page écrite, aucun débit', async () => {
  const espece = `SV${court}`;
  const page = `fe${String(stamp).slice(-8)}`;
  await creerEspeceEtPage(espece, page);
  const vide = classique.teams[2];
  const tous = classique.players;
  const avant = await bourses(tous);

  const post = await request(app)
    .post(`/api/gl/learning/species/${espece}`)
    .set(auth(ctx.adminToken))
    .send({ confirm: true, gameId: classique.game.id, teamId: vide.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.feuilletRevealed?.feuilletCode, page);

  const etat = await queryOne(
    `SELECT status FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
    [classique.game.id, vide.id, page],
  );
  assert.ok(etat, 'la page est écrite pour l’équipe vide');
  assert.deepEqual(await bourses(tous), avant, 'aucune bourse touchée');
  const brut = JSON.parse((await evenementStocke(classique.game.id, page)).payload_json);
  assert.equal(brut.vitality.applied, false);
  assert.equal(brut.vitality.powerDelta, 0);
});

test('M20 — jeu classique : présenter une page à une équipe vide → succès sans débit (plus de 400)', async () => {
  const page = `fz${String(stamp).slice(-8)}`;
  await creerPage(page, null, null);
  const vide = classique.teams[2];
  const post = await request(app)
    .post(`/api/gl/lore/games/${classique.game.id}/feuillets/${page}/present`)
    .set(auth(ctx.adminToken))
    .send({ teamId: vide.id });
  assert.equal(post.status, 200, JSON.stringify(post.body));
  assert.equal(post.body.vitality.applied, false);
  assert.equal(post.body.vitality.powerDelta, 0);
});
