'use strict';

/**
 * Révision d'édition des contenus de G&L (espèces, sorts, glossaire, feuillets, questions) :
 * même contrat HTTP que ForetMap (`lib/shared/editRevisionCore.js`), sans colonne dédiée.
 *
 * La révision est une **empreinte du contenu** : elle change dès qu'un champ de la fiche change,
 * quel que soit l'auteur de l'écriture (éditeur, import, connecteur Claude, SQL direct). Un
 * compteur ne verrait pas ces écritures-là, et `updated_at`, précis à la seconde, laisserait
 * passer deux écritures rapprochées. Elle tient dans un entier de 48 bits : le client et le
 * contrôle de `expected_revision` sont ceux de ForetMap.
 */

const crypto = require('crypto');
const { queryAll, withTransaction } = require('../database');
const { FEUILLET_EDITABLE_COLUMNS } = require('./glLoreFeuillets');
const {
  readExpectedRevision,
  withoutRevisionField,
  invalidRevisionError,
  editConflictError,
} = require('./shared/editRevisionCore');

/**
 * Tables suivies : clé métier, colonnes comptées (`only`, à défaut toutes sauf `ignore`) et tables
 * liées réécrites par le même formulaire. Une colonne que l'éditeur n'écrit pas ne compte pas :
 * la changer ailleurs n'est pas un conflit.
 */
const TABLES = {
  gl_species: { key: 'species_code', ignore: ['photo_locale'] },
  gl_spells: { key: 'spell_code', ignore: ['modifie_interface_at'] },
  gl_glossary_terms: {
    key: 'glossary_code',
    linked: [
      'SELECT biome_slug AS v FROM gl_glossary_term_biomes WHERE glossary_code = ? ORDER BY biome_slug',
      'SELECT to_code AS v FROM gl_glossary_term_relations WHERE from_code = ? ORDER BY to_code',
    ],
  },
  gl_lore_feuillets: { key: 'feuillet_code', only: FEUILLET_EDITABLE_COLUMNS },
  gl_qcm_questions: { key: 'question_code' },
  gl_qcm_lore_questions: { key: 'question_code' },
};
const TECHNICAL_COLUMNS = ['id', 'created_at', 'updated_at'];

function tableDef(table) {
  if (!Object.prototype.hasOwnProperty.call(TABLES, table)) {
    throw new TypeError(`Table sans révision d'édition : ${table}`);
  }
  return TABLES[table];
}

function fingerprint(def, row, linked) {
  const ignored = new Set([...TECHNICAL_COLUMNS, ...(def.ignore || [])]);
  const columns = (
    def.only ? [...def.only] : Object.keys(row).filter((c) => !ignored.has(c))
  ).sort();
  const text = (v) => {
    if (v === null || v === undefined) return null;
    return v instanceof Date ? v.toISOString() : String(v);
  };
  const content = JSON.stringify([columns.map((c) => [c, text(row[c])]), linked]);
  return parseInt(crypto.createHash('sha256').update(content).digest('hex').slice(0, 12), 16);
}

/**
 * Révision actuelle d'une fiche, `null` si elle n'existe pas. À lire **avant** la fiche servie :
 * une écriture entre les deux lectures donne alors un conflit de trop, jamais un écrasement.
 * @param {string} table
 * @param {string} code
 * @param {{ queryAll: Function }} [db]
 * @param {{ lock?: boolean }} [options] `lock` : verrouille la ligne (dans une transaction)
 */
async function glEditRevision(table, code, db = { queryAll }, { lock = false } = {}) {
  const def = tableDef(table);
  const [row] = await db.queryAll(
    `SELECT * FROM ${table} WHERE ${def.key} = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [code],
  );
  if (!row) return null;
  const linked = [];
  for (const sql of def.linked || []) {
    linked.push((await db.queryAll(sql, [code])).map((r) => String(r.v)));
  }
  return fingerprint(def, row, linked);
}

/**
 * Contrôle `expected_revision` puis écrit, dans une même transaction : la ligne est verrouillée,
 * deux enregistrements partis de la même révision ne passent pas tous les deux. Sans
 * `expected_revision`, l'écriture passe comme avant. Une fiche introuvable est laissée à `write`
 * (404 habituel).
 * @param {string} table
 * @param {string} code
 * @param {object} body corps reçu
 * @param {(cleanBody: object, tx: object) => Promise<any>} write écriture, avec la transaction
 * @returns {Promise<{ result: any, edit_revision: number|null }
 *   | { error: { status: number, body: object } }>}
 */
async function withGlEditRevision(table, code, body, write) {
  tableDef(table);
  const expected = readExpectedRevision(body);
  if (expected === undefined) return { error: invalidRevisionError() };
  return withTransaction(async (tx) => {
    const current = await glEditRevision(table, code, tx, { lock: true });
    if (expected !== null && current !== null && current !== expected) {
      return { error: editConflictError(current) };
    }
    const result = await write(withoutRevisionField(body || {}), tx);
    return { result, edit_revision: await glEditRevision(table, code, tx) };
  });
}

/**
 * Écriture groupée faite pendant qu'une fiche est ouverte (`open_code`) : la révision contrôlée et
 * rendue est celle de cette fiche. Sans `open_code`, l'écriture passe comme avant.
 */
async function withOpenGlEditRevision(table, body, db, write) {
  const openCode = String(body?.open_code || '').trim();
  if (!openCode) return { result: await write(db) };
  return withGlEditRevision(table, openCode, body, (_clean, tx) => write(tx));
}

module.exports = { glEditRevision, withGlEditRevision, withOpenGlEditRevision };
