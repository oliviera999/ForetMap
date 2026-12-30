'use strict';

/**
 * `foretmap_rows` — écrire des lignes **sans écrire de SQL** : une table, une clé, des valeurs.
 *
 * Le module ne fait que composer des instructions paramétrées, puis les confie à
 * `runStatements` (`execute.js`) : mêmes refus (tables secrètes, journaux, colonnes secrètes),
 * même plafond, même confirmation, même journal, même retour en arrière. Les colonnes sont
 * vérifiées contre la structure réelle de la table avant toute écriture.
 */

const { queryAll } = require('../../../database');
const { McpToolError } = require('../registry');
const { isSecretTable, normalizeTableName } = require('../secretGuard');
const { assertWritePrivacy, PROTECTED_TABLES } = require('./classify');
const { classifyOrLog, runStatements } = require('./execute');
const { loadTableInfo, quoteId } = require('./tableInfo');

const TOOL_NAME = 'foretmap_rows';
const ISO_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?)Z$/;

function columnOf(info, name) {
  const col = info.byName.get(String(name).toLowerCase());
  if (col) return col;
  const names = info.columns.filter((c) => !c.secret).map((c) => c.name);
  throw new McpToolError(
    `Colonne « ${name} » absente de ${info.table}. Colonnes : ${names.join(', ')}`,
    'ER_BAD_FIELD_ERROR',
  );
}

/** Valeur telle que la base l'attend : objet → JSON, date ISO des autres outils → DATETIME. */
function toDbValue(col, value) {
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string' && (col.type === 'datetime' || col.type === 'timestamp')) {
    const m = ISO_RE.exec(value);
    if (m) return `${m[1]} ${m[2]}`;
  }
  return value;
}

function entriesOf(info, values, what) {
  const entries = Object.entries(values || {});
  if (!entries.length) throw new McpToolError(`${what} : au moins une colonne`, 'MCP_ROWS_ARGS');
  return entries.map(([name, value]) => {
    const col = columnOf(info, name);
    if (what !== 'where' && col.generated) {
      throw new McpToolError(`Colonne « ${name} » calculée par la base`, 'MCP_ROWS_ARGS');
    }
    return { col, value };
  });
}

/** Conditions d'égalité : valeur, `null` (IS NULL) ou liste (IN). */
function whereOf(info, where, expect) {
  const parts = [];
  const params = [];
  const add = ({ col, value }) => {
    const id = quoteId(col.name);
    if (value === null) parts.push(`${id} IS NULL`);
    else if (Array.isArray(value)) {
      if (!value.length || value.some((v) => v === null || typeof v === 'object')) {
        throw new McpToolError(`where.${col.name} : liste de valeurs simples`, 'MCP_ROWS_ARGS');
      }
      parts.push(`${id} IN (${value.map(() => '?').join(', ')})`);
      params.push(...value.map((v) => toDbValue(col, v)));
    } else {
      parts.push(`${id} = ?`);
      params.push(toDbValue(col, value));
    }
  };
  entriesOf(info, where, 'where').forEach(add);
  if (expect && Object.keys(expect).length) {
    for (const entry of entriesOf(info, expect, 'where')) {
      if (Array.isArray(entry.value)) {
        throw new McpToolError(
          `expect.${entry.col.name} : une seule valeur attendue`,
          'MCP_ROWS_ARGS',
        );
      }
      add(entry);
    }
  }
  return { sql: parts.join(' AND '), params };
}

/** `where` désigne-t-il une seule ligne (toute la clé primaire, valeurs simples) ? */
function targetsOneRow(info, where) {
  const given = new Map(Object.entries(where).map(([k, v]) => [k.toLowerCase(), v]));
  return (
    info.primaryKey.length > 0 &&
    info.primaryKey.every((c) => {
      const v = given.get(c.name.toLowerCase());
      return v !== undefined && v !== null && typeof v !== 'object';
    })
  );
}

function insertStatement(info, row) {
  const entries = entriesOf(info, row, 'values');
  return {
    sql: `INSERT INTO ${quoteId(info.table)} (${entries.map((e) => quoteId(e.col.name)).join(', ')}) VALUES (${entries.map(() => '?').join(', ')})`,
    params: entries.map((e) => toDbValue(e.col, e.value)),
  };
}

function need(args, name) {
  if (args[name] === undefined) {
    throw new McpToolError(`action ${args.action} : ${name} est requis`, 'MCP_ROWS_ARGS');
  }
}

function updateStatement(info, args) {
  const set = entriesOf(info, args.values, 'values');
  const where = whereOf(info, args.where, args.expect);
  return {
    sql: `UPDATE ${quoteId(info.table)} SET ${set.map((e) => `${quoteId(e.col.name)} = ?`).join(', ')} WHERE ${where.sql}`,
    params: [...set.map((e) => toDbValue(e.col, e.value)), ...where.params],
    expect_rows: args.expect_rows ?? (targetsOneRow(info, args.where) ? 1 : undefined),
  };
}

async function buildStatements(info, args) {
  if (args.action === 'insert') {
    need(args, 'rows');
    return { did: 'insert', statements: args.rows.map((r) => insertStatement(info, r)) };
  }
  need(args, 'where');
  if (args.action === 'delete') {
    const where = whereOf(info, args.where, args.expect);
    return {
      did: 'delete',
      statements: [
        {
          sql: `DELETE FROM ${quoteId(info.table)} WHERE ${where.sql}`,
          params: where.params,
          expect_rows: args.expect_rows ?? (targetsOneRow(info, args.where) ? 1 : undefined),
        },
      ],
    };
  }
  need(args, 'values');
  if (args.action === 'upsert') {
    if (Object.values(args.where).some((v) => v === null || typeof v === 'object')) {
      throw new McpToolError('upsert : where porte une valeur simple par colonne', 'MCP_ROWS_ARGS');
    }
    const where = whereOf(info, args.where);
    const found = await queryAll(
      `SELECT 1 AS n FROM ${quoteId(info.table)} WHERE ${where.sql} LIMIT 2`,
      where.params,
    );
    if (found.length > 1) {
      throw new McpToolError('upsert : where désigne plusieurs lignes', 'MCP_ROWS_ARGS');
    }
    if (!found.length) {
      return {
        did: 'insert',
        statements: [insertStatement(info, { ...args.where, ...args.values })],
      };
    }
  }
  return { did: 'update', statements: [updateStatement(info, args)] };
}

async function rowsHandler(args, ctx) {
  const table = normalizeTableName(args.table);
  // Avant de lire la structure : une table refusée ne dit rien d'elle.
  if (isSecretTable(table) || PROTECTED_TABLES.has(table)) {
    throw new McpToolError(`Table « ${table} » protégée : écriture refusée`, 'MCP_FORBIDDEN');
  }
  // Avant de lire la structure : sans bypass, une table nominative ne dit rien d'elle.
  assertWritePrivacy({ tables: [table] }, !!ctx.privacyBypass);
  const info = await loadTableInfo({ queryAll }, table);
  const { did, statements } = await buildStatements(info, args);
  const prepared = [];
  for (const entry of statements) {
    prepared.push(await classifyOrLog(entry, ctx.user, '', !!ctx.privacyBypass));
  }
  const out = await runStatements(prepared, args, ctx, TOOL_NAME);
  if (!out.results) return out;
  const { results, ...rest } = out;
  return {
    action: did,
    table,
    ...rest,
    insert_ids: did === 'insert' ? results.map((r) => r.insert_id) : undefined,
    sample: results[0]?.sample ?? undefined,
    sample_after: results[0]?.sample_after,
  };
}

module.exports = { TOOL_NAME, rowsHandler };
