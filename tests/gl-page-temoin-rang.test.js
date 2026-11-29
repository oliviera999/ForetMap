'use strict';

/**
 * La page témoin se pose derrière la dernière équipe (décision 20, 23/11/2026) : à l'ouverture
 * de la séance 3 de l'escalier, la zone endormie qui pâlit est celle au **plus grand rang
 * inférieur ou égal au rang de la dernière équipe** encore en route (hors camp) ; s'il n'y en a
 * pas, la plus proche du départ, comme avant. Une seule page témoin par partie.
 * `lib/glEscalier.js › choisirZoneTemoin`, `rangDeLaDerniereEquipeTx`, `poserPageTemoinTx`.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const escalier = require('../lib/glEscalier');
const { createTenirGame, importExempleChasse } = require('./helpers/glTenirFixtures');

const SEANCE_3 = { escalier: true, escalier_pas: 3 };
let rangsDOrigine = [];
let stamp = Date.now();

const zone = (rangCase, extra = {}) => ({
  zoneId: rangCase == null ? 99 : rangCase,
  zoneKey: `z-${rangCase}`,
  rangCase,
  ordre: 0,
  ...extra,
});

test('choix (pur) : équipes aux rangs 12, 12, 13, 16 ; zones endormies aux rangs 5, 6, 7, 21 → la zone du rang 7', () => {
  const zones = [21, 5, 7, 6].map((r) => zone(r));
  const derniere = Math.min(12, 12, 13, 16);
  assert.equal(escalier.choisirZoneTemoin(zones, derniere).rangCase, 7);
  // Une zone au rang même de la dernière équipe compte (inférieur ou égal).
  assert.equal(escalier.choisirZoneTemoin([...zones, zone(12)], derniere).rangCase, 12);
});

test('choix (pur) : toutes les zones devant les équipes → la zone du rang le plus petit', () => {
  const zones = [21, 5, 7, 6].map((r) => zone(r));
  assert.equal(escalier.choisirZoneTemoin(zones, 4).rangCase, 5);
  // Aucune équipe en route (toutes au camp, ou aucune) : la règle d'avant.
  assert.equal(escalier.choisirZoneTemoin(zones, null).rangCase, 5);
  // Une zone sans rang ne passe qu'en dernier ; à rang égal, l'ordre puis l'identifiant.
  assert.equal(escalier.choisirZoneTemoin([zone(null), zone(9)], 3).rangCase, 9);
  assert.equal(escalier.choisirZoneTemoin([zone(null)], 3).rangCase, null);
  assert.equal(
    escalier.choisirZoneTemoin(
      [
        zone(6, { zoneId: 2, ordre: 1 }),
        zone(6, { zoneId: 1, ordre: 1 }),
        zone(6, { zoneId: 3, ordre: 0 }),
      ],
      8,
    ).zoneId,
    3,
  );
  assert.equal(escalier.choisirZoneTemoin([], 8), null);
  assert.equal(escalier.choisirZoneTemoin(null, 8), null);
});

/** Partie d'exemple (12 cases, camp au rang 11) : pions posés aux rangs donnés. */
async function partie(rangs) {
  const c = await createTenirGame({ stamp: (stamp += 1), overrides: SEANCE_3 });
  await importExempleChasse(db, { game: c.game });
  for (let i = 0; i < c.teams.length; i += 1) {
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      rangs[i] == null ? null : c.markers[rangs[i]].id,
      c.teams[i].id,
    ]);
  }
  return c;
}

/** Rangs des zones du plateau 1, dans l'ordre de leurs clés : les autres dorment loin devant. */
async function rangerLesZones(c, rangs) {
  const zones = await db.queryAll(
    'SELECT id, zone_key FROM gl_chasse_zones WHERE chapter_id = ? ORDER BY zone_key ASC',
    [c.chapter.id],
  );
  for (let i = 0; i < zones.length; i += 1) {
    await db.execute('UPDATE gl_chasse_zones SET rang_case = ? WHERE id = ?', [
      rangs[i] ?? 10,
      zones[i].id,
    ]);
  }
  return zones.map((z) => z.zone_key);
}

