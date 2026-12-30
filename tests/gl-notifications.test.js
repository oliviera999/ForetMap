'use strict';

/**
 * G&L — notifications gardées par le serveur (migration 450, `lib/glNotifications.js`,
 * `routes/gl/notifications.js`) : qui en reçoit, à quelle occasion, avec quels mots ; isolement
 * par compte et par produit ; purge et cascade. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const request = require('supertest');
const { io: clientIo } = require('socket.io-client');
const { app } = require('../server');
const db = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureAdminTeacherAuthToken } = require('./helpers/adminAuth');
const {
  createTenirGame,
  ensureFeuillet,
  ouvrirTablette,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const { invalidateModulesCache } = require('../lib/glSettings');
const { findForbiddenString } = require('../lib/glTenirImport');
const { upsertFeuilletState } = require('../lib/glLoreFeuillets');
const { proposerPlumeTx } = require('../lib/glVoyageurPlume');
const { issueProjectionToken } = require('../lib/glProjection');
const { initRealtime, shutdownRealtime } = require('../lib/realtime');
const { evaluateManyGl } = require('../lib/glRewardsBatch');
const notifs = require('../lib/glNotifications');
const { REPONSES_DU_PROF } = require('../lib/glNotificationTextes');

const stamp = Date.now();
const ROUTE = '/api/gl/notifications';
const PAGE = `notif-${stamp}-1`;
const PAGE_DON = `notif-${stamp}-2`;
let ctx;

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const partie = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const lire = async (joueur) =>
  (await request(app).get(ROUTE).set(auth(joueur.token)).expect(200)).body;
const lignes = (playerId) =>
  db.queryAll('SELECT * FROM gl_notifications WHERE player_id = ? ORDER BY id', [playerId]);

/** L'émission part après la réponse : on attend l'avis attendu, trois secondes au plus. */
async function attendre(playerId, kind) {
  for (let i = 0; i < 60; i += 1) {
    const row = (await lignes(playerId)).filter((r) => r.kind === kind).at(-1);
    if (row) return row;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`aucune notification « ${kind} »`);
}
const laisserPasser = () => new Promise((r) => setTimeout(r, 250));
const vider = () => db.execute('DELETE FROM gl_notifications');

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({
    stamp,
    playerCount: 8,
    settings: {
      'modules.lore_carnet_enabled': true,
      'modules.notifications_enabled': true,
      'modules.rewards_enabled': true,
      'modules.market_enabled': true,
      'modules.forum_enabled': true,
    },
  });
  for (const code of [PAGE, PAGE_DON]) await ensureFeuillet(code, 4, 'toundra');
});

test('migration 450 : rejouable', async () => {
  const sql = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../migrations/450_gl_notifications.sql'),
    'utf8',
  );
  const create = sql.slice(sql.indexOf('CREATE TABLE')).replace(/;\s*$/, '');
  await db.execute(create);
  await db.execute(create);
});

test('migration 453 : rejouable', async () => {
  const sql = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../migrations/453_gl_notifications_cible.sql'),
    'utf8',
  );
  const alter = sql.slice(sql.indexOf('ALTER TABLE')).replace(/;\s*$/, '');
  await db.execute(alter);
  await db.execute(alter);
});

test('liste, tout marquer lu, vider : strictement pour le compte connecté', async () => {
  const [a, b] = ctx.players;
  await notifs.notifyGlPlayers({ playerIds: [a.id, b.id], kind: 'badge', title: 'Un', body: 'x' });
  await notifs.notifyGlPlayers({ playerIds: [a.id], kind: 'badge', title: 'Deux' });
  const deA = await lire(a);
  assert.deepEqual(
    deA.items.map((n) => n.title),
    ['Deux', 'Un'],
  );
  assert.equal(deA.unread_count, 2);
  assert.equal(deA.items[0].read, false);
  assert.deepEqual(Object.keys(deA.items[0]).sort(), [
    'body',
    'cible',
    'created_at',
    'id',
    'key',
    'kind',
    'read',
    'title',
  ]);
  // Un identifiant glissé dans la requête n'ouvre pas le compte d'un autre.
  const force = await request(app).get(`${ROUTE}?playerId=${a.id}`).set(auth(b.token)).expect(200);
  assert.equal(force.body.items.length, 1);

  // Ouvrir un avis le marque lu, lui seul, et jamais celui d'un autre.
  const lu = (id, joueur) => request(app).post(`${ROUTE}/${id}/read`).set(auth(joueur.token));
  await lu(deA.items[0].id, b).expect(404);
  await lu('abc', a).expect(404);
  await lu(deA.items[0].id, a).expect(200);
  await lu(deA.items[0].id, a).expect(200);
  assert.deepEqual(
    (await lire(a)).items.map((n) => n.read),
    [true, false],
  );

  await request(app).post(`${ROUTE}/read-all`).set(auth(a.token)).expect(200);
  assert.equal((await lire(a)).unread_count, 0);
  assert.equal((await lire(b)).unread_count, 1, 'celles de l’autre joueur ne bougent pas');
  const vide = await request(app).delete(ROUTE).set(auth(a.token)).expect(200);
  assert.equal(vide.body.deleted, 2);
  assert.equal((await lire(a)).items.length, 0);
  assert.equal((await lire(b)).items.length, 1);
  await vider();
});

