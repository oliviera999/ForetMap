'use strict';

/**
 * « Tenir à deux » v2 — le voile (spec § 7) : avance en phase souffle (dé + bonus, jamais
 * au-delà du camp −1), équipes recouvertes (fouilles à 0, pages trouvées non lues qui pâlissent,
 * plafond), zones endormies recouvertes → pâlies, « le voile dort », reculs bornés à −1,
 * aucune ressource retirée. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, withTransaction } = db;
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
  readPlayerBourses,
  setGlSetting,
} = require('./helpers/glTenirFixtures');
const { retreatVoileTx, advanceVoileTx } = require('../lib/glVoile');
const { resolveTenirSettings } = require('../lib/glTenir');
const { getGameplaySettings } = require('../lib/glSettings');
const { invalidateGameplayCache } = require('../lib/glSettings');

let ctx;
/** Valeur du bonus du dé gris avant la suite (null : ligne absente). */
let bonusAvant = null;
/** Valeur du plancher de pâlissement avant la suite (null : ligne absente). */
let plancherAvant = null;
/** Rangs de case de cz-p1-01 et cz-p1-02 après l'import, avant que la suite les force. */
let rangsAvant = [];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (path) => `/api/gl/games/${ctx.game.id}${path}`;

async function zoneId(zoneKey) {
  return Number(
    (await queryOne('SELECT id FROM gl_chasse_zones WHERE zone_key = ?', [zoneKey])).id,
  );
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: Date.now() });
  await importExempleChasse(db, { game: ctx.game });
  await request(app).get(api('/tenir')).set(auth(ctx.adminToken)).expect(200);
  // T11 (audit du 03/12) : photo des réglages que la suite force, rendue telle quelle en `after()`.
  rangsAvant = await db.queryAll(
    'SELECT id, rang_case FROM gl_chasse_zones WHERE zone_key IN (?, ?)',
    ['cz-p1-01', 'cz-p1-02'],
  );
  const plancher = await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [
    'gameplay.tenir_palissement_rang_plancher',
  ]);
  plancherAvant = plancher ? plancher.value_json : null;
  // E3 (plancher de pâlissement, défaut 8) : cette suite vérifie le pâlissement « d'avant »
  // (toute zone sous le voile pâlit) ; le plancher est testé dans gl-tenir-equilibrage.
  await setGlSetting('gameplay.tenir_palissement_rang_plancher', 0);
  // E1 (bonus du dé gris {1:3,…} depuis le 8 novembre 2026) : cette suite garde l'arithmétique
  // d'origine (bonus 4 au plateau 1) ; la valeur E1 est testée dans gl-tenir-equilibrage.
  const avant = await queryOne('SELECT value_json FROM gl_settings WHERE `key` = ?', [
    'gameplay.tenir_voile_bonus_par_plateau',
  ]);
  bonusAvant = avant ? avant.value_json : null;
  await setGlSetting('gameplay.tenir_voile_bonus_par_plateau', { 1: 4, 2: 4, 3: 5, 4: 6 });
  // Rangs de case connus : cz-p1-01 près du départ, cz-p1-02 près du camp.
  await execute('UPDATE gl_chasse_zones SET rang_case = 2 WHERE zone_key = ?', ['cz-p1-01']);
  await execute('UPDATE gl_chasse_zones SET rang_case = 10 WHERE zone_key = ?', ['cz-p1-02']);
  // Licornes A ont trouvé cz-p1-02 sans l'avoir lue ; Gnomes B sont loin devant (case 9).
  await execute(
    "UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ? WHERE game_id = ? AND zone_id = ?",
    [ctx.teams[2].id, ctx.game.id, await zoneId('cz-p1-02')],
  );
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    ctx.markers[9].id,
    ctx.teams[1].id,
  ]);
  await ouvrirTourEnJeu(request, app, ctx);
});

/** Rend un réglage G&L tel qu'il était : ligne supprimée si elle était absente. */
async function restaurerReglage(key, valeurAvant) {
  if (valeurAvant === null) {
    await execute('DELETE FROM gl_settings WHERE `key` = ?', [key]);
  } else {
    await execute('UPDATE gl_settings SET value_json = ?, updated_at = NOW() WHERE `key` = ?', [
      typeof valeurAvant === 'string' ? valeurAvant : JSON.stringify(valeurAvant),
      key,
    ]);
  }
}

after(async () => {
  // T5 (audit du 02/12) et T11 (audit du 03/12) : remettre les valeurs trouvées au lieu d'une
  // valeur devinée (plancher à 8) ou d'une suppression, qui laissaient les fichiers suivants
  // sur un état que la base n'avait pas.
  await restaurerReglage('gameplay.tenir_palissement_rang_plancher', plancherAvant);
  await restaurerReglage('gameplay.tenir_voile_bonus_par_plateau', bonusAvant);
  for (const zone of rangsAvant) {
    await execute('UPDATE gl_chasse_zones SET rang_case = ? WHERE id = ?', [
      zone.rang_case,
      zone.id,
    ]);
  }
  invalidateGameplayCache();
});