const temoin = (c) =>
  db.withTransaction((tx) =>
    escalier.poserPageTemoinTx(tx, { gameId: c.game.id, roundNumber: 1, resolved: SEANCE_3 }),
  );

before(async () => {
  await db.initSchema();
  const c = await createTenirGame({ stamp: (stamp += 1) });
  await importExempleChasse(db, { game: c.game });
  rangsDOrigine = await db.queryAll(
    'SELECT id, rang_case FROM gl_chasse_zones WHERE chapter_id = ?',
    [c.chapter.id],
  );
});

after(async () => {
  // Les zones d'exemple sont partagées par les autres suites : leurs rangs sont rendus.
  for (const z of rangsDOrigine) {
    await db.execute('UPDATE gl_chasse_zones SET rang_case = ? WHERE id = ?', [z.rang_case, z.id]);
  }
});

test('en partie : la zone endormie la plus avancée derrière la dernière équipe pâlit, une seule fois', async () => {
  const c = await partie([4, 4, 5, 8]);
  // Le plateau d'exemple porte deux zones : l'une au rang 1, l'autre au rang 3.
  const cles = await rangerLesZones(c, [1, 3]);
  assert.equal(await escalier.rangDeLaDerniereEquipeTx(db, c.game.id), 4);
  const pose = await temoin(c);
  assert.equal(cles.length, 2);
  assert.equal(pose.zoneKey, cles[1], 'la zone du rang 3, pas celle du rang 1');
  const etats = await db.queryAll(
    `SELECT z.zone_key, p.etat FROM gl_game_chasse_pages p
       INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
      WHERE p.game_id = ? AND p.etat = 'palie'`,
    [c.game.id],
  );
  assert.deepEqual(
    etats.map((e) => e.zone_key),
    [cles[1]],
  );
  // Une seule page témoin par partie.
  assert.equal(await temoin(c), null);
  const evts = await db.queryAll(
    "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'page_temoin'",
    [c.game.id],
  );
  assert.equal(evts.length, 1);
});

test('en partie : une zone déjà trouvée ne compte pas ; une équipe au camp non plus', async () => {
  // Trois équipes au rang 6, une au camp (rang 11) : la dernière en route est au rang 6.
  const c = await partie([11, 6, 6, 6]);
  const cles = await rangerLesZones(c, [2, 5]);
  assert.equal(await escalier.rangDeLaDerniereEquipeTx(db, c.game.id), 6);
  // La zone du rang 5 est déjà trouvée : c'est celle du rang 2 qui pâlit.
  await db.execute(
    `UPDATE gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
        SET p.etat = 'trouvee' WHERE p.game_id = ? AND z.zone_key = ?`,
    [c.game.id, cles[1]],
  );
  assert.equal((await temoin(c)).zoneKey, cles[0]);
});

test('en partie : toutes les zones devant les équipes → la plus proche du départ, comme avant', async () => {
  const c = await partie([1, 2, 2, 3]);
  const cles = await rangerLesZones(c, [9, 7]);
  assert.equal((await temoin(c)).zoneKey, cles[1], 'la zone du rang 7, le plus petit');
  // Pions pas encore posés : au départ.
  const depart = await partie([null, null, null, null]);
  await rangerLesZones(depart, [9, 7]);
  assert.equal(await escalier.rangDeLaDerniereEquipeTx(db, depart.game.id), 0);
  assert.equal((await temoin(depart)).zoneKey, cles[1]);
});

test('hors escalier, ou avant la séance 3 : aucune page témoin', async () => {
  const c = await partie([4, 4, 5, 8]);
  for (const resolved of [null, { escalier: true, escalier_pas: 2 }, { escalier: false }]) {
    const pose = await db.withTransaction((tx) =>
      escalier.poserPageTemoinTx(tx, { gameId: c.game.id, roundNumber: 1, resolved }),
    );
    assert.equal(pose, null);
  }
});