test('isolement : jeton ForetMap, staff, tablette, projection, invité, sans jeton', async () => {
  const essais = async (token, statuts) => {
    for (const [methode, chemin] of [
      ['get', ROUTE],
      ['post', `${ROUTE}/read-all`],
      ['post', `${ROUTE}/1/read`],
      ['delete', ROUTE],
    ]) {
      const req = request(app)[methode](chemin);
      if (token) req.set(auth(token));
      const res = await req;
      assert.ok(statuts.includes(res.status), `${methode} ${chemin} → ${res.status}`);
      assert.equal(res.body.items, undefined);
    }
  };
  await essais(null, [401]);
  await essais(await ensureAdminTeacherAuthToken(), [401, 403]);
  await essais(ctx.adminToken, [403]);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[0].id });
  await essais(tablette.token, [403]);
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: 1 });
  await essais(projection.token, [401, 403]);
  await essais(
    await signAuthToken({
      product: 'gl',
      userType: 'gl_guest',
      userId: `invite-${stamp}`,
      roleSlug: 'gl_observateur',
      permissions: ['gl.read'],
      displayName: 'Visite',
    }),
    [403],
  );
});

test('« Voir comme » : l’adulte lit la cloche de l’élève sans rien y changer', async () => {
  const joueur = ctx.players[2];
  await vider();
  await notifs.notifyGlPlayers({ playerIds: [joueur.id], kind: 'badge', title: 'Un badge' });
  const { authToken: token } = (
    await request(app)
      .post('/api/gl/auth/admin/impersonate')
      .set(auth(ctx.adminToken))
      .send({ userType: 'gl_player', userId: joueur.id })
      .expect(200)
  ).body;
  assert.equal((await request(app).get(ROUTE).set(auth(token)).expect(200)).body.items.length, 1);
  await request(app).post(`${ROUTE}/read-all`).set(auth(token)).expect(403);
  await request(app)
    .post(`${ROUTE}/${(await lignes(joueur.id))[0].id}/read`)
    .set(auth(token))
    .expect(403);
  await request(app).delete(ROUTE).set(auth(token)).expect(403);
  const [ligne] = await lignes(joueur.id);
  assert.equal(ligne.read_at, null);
});

test('un jeton G&L ne lit pas les notifications ForetMap', async () => {
  const res = await request(app).get('/api/notifications').set(auth(ctx.players[0].token));
  assert.ok([401, 403].includes(res.status), String(res.status));
});

