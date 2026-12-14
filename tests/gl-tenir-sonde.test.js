'use strict';

/**
 * « Tenir à deux » — la sonde (décision 37 du 24/11/2026, et celle de l'après-midi : une sonde
 * par bonne réponse de case). Après une bonne réponse à une question de case, l'équipe peut
 * toucher un dessin du plateau et lire « chaud », « tiède » ou « froid ». Ni question, ni page :
 * c'est une aide à la chasse, pas une fouille. Même règle pour les deux peuples.
 *
 * Par l'API : `POST /chasse/fouiller` avec `sonde: true` (aucune route nouvelle), 409
 * `PAS_DE_SONDE`, `sondesRestantes` dans `GET /tenir/tour`, `sonde` sur les empreintes servies,
 * évènement `chasse_sonde`. Fixtures anonymes (`joueur-a-<stamp>`).
 *
 * Zones d'exemple du plateau 1 : `cz-p1-01` = [0,30 ; 0,40] × [0,25 ; 0,35] (centre 0,35 ; 0,30),
 * `cz-p1-02` = [0,50 ; 0,60] × [0,25 ; 0,35] (centre 0,55 ; 0,30). Seuils : chaud 0,06, tiède 0,15.
 * Repères (rang) : 1 Question 1 · 5 Question 2 · 9 Question 3.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, queryAll } = db;
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');
const chasse = require('../lib/glChasse');
const { checkTenirInvariants, checkTenirInvariantsFromDb } = require('../lib/glTenirInvariants');
const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
const { LOADERS } = require('../lib/glRewardsMetrics');
const { getGameplaySettings } = require('../lib/glSettings');

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;
const prof = () => auth(ctx.adminToken);
const joueurDe = (team) => ctx.players.find((p) => p.teamId === Number(team.id));
const equipe = (i) => ctx.teams[i]; // 0 et 1 : gnomes ; 2 et 3 : licornes

async function correctChoiceId(presentation, questionCode) {
  const row = await queryOne(
    'SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d FROM gl_qcm_questions WHERE question_code = ?',
    [questionCode],
  );
  const expected = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`]).trim();
  return presentation.choices.findIndex((c) => c.text === expected);
}

/**
 * L'équipe est posée sur la case question de rang `rang`, le prof lui présente la question et
 * elle répond juste : une case de plus, et une sonde. Renvoie le bloc `tenir` de la réponse.
 */
async function gagnerUneSonde(team, rang) {
  await execute(
    'UPDATE gl_teams SET position_marker_id = ?, last_dice_round_number = ? WHERE id = ?',
    [ctx.markers[rang].id, await tourCourant(), team.id],
  );
  const pres = await request(app)
    .post(api(`/markers/${ctx.markers[rang].id}/present-question`))
    .set(prof())
    .send({ teamId: team.id });
  assert.equal(pres.status, 200, JSON.stringify(pres.body));
  const rep = await request(app)
    .post(api('/qcm/answer'))
    .set(prof())
    .send({
      teamId: team.id,
      questionCode: pres.body.questionCode,
      presentationToken: pres.body.presentation.presentationToken,
      choiceId: await correctChoiceId(pres.body.presentation, pres.body.questionCode),
    });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.equal(rep.body.correct, true);
  assert.equal(rep.body.tenir.bonusCase, true, 'la bonne réponse rapporte');
  return rep.body.tenir;
}

const tourCourant = async () =>
  Number(
    (await queryOne('SELECT current_round_number AS r FROM gl_games WHERE id = ?', [ctx.game.id]))
      .r,
  ) || 0;

const sonder = (token, corps) =>
  request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(token))
    .send({ ...corps, sonde: true });

const lireLeTour = async (token) => {
  const res = await request(app).get(api('/tenir/tour')).set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
};
const sondesServies = (tour, team) =>
  tour.teams.find((t) => Number(t.id) === Number(team.id)).sondesRestantes;

