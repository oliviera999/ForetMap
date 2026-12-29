'use strict';

/**
 * Conversion en UTC des dates déjà en base (une seule fois, `docs/DATES_UTC.md`).
 *
 * Avant : `NOW()` écrivait l'heure locale du serveur SQL, Node écrivait de l'UTC, et tout était
 * relu comme de l'UTC. Les connexions sont désormais en UTC (`lib/dbUtcSession.js`) ; ce module
 * ramène l'historique à la même heure.
 *
 * `initSchema()` l'appelle AVANT le schéma et les migrations : ce qu'ils écrivent est déjà en UTC
 * et ne doit pas être décalé. Le registre `schema_dates_utc` reçoit une ligne par table, dans la
 * transaction de sa conversion : une panne reprend où elle s'est arrêtée, rien n'est converti deux
 * fois. La ligne `*` dit que tout est fait (ou que la base est née en UTC).
 */

const { loadExpectedFingerprint } = require('./schemaFingerprint');

const REGISTRE = 'schema_dates_utc';
const TOUT = '*';

/**
 * Colonnes que Node (objet `Date`, ISO-8601) ou `UTC_TIMESTAMP()` remplissent : déjà en UTC.
 * Toute autre colonne `DATETIME` du schéma est écrite par `NOW()` ou `CURRENT_TIMESTAMP`.
 * Relevé fait en enregistrant les écritures de toute la suite de tests, puis relu à la main.
 */
const COLONNES_DEJA_UTC = Object.freeze({
  audit_log: ['created_at', 'occurred_at'],
  buildiot_avancement: ['maj'],
  gl_game_feuillet_states: ['discovered_at', 'read_at', 'held_at', 'effaced_at', 'offerte_at'],
  gl_resource_gating_cooldowns: ['locked_until'],
  lti_nonces: ['expires_at'],
  lti_tickets_used: ['expires_at'],
  map_markers: ['created_at'],
  marker_photos: ['uploaded_at'],
  mcp_confirmations: ['expires_at'],
  observation_logs: ['created_at'],
  password_reset_tokens: ['expires_at'],
  plants: ['hazard_reviewed_at'],
  resource_gating_cooldowns: ['locked_until'],
  task_assignments: ['assigned_at', 'done_at'],
  task_logs: ['created_at'],
  task_projects: ['created_at'],
  tasks: ['created_at'],
  tutorials: ['created_at', 'updated_at'],
  user_plant_observation_events: ['observed_at'],
  user_tutorial_reads: ['acknowledged_at'],
  visit_markers: ['created_at', 'updated_at'],
  visit_mascot_pack_deletions: ['deleted_at'],
  visit_mascot_packs: ['created_at', 'updated_at'],
  visit_mascot_sprite_library: ['created_at'],
  visit_media: ['created_at', 'updated_at'],
  visit_seen_anonymous: ['updated_at'],
  visit_seen_students: ['seen_at', 'updated_at'],
  visit_tutorials: ['updated_at'],
  visit_zones: ['created_at', 'updated_at'],
  zone_photos: ['uploaded_at'],
});

/**
 * Colonnes mélangées. Condition vraie = ligne déjà en UTC.
 *
 * - Articles repris des anciennes observations : date de l'observation (UTC) ; les autres, `NOW()`.
 * - `users.last_seen` : posé par Node à chaque connexion (UTC), sauf à la création d'un compte par
 *   le pont G&L, où `NOW()` écrit la même valeur que dans `created_at`.
 */
const REPRISE_OBSERVATION =
  'EXISTS (SELECT 1 FROM user_journal_observation_map m WHERE m.article_id = t.';
const LIGNES_DEJA_UTC = Object.freeze({
  user_journal_articles: {
    created_at: `${REPRISE_OBSERVATION}id)`,
    // Retouché depuis la reprise, `updated_at` vient de `NOW()`.
    updated_at: `t.updated_at = t.created_at AND ${REPRISE_OBSERVATION}id)`,
  },
  users: { last_seen: 'NOT (t.last_seen <=> t.created_at)' },
  user_journal_article_assets: { created_at: `${REPRISE_OBSERVATION}article_id)` },
});

