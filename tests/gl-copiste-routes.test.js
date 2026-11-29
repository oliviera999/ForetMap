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