test('phase souffle : position = min(position + dé + bonus, camp − 1) ; équipes recouvertes ; zones pâlies ; pages pâlissent', async () => {
  const avant = await readPlayerBourses(ctx.players[2].id);
  const res = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', faces: [3] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(res.body.souffle, { faces: [3], bonus: 4, total: 7, dort: false });
  const state = await queryOne(
    'SELECT voile_position, voile_last_roll_round FROM gl_game_tenir_state WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.equal(Number(state.voile_position), 6, '−1 + 7');
  assert.equal(Number(state.voile_last_roll_round), 1);
  const evt = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'voile_avance' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  const payload = JSON.parse(evt.payload_json);
  // La projection montre la face du dé gris sur le cube (`faces`), et l'avance réelle
  // (`to − from`, bonus du plateau compris) dans la phrase : jamais le total sur le cube.
  assert.deepEqual(payload.faces, [3], 'la face du dé gris, sans le bonus');
  assert.equal(payload.total, 7);
  assert.equal(payload.to - payload.from, 7, 'avance réelle : −1 → 6');
  assert.deepEqual(
    payload.teamsUnderVoile.sort(),
    [ctx.teams[0].id, ctx.teams[2].id, ctx.teams[3].id].sort(),
    'Gnomes B (case 9) hors du voile',
  );
  assert.deepEqual(payload.zonesPalies, ['cz-p1-01'], 'rang 2 ≤ 6 → pâlie ; rang 10 non');
  assert.deepEqual(payload.pagesPalies, [
    { zoneKey: 'cz-p1-02', teamId: ctx.teams[2].id, pct: 10 },
  ]);
  assert.deepEqual(
    await readPlayerBourses(ctx.players[2].id),
    avant,
    'le voile ne retire jamais de ressource',
  );
  const page = await queryOne(
    'SELECT etat FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ?',
    [ctx.game.id, await zoneId('cz-p1-01')],
  );
  assert.equal(page.etat, 'palie');
  const carnet = await request(app).get(api('/chasse')).set(auth(ctx.players[2].token));
  assert.equal(carnet.body.voilePosition, 6);
  assert.equal(carnet.body.pages.find((p) => p.zoneKey === 'cz-p1-02').palissementPct, 10);
  assert.equal(carnet.body.pages.find((p) => p.zoneKey === 'cz-p1-01').etat, 'palie');
});

test('sous le voile : une seule fouille par tour (M2) ; une équipe hors du voile fouille ; une zone pâlie est réservée aux gnomes, sa réparation ne donne rien', async () => {
  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'clos' })
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  const une = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[2].token))
    .send({ x: 0.9, y: 0.9 });
  assert.equal(une.status, 201, JSON.stringify(une.body));
  assert.equal(une.body.fouilles.quota, 1, 'sous le voile : 1 fouille, jamais 0');
  const sous = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[2].token))
    .send({ x: 0.9, y: 0.85 });
  assert.equal(sous.status, 409, JSON.stringify(sous.body));
  assert.equal(sous.body.code, 'FOUILLES_EPUISEES');
  assert.equal(sous.body.sousVoile, true);
  assert.equal(sous.body.fouilles.quota, 1);
  const carnet = await request(app).get(api('/chasse')).set(auth(ctx.players[2].token));
  assert.equal(carnet.body.fouilles.sousVoile, true);

  const libre = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[1].token))
    .send({ x: 0.9, y: 0.9 });
  assert.equal(libre.status, 201, JSON.stringify(libre.body));

  // Zone pâlie : une licorne (même hors du voile) n'y peut rien ; un gnome la répare.
  await execute('UPDATE gl_game_tenir_state SET voile_position = -1 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const licorne = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[3].token))
    .send({ x: 0.35, y: 0.3 });
  assert.equal(licorne.status, 201);
  assert.equal(licorne.body.verdict, 'palie');
  assert.equal(licorne.body.reservee, 'gnome');
  const gnome = await request(app)
    .post(api('/chasse/fouiller'))
    .set(auth(ctx.players[0].token))
    .send({ x: 0.35, y: 0.3 });
  assert.equal(gnome.status, 201, JSON.stringify(gnome.body));
  assert.equal(gnome.body.verdict, 'zone');
  const right = gnome.body.question.choices.find((c) => c.text === 'La forêt respire');
  const gnomes = ctx.players.filter((p) => p.teamId === ctx.players[0].teamId);
  const avant = [];
  for (const membre of gnomes) avant.push(await readPlayerBourses(membre.id));
  const rep = await request(app)
    .post(api('/chasse/repondre'))
    .set(auth(ctx.players[0].token))
    .send({
      presentationToken: gnome.body.question.presentationToken,
      questionCode: gnome.body.question.questionCode,
      choiceId: right.id,
    });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.equal(rep.body.etat, 'reparee');
  // Ensemble unifié (M1, une seule monnaie) : la réparation ne donne plus rien — ni cœur
  // (l'ancien + 1 par gnome a disparu), ni gemme.
  for (let i = 0; i < gnomes.length; i += 1) {
    assert.deepEqual(
      await readPlayerBourses(gnomes[i].id),
      avant[i],
      `réparation : la bourse de ${gnomes[i].pseudo} ne bouge pas`,
    );
  }
  const livre = await queryOne(
    "SELECT COUNT(*) AS n FROM gl_resource_ledger WHERE game_id = ? AND cause = 'reparation'",
    [ctx.game.id],
  );
  assert.equal(Number(livre.n), 0, 'aucune ligne « réparation » au grand livre');
  const evt = await queryOne(
    "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'page_reparee' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  assert.ok(evt, 'la réparation reste journalisée');
  const payload = JSON.parse(evt.payload_json);
  assert.equal(payload.zoneKey, 'cz-p1-01');
  assert.ok(!('vitality' in payload), 'l’évènement ne porte plus de vitalité');
  assert.ok(!('private' in payload), 'l’évènement ne porte plus de bloc privé');
});

