'use strict';

/**
 * Les rôles du jour (chantier G&L « projection », lot `roles-1`, `DEC-159`) : distribués et
 * gardés à l'ouverture du tour, refaits quand les absences changent pendant l'ouverture,
 * échangés par le prof ; servis aux bons écrans seulement (prénoms au prof, à la projection et à
 * l'équipe elle-même) ; **jamais un contrôle** : un élève sans le rôle joue le geste. La
 * migration se rejoue sans erreur.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');
const { createGlPlayer, assignPlayerToGameTeam, signTokens } = require('./helpers/glFixtures');
const { issueProjectionToken } = require('../lib/glProjection');
const { presentJournalEvent } = require('../lib/glJournalPresent');
const core = require('../lib/shared/glRolesDuJourCore');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
let ctx;
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const membres = (teamId) => ctx.players.filter((p) => Number(p.teamId) === Number(teamId));
const vueProf = async () => {
  const res = await request(app).get(api('/tenir/tour')).set(auth(ctx.adminToken));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
};
const equipeDe = (vue, teamId) => vue.teams.find((t) => Number(t.id) === Number(teamId));
const roleDe = (lignes, id) =>
  lignes
    .filter((l) => Number(l.playerId) === Number(id))
    .map((l) => l.role)
    .join('+');
const phase = (nom, extra = {}) =>
  request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: nom, ...extra });

before(async () => {
  await db.initSchema();
  // 16 élèves, quatre équipes de 4 ; puis un cinquième membre aux deux premières (5, 5, 4, 4).
  const stamp = Date.now();
  ctx = await createTenirGame({ stamp, playerCount: 16 });
  for (const [i, team] of ctx.teams.slice(0, 2).entries()) {
    const pseudo = `cinquieme-${i}-${stamp}`;
    const player = await createGlPlayer({
      classId: ctx.cls.id,
      pseudo,
      firstName: 'J',
      lastName: `Q${i}`,
    });
    await assignPlayerToGameTeam({ gameId: ctx.game.id, teamId: team.id, playerId: player.id });
    const tokens = await signTokens({ playerId: player.id, playerPseudo: pseudo, teamId: team.id });
    ctx.players.push({
      id: Number(player.id),
      pseudo,
      teamId: Number(team.id),
      token: tokens.playerToken,
    });
  }
});

test('migration mig-roles-du-jour : rejouée deux fois sans erreur', async () => {
  const dir = path.join(__dirname, '..', 'migrations');
  const fichier = fs.readdirSync(dir).find((f) => /^\d+_gl_roles_du_jour\.sql$/.test(f));
  assert.ok(fichier, 'migration des rôles du jour attendue');
  const sql = fs.readFileSync(path.join(dir, fichier), 'utf8');
  for (let i = 0; i < 2; i += 1) {
    for (const stmt of db.splitSqlStatements(sql)) await db.pool.query(stmt);
  }
  const cle = await db.queryAll(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_game_team_roles' AND CONSTRAINT_NAME = 'PRIMARY'
      ORDER BY ORDINAL_POSITION`,
  );
  assert.deepEqual(
    cle.map((r) => r.COLUMN_NAME),
    ['game_id', 'round_number', 'team_id', 'user_id'],
  );
});

test('ouverture du tour : chaque équipe a ses rôles du jour (cinq rôles à cinq, quatre à quatre)', async () => {
  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture' });
  const vue = await vueProf();
  for (const team of ctx.teams) {
    const t = equipeDe(vue, team.id);
    const ids = membres(team.id).map((p) => p.id);
    assert.equal(t.effectif, ids.length);
    assert.deepEqual(
      t.rolesDuJour,
      core.distribuerRoles(ids, 0).map((l) => ({ ...l, prenom: 'J' })),
    );
    if (ids.length === 4) assert.ok(!t.rolesDuJour.some((l) => l.role === 'operateur'));
    else assert.equal(t.rolesDuJour.length, 5);
  }
});

test('les prénoms : au prof, à la projection, à l’équipe elle-même ; jamais à une autre équipe', async () => {
  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: 1 });
  const parProjection = await request(app).get(api('/tenir/tour')).set(auth(projection.token));
  assert.equal(parProjection.status, 200, JSON.stringify(parProjection.body));
  for (const t of parProjection.body.teams) assert.ok(t.rolesDuJour?.length >= 4);

  const [eleve] = membres(ctx.teams[0].id);
  const parEleve = await request(app).get(api('/tenir/tour')).set(auth(eleve.token));
  for (const t of parEleve.body.teams) {
    assert.equal('rolesDuJour' in t, Number(t.id) === Number(ctx.teams[0].id), `équipe ${t.id}`);
    assert.ok(t.effectif >= 4, 'l’effectif (un nombre) reste servi à tous');
  }

  // « Mon sac » : la lecture légère dit ses rôles à l'élève, et ceux de son équipe seulement.
  const sac = await request(app).get(api('/tenir/roles-du-jour')).set(auth(eleve.token));
  assert.equal(sac.status, 200, JSON.stringify(sac.body));
  assert.equal(sac.body.phase, 'ouverture');
  assert.equal(sac.body.equipes.length, 1);
  assert.equal(Number(sac.body.equipes[0].teamId), Number(ctx.teams[0].id));
  const attendus = core.rolesDeLEleve(sac.body.equipes[0].roles, eleve.id);
  assert.ok(attendus.length >= 1);
  assert.deepEqual(sac.body.mesRoles, attendus);
  // Hors escalier, rien n'est fermé ; à la première séance, ni « tenir » ni les sorts.
  assert.deepEqual(sac.body.modulesFermes, []);
  const poserPas = (json) =>
    db.execute('UPDATE gl_games SET tenir_overrides_json = ? WHERE id = ?', [json, ctx.game.id]);
  const [{ tenir_overrides_json: avant }] = await db.queryAll(
    'SELECT tenir_overrides_json FROM gl_games WHERE id = ?',
    [ctx.game.id],
  );
  await poserPas(JSON.stringify({ escalier: true, escalier_pas: 1 }));
  const premiere = await request(app).get(api('/tenir/roles-du-jour')).set(auth(eleve.token));
  assert.deepEqual(premiere.body.modulesFermes, ['tenir', 'sorts']);
  await poserPas(typeof avant === 'string' || avant == null ? avant : JSON.stringify(avant));
  const prof = await request(app).get(api('/tenir/roles-du-jour')).set(auth(ctx.adminToken));
  assert.equal(prof.body.equipes.length, 4);
  assert.deepEqual(prof.body.mesRoles, []);
});

test('absences pendant l’ouverture : les rôles se redistribuent entre les présents', async () => {
  const team = ctx.teams[0];
  const ids = membres(team.id).map((p) => p.id);
  const absent = ids[2];
  const res = await request(app)
    .post(api('/tenir/tour/absences'))
    .set(auth(ctx.adminToken))
    .send({ playerIds: [absent] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const t = equipeDe(await vueProf(), team.id);
  assert.equal(t.effectif, 4);
  assert.ok(!t.rolesDuJour.some((l) => Number(l.playerId) === absent), 'l’absent n’a aucun rôle');
  assert.ok(!t.rolesDuJour.some((l) => l.role === 'operateur'), 'à quatre, pas d’Opérateur');

  // L'équipe qui dit elle-même « il manque quelqu'un » : même redistribution.
  const autre = ctx.teams[1];
  const [eleve, manquant] = membres(autre.id);
  const presence = await request(app)
    .post(api('/tenir/presences'))
    .set(auth(eleve.token))
    .send({ absents: [manquant.id] });
  assert.equal(presence.status, 200, JSON.stringify(presence.body));
  assert.equal(equipeDe(await vueProf(), autre.id).effectif, 4);
  // Le retardataire arrive : il retrouve un rôle.
  const arrivee = await request(app)
    .post(api('/tenir/presences/arrivee'))
    .set(auth(eleve.token))
    .send({ playerId: manquant.id });
  assert.equal(arrivee.status, 200, JSON.stringify(arrivee.body));
  const apres = equipeDe(await vueProf(), autre.id);
  assert.equal(apres.effectif, 5);
  assert.ok(apres.rolesDuJour.some((l) => Number(l.playerId) === manquant.id));
});

test('échange à la console : deux membres échangent leurs rôles ; le journal ne dit aucun prénom', async () => {
  const team = ctx.teams[2];
  const avant = equipeDe(await vueProf(), team.id).rolesDuJour;
  const [a, b] = membres(team.id).map((p) => p.id);
  const res = await request(app)
    .post(api('/tenir/tour/roles/echanger'))
    .set(auth(ctx.adminToken))
    .send({ teamId: team.id, playerIds: [a, b] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const apres = equipeDe(await vueProf(), team.id).rolesDuJour;
  assert.equal(roleDe(apres, a), roleDe(avant, b));
  assert.equal(roleDe(apres, b), roleDe(avant, a));

  const evt = await db.queryOne(
    "SELECT event_type, payload_json, team_id FROM gl_game_events WHERE game_id = ? AND event_type = 'roles_echanges' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  assert.ok(evt, 'évènement roles_echanges');
  assert.ok(!/prenom|playerId|"J"/.test(evt.payload_json), evt.payload_json);
  const ligne = presentJournalEvent(
    {
      eventType: 'roles_echanges',
      payload: JSON.parse(evt.payload_json),
      teamId: evt.team_id,
      actorType: 'mj',
    },
    {
      teamsById: new Map([[Number(team.id), { name: 'Licornes A' }]]),
      forPlayer: true,
      tenir: true,
    },
  );
  assert.equal(ligne.title, 'Rôles du jour');

  // Refus : le même élève deux fois, ou un élève d'une autre équipe.
  for (const playerIds of [
    [a, a],
    [a, membres(ctx.teams[3].id)[0].id],
  ]) {
    const refus = await request(app)
      .post(api('/tenir/tour/roles/echanger'))
      .set(auth(ctx.adminToken))
      .send({ teamId: team.id, playerIds });
    assert.equal(refus.status, 400, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'ROLES_ECHANGE_INVALIDE');
  }
  // Réservé au prof.
  const eleve = membres(team.id)[0];
  const parEleve = await request(app)
    .post(api('/tenir/tour/roles/echanger'))
    .set(auth(eleve.token))
    .send({ teamId: team.id, playerIds: [a, b] });
  assert.equal(parEleve.status, 403);
});

test('rien n’est contrôlé : en jeu, un élève qui n’est pas Gestionnaire lance les dés', async () => {
  const jeu = await phase('jeu');
  assert.equal(jeu.status, 200, JSON.stringify(jeu.body));
  const team = ctx.teams[3];
  const lignes = equipeDe(await vueProf(), team.id).rolesDuJour;
  const pasGestionnaire = membres(team.id).find(
    (p) => !core.rolesDeLEleve(lignes, p.id).includes('gestionnaire'),
  );
  assert.ok(pasGestionnaire);
  const lance = await request(app)
    .post(api('/tenir/lancer'))
    .set(auth(pasGestionnaire.token))
    .send({ mode: 'serveur' });
  assert.equal(lance.status, 201, JSON.stringify(lance.body));

  // En jeu, une absence ne redistribue plus rien : les rôles du jour sont posés.
  const avant = equipeDe(await vueProf(), team.id).rolesDuJour;
  await request(app)
    .post(api('/tenir/tour/absences'))
    .set(auth(ctx.adminToken))
    .send({ playerIds: [membres(team.id)[0].id] })
    .expect(200);
  assert.deepEqual(equipeDe(await vueProf(), team.id).rolesDuJour, avant);
});

test('tour suivant : la rotation avance d’une séance, l’échange est oublié', async () => {
  assert.equal((await phase('souffle', { dort: true })).status, 200);
  assert.equal((await phase('clos')).status, 200);
  const ouvert = await request(app).post(api('/tenir/tour/ouvrir')).set(auth(ctx.adminToken));
  assert.equal(ouvert.status, 200, JSON.stringify(ouvert.body));
  assert.equal(ouvert.body.roundNumber, 2);
  const vue = await vueProf();
  for (const team of ctx.teams) {
    const ids = membres(team.id).map((p) => p.id);
    assert.deepEqual(
      equipeDe(vue, team.id).rolesDuJour.map(({ playerId, role }) => ({ playerId, role })),
      core.distribuerRoles(ids, 1),
      `équipe ${team.id} : séance 1 du chapitre, tout le monde présent`,
    );
  }
});
