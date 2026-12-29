'use strict';

/**
 * Structure d'une table lue dans `information_schema`, pour les écritures directes du connecteur :
 * colonnes (clé, générée, mise à jour automatique), clé primaire, tables filles touchées par une
 * suppression. Lecture seule ; aucune valeur de ligne.
 */

const { isSecretColumn } = require('../secretGuard');
const { McpToolError } = require('../registry');

const BINARY_TYPES = new Set([
  'binary',
  'varbinary',
  'tinyblob',
  'blob',
  'mediumblob',
  'longblob',
  'bit',
  'geometry',
  'point',
  'polygon',
]);
/** Types relus en texte : une `Date` JavaScript ou un entier de 64 bits ne se réécrit pas tel quel. */
const TEXT_READ_TYPES = new Set(['datetime', 'timestamp', 'date', 'time', 'bigint', 'json']);

/**
 * @param {{ queryAll: Function }} db
 * @param {string} table
 */
async function loadTableInfo(db, table) {
  const rows = await db.queryAll(
    `SELECT COLUMN_NAME AS name, DATA_TYPE AS data_type, COLUMN_KEY AS ckey, EXTRA AS extra,
            IS_NULLABLE AS nullable, COLUMN_DEFAULT AS dflt
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION`,
    [table],
  );
  if (!rows.length) {
    throw new McpToolError(
      `Table « ${table} » introuvable (foretmap_describe_schema donne la liste)`,
      'MCP_SQL_TABLE',
    );
  }
  const columns = rows.map((r) => {
    const extra = String(r.extra || '').toLowerCase();
    const type = String(r.data_type || '').toLowerCase();
    return {
      name: String(r.name),
      type,
      primary: r.ckey === 'PRI',
      autoIncrement: extra.includes('auto_increment'),
      autoUpdate: extra.includes('on update'),
      generated: /\b(?:virtual|stored|persistent)\b/.test(extra),
      secret: isSecretColumn(String(r.name)),
      binary: BINARY_TYPES.has(type),
      readAsText: TEXT_READ_TYPES.has(type),
    };
  });
  const children = await db.queryAll(
    `SELECT DISTINCT TABLE_NAME AS t, DELETE_RULE AS rule
       FROM information_schema.REFERENTIAL_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ?`,
    [table],
  );
  return {
    table,
    columns,
    byName: new Map(columns.map((c) => [c.name.toLowerCase(), c])),
    primaryKey: columns.filter((c) => c.primary),
    cascades: children
      .filter((c) => /CASCADE|SET NULL/i.test(String(c.rule)))
      .map((c) => ({ table: String(c.t), regle: String(c.rule) })),
  };
}

const quoteId = (name) => `\`${String(name).replace(/`/g, '``')}\``;

/** Liste de sélection fidèle : dates et entiers longs en texte, réécrits à l'identique. */
function selectList(columns, alias) {
  const prefix = alias ? `${quoteId(alias)}.` : '';
  return columns
    .map((c) =>
      c.readAsText
        ? `CAST(${prefix}${quoteId(c.name)} AS CHAR) AS ${quoteId(c.name)}`
        : `${prefix}${quoteId(c.name)} AS ${quoteId(c.name)}`,
    )
    .join(', ');
}

module.exports = { loadTableInfo, quoteId, selectList };