const lireLeCarnet = async (token) => {
  const res = await request(app).get(api('/chasse')).set(auth(token));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
};

const empreintesDeSonde = async (team) =>
  queryAll(
    'SELECT x, y, verdict, sonde, round_number, player_id FROM gl_game_chasse_empreintes WHERE game_id = ? AND team_id = ? AND sonde = 1 ORDER BY id ASC',
    [ctx.game.id, team.id],
  );

const poserEtat = (zoneKey, etat, trouveePar = null) =>
  execute(
    `UPDATE gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
        SET p.etat = ?, p.trouvee_par_team_id = ?
      WHERE p.game_id = ? AND z.zone_key = ?`,
    [etat, trouveePar, ctx.game.id, zoneKey],
  );

const etatDe = async (zoneKey) =>
  (
    await queryOne(
      `SELECT p.etat FROM gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
        WHERE p.game_id = ? AND z.zone_key = ?`,
      [ctx.game.id, zoneKey],
    )
  ).etat;

async function surface(valeur) {
  const row = await queryOne('SELECT tenir_overrides_json FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  const suivant = { ...(JSON.parse(row.tenir_overrides_json || '{}') || {}), surface: valeur };
  await execute('UPDATE gl_games SET tenir_surface = ?, tenir_overrides_json = ? WHERE id = ?', [
    valeur,
    JSON.stringify(suivant),
    ctx.game.id,
  ]);
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(prof()).expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
});

test('migration « mig-sonde » : rejouée deux fois, la colonne `sonde` existe une fois, à 0 par défaut', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dossier = path.join(__dirname, '..', 'migrations');
  const trouves = fs
    .readdirSync(dossier)
    .filter((f) => /^\d{3}_/.test(f) && f.endsWith('_gl_chasse_empreintes_sonde.sql'));
  assert.equal(trouves.length, 1, 'un seul fichier « NNN_gl_chasse_empreintes_sonde.sql » attendu');
  const sql = fs.readFileSync(path.join(dossier, trouves[0]), 'utf8');
  assert.ok(!/\b(DROP|DELETE|UPDATE|INSERT)\b/i.test(sql.replace(/--.*$/gm, '')));
  const conn = await db.pool.getConnection();
  try {
    for (let passe = 0; passe < 2; passe += 1) {
      for (const stmt of db.splitSqlStatements(sql)) await conn.query(stmt);
    }
  } finally {
    conn.release();
  }
  const colonnes = await queryAll(
    `SELECT COLUMN_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaut
       FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_game_chasse_empreintes' AND COLUMN_NAME = 'sonde'`,
  );
  assert.equal(colonnes.length, 1);
  assert.equal(String(colonnes[0].type), 'tinyint(1)');
  assert.equal(String(colonnes[0].nullable), 'NO');
  assert.equal(Number(colonnes[0].defaut), 0);
  // Une empreinte écrite sans la colonne (la fouille du voyageur en veillée) est une fouille.
  await execute(
    `INSERT INTO gl_game_chasse_empreintes (game_id, team_id, player_id, round_number, x, y, verdict, created_at)
     VALUES (?, ?, NULL, 0, 0.1, 0.1, 'froid', NOW())`,
    [ctx.game.id, equipe(0).id],
  );
  const veillee = await queryOne(
    'SELECT sonde FROM gl_game_chasse_empreintes WHERE game_id = ? AND round_number = 0',
    [ctx.game.id],
  );
  assert.equal(Number(veillee.sonde), 0);
  await execute('DELETE FROM gl_game_chasse_empreintes WHERE game_id = ? AND round_number = 0', [
    ctx.game.id,
  ]);
});

