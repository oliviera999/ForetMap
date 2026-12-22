'use strict';

/**
 * Une page, une voie (chantier G&L « pages », DEC-175) : aucune page de Sélène n'est dans deux
 * des voies suivantes — zones de chasse, liste du Passeur, série des fiches, boîte, prologue.
 *
 * La base de test n'a pas le corpus : dans une transaction annulée à la fin, on pose les pages de
 * l'instantané de prod (`data/gl/sim/contenu-prod-*.json`), puis on rejoue sur elles les migrations
 * plus récentes (dont mig-pages-selene), comme le fait le banc. Zones et Passeur se lisent dans
 * leurs catalogues, qui sont maîtres. Rien n'est écrit pour de bon.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { initSchema, pool, splitSqlStatements } = require('../../database');

const ROOT = path.join(__dirname, '..', '..');
const TENIR = path.join(ROOT, 'data', 'gl', 'tenir');
const SIM = path.join(ROOT, 'data', 'gl', 'sim');
const MIGRATIONS = path.join(ROOT, 'migrations');
const lireJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

const NEUVES = [12, 13, 14, 15, 16, 17, 18].map((n) => `ep-VI-${n}`);

let pages = [];

/** Valeur JSON de l'instantané → valeur SQL (dates ISO). */
const valeur = (v) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 19).replace('T', ' ') : v;

before(async () => {
  await initSchema();
  const nom = fs
    .readdirSync(SIM)
    .filter((f) => /^contenu-prod-.*\.json$/.test(f))
    .sort()
    .pop();
  const instantane = lireJson(SIM, nom);
  const { columns, rows } = instantane.tables.gl_lore_feuillets;
  const zoneIdx = columns.indexOf('kingdom_zone_id');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Une base déjà jouée garde des pages d'autres tests : on part du seul corpus (annulé à la fin).
    await conn.query('DELETE FROM gl_lore_feuillets');
    for (const row of rows) {
      // `kingdom_zone_id` : clé étrangère vers une table absente de la base de test, inutile ici.
      const vals = row.map((v, i) => (i === zoneIdx ? null : valeur(v)));
      await conn.query(
        `REPLACE INTO gl_lore_feuillets (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        vals,
      );
    }
    const suivantes = fs
      .readdirSync(MIGRATIONS)
      .filter(
        (f) => /^\d{3}_.*\.sql$/.test(f) && Number(f.slice(0, 3)) > instantane.source.migration,
      )
      .sort();
    for (const f of suivantes) {
      for (const stmt of splitSqlStatements(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'))) {
        // Les seules instructions de données sur les pages : aucun DDL (il validerait la transaction).
        if (/^\s*(UPDATE|INSERT(\s+IGNORE)?\s+INTO)\s+gl_lore_feuillets\b/i.test(stmt)) {
          await conn.query(stmt);
        }
      }
    }
    [pages] = await conn.query(
      `SELECT feuillet_code, plateau_number, liasse, lien_canal, offert_ouverture, offert_cloture
         FROM gl_lore_feuillets WHERE statut = 'actif'`,
    );
  } finally {
    await conn.rollback();
    conn.release();
  }
});

after(async () => {
  await pool.end().catch(() => {});
});

function voies() {
  const passeur = Object.values(lireJson(TENIR, 'passeur-plateau4.json').plateaux).flatMap((p) =>
    p.pages.map((x) => x.feuillet_code),
  );
  const auPasseur = new Set(passeur);
  const codes = (filtre) => pages.filter(filtre).map((p) => p.feuillet_code);
  return {
    chasse: lireJson(TENIR, 'chasse-zones.json')
      .zones.filter((z) => z.actif !== false)
      .map((z) => z.feuillet_code),
    passeur,
    // Le moteur exclut de la série les pages du Passeur.
    fiches: codes(
      (p) => ['espece', 'espece_pays'].includes(p.lien_canal) && !auPasseur.has(p.feuillet_code),
    ),
    boite: codes((p) => Number(p.offert_ouverture) === 1 || Number(p.offert_cloture) === 1),
    prologue: codes((p) => p.liasse === 'IV'),
  };
}

test('une page, une voie : aucune page dans deux voies, ni deux fois dans la même', () => {
  const vues = new Map();
  for (const [voie, codes] of Object.entries(voies())) {
    assert.ok(codes.length > 0, `voie « ${voie} » vide`);
    for (const code of codes) vues.set(code, [...(vues.get(code) || []), voie]);
  }
  const doublons = [...vues]
    .filter(([, v]) => v.length > 1)
    .map(([code, v]) => `${code} : ${v.join(', ')}`);
  assert.deepEqual(doublons, []);
});

test('série des fiches : 4, 4, 4 et 8 pages par monde', () => {
  const monde = new Map(pages.map((p) => [p.feuillet_code, Number(p.plateau_number)]));
  const compte = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const code of voies().fiches) compte[monde.get(code)] += 1;
  assert.deepEqual(compte, { 1: 4, 2: 4, 3: 4, 4: 8 });
});

test('prologue : huit pages ; les sept pages neuves sont dans la série des fiches', () => {
  const v = voies();
  assert.equal(v.prologue.length, 8);
  for (const code of NEUVES) assert.ok(v.fiches.includes(code), `${code} dans la série`);
});

test('chaque page du Passeur et de la chasse existe et est active', () => {
  const actives = new Set(pages.map((p) => p.feuillet_code));
  const v = voies();
  assert.deepEqual(
    [...v.chasse, ...v.passeur].filter((c) => !actives.has(c)),
    [],
  );
});
