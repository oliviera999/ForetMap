'use strict';

/**
 * Chantier G&L « pages », lot donnees-1 (mig-pages-selene) : rejouée sur l'état d'avant, la
 * migration pose les pages, puis un second passage ne change rien ; une page retouchée depuis
 * n'est pas écrasée. Tout se passe dans une transaction annulée. Le fichier se cherche par son
 * suffixe : son numéro peut changer à la fusion.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, splitSqlStatements } = require('../database');

const DIR = path.join(__dirname, '..', 'migrations');
const FICHIER = fs
  .readdirSync(DIR)
  .filter((f) => /^\d+_gl_pages_selene_2026_12_22\.sql$/.test(f))[0];
const NEUVES = [12, 13, 14, 15, 16, 17, 18].map((n) => `ep-VI-${n}`);
const AVANT = "j'ai vu très loin derrière moi, au sud, une colline entière de la couleur";
const APRES = "j'ai vu très loin une colline entière de la couleur";

async function jouer(conn) {
  let changees = 0;
  for (const stmt of splitSqlStatements(fs.readFileSync(path.join(DIR, FICHIER), 'utf8'))) {
    const [res] = await conn.query(stmt);
    changees += /^INSERT/i.test(stmt)
      ? Number(res.affectedRows || 0)
      : Number(res.changedRows || 0);
  }
  return changees;
}

async function dansUneTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await fn(conn);
  } finally {
    await conn.rollback();
    conn.release();
  }
}

const poser = (conn, page) =>
  conn.query('REPLACE INTO gl_lore_feuillets SET ?', [{ type: 'scene', ...page }]);
const lire = async (conn, code) => {
  const [rows] = await conn.query('SELECT * FROM gl_lore_feuillets WHERE feuillet_code = ?', [
    code,
  ]);
  return rows[0];
};

before(async () => {
  await initSchema();
});

test('mig-pages-selene : l’état d’avant est corrigé, le second passage ne change rien', async () => {
  await dansUneTransaction(async (conn) => {
    await conn.query('DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (?)', [NEUVES]);
    await poser(conn, { feuillet_code: 'ep-VIII-01', lien_canal: 'espece_pays', lien_pays: 4 });
    await poser(conn, { feuillet_code: 'ep-I-02' });
    await poser(conn, {
      feuillet_code: 'ep-VI-10',
      titre: 'Un tout petit feuillet, trois lignes.',
      contexte: 'Un tout petit feuillet, trois lignes.',
    });
    await poser(conn, {
      feuillet_code: 'ep-VIII-03',
      texte: 'Le corbeau de route. *(Corvus insupportabilis, si je puis me permettre.)* Suite.',
      references_scientifiques: 'Ma référence',
    });
    await poser(conn, { feuillet_code: 'ep-IV-02', texte: `Avant, ${AVANT}. Après.` });

    assert.ok((await jouer(conn)) > 0);

    for (const code of NEUVES) {
      const p = await lire(conn, code);
      assert.equal(p?.lien_canal, 'espece_pays', code);
      assert.ok(p.biome_slug && p.texte.startsWith(p.incipit), code);
    }
    const boite = await lire(conn, 'ep-VIII-01');
    assert.equal(boite.lien_canal, null);
    assert.equal(boite.lien_pays, 4);
    const rencontre = await lire(conn, 'ep-I-02');
    assert.deepEqual(
      [rencontre.lien_canal, rencontre.lien_pays, rencontre.lien_ordre_recit],
      ['espece_pays', 1, 53],
    );
    assert.equal((await lire(conn, 'ep-VI-10')).titre, 'Une toute petite page, trois lignes.');
    const route = await lire(conn, 'ep-VIII-03');
    assert.match(route.texte, /si je puis me permettre\. Ce n'est pas son vrai nom\.\)\* Suite\.$/);
    assert.equal(route.references_scientifiques, 'Ma référence', 'une retouche reste');
    assert.equal((await lire(conn, 'ep-IV-02')).texte, `Avant, ${APRES}. Après.`);

    assert.equal(await jouer(conn), 0, 'second passage sans effet');
  });
});

test('mig-pages-selene : une page retouchée depuis n’est pas écrasée', async () => {
  await dansUneTransaction(async (conn) => {
    await poser(conn, { feuillet_code: 'ep-VI-12', texte: 'Retouche', statut: 'inactif' });
    await poser(conn, {
      feuillet_code: 'ep-I-02',
      lien_canal: 'autre',
      lien_pays: 1,
      lien_ordre_recit: 9,
    });
    await poser(conn, { feuillet_code: 'ep-IV-02', texte: 'Réécrite à la main.' });
    await jouer(conn);
    const p = await lire(conn, 'ep-VI-12');
    assert.deepEqual([p.texte, p.statut], ['Retouche', 'inactif']);
    assert.equal((await lire(conn, 'ep-I-02')).lien_ordre_recit, 9);
    assert.equal((await lire(conn, 'ep-IV-02')).texte, 'Réécrite à la main.');
  });
});