test('une bonne réponse de case donne une sonde, servie à l’équipe et au prof seulement', async () => {
  const team = equipe(0);
  const avant = await lireLeTour(ctx.adminToken);
  assert.equal(sondesServies(avant, team), 0, 'aucune sonde avant la bonne réponse');
  const tenir = await gagnerUneSonde(team, 1);
  assert.equal(tenir.sondesRestantes, 1);
  assert.deepEqual(tenir.bonus, { cases: 1, sousVoile: false, relance: false });

  const pourLeProf = await lireLeTour(ctx.adminToken);
  assert.equal(sondesServies(pourLeProf, team), 1);
  assert.equal(sondesServies(pourLeProf, equipe(1)), 0, 'le prof lit toutes les équipes');
  const pourLEquipe = await lireLeTour(joueurDe(team).token);
  assert.equal(sondesServies(pourLEquipe, team), 1);
  assert.equal(sondesServies(pourLEquipe, equipe(2)), undefined, 'jamais celle d’une autre équipe');
  const pourUneAutre = await lireLeTour(joueurDe(equipe(2)).token);
  assert.equal(sondesServies(pourUneAutre, team), undefined);
  assert.equal(sondesServies(pourUneAutre, equipe(2)), 0);
  const proj = await request(app).post(api('/projection-token')).set(prof());
  assert.equal(proj.status, 201, JSON.stringify(proj.body));
  const projection = await lireLeTour(proj.body.token);
  for (const t of projection.teams) assert.equal(t.sondesRestantes, undefined);
  // La projection sait seulement qu'une sonde reste à jouer (« sondez le paysage »), sans le nombre.
  assert.equal(projection.teams.find((t) => Number(t.id) === Number(team.id)).sondeDue, true);
  assert.equal(projection.teams.find((t) => Number(t.id) === Number(equipe(1).id)).sondeDue, false);

  const effets = await queryAll(
    'SELECT kind, team_id FROM gl_game_tenir_effets WHERE game_id = ? AND kind IN (?, ?)',
    [ctx.game.id, 'sonde', 'relance_case'],
  );
  assert.deepEqual(
    effets.map((e) => [e.kind, Number(e.team_id)]),
    [['sonde', Number(team.id)]],
    'un effet « sonde », plus jamais de « relance_case »',
  );
});

test('sonder sans sonde à jouer : 409 PAS_DE_SONDE, « Pas de sonde ce tour-ci. », rien d’écrit', async () => {
  const team = equipe(2);
  const res = await sonder(joueurDe(team).token, { x: 0.8, y: 0.8 });
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.equal(res.body.code, 'PAS_DE_SONDE');
  assert.equal(res.body.error, 'Pas de sonde ce tour-ci.');
  assert.deepEqual(await empreintesDeSonde(team), []);
  const parLeProf = await sonder(ctx.adminToken, { teamId: team.id, x: 0.8, y: 0.8 });
  assert.equal(parLeProf.status, 409);
  assert.equal(parLeProf.body.code, 'PAS_DE_SONDE');
  const point = await sonder(joueurDe(equipe(0)).token, { x: 4, y: 0.2 });
  assert.equal(point.status, 400);
  assert.equal(point.body.code, 'POINT_INVALIDE');
  assert.deepEqual(await empreintesDeSonde(equipe(0)), [], 'un point refusé ne joue pas la sonde');
});

