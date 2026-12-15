'use strict';

/**
 * Défis de la Trame — deux réussites simultanées d'une même équipe (audit du 19/11/2026, P8 ;
 * lot 8 de l'audit du 30/11/2026).
 *
 * Deux élèves de la même équipe finissent chacun leur défi au même moment. Chaque réussite tire
 * la prochaine page de veillée de l'équipe (`prochainePage`) : une page pas encore au carnet et
 * pas encore promise par une autre réussite. Le verrou n'était pris que par joueur ; en
 * REPEATABLE READ, la seconde transaction lisait un instantané où la réussite de la première
 * n'existait pas encore, et recevait la même page — le second élève consommait son plafond
 * hebdomadaire pour une page déjà au carnet.
 *
 * Entrelacement forcé : une transaction témoin verrouille le journal de la partie
 * (`gl_game_events`) ; la première réussite décide sa page puis attend sur l'écriture de son
 * évènement ; la seconde part pendant cette attente. Le témoin relâché, les deux doivent avoir
 * reçu deux pages différentes, quel que soit l'ordre d'arrivée.
 */

require('./helpers/setup');
const path = require('node:path');
const fs = require('node:fs');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { createTenirGame } = require('./helpers/glTenirFixtures');
const { runImports } = require('../scripts/gl-import-tenir');
const core = require('../lib/shared/glTrameCore');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
const RESEAUX = JSON.parse(
  fs.readFileSync(path.join(EXEMPLE, 'trame-reseaux.json'), 'utf8'),
).reseaux;

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;

/** Une fin de niveau de Retisser (même construction que tests/gl-trame-defis.test.js). */
function solution(biome, niveau) {
  const m = core.buildReseau(
    RESEAUX.find((r) => r.biome === biome),
    niveau,
  );
  const dec = m.decomposeurs[0];
  return [
    ...m.liens.map((l) => ({ de: l.de, vers: l.vers })),
    { de: m.cartes[0].code, vers: dec },
    ...m.cartes
      .filter((c) => c.role === 'producteur' && !m.liens.some((l) => l.de === c.code))
      .map((c) => ({ de: c.code, vers: dec })),
  ];
}

/**
 * Attend que `n` requêtes soient arrêtées sur un verrou : l'écriture d'un évènement (journal
 * verrouillé par le témoin), l'inscription d'une réussite de la même équipe (avant correction :
 * la seconde y attend la première, son instantané déjà pris) ou la lecture verrouillante de
 * l'équipe (après correction : la seconde y attend, avant toute lecture). La condition doit tenir
 * sur plusieurs relevés de suite (une requête qui passe sans attendre ne compte pas).
 */
async function attendreAttentes(n, { delaiMs = 20000 } = {}) {
  const fin = Date.now() + delaiMs;
  let stable = 0;
  for (;;) {
    const rows = await db.queryAll(
      `SELECT INFO FROM information_schema.PROCESSLIST
        WHERE COMMAND <> 'Sleep' AND INFO IS NOT NULL AND ID <> CONNECTION_ID()`,
    );
    const attentes = rows.filter((r) =>
      /^\s*INSERT (?:IGNORE )?INTO (?:gl_game_events|gl_trame_reussites)\b|FROM gl_teams\b[\s\S]*FOR UPDATE/.test(
        String(r.INFO),
      ),
    ).length;
    stable = attentes >= n ? stable + 1 : 0;
    if (stable >= 4) return;
    if (Date.now() > fin) throw new Error(`moins de ${n} requête(s) en attente de verrou`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), plateau: 1 });
  const [rep] = await runImports(db, { fichier: 'trame-reseaux', dossier: EXEMPLE });
  assert.deepEqual(rep.errors, []);
  // Pages de veillée du plateau 1, hors de toute zone de chasse.
  for (const lettre of ['a', 'b', 'c']) {
    await db.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible, biome_slug,
          plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES (?, 'feuillet', ?, 'La forêt respire.', 'La forêt respire.', 'La forêt respire.', 'jungle_afc',
          1, 'boite', ?, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif'`,
      [`trame-conc-p1-${lettre}`, `Page de veillée ${lettre}`, -20 + lettre.charCodeAt(0) - 97],
    );
  }
});

test('deux réussites simultanées de la même équipe reçoivent deux pages différentes', async () => {
  const equipe = ctx.teams[0];
  const [eleveA, eleveB] = ctx.players.filter((p) => Number(p.teamId) === Number(equipe.id));
  const ouverts = [];
  for (const eleve of [eleveA, eleveB]) {
    const cree = await request(app)
      .post(api('/defis'))
      .set(auth(eleve.token))
      .send({ type: 'retisser', unite: 'jungle_afc:5' });
    assert.equal(cree.status, 201, JSON.stringify(cree.body));
    ouverts.push({ eleve, defi: cree.body.defi });
  }
  const etat = { fleches: solution('jungle_afc', 5), verifie: true };
  const sauver = ({ eleve, defi }) =>
    request(app)
      .put(api(`/defis/${defi.id}`))
      .set(auth(eleve.token))
      .send({ revision: defi.revision, etat })
      .then((res) => res);

  // Témoin : le journal de la partie est verrouillé ; toute écriture d'évènement y attend.
  const temoin = await db.pool.getConnection();
  let reponses;
  try {
    await temoin.beginTransaction();
    await temoin.query('SELECT id FROM gl_game_events WHERE game_id = ? FOR UPDATE', [ctx.game.id]);
    const premiere = sauver(ouverts[0]);
    await attendreAttentes(1);
    const seconde = sauver(ouverts[1]);
    await attendreAttentes(2);
    await temoin.commit();
    reponses = await Promise.all([premiere, seconde]);
  } finally {
    temoin.release();
  }
  for (const res of reponses) {
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 400));
    assert.equal(res.body.defi.statut, 'reussi');
    assert.equal(res.body.reussite?.premiere, true);
  }

  const lignes = await db.queryAll(
    `SELECT player_id, page_feuillet_code FROM gl_trame_reussites
      WHERE game_id = ? AND team_id = ? ORDER BY player_id`,
    [ctx.game.id, equipe.id],
  );
  assert.equal(lignes.length, 2);
  const pages = lignes.map((l) => l.page_feuillet_code);
  assert.ok(
    pages.every((p) => p != null),
    `chaque élève reçoit une page : ${JSON.stringify(pages)}`,
  );
  assert.notEqual(pages[0], pages[1], `deux pages différentes : ${JSON.stringify(pages)}`);
  const carnet = await db.queryAll(
    `SELECT feuillet_code FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ? AND (discovered_at IS NOT NULL OR status <> 'locked')`,
    [ctx.game.id, equipe.id],
  );
  const auCarnet = new Set(carnet.map((r) => String(r.feuillet_code)));
  for (const p of pages) assert.ok(auCarnet.has(String(p)), `${p} au carnet de l’équipe`);
});
