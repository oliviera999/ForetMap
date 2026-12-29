'use strict';

/**
 * Signale une lecture tolérante qui a échoué.
 *
 * Les chargeurs du diagnostic G&L rendent une liste vide quand une table manque ou que la
 * requête échoue, pour ne pas perdre tout le reste. Sans signal, on ne distinguait pas « rien »
 * de « lecture ratée » (audit du 29/12/2026, § 4). L'appelant qui veut le savoir pose
 * `onReadError` sur son accès base (`lib/mcp/tools/domains/glCommon.js`) ; les autres (moteur,
 * banc de simulation) ne changent pas.
 *
 * @param {{ onReadError?: (quoi: string, err: Error) => void }} db
 * @param {string} quoi ce qui n'a pas pu être lu
 * @param {Error} err
 */
function lectureRatee(db, quoi, err) {
  if (typeof db?.onReadError === 'function') db.onReadError(quoi, err);
}

module.exports = { lectureRatee };