test('sonde à côté : le verdict d’une fouille au même point, une empreinte publique, les fouilles intactes', async () => {
  const team = equipe(0);
  const joueur = joueurDe(team);
  const avant = await lireLeCarnet(joueur.token);
  assert.equal(avant.fouilles.quota, 2);
  assert.equal(avant.fouilles.restantes, 2);

  // (0,35 ; 0,42) : hors de toute zone, à 0,12 du centre de `cz-p1-01` → tiède.
  const res = await sonder(joueur.token, { x: 0.35, y: 0.42 });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.sonde, true);
  assert.equal(res.body.verdict, 'tiede');
  assert.equal(res.body.question, null, 'jamais de question');
  assert.equal(res.body.zoneKey, null);
  assert.equal(res.body.sondesRestantes, 0);
  assert.equal(res.body.kraa.etat, 'tiede', 'l’oiseau témoin vole vers le point sondé');
  assert.equal(res.body.kraa.x, 0.35);
  assert.equal(res.body.kraa.y, 0.42);
  assert.equal(res.body.fouilles, undefined);

  const apres = await lireLeCarnet(joueur.token);
  assert.deepEqual(
    {
      quota: apres.fouilles.quota,
      utilisees: apres.fouilles.utilisees,
      restantes: apres.fouilles.restantes,
    },
    { quota: 2, utilisees: 0, restantes: 2 },
    'la sonde ne consomme ni n’ajoute de fouille',
  );
  const [empreinte] = apres.empreintes;
  assert.deepEqual(
    {
      teamId: empreinte.teamId,
      x: empreinte.x,
      y: empreinte.y,
      verdict: empreinte.verdict,
      sonde: empreinte.sonde,
      roundNumber: empreinte.roundNumber,
    },
    { teamId: Number(team.id), x: 0.35, y: 0.42, verdict: 'tiede', sonde: true, roundNumber: 1 },
  );
  assert.equal(apres.kraa.etat, 'tiede');
  // Visible de toute la classe, comme l'empreinte d'une fouille.
  const autre = await lireLeCarnet(joueurDe(equipe(3)).token);
  assert.equal(autre.empreintes.filter((e) => e.sonde).length, 1);
  const proj = await request(app).post(api('/projection-token')).set(prof());
  const projection = await lireLeCarnet(proj.body.token);
  assert.equal(projection.empreintes.filter((e) => e.sonde).length, 1);

  // La même fouille, au même point, par une autre équipe : le même verdict.
  const fouille = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(joueurDe(equipe(1)).token))
    .send({ x: 0.35, y: 0.42 });
  assert.equal(fouille.status, 201, JSON.stringify(fouille.body));
  assert.equal(fouille.body.verdict, res.body.verdict);
  assert.equal(fouille.body.fouilles.restantes, 1);
  const carnet = await lireLeCarnet(joueur.token);
  assert.deepEqual(
    carnet.empreintes.map((e) => e.sonde),
    [false, true],
  );

  // L'évènement, et son libellé au journal.
  const evt = await queryOne(
    "SELECT team_id, actor_type, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'chasse_sonde' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  assert.equal(Number(evt.team_id), Number(team.id));
  assert.deepEqual(JSON.parse(evt.payload_json), {
    roundNumber: 1,
    teamId: Number(team.id),
    x: 0.35,
    y: 0.42,
    verdict: 'tiede',
  });
  const { presentJournalEvent, buildTeamsById } = require('../lib/glJournalPresent');
  const libelle = presentJournalEvent(
    {
      eventType: 'chasse_sonde',
      payload: JSON.parse(evt.payload_json),
      teamId: Number(team.id),
      actorType: 'team',
      actorId: '1',
    },
    {
      teamsById: buildTeamsById([{ id: Number(team.id), name: 'Gnomes A', type: 'gnome' }]),
      forPlayer: true,
      tenir: true,
    },
  );
  assert.equal(libelle.title, 'Sonde');
  assert.match(libelle.body, /sonde le plateau : tiède\.$/);

  // La sonde est jouée : il n'en reste pas.
  assert.equal(sondesServies(await lireLeTour(joueur.token), team), 0);
  const seconde = await sonder(joueur.token, { x: 0.36, y: 0.42 });
  assert.equal(seconde.status, 409);
  assert.equal(seconde.body.code, 'PAS_DE_SONDE');
  assert.equal((await empreintesDeSonde(team)).length, 1);
});