const SQL_REGISTRE = `CREATE TABLE IF NOT EXISTS ${REGISTRE} (
  table_name VARCHAR(64) NOT NULL PRIMARY KEY,
  fuseau_source VARCHAR(64) DEFAULT NULL,
  lignes INT UNSIGNED NOT NULL DEFAULT 0,
  converted_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

async function lireLignes(conn, sql, params = []) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

const inscrire = (conn, table, fuseau) =>
  conn.query(
    `INSERT INTO ${REGISTRE} (table_name, fuseau_source, converted_at) VALUES (?, ?, UTC_TIMESTAMP())`,
    [table, fuseau],
  );

/** Colonnes `DATETIME` des tables du dépôt (jamais une table étrangère ni une copie de secours). */
async function colonnesParTable(conn) {
  const connues = new Set(Object.keys(loadExpectedFingerprint().tables));
  const rows = await lireLignes(
    conn,
    `SELECT c.TABLE_NAME AS t, c.COLUMN_NAME AS c
       FROM information_schema.COLUMNS c
       JOIN information_schema.TABLES b
         ON b.TABLE_SCHEMA = c.TABLE_SCHEMA AND b.TABLE_NAME = c.TABLE_NAME
      WHERE c.TABLE_SCHEMA = DATABASE() AND b.TABLE_TYPE = 'BASE TABLE'
        AND c.DATA_TYPE = 'datetime'
      ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION`,
  );
  const parTable = new Map();
  for (const { t, c } of rows) {
    if (t === REGISTRE || !connues.has(t)) continue;
    if (!parTable.has(t)) parTable.set(t, []);
    parTable.get(t).push(c);
  }
  return parTable;
}

/**
 * `UPDATE` d'une table, ou `null` s'il n'y a rien à convertir. Toutes ses colonnes `DATETIME` y
 * figurent, même inchangées : une colonne `ON UPDATE CURRENT_TIMESTAMP` absente du `SET` prendrait
 * l'heure de la conversion.
 */
function requeteDeConversion(table, colonnes) {
  const dejaUtc = new Set(COLONNES_DEJA_UTC[table] || []);
  const aConvertir = colonnes.filter((c) => !dejaUtc.has(c));
  if (!aConvertir.length) return null;
  const sauf = LIGNES_DEJA_UTC[table] || {};
  // Une affectation voit les précédentes : `updated_at` se compare à `created_at` avant qu'il change.
  const ordre = [...colonnes].sort(
    (a, b) => Number(b in sauf) - Number(a in sauf) || (a > b ? -1 : 1),
  );
  const set = ordre.map((c) => {
    if (dejaUtc.has(c)) return `t.\`${c}\` = t.\`${c}\``;
    // `COALESCE` : une date que MySQL ne sait pas convertir reste telle quelle.
    const converti = `COALESCE(CONVERT_TZ(t.\`${c}\`, ?, '+00:00'), t.\`${c}\`)`;
    return `t.\`${c}\` = ${sauf[c] ? `IF(${sauf[c]}, t.\`${c}\`, ${converti})` : converti}`;
  });
  return { sql: `UPDATE \`${table}\` t SET ${set.join(', ')}`, parametres: aConvertir.length };
}

/** Convertit une table ; `null` si une autre exécution l'a déjà prise. */
async function convertirTable(conn, table, colonnes, fuseau) {
  const requete = requeteDeConversion(table, colonnes);
  await conn.beginTransaction();
  try {
    // La clé primaire du registre sert de verrou : un second passage attend, puis s'arrête ici.
    await inscrire(conn, table, fuseau);
    let lignes = 0;
    if (requete) {
      const [res] = await conn.query(requete.sql, Array(requete.parametres).fill(fuseau));
      lignes = res.affectedRows;
      await conn.query(`UPDATE ${REGISTRE} SET lignes = ? WHERE table_name = ?`, [lignes, table]);
    }
    await conn.commit();
    return lignes;
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && String(err.message).includes(`'${table}'`)) return null;
    throw err;
  }
}

/**
 * Convertit l'historique d'une base existante ; marque une base neuve comme née en UTC.
 * @param {import('mysql2/promise').PoolConnection} conn connexion en UTC
 * @param {{ logger?: { info: Function }, fuseauSource?: string }} [options] `fuseauSource` :
 *   fuseau qu'avait `NOW()` ; par défaut celui du serveur (heure d'été comprise)
 * @returns {Promise<{ statut: 'deja_fait'|'base_neuve'|'converti', tables: number, lignes: number }>}
 */
async function convertirDatesEnUtc(conn, { logger, fuseauSource } = {}) {
  const presentes = await lireLignes(
    conn,
    `SELECT TABLE_NAME AS t FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('zones', ?)`,
    [REGISTRE],
  );
  const neuve = !presentes.some((r) => r.t === 'zones');
  if (presentes.some((r) => r.t === REGISTRE)) {
    const fait = await lireLignes(conn, `SELECT 1 FROM ${REGISTRE} WHERE table_name = ?`, [TOUT]);
    if (fait.length) return { statut: 'deja_fait', tables: 0, lignes: 0 };
  }
  await conn.query(SQL_REGISTRE);

  const bilan = { statut: neuve ? 'base_neuve' : 'converti', tables: 0, lignes: 0 };
  let fuseau = null;
  if (!neuve) {
    // La session est en UTC ; `NOW()` suivait jusqu'ici le réglage global (`SYSTEM` en général).
    fuseau =
      fuseauSource || (await lireLignes(conn, 'SELECT @@global.time_zone AS fuseau'))[0].fuseau;
    const faites = new Set(
      (await lireLignes(conn, `SELECT table_name AS t FROM ${REGISTRE}`)).map((r) => r.t),
    );
    for (const [table, colonnes] of await colonnesParTable(conn)) {
      if (faites.has(table)) continue;
      const lignes = await convertirTable(conn, table, colonnes, fuseau);
      if (lignes === null) continue;
      bilan.tables += 1;
      bilan.lignes += lignes;
    }
  }
  await conn.query(
    `INSERT IGNORE INTO ${REGISTRE} (table_name, fuseau_source, lignes, converted_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP())`,
    [TOUT, fuseau, bilan.lignes],
  );
  if (logger) logger.info({ ...bilan, fuseau }, 'Dates en base : tout est en UTC');
  return bilan;
}

module.exports = {
  COLONNES_DEJA_UTC,
  LIGNES_DEJA_UTC,
  REGISTRE,
  SQL_REGISTRE,
  convertirDatesEnUtc,
  requeteDeConversion,
};
