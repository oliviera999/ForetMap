'use strict';

/**
 * Base à l'heure locale : met les connexions du pool à +01:00, comme en production, là où la
 * base de test est en UTC. Sans cela, comparer à `NOW()` une échéance écrite en UTC par Node
 * (`timezone: 'Z'`) passe inaperçu.
 *
 * À charger juste après `./setup`, avant tout module qui ouvre une connexion : l'instruction
 * passe en tête de file de chacune. Appeler `remettreFuseauDuServeur()` en fin de fichier.
 */

const assert = require('node:assert/strict');
const { pool, queryOne } = require('../../database');

const connexions = [];
function mettreAHeureLocale(conn) {
  connexions.push(conn);
  conn.query("SET time_zone = '+01:00'");
}
pool.pool.on('connection', mettreAHeureLocale);

/** Échoue si les connexions du pool ne sont pas à UTC+1 : le test ne prouverait rien. */
async function verifierHeureLocale() {
  const { ecart } = await queryOne('SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS ecart');
  assert.equal(Number(ecart), 60, 'connexions du pool à +01:00');
}

async function remettreFuseauDuServeur() {
  pool.pool.off('connection', mettreAHeureLocale);
  for (const connexion of connexions.splice(0)) {
    const conn = connexion.promise();
    await conn.query('SET time_zone = DEFAULT');
    const [[{ remis }]] = await conn.query(
      'SELECT @@session.time_zone = @@global.time_zone AS remis',
    );
    assert.equal(Number(remis), 1, 'connexion remise au fuseau du serveur');
  }
}

module.exports = { remettreFuseauDuServeur, verifierHeureLocale };