test('sonde dans une zone endormie, même au bord : « chaud », aucun changement d’état ; les badges de chasse ne bougent pas', async () => {
  const team = equipe(1);
  const joueur = joueurDe(team);
  await gagnerUneSonde(team, 1);
  const chaudesAvant = await TENIR_BADGE_SOURCES.fouilles_chaudes(db, joueur.id);
  const fouillesAvant = await LOADERS.fouilles(db, joueur.id);

  // Au coin de `cz-p1-01` : dedans, mais à 0,068 du centre — une fouille tombée à cette distance
  // d'une zone dirait « tiède ».
  const point = { x: 0.302, y: 0.252 };
  const distance = Math.hypot(point.x - 0.35, point.y - 0.3);
  assert.equal(chasse.verdictForDistance(distance, { chaud: 0.06, tiede: 0.15 }), 'tiede');
  const res = await sonder(joueur.token, point);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.verdict, 'chaud', 'dans une zone non trouvée : au moins chaud');
  assert.equal(res.body.question, null);
  assert.equal(res.body.zoneKey, null, 'la sonde ne dit pas quelle page dort là');

  // Rien ne change : la page dort encore, sans contour, sans révélation, sans question tirée.
  assert.equal(await etatDe('cz-p1-01'), 'endormie');
  const carnet = await lireLeCarnet(joueur.token);
  const page = carnet.pages.find((p) => p.zoneKey === 'cz-p1-01');
  assert.equal(page.etat, 'endormie');
  assert.equal(page.contour, null);
  assert.equal(page.reveleePar, null);
  const bruits = await queryAll(
    "SELECT event_type FROM gl_game_events WHERE game_id = ? AND event_type IN ('page_revelee', 'page_trouvee', 'fouille') AND team_id = ? AND id > (SELECT MAX(id) FROM gl_game_events WHERE game_id = ? AND event_type = 'relance_bonus' AND team_id = ?)",
    [ctx.game.id, team.id, ctx.game.id, team.id],
  );
  assert.deepEqual(bruits, [], 'ni fouille, ni page révélée, ni page trouvée');

  // Badges de chasse : une sonde « chaud » n'est pas une fouille « chaud ».
  assert.equal(await TENIR_BADGE_SOURCES.fouilles_chaudes(db, joueur.id), chaudesAvant);
  assert.equal(await LOADERS.fouilles(db, joueur.id), fouillesAvant);
  // Témoin : une vraie fouille « chaud » du même élève fait bien monter les deux compteurs.
  const fouille = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(joueur.token))
    .send({ x: 0.35, y: 0.355 });
  assert.equal(fouille.status, 201, JSON.stringify(fouille.body));
  assert.equal(fouille.body.verdict, 'chaud');
  assert.equal(fouille.body.fouilles.restantes, 0, 'deux fouilles jouées, la sonde en plus');
  assert.equal(await TENIR_BADGE_SOURCES.fouilles_chaudes(db, joueur.id), chaudesAvant + 1);
  assert.equal(await LOADERS.fouilles(db, joueur.id), fouillesAvant + 1);
});

test('l’invariant des fouilles reste vrai avec des sondes ; une sonde sans droit serait une violation', async () => {
  // Gnomes B : deux fouilles et une sonde ce tour — trois empreintes pour un quota de deux.
  const empreintes = await queryAll(
    'SELECT sonde FROM gl_game_chasse_empreintes WHERE game_id = ? AND team_id = ? AND round_number = 1',
    [ctx.game.id, equipe(1).id],
  );
  assert.deepEqual(empreintes.map((e) => Number(e.sonde)).sort(), [0, 0, 1]);
  const etat = await checkTenirInvariantsFromDb(db, ctx.game.id, await getGameplaySettings());
  assert.deepEqual(
    etat.violations.filter((v) => ['FOUILLES_QUOTA', 'SONDES_DROIT'].includes(v.code)),
    [],
  );
  assert.deepEqual(
    etat.snapshot.sondes.map((s) => [s.teamId, s.n, s.droits]).sort(),
    [
      [Number(equipe(0).id), 1, 1],
      [Number(equipe(1).id), 1, 1],
    ].sort(),
  );
  const fouillesDeB = etat.snapshot.fouilles.find((f) => f.teamId === Number(equipe(1).id));
  assert.equal(fouillesDeB.n, 2, 'la sonde n’entre pas dans le compte des fouilles');
  const pur = checkTenirInvariants({
    sondes: [
      { roundNumber: 1, teamId: 7, n: 1, droits: 1 },
      { roundNumber: 1, teamId: 8, n: 2, droits: 1 },
    ],
  });
  assert.deepEqual(
    pur.violations.map((v) => [v.code, v.details.teamId]),
    [['SONDES_DROIT', 8]],
  );
});

