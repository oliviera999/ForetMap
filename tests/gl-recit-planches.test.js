'use strict';

/**
 * Le récit en planches côté partie (chantier « pages », lot recit-1, DEC-167, DEC-170, DEC-108) :
 * trois moments ouverts une fois, à leur heure ; une partie entamée avant le lot ; la page lue à la
 * classe ; « Montrer » ; ce que lit chacun. Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { importRecitPlanches } = require('../lib/glTenirImport');
const { cloreTenirPartieTx } = require('../lib/glSeuil');
const { getGameplaySettings } = require('../lib/glSettings');
const { routeDue, lignePagesOffertes, planchePorteUneChose } = require('../lib/shared/glRecitCore');
const { createTenirGame, ensureFeuillet, ouvrirTourEnJeu } = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const stamp = Date.now();
let n = 0;

async function partie(options = {}) {
  n += 1;
  return createTenirGame({ stamp: stamp + n, playerCount: 4, ...options });
}

const api = (ctx, path) => `/api/gl/games/${ctx.game.id}/tenir${path}`;
const ligne = async (ctx) =>
  (
    await db.queryAll(
      'SELECT moment, montre_at FROM gl_game_recit_moments WHERE game_id = ? ORDER BY moment + 0',
      [ctx.game.id],
    )
  ).map((r) => `${r.moment}${r.montre_at ? ' montré' : ''}`);

async function lire(ctx, token) {
  const res = await request(app).get(api(ctx, '/recit')).set(auth(token)).expect(200);
  return res.body;
}
async function resume(ctx, token = ctx.adminToken) {
  const res = await request(app).get(api(ctx, '/tour')).set(auth(token)).expect(200);
  return res.body.recit;
}
async function phase(ctx, valeur, corps = {}) {
  await request(app)
    .post(api(ctx, '/tour/phase'))
    .set(auth(ctx.adminToken))
    .send({ phase: valeur, ...corps })
    .expect(200);
}
async function finirLeTour(ctx) {
  await phase(ctx, 'souffle', { dort: true });
  await phase(ctx, 'clos');
}
async function unTour(ctx) {
  await ouvrirTourEnJeu(request, app, ctx);
  await finirLeTour(ctx);
}
async function toutesAuCamp(ctx) {
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
    ctx.markers.at(-1).id,
    ctx.game.id,
  ]);
}
async function clore(ctx) {
  const settings = await getGameplaySettings();
  await db.withTransaction((tx) =>
    cloreTenirPartieTx(tx, { gameId: ctx.game.id, actorId: ctx.admin.id, settings }),
  );
}

before(async () => {
  await db.initSchema();
  for (const code of ['ep-IV-01', 'ep-IV-08']) await ensureFeuillet(code, 1, 'savane');
  const rapport = await importRecitPlanches(db, require('../data/gl/tenir/recit-planches.json'));
  assert.deepEqual(rapport.errors, []);
});

test('noyau : le tour de « En route », une chose par planche, la ligne des pages offertes', () => {
  assert.equal(routeDue({ plateau: 2, tour: 2 }), false);
  assert.equal(routeDue({ plateau: 2, tour: 3 }), true);
  assert.equal(routeDue({ plateau: 1, tour: 3, modules: ['avancer', 'tenir'] }), false);
  assert.equal(routeDue({ plateau: 1, tour: 2, modules: ['avancer', 'voile'] }), true);
  assert.equal(routeDue({ plateau: 1, tour: 3, modules: null }), true, 'sans escalier : le tour 3');
  assert.equal(planchePorteUneChose({ scene: 'a' }), true);
  assert.equal(planchePorteUneChose({ scene: 'a', feuillet_code: 'b' }), false);
  assert.equal(planchePorteUneChose({}), false);
  assert.equal(lignePagesOffertes([]), '');
  assert.equal(lignePagesOffertes([{ titre: null, equipe: 'Les Racines' }]), '');
  assert.equal(
    lignePagesOffertes([
      { titre: 'L’arrivée', equipe: 'Les Racines' },
      { titre: 'Allez', equipe: 'Les Lucioles' },
    ]),
    'Pages offertes à la caravane : « L’arrivée », par Les Racines · « Allez », par Les Lucioles.',
  );
});

test('trois moments, chacun une fois : premier tour, tour 3, toutes les équipes au camp', async () => {
  const ctx = await partie({ plateau: 2 });
  assert.deepEqual(await ligne(ctx), []);
  assert.deepEqual((await lire(ctx, ctx.adminToken)).moments, [], 'avant le premier tour, rien');

  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture' });
  assert.deepEqual(await ligne(ctx), ['ouverture']);
  assert.deepEqual(await resume(ctx), [{ moment: 'ouverture', montre: false, demandes: 0 }]);
  await phase(ctx, 'jeu');
  await finirLeTour(ctx);
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture'], 'rien de neuf au tour 2');
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture', 'route']);
  await toutesAuCamp(ctx);
  await ouvrirTourEnJeu(request, app, ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture', 'route'], 'le camp attend la fin du tour');
  await finirLeTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture', 'route', 'camp']);
  await clore(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture', 'route', 'camp'], 'rejoué : rien ne change');
});

test('premier monde : « En route » s’ouvre avec le voile, pas au tour 3', async () => {
  const ctx = await partie({ overrides: { escalier: true, escalier_pas: 1 } });
  await unTour(ctx);
  await unTour(ctx);
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture'], 'trois tours le même jour : aucune marche');
  for (const pas of [1, 2]) {
    await request(app)
      .post(api(ctx, '/escalier/suite'))
      .set(auth(ctx.adminToken))
      .send({ pas })
      .expect(200);
  }
  assert.deepEqual(await ligne(ctx), ['ouverture'], 'la suite ouverte entre deux tours');
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture', 'route']);
});

test('partie entamée avant le lot : ce qu’elle a dépassé est ouvert, tenu pour montré', async () => {
  const ctx = await partie({ plateau: 2 });
  for (let i = 0; i < 4; i += 1) await unTour(ctx);
  await db.execute('DELETE FROM gl_game_recit_moments WHERE game_id = ?', [ctx.game.id]);
  assert.deepEqual(await resume(ctx), [
    { moment: 'ouverture', montre: true, demandes: 0 },
    { moment: 'route', montre: true, demandes: 0 },
  ]);
  assert.deepEqual(await ligne(ctx), [], 'lire n’écrit rien');
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture montré', 'route montré']);
  await toutesAuCamp(ctx);
  await unTour(ctx);
  assert.deepEqual(await ligne(ctx), ['ouverture montré', 'route montré', 'camp']);

  // Entamée d'un ou deux tours : « En route » est encore devant elle, il se joue.
  const jeune = await partie({ plateau: 3 });
  await unTour(jeune);
  await unTour(jeune);
  await db.execute('DELETE FROM gl_game_recit_moments WHERE game_id = ?', [jeune.game.id]);
  await unTour(jeune);
  assert.deepEqual(await ligne(jeune), ['ouverture montré', 'route']);

  // Premier monde, la marche du voile montée depuis le dernier tour : à venir, elle aussi.
  const voile = await partie({ overrides: { escalier: true, escalier_pas: 2 } });
  await unTour(voile);
  await db.execute('DELETE FROM gl_game_recit_moments WHERE game_id = ?', [voile.game.id]);
  await db.execute(
    'UPDATE gl_game_rounds SET started_at = started_at - INTERVAL 1 HOUR WHERE game_id = ?',
    [voile.game.id],
  );
  await request(app)
    .post(api(voile, '/escalier/suite'))
    .set(auth(voile.adminToken))
    .send({ pas: 2 })
    .expect(200);
  await unTour(voile);
  assert.deepEqual(await ligne(voile), ['ouverture montré', 'route']);
});

test('partie finie : le camp s’ouvre ; jamais jouée, rien ; finie avant le lot, les trois', async () => {
  const courte = await partie({ plateau: 2 });
  await unTour(courte);
  await clore(courte);
  assert.deepEqual(
    await ligne(courte),
    ['ouverture', 'route montré', 'camp'],
    'la route, derrière la classe, se lit sans se jouer',
  );
  const vierge = await partie({ plateau: 2 });
  await clore(vierge);
  assert.deepEqual(await ligne(vierge), []);
  const ancienne = await partie({ plateau: 2 });
  await unTour(ancienne);
  await db.execute('DELETE FROM gl_game_recit_moments WHERE game_id = ?', [ancienne.game.id]);
  await db.execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [ancienne.game.id]);
  const vue = await lire(ancienne, ancienne.players[0].token);
  assert.deepEqual(
    vue.moments.map((m) => m.nom),
    ['Ouverture', 'En route', 'Au camp'],
  );
});

test('ce que lit un élève : les moments ouverts, jamais le nom d’un moment fermé', async () => {
  const ctx = await partie();
  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture' });
  const eleve = await lire(ctx, ctx.players[0].token);
  assert.equal(eleve.enPlanches, true);
  assert.equal(eleve.moments.length, 1);
  const [ouverture] = eleve.moments;
  assert.equal(ouverture.nom, 'Ouverture');
  assert.deepEqual(
    ouverture.planches.map((p) => p.code),
    ['rp-p1-ouverture-1', 'rp-p1-ouverture-2', 'rp-p1-ouverture-3', 'rp-p1-ouverture-4'],
  );
  assert.deepEqual(Object.keys(ouverture.planches[0]), ['code', 'scene', 'texte']);
  assert.equal(ouverture.planches[3].page.feuilletCode, 'ep-IV-01');
  assert.ok(ouverture.planches[3].page.texte);
  const brut = JSON.stringify(eleve);
  assert.ok(!/camp|route/.test(brut), 'rien de ce qui est fermé');
  // Le tour d'un élève ne dit rien des moments : c'est l'affaire de la projection et du prof.
  assert.equal(await resume(ctx, ctx.players[0].token), undefined);
  // Un élève d'une autre partie n'y entre pas.
  const autre = await partie();
  await request(app).get(api(ctx, '/recit')).set(auth(autre.players[0].token)).expect(403);
});

test('montré : écrit une fois ; la page lue jusqu’au bout devient « Lue par le Passeur »', async () => {
  const ctx = await partie();
  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture' });
  const etats = () =>
    db.queryAll(
      `SELECT p.player_id, p.status, p.acquired_via FROM gl_player_feuillet_states p
         JOIN gl_team_members tm ON tm.player_id = p.player_id AND tm.game_id = ?
        WHERE p.feuillet_code = 'ep-IV-01' ORDER BY p.player_id`,
      [ctx.game.id],
    );
  const [premier, deuxieme] = ctx.players;
  // Le premier l'a déjà lue seul ; le deuxième n'a pas la page.
  await db.execute(
    "UPDATE gl_player_feuillet_states SET status = 'held' WHERE player_id = ? AND feuillet_code = 'ep-IV-01'",
    [premier.id],
  );
  const montrer = (corps) =>
    request(app).post(api(ctx, '/recit/ouverture/montre')).set(auth(ctx.adminToken)).send(corps);

  // Passé : montré, mais personne n'a lu la page.
  const passe = await montrer({}).expect(200);
  assert.deepEqual(passe.body.pagesLues, []);
  assert.deepEqual(await ligne(ctx), ['ouverture montré']);
  assert.equal((await etats()).filter((e) => e.status === 'discovered').length, 3);
  const [{ montre_at: date }] = await db.queryAll(
    'SELECT montre_at FROM gl_game_recit_moments WHERE game_id = ?',
    [ctx.game.id],
  );

  // Jusqu'au bout (rejoué par le prof) ; une page étrangère au moment est ignorée.
  const lu = await montrer({ pages: ['ep-IV-01', 'ep-IV-08'] }).expect(200);
  assert.deepEqual(lu.body.pagesLues, ['ep-IV-01']);
  for (const e of await etats()) {
    if (Number(e.player_id) === premier.id) {
      assert.deepEqual(
        [e.status, e.acquired_via],
        ['held', 'prologue'],
        'une page lue ne recule pas',
      );
    } else {
      assert.deepEqual([e.status, e.acquired_via], ['read', 'passeur']);
    }
  }
  assert.ok((await etats()).some((e) => Number(e.player_id) === deuxieme.id));
  const equipes = await db.queryAll(
    "SELECT status, discovered_source FROM gl_game_feuillet_states WHERE game_id = ? AND feuillet_code = 'ep-IV-01'",
    [ctx.game.id],
  );
  assert.equal(equipes.length, 4);
  assert.ok(equipes.every((e) => e.status === 'read' && e.discovered_source === 'passeur'));
  const [apres] = await db.queryAll(
    'SELECT montre_at FROM gl_game_recit_moments WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.deepEqual(apres.montre_at, date, 'la première date reste');
  const gemmes = await db.queryOne(
    'SELECT COUNT(*) AS c FROM gl_resource_ledger WHERE game_id = ?',
    [ctx.game.id],
  );
  assert.equal(Number(gemmes.c), 0, 'aucune ressource');
});

test('une page du récit est servie avec sa signature, ou sans', async () => {
  const avant = await db.queryOne(
    "SELECT signature FROM gl_lore_feuillets WHERE feuillet_code = 'ep-IV-01'",
  );
  const signer = (valeur) =>
    db.execute("UPDATE gl_lore_feuillets SET signature = ? WHERE feuillet_code = 'ep-IV-01'", [
      valeur,
    ]);
  const ctx = await partie();
  await ouvrirTourEnJeu(request, app, ctx, { phase: 'ouverture' });
  const servie = async () =>
    (await lire(ctx, ctx.players[0].token)).moments[0].planches.find((p) => p.page).page;
  try {
    await signer('— S.');
    assert.equal((await servie()).signature, '— S.');
    await signer(null);
    const page = await servie();
    assert.equal(page.signature, null);
    assert.deepEqual(Object.keys(page), ['feuilletCode', 'titre', 'texte', 'signature']);
  } finally {
    await signer(avant.signature);
  }
});

test('« Montrer » : le prof seul, un moment ouvert seulement ; la projection lit et n’écrit pas', async () => {
  const ctx = await partie({ plateau: 2 });
  await ouvrirTourEnJeu(request, app, ctx);
  const post = (chemin, token) => request(app).post(api(ctx, chemin)).set(auth(token));
  await post('/recit/ouverture/montrer', ctx.players[0].token).expect(403);
  await post('/recit/ouverture/montre', ctx.players[0].token).expect(403);
  const ferme = await post('/recit/camp/montrer', ctx.adminToken).expect(409);
  assert.equal(ferme.body.code, 'RECIT_MOMENT_FERME');
  await post('/recit/entracte/montrer', ctx.adminToken).expect(400);
  await post('/recit/ouverture/montrer', ctx.adminToken).expect(200);
  await post('/recit/ouverture/montrer', ctx.adminToken).expect(200);

  const lien = await request(app)
    .post(`/api/gl/games/${ctx.game.id}/projection-token`)
    .set(auth(ctx.adminToken))
    .expect(201);
  assert.deepEqual(await resume(ctx, lien.body.token), [
    { moment: 'ouverture', montre: false, demandes: 2 },
  ]);
  assert.equal((await lire(ctx, lien.body.token)).moments.length, 1);
  await post('/recit/ouverture/montre', lien.body.token).expect((r) =>
    assert.ok([401, 403].includes(r.status), `projection en lecture seule (${r.status})`),
  );
  // Rien au journal : ce n'est pas un fait de la partie.
  const evts = await db.queryOne(
    "SELECT COUNT(*) AS c FROM gl_game_events WHERE game_id = ? AND event_type LIKE '%recit%'",
    [ctx.game.id],
  );
  assert.equal(Number(evts.c), 0);
});

test('sans planche pour ce monde : l’écran le sait, la projection n’a rien à jouer', async () => {
  const ctx = await partie({ plateau: 3 });
  await ouvrirTourEnJeu(request, app, ctx);
  await db.execute('UPDATE gl_tenir_recit_planches SET actif = 0 WHERE plateau = 3');
  try {
    assert.deepEqual(await lire(ctx, ctx.adminToken), { enPlanches: false, moments: [] });
    assert.deepEqual(await resume(ctx), []);
  } finally {
    await db.execute('UPDATE gl_tenir_recit_planches SET actif = 1 WHERE plateau = 3');
  }
});
