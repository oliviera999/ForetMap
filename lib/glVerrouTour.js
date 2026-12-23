'use strict';

/**
 * « Tenir à deux » — l'ordre des verrous pendant un tour.
 *
 * Plusieurs appareils jouent au même instant : deux transactions qui prennent les mêmes lignes
 * dans un ordre différent s'interbloquent, et une équipe finit par recevoir « Erreur serveur ».
 * Un seul ordre, pour tous : **la partie, la ligne du tour, puis le reste** (équipes, effets,
 * bourses, pages).
 *
 * - La partie se prend en lecture partagée : les gestes de deux équipes ne se gênent pas ici, et
 *   leurs INSERT la prendraient de toute façon (clé étrangère). Un sort limité, une ouverture ou
 *   une clôture la prennent en exclusif : ils passent avant ou après un geste, jamais au milieu.
 * - La ligne du tour se prend en exclusif : les gestes d'une même partie se suivent.
 */

/**
 * À appeler EN PREMIER dans la transaction, avant toute lecture (en REPEATABLE READ, l'instantané
 * naît à la première lecture simple : pris après les verrous, il voit le geste précédent).
 *
 * @param {object} tx
 * @param {number} gameId
 * @param {{ exclusif?: boolean }} [options] `exclusif` : la transaction écrira la ligne de la
 *   partie, ou se sérialise sur elle. Ne jamais la demander après un verrou partagé.
 */
async function verrouillerTourTx(tx, gameId, { exclusif = false } = {}) {
  const game = await tx.queryOne(
    `SELECT id, current_round_number FROM gl_games WHERE id = ? LIMIT 1 ${
      exclusif ? 'FOR UPDATE' : 'LOCK IN SHARE MODE'
    }`,
    [gameId],
  );
  const roundNumber = Number(game?.current_round_number) || 0;
  if (!roundNumber) return;
  await tx.queryOne(
    'SELECT id FROM gl_game_rounds WHERE game_id = ? AND round_number = ? LIMIT 1 FOR UPDATE',
    [gameId, roundNumber],
  );
}

module.exports = { verrouillerTourTx };