test('deux bonnes réponses dans le tour : deux sondes ; dans une zone déjà trouvée, le calcul ordinaire', async () => {
  const team = equipe(3);
  const joueur = joueurDe(team);
  assert.equal((await gagnerUneSonde(team, 1)).sondesRestantes, 1);
  assert.equal((await gagnerUneSonde(team, 5)).sondesRestantes, 2);
  assert.equal(sondesServies(await lireLeTour(joueur.token), team), 2);

  // `cz-p1-01` trouvée : la sonde en son centre lit la distance à l'autre zone qui dort
  // (`cz-p1-02`, à 0,20) → froid. Elle ne dit pas « déjà trouvée ».
  await poserEtat('cz-p1-01', 'trouvee', equipe(0).id);
  try {
    const trouvee = await sonder(joueur.token, { x: 0.35, y: 0.3 });
    assert.equal(trouvee.status, 201, JSON.stringify(trouvee.body));
    assert.equal(trouvee.body.verdict, 'froid');
    assert.equal(trouvee.body.sondesRestantes, 1);
    // Une fouille au même point, elle, dit « déjà trouvée ».
    const fouille = await request(app)
      .post(api('/chasse/fouiller'))
      .set(auth(joueur.token))
      .send({ x: 0.35, y: 0.3 });
    assert.equal(fouille.body.verdict, 'deja_trouvee');
  } finally {
    await poserEtat('cz-p1-01', 'endormie');
  }
  const seconde = await sonder(joueur.token, { x: 0.9, y: 0.9 });
  assert.equal(seconde.status, 201, JSON.stringify(seconde.body));
  assert.equal(seconde.body.verdict, 'froid');
  assert.equal(seconde.body.sondesRestantes, 0);
  const troisieme = await sonder(joueur.token, { x: 0.9, y: 0.9 });
  assert.equal(troisieme.status, 409);
  assert.equal(troisieme.body.code, 'PAS_DE_SONDE');
  assert.equal((await empreintesDeSonde(team)).length, 2);
});

test('licorne et gnome : la même règle, y compris sur une zone pâlie', async () => {
  const licorne = equipe(2);
  const gnome = equipe(0);
  await gagnerUneSonde(licorne, 5);
  await gagnerUneSonde(gnome, 5); // seconde bonne réponse du tour pour les Gnomes A
  await poserEtat('cz-p1-02', 'palie');
  try {
    for (const team of [licorne, gnome]) {
      const res = await sonder(joueurDe(team).token, { x: 0.55, y: 0.3 });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      assert.equal(res.body.verdict, 'chaud', `${team.type} : au moins chaud dans une zone pâlie`);
      assert.equal(res.body.question, null);
      assert.equal(res.body.reservee, undefined, 'aucune zone réservée à un peuple pour la sonde');
      assert.equal(res.body.message, undefined);
    }
    assert.equal(await etatDe('cz-p1-02'), 'palie', 'la sonde ne répare rien');
    // Et à côté d'une zone pâlie, le calcul d'une fouille : la zone pâlie compte.
    assert.equal(
      chasse.verdictDeSonde(
        [
          {
            id: 1,
            points: [
              { x: 0.5, y: 0.25 },
              { x: 0.6, y: 0.25 },
              { x: 0.6, y: 0.35 },
              { x: 0.5, y: 0.35 },
            ],
            centre: { x: 0.55, y: 0.3 },
          },
        ],
        new Map([[1, { etat: 'palie' }]]),
        { x: 0.55, y: 0.37 },
        { chaud: 0.06, tiede: 0.15 },
      ),
      'tiede',
    );
  } finally {
    await poserEtat('cz-p1-02', 'endormie');
  }
});

