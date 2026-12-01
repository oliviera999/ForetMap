'use strict';

/**
 * Le sort Relance s'éteint par un réglage (décision du 29/11/2026, `DEC-099`) :
 * `gameplay.tenir_relance`, éteint par défaut. Le sort reste au catalogue, actif et lié à ses
 * chapitres ; `sortOuvert` (`lib/shared/glTenirEscalierCore.js`) le ferme, escalier ou non, tant
 * que le réglage ne vaut pas `true`. Éteint : aucun écran ne le propose, son lancement est
 * refusé, aucun jet n'attend. Allumé : il revient sans déploiement (marche 5 de l'escalier au
 * plateau 1), avec l'attente « Garder ce jet ». Catalogue réel (`data/gl/tenir/sorts.json`),
 * fixtures anonymes.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const core = require('../lib/shared/glTenirEscalierCore');
const { DEFAULT_GAMEPLAY, GL_SETTINGS_REGISTRY } = require('../lib/glSettings');
const { resolveTenirSettings } = require('../lib/glTenir');
const { lignesServies, LIGNES_DE_SORT } = require('../lib/glTenirOlu');
const {
  createTenirGame,
  ouvrirTourEnJeu,
  setGlSetting,
  setPlayerBourses,
} = require('./helpers/glTenirFixtures');

const CLE = 'gameplay.tenir_relance';
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (c, p) => `/api/gl/games/${c.game.id}${p}`;
let stamp = Date.now();

const partie = (opts = {}) => createTenirGame({ stamp: (stamp += 1), ...opts });
const jet = (c, i, faces) =>
  request(app)
    .post(api(c, '/tenir/lancer'))
    .set(auth(c.adminToken))
    .send({ mode: 'physique', teamId: c.teams[i].id, faces });
const brouillon = (c, i, spellCode = 'SL005') =>
  request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(c.adminToken))
    .send({ spellCode, teamId: c.teams[i].id });
const sortsServis = async (c, i, jeton = c.adminToken) =>
  (
    await request(app)
      .get(api(c, `/tenir/sorts?teamId=${c.teams[i].id}`))
      .set(auth(jeton))
  ).body.moments.flatMap((m) => m.sorts.map((s) => s.code));
const grimoire = async (c, jeton = c.adminToken) =>
  (
    await request(app).get(`/api/gl/games/${c.game.id}`).set(auth(jeton))
  ).body.game.chapter_spells.map((s) => s.spell_code);
const suspendues = (c) =>
  db.queryAll(
    "SELECT id FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'arrivee_suspendue'",
    [c.game.id],
  );
/** Codes des sorts du catalogue dont l'effet relance le dé. */
async function sortsDeRelance() {
  const { effetDeLigne, effectType } = require('../lib/glSpellEffects');
  const rows = await db.queryAll(
    'SELECT spell_code, effet_auto_json FROM gl_spells WHERE tenir_v2 = 1',
  );
  return rows.filter((r) => effectType(effetDeLigne(r)) === 'reroll').map((r) => r.spell_code);
}
const membres = (c, i) => c.players.filter((p) => Number(p.teamId) === Number(c.teams[i].id));
async function riches(c) {
  for (const p of c.players) await setPlayerBourses(p.id, 3, 3);
}

before(async () => {
  await db.initSchema();
  // La ligne d'Olu qui nomme Relance, telle que le catalogue réel la porte : une autre suite a pu
  // charger le catalogue d'exemple, qui ne l'a pas (et la route garde ses lignes cinq minutes).
  await db.execute(
    `INSERT INTO gl_tenir_olu_lignes (id, moment, expression, texte, variables_json, actif)
     VALUES ('olu-41', 'sort', 'joie', 'Relance ! Le dé a droit à une seconde chance, comme tout le monde.', '[]', 1)
     ON DUPLICATE KEY UPDATE actif = 1`,
  );
});

after(async () => {
  await setGlSetting(CLE, false);
});

test('le réglage : `gameplay.tenir_relance`, booléen, éteint par défaut', () => {
  assert.equal(DEFAULT_GAMEPLAY.tenirRelance, false);
  const entree = GL_SETTINGS_REGISTRY ? GL_SETTINGS_REGISTRY[CLE] : null;
  if (entree) assert.equal(entree.type, 'boolean');
  assert.equal(resolveTenirSettings(DEFAULT_GAMEPLAY, null).relance, false);
  const defauts = require('../data/gl/tenir/reglages-defaut.json').defaut;
  assert.equal(defauts.relance, false);
  assert.deepEqual(core.SORTS_A_REGLAGE, { SL005: 'relance' });
});

