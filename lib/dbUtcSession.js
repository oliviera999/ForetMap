'use strict';

/**
 * Une seule heure en base : l'UTC.
 *
 * mysql2 lit et écrit les dates JavaScript en UTC (`timezone: 'Z'`), mais `NOW()` et
 * `CURRENT_TIMESTAMP` suivent le fuseau de la **session** MySQL, celui du serveur par défaut
 * (une heure d'avance en hiver en production). Les deux conventions cohabitaient, parfois dans une même
 * comparaison. Chaque connexion passe donc en UTC dès son ouverture ; l'historique est converti
 * par la migration `432_dates_en_utc.sql` (`docs/DATES_UTC.md`).
 */

const SQL_SESSION_UTC = "SET time_zone = '+00:00'";

/**
 * Met en UTC chaque connexion du pool. mysql2 émet `connection` avant de la remettre à qui l'a
 * demandée et exécute les requêtes d'une connexion dans l'ordre : celle-ci passe en premier.
 * Une connexion qui refuse est détruite : écrire à la mauvaise heure serait pire qu'une erreur.
 * @param {{ pool: import('events').EventEmitter }} pool pool de `mysql2/promise`
 * @param {{ onError?: (err: Error) => void }} [options]
 */
function imposerSessionUtc(pool, { onError } = {}) {
  pool.pool.on('connection', (conn) => {
    conn.query(SQL_SESSION_UTC, (err) => {
      if (!err) return;
      if (onError) onError(err);
      conn.destroy();
    });
  });
  return pool;
}

module.exports = { SQL_SESSION_UTC, imposerSessionUtc };
