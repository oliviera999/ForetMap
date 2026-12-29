'use strict';

/**
 * La signature de Sélène côté serveur (`DEC-202`) : la tablette d'équipe la reçoit avec la page
 * qu'elle ouvre, et la projection avec la planche du récit. Une page que l'élève n'a pas n'en dit
 * rien (`tests/gl-contenu-servi-avant-acquis.test.js`). Fixtures anonymes.
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTablette,
  ouvrirTourEnJeu,
} = require('./helpers/glTenirFixtures');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const ZONE = 'cz-p1-01';
let ctx;

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  await request(app)
    .get(`/api/gl/games/${ctx.game.id}/tenir`)
    .set(auth(ctx.adminToken))
    .expect(200);
  await ouvrirTourEnJeu(request, app, ctx);
});

test('la page ouverte sur la tablette d’équipe porte sa signature, telle quelle', async () => {
  const zone = await db.queryOne(
    `SELECT z.id, z.feuillet_code, f.signature FROM gl_chasse_zones z
       JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code WHERE z.zone_key = ?`,
    [ZONE],
  );
  const signer = (valeur) =>
    db.execute('UPDATE gl_lore_feuillets SET signature = ? WHERE feuillet_code = ?', [
      valeur,
      zone.feuillet_code,
    ]);
  await db.execute(
    `UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ?, trouvee_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [ctx.teams.find((t) => t.type === 'gnome').id, ctx.game.id, Number(zone.id)],
  );
  const licornes = ctx.teams.find((t) => t.type === 'unicorn');
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: licornes.id });
  const ouvrir = async () => {
    const res = await request(app)
      .post(`/api/gl/games/${ctx.game.id}/chasse/pages/${ZONE}/ouvrir`)
      .set(auth(tablette.token));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.feuillet;
  };
  try {
    await signer('— S.');
    assert.equal((await ouvrir()).signature, '— S.');
    await signer(null);
    assert.equal((await ouvrir()).signature, null);
  } finally {
    await signer(zone.signature);
  }
});