test('éteint (défaut) : aucun écran ne propose Relance, son lancement est refusé, un jet s’applique sans attendre', async () => {
  const c = await partie({ plateau: 1 });
  await riches(c);
  await ouvrirTourEnJeu(request, app, c);
  const vue = (await request(app).get(api(c, '/tenir')).set(auth(c.adminToken))).body;
  assert.equal(vue.settings.relance, false);
  assert.equal(core.sortOuvert(vue.settings, 'SL005'), false);

  // Le catalogue garde le sort, actif et lié au chapitre.
  const relances = await sortsDeRelance();
  assert.deepEqual(relances, ['SL005']);
  const lie = await db.queryOne(
    `SELECT s.statut FROM gl_chapter_spells cs INNER JOIN gl_spells s ON s.spell_code = cs.spell_code
      WHERE cs.chapter_id = ? AND cs.spell_code = 'SL005'`,
    [c.chapter.id],
  );
  assert.equal(lie?.statut, 'officiel');

  const r = await jet(c, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.notEqual(r.body.arrival?.enSuspens, true, JSON.stringify(r.body.arrival));
  assert.equal((await suspendues(c)).length, 0);
  const tour = (await request(app).get(api(c, '/tenir/tour')).set(auth(c.adminToken))).body;
  assert.deepEqual(tour.round.arriveesEnSuspens, []);

  // Après le jet (la fenêtre de Relance), la liste servie à l'équipe n'a aucun sort qui relance.
  const eleve = membres(c, 0)[0];
  for (const jeton of [c.adminToken, eleve.token]) {
    const codes = await sortsServis(c, 0, jeton);
    assert.ok(codes.includes('SL002'), `Progression est proposé : ${codes.join(' ')}`);
    assert.ok(!codes.some((code) => relances.includes(code)), codes.join(' '));
    assert.ok(!(await grimoire(c, jeton)).includes('SL005'), 'ni dans le grimoire de la partie');
  }
  for (const jeton of [c.adminToken, eleve.token]) {
    const refus = await request(app)
      .post(api(c, '/spell-casts/drafts'))
      .set(auth(jeton))
      .send({ spellCode: 'SL005', teamId: c.teams[0].id });
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_ETEINT');
  }
  // La ligne d'Olu qui nomme Relance n'est pas servie ; les autres lignes de sort le sont.
  const olu = (await request(app).get(api(c, '/tenir/olu')).set(auth(eleve.token))).body.lignes;
  assert.ok(!olu.some((l) => l.id === 'olu-41'));
});

test('éteint : fermé à toutes les marches de l’escalier comme hors escalier', async () => {
  for (const pas of [1, 2, 3, 4, 5]) {
    const c = await partie({ plateau: 1, overrides: { escalier: true, escalier_pas: pas } });
    const refus = await brouillon(c, 0);
    assert.equal(refus.status, 409, `séance ${pas} : ${JSON.stringify(refus.body)}`);
    assert.equal(refus.body.code, 'SPELL_ETEINT');
  }
  const p3 = await partie({ plateau: 3 });
  assert.equal((await brouillon(p3, 0)).body.code, 'SPELL_ETEINT');
});

test('S23 (audit du 01/12/2026) : Relance éteinte → 409 SPELL_ETEINT, un message qui ne promet rien', async () => {
  // Hors escalier comme dans l'escalier, au pot comme au lancement : le sort n'est pas en jeu.
  const p2 = await partie({ plateau: 2 });
  const refus = await brouillon(p2, 0);
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_ETEINT');
  assert.equal(refus.body.error, 'Ce sort n’est pas en jeu : rien n’a été dépensé.');
  assert.doesNotMatch(refus.body.error, /plus tard/);
  // Un sort de l'escalier pas encore ouvert garde son message de l'escalier.
  const s1 = await partie({ plateau: 1, overrides: { escalier: true, escalier_pas: 1 } });
  const tot = await brouillon(s1, 0, 'SL036');
  assert.equal(tot.body.code, 'SPELL_ESCALIER', JSON.stringify(tot.body));
});

test('allumé : Relance revient sans déploiement — marche 5 de l’escalier, et un jet attend', async () => {
  const reglage = { [CLE]: true };
  const s4 = await partie({
    plateau: 1,
    overrides: { escalier: true, escalier_pas: 4 },
    settings: reglage,
  });
  assert.equal((await brouillon(s4, 0)).body.code, 'SPELL_ESCALIER', 'fermé avant la marche 5');

  const s5 = await partie({
    plateau: 1,
    overrides: { escalier: true, escalier_pas: 5 },
    settings: reglage,
  });
  await riches(s5);
  await ouvrirTourEnJeu(request, app, s5);
  const r = await jet(s5, 0, [1, 1]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.arrival?.enSuspens, true, 'le jet attend : « Garder ce jet » ou Relance');
  assert.ok((await sortsServis(s5, 0)).includes('SL005'));
  assert.ok((await grimoire(s5)).includes('SL005'));
  const pret = await brouillon(s5, 0);
  assert.equal(pret.status, 201, JSON.stringify(pret.body));

  // Hors escalier aussi.
  const libre = await partie({ plateau: 1, settings: reglage });
  await riches(libre);
  await ouvrirTourEnJeu(request, app, libre);
  const j = await jet(libre, 0, [1, 1]);
  assert.equal(j.body.arrival?.enSuspens, true, JSON.stringify(j.body.arrival));
  const olu = (await request(app).get(api(libre, '/tenir/olu')).set(auth(libre.adminToken))).body;
  assert.ok(
    olu.lignes.some((l) => l.id === 'olu-41'),
    'la ligne de Relance est servie',
  );

  // Éteindre le réglage referme le sort, sans rien écrire dans le catalogue.
  const photo = async () => ({
    sort: await db.queryOne(
      "SELECT statut, cout, effet_auto_json, modifie_interface_at, updated_at FROM gl_spells WHERE spell_code = 'SL005'",
    ),
    liens: await db.queryAll(
      "SELECT chapter_id, order_index FROM gl_chapter_spells WHERE spell_code = 'SL005' ORDER BY chapter_id ASC",
    ),
  });
  const avant = await photo();
  await setGlSetting(CLE, false);
  assert.equal((await brouillon(libre, 1)).body.code, 'SPELL_ETEINT');
  assert.ok(!(await sortsServis(libre, 0)).includes('SL005'));
  assert.deepEqual(await photo(), avant);
  assert.equal(avant.sort.statut, 'officiel');
  assert.ok(avant.liens.length > 0);
  // Le jet resté en suspens garde sa sortie : « Garder ce jet » l'applique.
  const garde = await request(app)
    .post(api(libre, '/tenir/arrivee/garder'))
    .set(auth(libre.adminToken))
    .send({ teamId: libre.teams[0].id });
  assert.equal(garde.status, 200, JSON.stringify(garde.body));
});

test('les deux fermetures s’additionnent : réglage allumé, sort « proposé » → le sort reste fermé', async () => {
  const c = await partie({ plateau: 1, settings: { [CLE]: true } });
  await riches(c);
  await ouvrirTourEnJeu(request, app, c);
  await db.execute("UPDATE gl_spells SET statut = 'propose' WHERE spell_code = 'SL005'");
  try {
    const refus = await brouillon(c, 0);
    assert.notEqual(refus.status, 201, JSON.stringify(refus.body));
    const r = await jet(c, 0, [1, 1]);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.notEqual(r.body.arrival?.enSuspens, true, 'aucun jet n’attend un sort proposé');
    assert.ok(!(await sortsServis(c, 0)).includes('SL005'));
  } finally {
    await db.execute("UPDATE gl_spells SET statut = 'officiel' WHERE spell_code = 'SL005'");
  }
});

test('Olu et le camp : une ligne ou une annonce qui nomme Relance suit le sort', async () => {
  assert.deepEqual(LIGNES_DE_SORT, { 'olu-41': 'SL005' });
  const lignes = [{ id: 'olu-40' }, { id: 'olu-41' }, { id: 'olu-42' }];
  assert.deepEqual(
    lignesServies(lignes, { relance: false }).map((l) => l.id),
    ['olu-40', 'olu-42'],
  );
  assert.deepEqual(
    lignesServies(lignes, null).map((l) => l.id),
    ['olu-40', 'olu-42'],
  );
  assert.equal(lignesServies(lignes, { relance: true }).length, 3);
  assert.equal(
    lignesServies(lignes, { relance: true, escalier: true, escalier_pas: 4 }).length,
    2,
    'allumé, mais pas encore ouvert par l’escalier',
  );
  assert.deepEqual(lignesServies(null, null), []);

  // « Tes nouveaux sorts » du chapitre suivant ne nomme pas un sort éteint.
  const { ceQuiChange } = require('../lib/glCeQuiChange');
  const { getGameplaySettings } = require('../lib/glSettings');
  const c = await partie({ plateau: 2 });
  const chapitre3 = await db.queryOne(
    'SELECT id FROM gl_chapters WHERE plateau_number = 3 ORDER BY id ASC LIMIT 1',
  );
  const lienP2 = await db.queryOne(
    "SELECT 1 AS la FROM gl_chapter_spells WHERE chapter_id = ? AND spell_code = 'SL005'",
    [c.chapter.id],
  );
  // On retire Relance du chapitre 2 : il serait « nouveau » au chapitre 3.
  await db.execute("DELETE FROM gl_chapter_spells WHERE chapter_id = ? AND spell_code = 'SL005'", [
    c.chapter.id,
  ]);
  await db.execute(
    'INSERT IGNORE INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, 990)',
    [chapitre3.id, 'SL005'],
  );
  try {
    const game = { ...c.game, plateau_number: 2, tenir_profil: 'complet' };
    const texte = async () =>
      (
        await ceQuiChange(db, { game, settings: await getGameplaySettings(), teamType: null })
      ).lignes.find((l) => l.cle === 'sorts').texte;
    assert.doesNotMatch(await texte(), /Relance/);
    await setGlSetting(CLE, true);
    assert.match(await texte(), /Relance/);
  } finally {
    await setGlSetting(CLE, false);
    if (lienP2) {
      await db.execute(
        'INSERT IGNORE INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, 10)',
        [c.chapter.id, 'SL005'],
      );
    }
  }
});

/**
 * Audit du 30/11/2026, S15 — l'ouverture du sort et le peuple se rejouent au lancement. Règles
 * § 10 : « éteint, … son lancement est refusé ». Un pot ouvert quand Relance était allumé ne se
 * lance plus une fois le réglage éteint ; rien n'est débité, le pot reste en collecte.
 */
const boursesDe = async (c) =>
  db.queryAll(
    `SELECT id, health_points, power_points FROM gl_players
      WHERE id IN (${c.players.map(() => '?').join(', ')}) ORDER BY id ASC`,
    c.players.map((p) => p.id),
  );
const statutDu = async (draftId) =>
  String(
    (await db.queryOne('SELECT status FROM gl_spell_cast_drafts WHERE id = ?', [draftId])).status,
  );

test('S15 : pot de Relance ouvert, réglage éteint ensuite → lancement refusé (409), bourses intactes', async () => {
  const c = await partie({ plateau: 1, settings: { [CLE]: true } });
  try {
    await riches(c);
    await ouvrirTourEnJeu(request, app, c);
    const r = await jet(c, 0, [1, 1]);
    assert.equal(r.body.arrival?.enSuspens, true, JSON.stringify(r.body.arrival));
    const pot = await brouillon(c, 0);
    assert.equal(pot.status, 201, JSON.stringify(pot.body));

    await setGlSetting(CLE, false);
    const avant = await boursesDe(c);
    const refus = await request(app)
      .post(api(c, `/spell-casts/drafts/${pot.body.draft.id}/launch`))
      .set(auth(c.adminToken));
    assert.equal(refus.status, 409, JSON.stringify(refus.body));
    assert.equal(refus.body.code, 'SPELL_ETEINT');
    assert.deepEqual(await boursesDe(c), avant, 'rien n’est débité');
    assert.equal(await statutDu(pot.body.draft.id), 'collecting');
  } finally {
    await setGlSetting(CLE, false);
  }
});

test('S15 : peuple de l’équipe changé après le pot → lancement refusé (403 SPELL_PEUPLE), bourses intactes', async () => {
  // Relais (SL044) est un sort des gnomes, en phase « jeu », ouvert au plateau 2.
  const c = await partie({ plateau: 2 });
  await riches(c);
  await ouvrirTourEnJeu(request, app, c);
  // Le Relais ne fait venir qu'une équipe derrière le lanceur (audit du 01/12/2026, S3) : le
  // lanceur passe en case 4, les autres restent au départ.
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
    c.markers[4].id,
    c.teams[0].id,
  ]);
  const lanceur = membres(c, 0)[0];
  const pot = await request(app)
    .post(api(c, '/spell-casts/drafts'))
    .set(auth(lanceur.token))
    .send({ spellCode: 'SL044', teamId: c.teams[0].id });
  assert.equal(pot.status, 201, JSON.stringify(pot.body));

  await db.execute("UPDATE gl_teams SET type = 'unicorn' WHERE id = ?", [c.teams[0].id]);
  const avant = await boursesDe(c);
  const refus = await request(app)
    .post(api(c, `/spell-casts/drafts/${pot.body.draft.id}/launch`))
    .set(auth(lanceur.token));
  assert.equal(refus.status, 403, JSON.stringify(refus.body));
  assert.equal(refus.body.code, 'SPELL_PEUPLE');
  assert.deepEqual(await boursesDe(c), avant, 'rien n’est débité');
  assert.equal(await statutDu(pot.body.draft.id), 'collecting');
});
