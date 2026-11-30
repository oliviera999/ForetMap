'use strict';

// Les marges du copiste (chantier « décisions », lot contenu-6) : les routes.
//   GET  /api/gl/copiste/marges  — élève (sa classe), staff (toute classe), 403 pour le reste.
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryAll } = db;
const { signAuthToken } = require('../middleware/requireTeacher');
const { issueProjectionToken } = require('../lib/glProjection');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTablette,
} = require('./helpers/glTenirFixtures');

const stamp = Date.now();
let ctx = null;
let voisine = null;
const zones = {};

const lire = (token, query = '') =>
  request(app).get(`/api/gl/copiste/marges${query}`).set('Authorization', `Bearer ${token}`);

const liasse = (corps, nom) => corps.liasses.find((l) => l.liasse === nom);

async function tenirDesPages(gameId, plateau, combien) {
  for (const zoneId of zones[plateau].slice(0, combien)) {
    await execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, tenue_at, updated_at)
       VALUES (?, ?, 'tenue', NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'tenue', tenue_at = NOW()`,
      [gameId, zoneId],
    );
  }
}

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ plateau: 1, playerCount: 2, stamp });
  voisine = await createTenirGame({ plateau: 1, playerCount: 1, stamp: stamp + 1 });
  await importExempleChasse(db);
  for (let p = 1; p <= 4; p += 1) {
    const rows = await queryAll(
      `SELECT z.id FROM gl_chasse_zones z
        INNER JOIN gl_chapters c ON c.id = z.chapter_id
        WHERE c.slug = ? ORDER BY z.ordre ASC, z.id ASC`,
      [`tenir-ex-plateau-${p}`],
    );
    zones[p] = rows.map((r) => Number(r.id));
  }
  await tenirDesPages(ctx.game.id, 1, 2);
});

after(async () => {
  for (const c of [ctx, voisine]) {
    if (c) await execute('DELETE FROM gl_games WHERE class_id = ?', [c.cls.id]);
  }
});

test('élève : les notes de sa caravane ; une note éteinte part sans titre ni texte', async () => {
  const res = await lire(ctx.players[0].token).expect(200);
  assert.deepStrictEqual(res.body.compteurs, {
    pagesSelene: 2,
    notesAllumees: 2,
    notesTotal: 41,
  });
  assert.deepStrictEqual(
    res.body.liasses.map((l) => l.liasse),
    ['copiste-p1', 'copiste-p2', 'copiste-p3', 'copiste-p4', 'copiste-juin'],
  );
  const monde = liasse(res.body, 'copiste-p1');
  assert.strictEqual(monde.titre, 'Le premier monde');
  assert.strictEqual(monde.notes.length, 7);
  assert.strictEqual(monde.notes[0].titre, 'Le café');
  assert.match(monde.notes[0].texte, /^pardon pour la tache/);
  assert.strictEqual(monde.notes[1].allumee, true);
  for (const note of monde.notes.slice(2)) {
    assert.deepStrictEqual(Object.keys(note).sort(), ['allumee', 'code']);
    assert.strictEqual(note.allumee, false);
  }
  // Rien d'un monde à venir, ni de juin : pas un titre, pas un texte.
  for (const nom of ['copiste-p2', 'copiste-p3', 'copiste-p4', 'copiste-juin']) {
    assert.strictEqual(liasse(res.body, nom).titre, null);
    assert.ok(liasse(res.body, nom).notes.every((n) => !('texte' in n) && !('titre' in n)));
  }
  assert.strictEqual(res.body.enveloppes.length, 4);
  for (const enveloppe of res.body.enveloppes) {
    assert.deepStrictEqual(Object.keys(enveloppe).sort(), ['code', 'ouverte', 'plateau']);
  }
  assert.ok(!('partie' in res.body));
  assert.doesNotMatch(JSON.stringify(res.body), /double fond|baobab|je n'y ai vu que ma tête/);
});

test('élève d’une autre classe : rien de la classe voisine, même en la nommant', async () => {
  const res = await lire(
    voisine.players[0].token,
    `?classId=${ctx.cls.id}&gameId=${ctx.game.id}`,
  ).expect(200);
  assert.deepStrictEqual(res.body.compteurs, {
    pagesSelene: 0,
    notesAllumees: 0,
    notesTotal: 41,
  });
  assert.ok(res.body.liasses.every((l) => l.notes.every((n) => n.allumee === false)));
  assert.ok(!('partie' in res.body));
});

test('staff : la classe d’une partie, notes éteintes comprises, et l’état de la partie', async () => {
  const res = await lire(ctx.adminToken, `?gameId=${ctx.game.id}`).expect(200);
  assert.strictEqual(res.body.compteurs.notesAllumees, 2);
  const monde = liasse(res.body, 'copiste-p1');
  assert.strictEqual(monde.notes[5].allumee, false);
  assert.strictEqual(monde.notes[5].titre, "Aimer ce qui s'efface");
  assert.ok(monde.notes[5].texte.length > 20);
  assert.strictEqual(liasse(res.body, 'copiste-juin').titre, 'Sous le double fond');
  assert.strictEqual(res.body.enveloppes[0].titre, 'Enveloppe « baobab »');
  assert.strictEqual(res.body.enveloppes[0].ouverte, false);
  assert.ok(res.body.enveloppes[0].legende);
  assert.deepStrictEqual(res.body.partie, {
    gameId: Number(ctx.game.id),
    classId: Number(ctx.cls.id),
    plateau: 1,
    dessin: 'baobab',
    tenir: true,
    terminee: false,
    enveloppeOuverte: false,
    doubleFondOuvert: false,
    dernierMonde: false,
  });

  const parClasse = await lire(ctx.adminToken, `?classId=${voisine.cls.id}`).expect(200);
  assert.strictEqual(parClasse.body.compteurs.notesAllumees, 0);
  assert.ok(!('partie' in parClasse.body));

  await lire(ctx.adminToken).expect(400);
  await lire(ctx.adminToken, '?gameId=999999999').expect(404);
});

test('tablette d’équipe, projection, invité de la vitrine, sans jeton : refus', async () => {
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[0].id });
  const refusTablette = await lire(tablette.token).expect(403);
  assert.strictEqual(refusTablette.body.guestBlocked, true);

  const projection = await issueProjectionToken(db, { gameId: ctx.game.id, issuedBy: 1 });
  await lire(projection.token).expect(403);

  const invite = await signAuthToken({
    product: 'gl',
    userType: 'gl_guest',
    userId: `invite-${stamp}`,
    roleSlug: 'gl_observateur',
    permissions: ['gl.read'],
    displayName: 'Visite',
  });
  await lire(invite).expect(403);

  await request(app).get('/api/gl/copiste/marges').expect(401);
});

test('la lecture n’écrit rien : ni évènement de partie, ni surcharge', async () => {
  const compter = async () => {
    const rows = await queryAll('SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ?', [
      ctx.game.id,
    ]);
    return Number(rows[0].n);
  };
  const avant = await compter();
  await lire(ctx.players[0].token).expect(200);
  await lire(ctx.adminToken, `?gameId=${ctx.game.id}`).expect(200);
  assert.strictEqual(await compter(), avant);
  const partie = await queryAll('SELECT tenir_overrides_json FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  assert.strictEqual(partie[0].tenir_overrides_json, null);
});

// ---------------------------------------------------------------------
// POST /api/gl/copiste/ouvrir — l'enveloppe du monde, le double fond
// ---------------------------------------------------------------------

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const ouvrir = (token, corps) =>
  request(app).post('/api/gl/copiste/ouvrir').set(auth(token)).send(corps);

async function surcharges(gameId) {
  const rows = await queryAll('SELECT tenir_overrides_json FROM gl_games WHERE id = ?', [gameId]);
  const brut = rows[0].tenir_overrides_json;
  return brut == null ? null : JSON.parse(brut);
}

async function evenements(gameId, type) {
  return queryAll('SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = ?', [
    gameId,
    type,
  ]);
}

test('ouvrir : réservé au staff ; partie non terminée : le camp n’est pas atteint', async () => {
  const corps = { gameId: ctx.game.id, quoi: 'enveloppe' };
  await ouvrir(ctx.players[0].token, corps).expect(403);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: ctx.teams[0].id });
  await ouvrir(tablette.token, corps).expect(403);
  await request(app).post('/api/gl/copiste/ouvrir').send(corps).expect(401);

  await ouvrir(ctx.adminToken, { quoi: 'enveloppe' }).expect(400);
  await ouvrir(ctx.adminToken, { gameId: ctx.game.id, quoi: 'lettre' }).expect(400);
  await ouvrir(ctx.adminToken, { gameId: 999999999, quoi: 'enveloppe' }).expect(404);

  const tropTot = await ouvrir(ctx.adminToken, corps).expect(409);
  assert.strictEqual(tropTot.body.code, 'COPISTE_CAMP');
  assert.strictEqual(tropTot.body.error, "Le camp n'est pas encore atteint.");
  assert.strictEqual(await surcharges(ctx.game.id), null, 'un refus n’écrit rien');
  assert.strictEqual((await evenements(ctx.game.id, 'copiste_enveloppe')).length, 0);
});

test('ouvrir : une partie classique n’a pas d’enveloppe', async () => {
  await execute('UPDATE gl_games SET tenir_profil = NULL, status = ? WHERE id = ?', [
    'ended',
    voisine.game.id,
  ]);
  const res = await ouvrir(voisine.adminToken, {
    gameId: voisine.game.id,
    quoi: 'enveloppe',
  }).expect(409);
  assert.strictEqual(res.body.code, 'TENIR_DISABLED');
});

test('ouvrir l’enveloppe au camp : tout le monde reparaît, les autres surcharges restent', async () => {
  const avant = { surface: 'tablette', sablier_secondes: 120, escalier: true, escalier_pas: 3 };
  await execute('UPDATE gl_games SET status = ?, tenir_overrides_json = ? WHERE id = ?', [
    'ended',
    JSON.stringify(avant),
    ctx.game.id,
  ]);

  const res = await ouvrir(ctx.adminToken, { gameId: ctx.game.id, quoi: 'enveloppe' }).expect(200);
  assert.strictEqual(res.body.ok, true);
  assert.strictEqual(res.body.deja, false);
  assert.strictEqual(res.body.partie.enveloppeOuverte, true);
  assert.strictEqual(res.body.partie.doubleFondOuvert, false);
  assert.ok(!('liasse' in res.body), 'l’enveloppe ne remet aucune liasse');

  const apres = await surcharges(ctx.game.id);
  const { copiste, ...reste } = apres;
  assert.deepStrictEqual(reste, avant, 'surface, sablier et escalier sont intacts');
  assert.deepStrictEqual(Object.keys(copiste), ['enveloppe_ouverte_at']);
  assert.ok(Number.isFinite(Date.parse(copiste.enveloppe_ouverte_at)));
  assert.strictEqual((await evenements(ctx.game.id, 'copiste_enveloppe')).length, 1);

  // Second appel : rien ne change, aucun évènement de plus.
  const encore = await ouvrir(ctx.adminToken, {
    gameId: ctx.game.id,
    quoi: 'enveloppe',
  }).expect(200);
  assert.strictEqual(encore.body.deja, true);
  assert.deepStrictEqual(await surcharges(ctx.game.id), apres);
  assert.strictEqual((await evenements(ctx.game.id, 'copiste_enveloppe')).length, 1);

  // L'élève le voit aussi sur son compte : les sept notes et l'enveloppe.
  const eleve = await lire(ctx.players[0].token).expect(200);
  assert.strictEqual(eleve.body.compteurs.notesAllumees, 7);
  assert.strictEqual(eleve.body.enveloppes[0].ouverte, true);
  assert.strictEqual(eleve.body.enveloppes[0].titre, 'Enveloppe « baobab »');
  assert.strictEqual(eleve.body.enveloppes[0].dessin, 'baobab');
  assert.ok(eleve.body.enveloppes[0].legende && eleve.body.enveloppes[0].texte);
  assert.strictEqual(eleve.body.enveloppes[1].ouverte, false);

  // Le double fond ne s'ouvre pas depuis le premier monde.
  const ailleurs = await ouvrir(ctx.adminToken, {
    gameId: ctx.game.id,
    quoi: 'double_fond',
  }).expect(409);
  assert.strictEqual(ailleurs.body.code, 'COPISTE_DOUBLE_FOND');
});

test('la clé copiste survit à l’escalier, à la surface, au sablier et aux surcharges du prof', async () => {
  const jeu = await createTenirGame({
    plateau: 1,
    playerCount: 2,
    stamp: stamp + 2,
    overrides: { escalier: true, escalier_pas: 1 },
  });
  const pose = { enveloppe_ouverte_at: '2026-11-24T10:00:00.000Z' };
  const api = (suffixe) => `/api/gl/games/${jeu.game.id}/tenir${suffixe}`;
  const prof = auth(jeu.adminToken);
  try {
    await execute('UPDATE gl_games SET tenir_overrides_json = ? WHERE id = ?', [
      JSON.stringify({ escalier: true, escalier_pas: 1, copiste: pose }),
      jeu.game.id,
    ]);

    const marche = await request(app).post(api('/escalier/suite')).set(prof);
    assert.strictEqual(marche.status, 200, JSON.stringify(marche.body));
    assert.deepStrictEqual((await surcharges(jeu.game.id)).copiste, pose, 'après une marche');
    assert.strictEqual((await surcharges(jeu.game.id)).escalier_pas, 2);

    const surface = await request(app).post(api('/surface')).set(prof).send({ tableau: true });
    assert.strictEqual(surface.status, 200, JSON.stringify(surface.body));
    assert.deepStrictEqual((await surcharges(jeu.game.id)).copiste, pose, 'après la surface');
    assert.strictEqual((await surcharges(jeu.game.id)).surface, 'tableau');

    const sablier = await request(app).put(api('/sablier')).set(prof).send({ secondes: 120 });
    assert.strictEqual(sablier.status, 200, JSON.stringify(sablier.body));
    assert.deepStrictEqual((await surcharges(jeu.game.id)).copiste, pose, 'après le sablier');

    const profil = await request(app)
      .put(api('/profil'))
      .set(prof)
      .send({ overrides: { escalier: true, vent: false } });
    assert.strictEqual(profil.status, 200, JSON.stringify(profil.body));
    const finales = await surcharges(jeu.game.id);
    assert.deepStrictEqual(finales.copiste, pose, 'après les surcharges du prof');
    assert.strictEqual(finales.vent, false);
    // Les gestes du copiste ne sont pas des réglages : l'écran du prof ne les reçoit pas, et
    // ne peut donc pas les renvoyer.
    assert.ok(!('copiste' in profil.body.settings), 'pas parmi les réglages résolus');
    assert.ok(!('copiste' in profil.body.settings.overrides), 'pas parmi les surcharges servies');

    // Seule la route du copiste l'écrit : le corps de PUT /tenir/profil ne la choisit pas.
    const force = await request(app)
      .put(api('/profil'))
      .set(prof)
      .send({ overrides: { copiste: { double_fond_ouvert_at: '2026-11-24T10:00:00.000Z' } } });
    assert.strictEqual(force.status, 400);
    assert.match(force.body.error, /Surcharge inconnue : copiste/);
    assert.deepStrictEqual((await surcharges(jeu.game.id)).copiste, pose);
  } finally {
    await execute('DELETE FROM gl_games WHERE id = ?', [jeu.game.id]);
  }
});

test('le double fond : après l’enveloppe du quatrième monde ; juin et la liasse de fin', async () => {
  const codes = [1, 2, 3].map((n) => `cop-fin-${n}-${stamp}`.slice(0, 64));
  const codeCopiste = `cop-fin-note-${stamp}`.slice(0, 64);
  const jeu = await createTenirGame({ plateau: 4, playerCount: 2, stamp: stamp + 3 });
  const corps = (quoi) => ({ gameId: jeu.game.id, quoi });
  const pagesRemises = () =>
    queryAll(
      `SELECT feuillet_code, team_id, unlocked_via FROM gl_game_feuillet_states
        WHERE game_id = ? AND feuillet_code IN (?, ?, ?, ?)`,
      [jeu.game.id, ...codes, codeCopiste],
    );
  try {
    for (const code of codes) {
      await execute(
        `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, statut, offert_cloture)
         VALUES (?, 'scene', 'Une page de fin', 'actif', 1)`,
        [code],
      );
    }
    await execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, statut, offert_cloture)
       VALUES (?, 'copiste', 'Une note marquée par mégarde', 'actif', 1)`,
      [codeCopiste],
    );
    assert.strictEqual(jeu.game.tenir_overrides_json, null, 'colonne NULL au départ');

    // Terminer la partie du plateau 4 ne remet plus rien, et n'ouvre rien.
    await request(app)
      .post(`/api/gl/games/${jeu.game.id}/end`)
      .set(auth(jeu.adminToken))
      .expect(200);
    assert.deepStrictEqual(await pagesRemises(), [], 'aucune page de la liasse à la clôture');
    const avantToutGeste = await lire(jeu.players[0].token).expect(200);
    assert.strictEqual(avantToutGeste.body.compteurs.notesAllumees, 0);

    // Le double fond attend l'enveloppe.
    const tropTot = await ouvrir(jeu.adminToken, corps('double_fond')).expect(409);
    assert.strictEqual(tropTot.body.code, 'COPISTE_DOUBLE_FOND');
    assert.deepStrictEqual(await pagesRemises(), []);

    await ouvrir(jeu.adminToken, corps('enveloppe')).expect(200);
    assert.deepStrictEqual(Object.keys(await surcharges(jeu.game.id)), ['copiste']);
    assert.deepStrictEqual(await pagesRemises(), [], 'l’enveloppe ne remet pas la liasse');
    const auCamp = await lire(jeu.players[0].token).expect(200);
    assert.strictEqual(auCamp.body.compteurs.notesAllumees, 10);
    assert.strictEqual(liasse(auCamp.body, 'copiste-juin').titre, null);

    const res = await ouvrir(jeu.adminToken, corps('double_fond')).expect(200);
    assert.strictEqual(res.body.partie.doubleFondOuvert, true);
    assert.strictEqual(res.body.liasse.teams, jeu.teams.length);
    assert.ok(res.body.liasse.granted >= codes.length * jeu.teams.length);
    const remises = await pagesRemises();
    assert.strictEqual(remises.length, codes.length * jeu.teams.length, 'trois pages par équipe');
    assert.ok(remises.every((r) => r.unlocked_via === 'cloture'));
    assert.ok(!remises.some((r) => r.feuillet_code === codeCopiste), 'jamais une note du copiste');
    assert.strictEqual((await evenements(jeu.game.id, 'copiste_double_fond')).length, 1);

    // Une seule fois.
    const encore = await ouvrir(jeu.adminToken, corps('double_fond')).expect(200);
    assert.strictEqual(encore.body.deja, true);
    assert.strictEqual(encore.body.liasse.granted, 0);
    assert.strictEqual((await pagesRemises()).length, remises.length);
    assert.strictEqual((await evenements(jeu.game.id, 'copiste_double_fond')).length, 1);

    // Juin reparaît pour la caravane.
    const juin = await lire(jeu.players[0].token).expect(200);
    assert.strictEqual(juin.body.compteurs.notesAllumees, 18);
    assert.strictEqual(liasse(juin.body, 'copiste-juin').titre, 'Sous le double fond');
    assert.ok(liasse(juin.body, 'copiste-juin').notes.every((n) => n.allumee && n.texte));
  } finally {
    await execute('DELETE FROM gl_games WHERE id = ?', [jeu.game.id]);
    await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?, ?, ?, ?)', [
      ...codes,
      codeCopiste,
    ]);
  }
});