test('« le voile dort » : pas d’avance ; recul jamais sous −1 ; une seule avance par tour', async () => {
  await execute('UPDATE gl_game_tenir_state SET voile_position = 6 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const dort = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', dort: true });
  assert.equal(dort.status, 200, JSON.stringify(dort.body));
  assert.equal(dort.body.souffle.dort, true);
  let state = await queryOne('SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.equal(Number(state.voile_position), 6);

  const events = await withTransaction((tx) =>
    retreatVoileTx(tx, { gameId: ctx.game.id, cases: 100, reason: 'test' }),
  );
  assert.equal(events[0].eventType, 'voile_recul');
  state = await queryOne('SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.equal(Number(state.voile_position), -1);

  // Plafond au camp − 1 : un gros total ne dépasse jamais la case 10 (camp = 11).
  await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'clos' })
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  await execute('UPDATE gl_game_tenir_state SET voile_position = 8 WHERE game_id = ?', [
    ctx.game.id,
  ]);
  const gros = await request(app)
    .post(api('/tenir/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: 'souffle', faces: [6] });
  assert.equal(gros.status, 200);
  state = await queryOne('SELECT voile_position FROM gl_game_tenir_state WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.equal(Number(state.voile_position), 10);
});

test('M21 : pâlissement réglé à 0 (pourcentage ou maximum) → aucune page ne pâlit', async () => {
  const zone = await zoneId('cz-p1-02');
  const settings = await getGameplaySettings();
  const game = await queryOne(
    `SELECT g.*, ch.plateau_number FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id WHERE g.id = ?`,
    [ctx.game.id],
  );
  const base = resolveTenirSettings(settings, game);
  const palissement = async () =>
    JSON.parse(
      (
        await queryOne(
          'SELECT palissement_json AS p FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ?',
          [ctx.game.id, zone],
        )
      ).p || '{}',
    );
  let round = 1000;
  for (const reglage of [
    { palissement_pct: 0, palissement_max: 50 },
    { palissement_pct: 10, palissement_max: 0 },
  ]) {
    // Page trouvée non lue par Licornes A, jamais pâlie ; voile repoussé avant le départ.
    await execute(
      "UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ?, palissement_json = '{}' WHERE game_id = ? AND zone_id = ?",
      [ctx.teams[2].id, ctx.game.id, zone],
    );
    await execute('UPDATE gl_game_tenir_state SET voile_position = -1 WHERE game_id = ?', [
      ctx.game.id,
    ]);
    round += 1;
    const events = await withTransaction((tx) =>
      advanceVoileTx(tx, {
        gameId: ctx.game.id,
        roundNumber: round,
        total: 20,
        settings,
        resolved: { ...base, ...reglage },
      }),
    );
    const avance = events.find((e) => e.eventType === 'voile_avance');
    assert.ok(avance, 'le voile avance');
    assert.ok(avance.payload.teamsUnderVoile.includes(ctx.teams[2].id), 'Licornes A recouvertes');
    assert.deepEqual(
      avance.payload.pagesPalies,
      [],
      `aucune page ne pâlit (${JSON.stringify(reglage)})`,
    );
    assert.deepEqual(await palissement(), {}, 'palissement_json inchangé');
  }
});