test('verdictDeSonde (pur) : dans une zone non trouvée, chaud ; sinon, la distance à la zone qui dort', () => {
  const carre = (x, y) => [
    { x, y },
    { x: x + 0.3, y },
    { x: x + 0.3, y: y + 0.3 },
    { x, y: y + 0.3 },
  ];
  const zones = [
    { id: 1, points: carre(0.1, 0.1), centre: { x: 0.25, y: 0.25 } },
    { id: 2, points: carre(0.6, 0.6), centre: { x: 0.75, y: 0.75 } },
  ];
  const seuils = { chaud: 0.06, tiede: 0.15 };
  const etats = (a, b) =>
    new Map([
      [1, { etat: a }],
      [2, { etat: b }],
    ]);
  // Grande zone : son coin est à 0,2 du centre — « froid » par la distance, « chaud » par la règle.
  for (const etat of ['endormie', 'revelee', 'palie']) {
    assert.equal(
      chasse.verdictDeSonde(zones, etats(etat, 'endormie'), { x: 0.11, y: 0.11 }, seuils),
      'chaud',
    );
  }
  // Sans ligne de page (partie neuve) : la zone dort.
  assert.equal(chasse.verdictDeSonde(zones, new Map(), { x: 0.11, y: 0.11 }, seuils), 'chaud');
  // Zone trouvée, réparée ou tenue : la distance à l'autre zone, qui dort (ici très loin).
  for (const etat of ['trouvee', 'reparee', 'tenue']) {
    assert.equal(
      chasse.verdictDeSonde(zones, etats(etat, 'endormie'), { x: 0.25, y: 0.25 }, seuils),
      'froid',
    );
  }
  // À côté, le calcul d'une fouille : distance au centre de la zone endormie ou pâlie la plus
  // proche. Une zone révélée n'y compte pas (son contour est déjà au plateau) : même verdict
  // qu'une fouille au même point.
  assert.equal(
    chasse.verdictDeSonde(zones, etats('revelee', 'tenue'), { x: 0.25, y: 0.41 }, seuils),
    'froid',
  );
  // Zone sans polygone, lue par son centre seul : chaud, tiède, froid selon les seuils.
  const centre = [{ id: 3, points: [], centre: { x: 0.5, y: 0.5 } }];
  const dort = new Map([[3, { etat: 'endormie' }]]);
  assert.equal(chasse.verdictDeSonde(centre, dort, { x: 0.5, y: 0.55 }, seuils), 'chaud');
  assert.equal(chasse.verdictDeSonde(centre, dort, { x: 0.5, y: 0.6 }, seuils), 'tiede');
  assert.equal(chasse.verdictDeSonde(centre, dort, { x: 0.5, y: 0.7 }, seuils), 'froid');
  // Plus rien qui dorme : froid.
  assert.equal(
    chasse.verdictDeSonde(centre, new Map([[3, { etat: 'tenue' }]]), { x: 0.5, y: 0.5 }, seuils),
    'froid',
  );
});

