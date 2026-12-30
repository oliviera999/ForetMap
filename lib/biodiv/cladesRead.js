'use strict';

/**
 * Lecture de l'arbre des groupes emboîtés (`clades`), référentiel commun à ForetMap et G&L.
 * Les règles (fil, arbre réduit du collège) sont pures, dans `lib/clades.js`.
 */

const { queryAll } = require('../../database');

/**
 * Colonnes lues d'une boîte. `label_simple`, `attribute_simple` et `visible_college` (socle
 * collège, migration `college_socle`) sont exposées en lecture seule.
 */
const CLADE_READ_COLUMNS =
  'id, parent_id, name, label_simple, shared_attribute, attribute_simple, description, sort_order, visible_college';

/** Arbre plat, dans l'ordre d'affichage. */
async function loadAllClades() {
  return queryAll(
    `SELECT ${CLADE_READ_COLUMNS}
       FROM clades
      ORDER BY sort_order ASC, name ASC`,
  );
}

module.exports = { CLADE_READ_COLUMNS, loadAllClades };
