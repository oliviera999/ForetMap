'use strict';

/**
 * « Tenir à deux » — un seul ordre de verrous pendant le tour.
 *
 * Quand plusieurs appareils jouent au même instant, deux transactions qui prennent les mêmes
 * lignes dans un ordre différent s'interbloquent. Le rejeu de `withTransaction` en absorbait
 * l'essentiel ; de temps en temps, une équipe recevait « Erreur serveur » sur son dé ou sa
 * fouille. Relevé InnoDB du banc `multi-appareils` (32 interblocages sur les 5 passes du diagnostic) :
 * - un sort verrouille la partie, puis les effets du tour ; un geste d'équipe verrouillait les
 *   effets, puis la partie (clé étrangère de son premier INSERT) ;
 * - deux gestes se croisaient entre les effets et la ligne du tour.
 *
 * Règle (`lib/glVerrouTour.js`) : la partie, la ligne du tour, puis le reste.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, execute, queryOne, withTransaction } = db;
const tour = require('../lib/glTour');
const chasse = require('../lib/glChasse');
const { confirmerArriveesTx } = require('../lib/glArriveeSuspendue');
const { getGameplaySettings } = require('../lib/glSettings');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');

let ctx;
let settings;
let roundNumber;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp: `${Date.now()}` });
  await importExempleChasse(db, { game: ctx.game });
  await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir`)
    .set({ Authorization: `Bearer ${ctx.adminToken}` })
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
  await execute("UPDATE gl_games SET tenir_surface = 'tablette' WHERE id = ?", [ctx.game.id]);
  settings = await getGameplaySettings({ forceRefresh: true });
  const game = await queryOne('SELECT current_round_number AS r FROM gl_games WHERE id = ?', [
    ctx.game.id,
  ]);
  roundNumber = Number(game.r);
});

const SANS_RELANCE = { deadlockRetries: 0 };
const issue = (p) =>
  p.then(
    (value) => ({ ok: true, value }),
    (error) => ({ ok: false, error }),
  );

test('une fouille et un sort au même instant : aucun interblocage, même sans relance', async () => {
  // Un effet du tour suffit : le geste le verrouille, le sort l'attend.
  await execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, created_at)
     VALUES (?, ?, 'sentier', ?, NOW())`,
    [ctx.game.id, roundNumber, ctx.teams[0].id],
  );
  const team = ctx.teams[2];
  let pret;
  const gesteCommence = new Promise((resolve) => {
    pret = resolve;
  });
  const commun = { gameId: ctx.game.id, teamId: team.id, roundNumber, settings };
  const fouille = issue(
    withTransaction(async (tx) => {
      await tour.gesteDEquipeTx(tx, commun);
      pret();
      // Le temps que l'autre transaction prenne ses verrous, ou attende les nôtres.
      await new Promise((resolve) => setTimeout(resolve, 300));
      return chasse.fouillerTx(tx, { ...commun, x: 0.9, y: 0.9, actorType: 'team', actorId: '1' });
    }, SANS_RELANCE),
  );
  await gesteCommence;
  const sort = issue(
    withTransaction(async (tx) => {
      // L'ordre d'un sort limité et de l'ouverture d'un tour.
      await tx.queryOne('SELECT id FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE', [ctx.game.id]);
      return confirmerArriveesTx(tx, { gameId: ctx.game.id, settings });
    }, SANS_RELANCE),
  );
  const [f, s] = await Promise.all([fouille, sort]);
  assert.equal(f.ok, true, `fouille : ${f.error?.message}`);
  assert.equal(s.ok, true, `sort : ${s.error?.message}`);
});

/** Enregistre les verrous et les écritures d'une transaction, dans l'ordre. */
async function premiersVerrous(geste) {
  const vus = [];
  const noter = (sql) => {
    const s = String(sql).replace(/\s+/g, ' ').trim();
    if (/FOR UPDATE|LOCK IN SHARE MODE|^(INSERT|UPDATE|DELETE)/i.test(s)) {
      vus.push(s.match(/(?:FROM|INTO|UPDATE)\s+(gl_\w+)/i)?.[1] || s);
    }
  };
  const annule = new Error('fin du relevé');
  await assert.rejects(
    withTransaction(async (tx) => {
      const suivi = Object.create(tx);
      for (const m of ['queryAll', 'queryOne', 'execute']) {
        suivi[m] = (sql, params) => {
          noter(sql);
          return tx[m](sql, params);
        };
      }
      await geste(suivi).catch((err) => {
        if (err?.errno) throw err;
      });
      throw annule;
    }, SANS_RELANCE),
    annule,
  );
  return vus.slice(0, 2);
}

test('tous les gestes du tour verrouillent la partie, puis la ligne du tour, avant le reste', async () => {
  const base = { gameId: ctx.game.id, teamId: ctx.teams[0].id, roundNumber, settings };
  const gestes = {
    geste: (tx) => tour.gesteDEquipeTx(tx, base),
    jet: (tx) =>
      tour.appliquerJetTx(tx, {
        ...base,
        mode: 'libre',
        faces: [],
        total: 1,
        motif: 'essai',
        actorType: 'mj',
        actorId: '1',
      }),
    phase: (tx) =>
      tour.changerPhaseTx(tx, { gameId: ctx.game.id, phase: 'souffle', actorId: '1', settings }),
    suivante: (tx) => tour.equipeSuivanteTx(tx, { gameId: ctx.game.id, actorId: '1', settings }),
  };
  for (const [nom, geste] of Object.entries(gestes)) {
    assert.deepEqual(await premiersVerrous(geste), ['gl_games', 'gl_game_rounds'], nom);
  }
});