test('au tableau, le prof sonde pour l’équipe active ; un élève ne le peut pas', async () => {
  // Le tour s'est ouvert sur tablettes (toutes les équipes jouent ensemble) : au tableau, une
  // équipe est active — on la désigne, comme le fait « Équipe suivante ».
  const active = equipe(1);
  await surface('tableau');
  await execute(
    'UPDATE gl_game_rounds SET equipe_active_id = ? WHERE game_id = ? AND round_number = ?',
    [active.id, ctx.game.id, await tourCourant()],
  );
  try {
    const tour = await lireLeTour(ctx.adminToken);
    assert.equal(tour.surface, 'tableau');
    assert.equal(Number(tour.round.equipeActiveId), Number(active.id));
    await gagnerUneSonde(active, 9);
    assert.equal(sondesServies(await lireLeTour(ctx.adminToken), active), 1);
    // L'élève n'a aucun geste au tableau : ni fouille, ni sonde (le même droit).
    const eleve = await sonder(joueurDe(active).token, { x: 0.7, y: 0.7 });
    assert.equal(eleve.status, 403, JSON.stringify(eleve.body));
    assert.equal(eleve.body.code, 'TENIR_PERMISSION');
    const autre = await sonder(joueurDe(equipe(3)).token, { x: 0.7, y: 0.7 });
    assert.equal(autre.status, 403, JSON.stringify(autre.body));
    assert.equal(autre.body.code, 'TENIR_EQUIPE_INACTIVE');
    const avant = (await empreintesDeSonde(active)).length;
    const res = await sonder(ctx.adminToken, { teamId: active.id, x: 0.7, y: 0.7 });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.sonde, true);
    assert.equal(res.body.verdict, 'froid');
    assert.equal(res.body.sondesRestantes, 0);
    const apres = await empreintesDeSonde(active);
    assert.equal(apres.length, avant + 1);
    assert.equal(apres[apres.length - 1].player_id, null, 'une sonde du prof ne nomme aucun élève');
    assert.equal(sondesServies(await lireLeTour(ctx.adminToken), active), 0);
  } finally {
    await execute(
      'UPDATE gl_game_rounds SET equipe_active_id = NULL WHERE game_id = ? AND round_number = ?',
      [ctx.game.id, await tourCourant()],
    );
    await surface('tablette');
  }
});

test('tour clos : plus de sonde, et rien ne passe au tour suivant', async () => {
  // Les Licornes A gardent une sonde qu'elles ne jouent pas.
  const team = equipe(2);
  const joueur = joueurDe(team);
  await gagnerUneSonde(team, 9);
  assert.equal(sondesServies(await lireLeTour(joueur.token), team), 1);

  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(prof())
    .send({ phase: 'souffle', dort: true })
    .expect(200);
  // Hors de la phase de jeu, l'élève n'a plus le geste (même droit que la fouille).
  const auSouffle = await sonder(joueur.token, { x: 0.2, y: 0.8 });
  assert.equal(auSouffle.status, 409);
  assert.equal(auSouffle.body.code, 'TENIR_PHASE');
  await request(app).post(api('/tenir/tour/phase')).set(prof()).send({ phase: 'clos' }).expect(200);

  assert.equal(sondesServies(await lireLeTour(ctx.adminToken), team), 0, 'perdue à la clôture');
  const parLeProf = await sonder(ctx.adminToken, { teamId: team.id, x: 0.2, y: 0.8 });
  assert.equal(parLeProf.status, 409, JSON.stringify(parLeProf.body));
  assert.equal(parLeProf.body.code, 'PAS_DE_SONDE');

  // Tour suivant : aucun stock.
  await ouvrirTourEnJeu(request, app, ctx);
  assert.equal(await tourCourant(), 2);
  assert.equal(sondesServies(await lireLeTour(joueur.token), team), 0);
  const auTourDeux = await sonder(joueur.token, { x: 0.2, y: 0.8 });
  assert.equal(auTourDeux.status, 409);
  assert.equal(auTourDeux.body.code, 'PAS_DE_SONDE');
  assert.equal(
    (await empreintesDeSonde(team)).filter((e) => Number(e.round_number) === 2).length,
    0,
  );
  // Et une bonne réponse de ce tour en redonne une, qui vaut pour ce tour.
  assert.equal((await gagnerUneSonde(team, 1)).sondesRestantes, 1);
  const res = await sonder(joueur.token, { x: 0.2, y: 0.8 });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(Number((await empreintesDeSonde(team)).pop().round_number), 2);
});
