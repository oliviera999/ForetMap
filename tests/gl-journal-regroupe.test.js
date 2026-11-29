'use strict';

/**
 * Journal d'une partie « Tenir » : ce qui se répète se dit une fois (décision 18, suite —
 * correctifs de la partie 16). Les pages données à l'ouverture d'une partie (un évènement
 * `feuillet_discovered` par page et par équipe, `source: 'ouverture'`) se présentent en **une**
 * ligne ; deux lectures de la même page par la même équipe à moins de 60 s ne font qu'une ligne.
 * Le regroupement se fait à l'assemblage de la liste (`regrouperJournal`), pas à l'insertion :
 * les évènements restent en base, un par un, pour le replay et le diagnostic.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { insertGameEvent } = require('../lib/glGameEvents');
const { presentJournalEvent } = require('../lib/glJournalPresent');
const { regrouperJournal } = require('../lib/glJournalPresentTenir');
const { findForbiddenString } = require('../lib/shared/glGardeFousCore');
const { createTenirGame } = require('./helpers/glTenirFixtures');

const OUVERTURE = 'Les équipes reçoivent les pages d’ouverture.';
const t0 = Date.parse('2026-11-23T08:00:00Z');
let id = 0;
const evt = (eventType, teamId, payload, secondes = 0) => ({
  id: (id += 1),
  teamId,
  eventType,
  payload,
  createdAt: new Date(t0 + secondes * 1000),
});
const ouverture = (teamId, code) =>
  evt('feuillet_discovered', teamId, { feuilletCode: code, titre: code, source: 'ouverture' });
const lue = (teamId, zoneKey, secondes) => evt('page_lue', teamId, { zoneKey }, secondes);

test('pages d’ouverture : cinq équipes, quatre pages chacune → une seule ligne', () => {
  const events = [];
  for (let equipe = 1; equipe <= 5; equipe += 1) {
    for (let page = 1; page <= 4; page += 1) events.push(ouverture(equipe, `F${page}`));
  }
  events.push(evt('tour_ouvert', null, { roundNumber: 1 }));
  const journal = regrouperJournal(events);
  assert.equal(journal.length, 2);
  const ligne = journal[0];
  assert.equal(ligne.id, events[0].id, 'la première ligne tient lieu de toutes');
  assert.equal(ligne.teamId, null, 'elle parle de toutes les équipes');
  assert.deepEqual(ligne.payload, { source: 'ouverture', regroupe: true, pages: 20 });
  const texte = presentJournalEvent(ligne, { tenir: true, forPlayer: true });
  assert.equal(texte.body, OUVERTURE);
  assert.equal(findForbiddenString(`${texte.title} ${texte.body}`), null);
  // L'ordre reçu est gardé : du plus récent au plus ancien, la ligne reste à sa place.
  const recents = regrouperJournal([...events].reverse());
  assert.deepEqual(
    recents.map((e) => e.eventType),
    ['tour_ouvert', 'feuillet_discovered'],
  );
  assert.equal(recents[1].payload.pages, 20);
  // Une page découverte en jouant garde sa ligne.
  const enJeu = evt('feuillet_discovered', 2, { feuilletCode: 'F9', titre: 'F9', source: 'zone' });
  assert.equal(regrouperJournal([...events, enJeu]).length, 3);
  // Une seule page d'ouverture se dit de la même façon.
  const seule = regrouperJournal([ouverture(1, 'F1')]);
  assert.equal(seule.length, 1);
  assert.equal(presentJournalEvent(seule[0], { tenir: true }).body, OUVERTURE);
});

test('lectures : la même page, la même équipe, à moins de 60 s → une ligne', () => {
  const a = lue(1, 'cz-p1-01', 0);
  const b = lue(1, 'cz-p1-01', 20);
  const c = lue(1, 'cz-p1-01', 59);
  const plusTard = lue(1, 'cz-p1-01', 61);
  const autreEquipe = lue(2, 'cz-p1-01', 10);
  const autrePage = lue(1, 'cz-p1-02', 10);
  const journal = regrouperJournal([a, b, autreEquipe, autrePage, c, plusTard]);
  assert.deepEqual(
    journal.map((e) => e.id),
    [a.id, autreEquipe.id, autrePage.id, plusTard.id],
  );
  // Du plus récent au plus ancien (l'ordre de la route) : mêmes lignes gardées.
  const inverse = regrouperJournal([plusTard, c, autrePage, autreEquipe, b, a]);
  assert.deepEqual(
    inverse.map((e) => e.id),
    [plusTard.id, autrePage.id, autreEquipe.id, a.id],
  );
  // Rien d'autre n'est touché ; une liste vide ou illisible ne casse rien.
  const autres = [evt('page_tenue', 1, { zoneKey: 'cz-p1-01' }), evt('dice_roll', 1, {})];
  assert.deepEqual(regrouperJournal(autres), autres);
  assert.deepEqual(regrouperJournal([]), []);
  assert.deepEqual(regrouperJournal(null), []);
});

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
});

test('GET /api/gl/journal/games/:id : une partie neuve n’a qu’une ligne d’ouverture', async () => {
  for (const team of ctx.teams) {
    for (const code of ['tenir-ex-p1-1', 'tenir-ex-p1-2']) {
      await insertGameEvent(db, {
        gameId: ctx.game.id,
        teamId: team.id,
        actorType: 'mj',
        actorId: 'test',
        eventType: 'feuillet_discovered',
        payload: { feuilletCode: code, titre: 'Une page', effacementPct: 0, source: 'ouverture' },
      });
    }
  }
  for (let i = 0; i < 2; i += 1) {
    await insertGameEvent(db, {
      gameId: ctx.game.id,
      teamId: ctx.teams[0].id,
      actorType: 'team',
      actorId: 'test',
      eventType: 'page_lue',
      payload: { zoneKey: 'cz-p1-01', titre: 'Une page' },
    });
  }
  const enBase = await db.queryOne(
    "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'feuillet_discovered'",
    [ctx.game.id],
  );
  assert.equal(Number(enBase.n), ctx.teams.length * 2, 'les évènements restent en base');

  for (const jeton of [ctx.adminToken, ctx.players[0].token]) {
    const res = await request(app)
      .get(`/api/gl/journal/games/${ctx.game.id}?limit=200`)
      .set(auth(jeton));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const ouvertures = res.body.events.filter((e) => e.eventType === 'feuillet_discovered');
    assert.equal(ouvertures.length, 1);
    assert.equal(ouvertures[0].presentation.body, OUVERTURE);
    assert.equal(res.body.events.filter((e) => e.eventType === 'page_lue').length, 1);
    assert.equal(res.body.total, res.body.events.length);
  }
});

test('tour resté ouvert : drapeau calculé par la base, vrai après 13 h, faux à 2 h ou une fois clos', async () => {
  const { ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');
  const tour = async () =>
    (await request(app).get(`/api/gl/games/${ctx.game.id}/tenir/tour`).set(auth(ctx.adminToken)))
      .body.round;
  const vieillir = (heures) =>
    db.execute(
      'UPDATE gl_game_rounds SET started_at = NOW() - INTERVAL ? HOUR WHERE game_id = ? AND round_number = 1',
      [heures, ctx.game.id],
    );
  await ouvrirTourEnJeu(request, app, ctx);
  const neuf = await tour();
  assert.equal(neuf.resteOuvert, false);
  assert.match(neuf.ouvertLe, /^\d{4}-\d{2}-\d{2}$/);
  await vieillir(2);
  assert.equal((await tour()).resteOuvert, false, 'deux heures : la séance est en cours');
  await vieillir(13);
  const vieux = await tour();
  assert.equal(vieux.resteOuvert, true, 'treize heures : le tour est resté ouvert');
  const jour = await db.queryOne(
    "SELECT DATE_FORMAT(started_at, '%Y-%m-%d') AS j FROM gl_game_rounds WHERE game_id = ? AND round_number = 1",
    [ctx.game.id],
  );
  assert.equal(vieux.ouvertLe, jour.j);
  // Le même drapeau dans l'état servi aux écrans (`tenir.round`).
  const etat = await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir`)
    .set(auth(ctx.adminToken));
  assert.equal(etat.body.round.resteOuvert, true);
  // Rien ne se clôt seul : le tour est toujours en jeu, et le prof le clôt par les phases.
  assert.equal(vieux.phase, 'jeu');
  for (const phase of ['souffle', 'clos']) {
    const r = await request(app)
      .post(`/api/gl/games/${ctx.game.id}/tenir/tour/phase`)
      .set(auth(ctx.adminToken))
      .send({ phase, ...(phase === 'souffle' ? { dort: true } : {}) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  assert.equal((await tour()).resteOuvert, false, 'clos : plus de bandeau');
});