test('don au Marché : celui qui reçoit est prévenu, sans nom ni montant', async () => {
  const [donneur, receveur] = ctx.players;
  await db.execute('UPDATE gl_players SET power_points = 4 WHERE id = ?', [donneur.id]);
  await db.execute('UPDATE gl_players SET power_points = 1 WHERE id = ?', [receveur.id]);
  await request(app)
    .post('/api/gl/market/dons')
    .set(auth(donneur.token))
    .send({ receveurId: receveur.id, gemmes: 2 })
    .expect(201);
  const gemmes = await attendre(receveur.id, 'don');
  assert.match(gemmes.body, /t’a offert des gemmes/);
  assert.equal(gemmes.cible, 'seuil');
  assert.doesNotMatch(`${gemmes.title} ${gemmes.body}`, /\d/, 'ni montant ni solde');
  assert.ok(!`${gemmes.title} ${gemmes.body}`.includes(donneur.pseudo));
  assert.equal((await lignes(donneur.id)).filter((n) => n.kind === 'don').length, 0);
  await notifs.annoncerDon(receveur.id, { feuilletCode: PAGE_DON });
  const page = (await lignes(receveur.id)).at(-1);
  assert.match(page.body, /offert une page : « Page d'exemple/);
  assert.equal(page.cible, 'selene-carnet');
  await vider();
});

test('page offerte à la caravane : ceux qui la reçoivent, une fois, pas l’équipe qui l’offre', async () => {
  const [donneur, voisin] = ctx.players;
  await upsertFeuilletState(db, {
    gameId: ctx.game.id,
    teamId: donneur.teamId,
    feuilletCode: PAGE,
    status: 'discovered',
    discoveredSource: 'espece',
    discoveredByPlayerId: String(donneur.id),
    discoveredByName: donneur.pseudo,
  });
  const offrir = () =>
    request(app)
      .post(`/api/gl/lore/games/${ctx.game.id}/feuillets/${PAGE}/offrir`)
      .set(auth(donneur.token))
      .send({})
      .expect(200);
  await offrir();
  const recue = await attendre(voisin.id, 'page_offerte');
  assert.match(recue.body, /offerte par l’équipe « Gnomes A »/);
  await offrir();
  await laisserPasser();
  assert.equal((await lignes(voisin.id)).length, 1, 'un second appel ne prévient pas deux fois');
  // Le badge du don précédent peut encore arriver : seule la page offerte compte ici.
  assert.equal((await lignes(donneur.id)).filter((n) => n.kind === 'page_offerte').length, 0);
  await vider();
});

test('badge décerné par le prof : le mot du prof ; module des badges éteint : silence', async () => {
  const [, , joueur] = ctx.players;
  const decerner = (note) =>
    request(app)
      .post(`/api/gl/rewards/games/${ctx.game.id}/award`)
      .set(auth(ctx.adminToken))
      .send({ playerId: joueur.id, type: 'esprit_equipe', note });
  await decerner('Merci pour ton aide au camp.').expect(201);
  const badge = await attendre(joueur.id, 'badge');
  assert.match(badge.title, /^Nouveau badge : /);
  assert.equal(badge.body, 'Merci pour ton aide au camp.');
  assert.equal(badge.cible, 'seuil#badges');
  await vider();
  await setGlSetting('modules.rewards_enabled', false);
  invalidateModulesCache();
  try {
    await notifs.annoncerBadges(joueur.id, [{ key: 'x', title: 'X', description: 'x' }]);
    assert.equal((await lignes(joueur.id)).length, 0);
  } finally {
    await setGlSetting('modules.rewards_enabled', true);
    invalidateModulesCache();
  }
});

test('passe de nuit : le joueur est prévenu ; rattrapage du script : silencieux', async () => {
  const [donneur, camarade] = [ctx.players[3], ctx.players[2]];
  // Un premier don suffit au premier palier de « Mains tendues ».
  await db.execute(
    `INSERT INTO gl_market_dons (class_id, game_id, donneur_id, receveur_id, gemmes, coeurs, created_at)
     SELECT class_id, ?, id, ?, 1, 0, NOW() FROM gl_players WHERE id = ?`,
    [ctx.game.id, camarade.id, donneur.id],
  );
  const silencieux = await evaluateManyGl([donneur.id]);
  assert.ok(silencieux.awarded >= 1);
  assert.equal((await lignes(donneur.id)).length, 0);
  await db.execute('DELETE FROM gl_player_rewards WHERE player_id = ?', [donneur.id]);
  await evaluateManyGl([donneur.id], { annoncer: true });
  assert.equal((await lignes(donneur.id)).length, 1, 'un seul avis, même pour plusieurs badges');
  await vider();
});

test('réponses du prof : Lettre, Mentorat, chimère ; une chimère non retenue se tait', async () => {
  const eleve = ctx.players[4];
  const plume = async (source, titre) =>
    (
      await db.withTransaction((tx) =>
        proposerPlumeTx(tx, {
          playerId: eleve.id,
          gameId: ctx.game.id,
          source,
          titre,
          texte: 'Le vent a plié les herbes vers la rivière, et les herbes ont montré le chemin.',
        }),
      )
    ).id;
  const juger = (chemin, corps) =>
    request(app).put(partie(chemin)).set(auth(ctx.adminToken)).send(corps).expect(200);

  const rendue = await juger(`/tenir/plumes/${await plume('lettre', 'Ma lettre')}`, {
    decision: 'pas_encore',
    piste: 'Relis la page de la dune.',
  });
  assert.equal(rendue.body.statut, 'pas_encore');
  const pasEncore = await attendre(eleve.id, 'lettre');
  assert.equal(pasEncore.title, 'Le prof a relu ta Lettre : pas encore');
  assert.equal(pasEncore.cible, 'seuil#sorts');
  assert.ok(!pasEncore.body.includes('dune'), 'la piste ne se lit que dans « Mon sac »');
  await vider();
  await juger(`/tenir/plumes/${await plume('lettre', 'Ma lettre')}`, { decision: 'valider' });
  const validee = await attendre(eleve.id, 'lettre');
  assert.match(validee.title, /pages de la caravane/);
  assert.equal(validee.cible, 'pages-caravane');
  await vider();

  const mentorat = await db.execute(
    `INSERT INTO gl_game_mentorats (game_id, team_id, player_id, seance, statut, created_at, updated_at)
     VALUES (?, ?, ?, 1, 'prevu', NOW(), NOW())`,
    [ctx.game.id, eleve.teamId, eleve.id],
  );
  await juger(`/tenir/mentorats/${mentorat.insertId}`, { decision: 'valider' });
  assert.equal((await attendre(eleve.id, 'mentorat')).title, 'Ton Mentorat est réussi');
  await vider();

  const chimere = async (nom) =>
    (
      await request(app)
        .post(partie('/tenir/chimeres'))
        .set(auth(eleve.token))
        .send({ nom, histoire: 'Un lièvre qui éclaire les sentiers la nuit, sans faire de bruit.' })
        .expect(201)
    ).body.chimere.id;
  await juger(`/tenir/chimeres/${await chimere('Le Lièvre-Lampe')}`, { decision: 'refuser' });
  await laisserPasser();
  assert.equal((await lignes(eleve.id)).length, 0);
  await juger(`/tenir/chimeres/${await chimere('Le Lièvre-Lanterne')}`, { decision: 'valider' });
  assert.equal((await attendre(eleve.id, 'chimere')).title, 'Ta chimère entre au Bestiaire');
  await vider();
});

test('forum : le prof répond → l’élève qui a ouvert le sujet, lui seul', async () => {
  const [auteur, camarade] = ctx.players;
  const cree = await request(app)
    .post('/api/gl/forum/threads')
    .set(auth(auteur.token))
    .send({ title: 'Où vit le renard ?', body: 'Je cherche où il dort en hiver.' })
    .expect(201);
  const sujet = cree.body.thread?.id ?? cree.body.id;
  const repondre = (token) =>
    request(app)
      .post(`/api/gl/forum/threads/${sujet}/posts`)
      .set(auth(token))
      .send({ body: 'Regarde du côté du terrier.' })
      .expect(201);
  await repondre(camarade.token);
  await laisserPasser();
  assert.equal((await lignes(auteur.id)).length, 0, 'une réponse d’élève ne prévient pas');
  await repondre(ctx.adminToken);
  const avis = await attendre(auteur.id, 'forum');
  assert.equal(avis.body, 'Dans le forum : « Où vit le renard ? ».');
  assert.ok(!avis.body.includes('terrier'), 'le message n’est pas recopié');
  assert.equal((await lignes(camarade.id)).length, 0);
  await vider();
});

test('module éteint : rien ne s’écrit, les routes répondent 503', async () => {
  const [a] = ctx.players;
  await setGlSetting('modules.notifications_enabled', false);
  invalidateModulesCache();
  try {
    await notifs.notifyGlPlayers({ playerIds: [a.id], kind: 'badge', title: 'Non' });
    assert.equal((await lignes(a.id)).length, 0);
    await request(app).get(ROUTE).set(auth(a.token)).expect(503);
  } finally {
    await setGlSetting('modules.notifications_enabled', true);
    invalidateModulesCache();
  }
});

test('une panne de la table ne fait jamais échouer le don', async () => {
  const [donneur, receveur] = ctx.players;
  await db.execute('UPDATE gl_players SET power_points = 4 WHERE id = ?', [donneur.id]);
  await db.execute('UPDATE gl_players SET power_points = 1 WHERE id = ?', [receveur.id]);
  await db.execute('RENAME TABLE gl_notifications TO gl_notifications_absente');
  try {
    await request(app)
      .post('/api/gl/market/dons')
      .set(auth(donneur.token))
      .send({ receveurId: receveur.id, gemmes: 1 })
      .expect(201);
    await laisserPasser();
  } finally {
    await db.execute('RENAME TABLE gl_notifications_absente TO gl_notifications');
  }
});

test('purge à 60 jours, dans la tâche quotidienne ; cascade avec le compte', async () => {
  const [a, b] = ctx.players;
  await notifs.notifyGlPlayers({ playerIds: [a.id, b.id], kind: 'badge', title: 'Récente' });
  await db.execute(
    `INSERT INTO gl_notifications (player_id, kind, title, created_at) VALUES
       (?, 'badge', 'Ancienne', DATE_SUB(NOW(), INTERVAL 61 DAY)),
       (?, 'badge', 'Presque', DATE_SUB(NOW(), INTERVAL 58 DAY))`,
    [a.id, a.id],
  );
  const { result } = await require('../lib/dailyJobs').runJobNow('notifications_purge');
  assert.equal(result.gl.days, 60);
  assert.ok(result.gl.purged >= 1);
  assert.deepEqual((await lignes(a.id)).map((n) => n.title).sort(), ['Presque', 'Récente']);

  const cls = await db.queryOne('SELECT class_id FROM gl_players WHERE id = ?', [a.id]);
  const { createGlPlayer } = require('./helpers/glFixtures');
  const parti = await createGlPlayer({ classId: cls.class_id, pseudo: `parti-${stamp}` });
  await notifs.notifyGlPlayers({ playerIds: [parti.id], kind: 'badge', title: 'x' });
  assert.equal((await lignes(parti.id)).length, 1);
  await db.execute('DELETE FROM gl_players WHERE id = ?', [parti.id]);
  assert.equal((await lignes(parti.id)).length, 0);
  await vider();
});

test('un même avis (même clé) n’arrive qu’une fois ; un compte désactivé n’en reçoit pas', async () => {
  const [a, , , , , inactif] = ctx.players;
  const avis = { playerIds: [a.id], kind: 'badge', title: 'x', dedupeKey: 'badge:k' };
  assert.equal((await notifs.notifyGlPlayers(avis)).inserted, 1);
  assert.equal((await notifs.notifyGlPlayers(avis)).inserted, 0);
  await db.execute('UPDATE gl_players SET is_active = 0 WHERE id = ?', [inactif.id]);
  const res = await notifs.notifyGlPlayers({ ...avis, playerIds: [inactif.id] });
  assert.equal(res.inserted, 0);
  await vider();
});

test('temps réel : le signal ne part qu’aux écrans du joueur, sans contenu', async () => {
  const [a, b] = ctx.players;
  const server = http.createServer(express());
  initRealtime(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const recus = { a: [], b: [], prof: [] };
  const sockets = [];
  try {
    for (const [nom, token] of [
      ['a', a.token],
      ['b', b.token],
      ['prof', ctx.adminToken],
    ]) {
      const socket = clientIo(`http://127.0.0.1:${server.address().port}`, {
        path: '/socket.io',
        transports: ['polling'],
        upgrade: false,
        auth: { token },
      });
      sockets.push(socket);
      socket.on('gl:notifications:new', (msg) => recus[nom].push(msg));
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
    }
    await laisserPasser();
    await notifs.notifyGlPlayers({ playerIds: [a.id], kind: 'badge', title: 'Secret' });
    await laisserPasser();
    assert.equal(recus.a.length, 1);
    assert.deepEqual(Object.keys(recus.a[0]).sort(), ['kind', 'ts']);
    assert.equal(recus.b.length + recus.prof.length, 0);
  } finally {
    for (const s of sockets) s.close();
    await shutdownRealtime();
    server.close();
    await vider();
  }
});

test('garde-fous : aucun mot interdit dans les textes fixes', () => {
  for (const [cle, { title, body }] of Object.entries(REPONSES_DU_PROF)) {
    assert.equal(findForbiddenString(`${title} ${body}`), null, cle);
    assert.doesNotMatch(`${title} ${body}`, /faux|raté|perdu|classement|corbeau|partie|MJ/i, cle);
  }
});
