'use strict';

/**
 * Retour en arrière des écritures directes : à côté de chaque `INSERT` / `UPDATE` / `DELETE`
 * mono-table et borné, prépare les instructions inverses `{ sql, params }`, à rejouer telles
 * quelles par `foretmap_sql_batch`.
 *
 * Jamais une promesse tacite : quand l'inverse exact ne peut pas être donné (plusieurs tables,
 * trop de lignes, colonne secrète ou binaire, `REPLACE`, `ON DUPLICATE KEY`…), la raison est
 * rendue à la place. L'inverse d'une suppression ne ramène pas les lignes que la base a
 * supprimées en cascade : elles sont signalées.
 */

const { CONTENT_TABLES, DENIED_COLUMN_RE, scrubValue } = require('../sqlGuard');
const { scrubSecretsOnly } = require('../secretGuard');
const { countPlaceholders, renderForAnalysis, topLevelTail } = require('../sqlText');
const { loadTableInfo, quoteId, selectList } = require('./tableInfo');

/** Lignes relues au plus, pour tout l'appel (un lot partage ce budget). */
const UNDO_MAX_ROWS = 200;
const UNDO_MAX_CHARS = 100_000;
const CHUNK_PARAMS = 400;

const unavailable = (reason) => ({ available: false, reason });

/** Cible d'une instruction mono-table : nom, alias, fin (`WHERE …`) et ses paramètres. */
function targetOf(stmt) {
  const { ast, subtype, tables, sql } = stmt.classified;
  const list = subtype === 'delete' ? ast?.from : ast?.table;
  if (tables.length !== 1 || !Array.isArray(list) || list.length !== 1) return null;
  const tail = topLevelTail(sql);
  const n = countPlaceholders(tail);
  return {
    table: String(list[0].table),
    alias: list[0].as || null,
    tail,
    tailParams: n ? stmt.params.slice(-n) : [],
  };
}

function fromClause(target) {
  return `${quoteId(target.table)}${target.alias ? ` AS ${quoteId(target.alias)}` : ''}`;
}

/** Une ligne hors bypass RGPD ne se montre que si sa table et ses colonnes sont publiques. */
function exposable(table, columns, privacyBypass) {
  if (privacyBypass) return true;
  return CONTENT_TABLES.has(table) && !columns.some((c) => DENIED_COLUMN_RE.test(c.name));
}

function whereKeys(pk, rows) {
  if (pk.length === 1) {
    return {
      sql: `${quoteId(pk[0].name)} IN (${rows.map(() => '?').join(', ')})`,
      params: rows.map((r) => r[pk[0].name]),
    };
  }
  return {
    sql: rows.map(() => `(${pk.map((c) => `${quoteId(c.name)} = ?`).join(' AND ')})`).join(' OR '),
    params: rows.flatMap((r) => pk.map((c) => r[c.name])),
  };
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Lecture d'avant écriture (verrouillée) ; rend l'état attendu par `finish`. */
async function prepare(tx, stmt, { privacyBypass, budget }) {
  const { subtype, ast } = stmt.classified;
  if (subtype === 'replace') return unavailable('REPLACE peut supprimer une ligne existante');
  if (subtype === 'insert') {
    if (ast.on_duplicate_update) return unavailable('ON DUPLICATE KEY UPDATE');
    if (/ignore/i.test(String(ast.prefix || ''))) return unavailable('INSERT IGNORE');
    const table = String(ast.table?.[0]?.table || '');
    const info = await loadTableInfo(tx, table);
    if (!info.primaryKey.length) return unavailable('table sans clé primaire');
    return { kind: 'insert', info };
  }
  const target = targetOf(stmt);
  if (!target) return unavailable('plusieurs tables dans l’instruction');
  const info = await loadTableInfo(tx, target.table);
  const pk = info.primaryKey;
  if (!pk.length) return unavailable('table sans clé primaire');

  let columns;
  if (subtype === 'update') {
    const names = new Set(ast.set.map((s) => String(s.column).replace(/`/g, '').toLowerCase()));
    if (pk.some((c) => names.has(c.name.toLowerCase())))
      return unavailable('clé primaire modifiée');
    columns = info.columns.filter(
      (c) => !c.generated && (names.has(c.name.toLowerCase()) || c.autoUpdate),
    );
  } else {
    columns = info.columns.filter((c) => !c.generated && !c.primary);
  }
  if (columns.some((c) => c.secret)) return unavailable('la table porte une colonne secrète');
  if ([...columns, ...pk].some((c) => c.binary)) return unavailable('colonne binaire');
  if (!exposable(target.table, [...columns, ...pk], privacyBypass)) {
    return unavailable('données nominatives (bypass RGPD inactif)');
  }
  const rows = await tx.queryAll(
    `SELECT ${selectList([...pk, ...columns], target.alias)} FROM ${fromClause(target)} ${target.tail} LIMIT ${budget.rows + 1} FOR UPDATE`,
    target.tailParams,
  );
  if (rows.length > budget.rows) {
    return unavailable(
      `plus de ${UNDO_MAX_ROWS} lignes : exporter la table avant (foretmap_export)`,
    );
  }
  budget.rows -= rows.length;
  return { kind: subtype, info, target, pk, columns, rows };
}

function undoUpdate({ target, pk, columns, rows }) {
  // Lignes qui avaient les mêmes valeurs : une seule instruction.
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify(columns.map((c) => row[c.name]));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const out = [];
  for (const group of groups.values()) {
    for (const part of chunk(group, 100)) {
      const where = whereKeys(pk, part);
      out.push({
        sql: `UPDATE ${quoteId(target.table)} SET ${columns.map((c) => `${quoteId(c.name)} = ?`).join(', ')} WHERE ${where.sql}`,
        params: [...columns.map((c) => part[0][c.name]), ...where.params],
      });
    }
  }
  return out;
}

function undoDelete({ target, pk, columns, rows }) {
  const all = [...pk, ...columns];
  const size = Math.max(1, Math.floor(CHUNK_PARAMS / all.length));
  return chunk(rows, size).map((part) => ({
    sql: `INSERT INTO ${quoteId(target.table)} (${all.map((c) => quoteId(c.name)).join(', ')}) VALUES ${part
      .map(() => `(${all.map(() => '?').join(', ')})`)
      .join(', ')}`,
    params: part.flatMap((r) => all.map((c) => r[c.name])),
  }));
}

/** Valeur d'un littéral de `VALUES (…)`, ou `undefined` si elle n'est pas sûre. */
function literalValue(node, params) {
  if (node?.type === 'number') return Number(node.value);
  if (node?.type !== 'single_quote_string' && node?.type !== 'string') return undefined;
  const text = String(node.value);
  const bound = params.find(
    (p) => typeof p === 'string' && renderForAnalysis('?', [p]) === `'${text}'`,
  );
  if (bound !== undefined) return bound;
  return /[\\'"]/.test(text) ? undefined : text;
}

async function undoInsert(tx, stmt, result, { info }) {
  const { ast } = stmt.classified;
  const pk = info.primaryKey;
  const names = ast.columns.map((c) => String(c).replace(/`/g, '').toLowerCase());
  const at = pk.map((c) => names.indexOf(c.name.toLowerCase()));
  let keys = null;
  if (at.every((i) => i >= 0)) {
    const lists = ast.values?.type === 'values' ? ast.values.values : null;
    if (!lists) return unavailable('INSERT … SELECT avec clé écrite');
    keys = lists.map((l) =>
      Object.fromEntries(pk.map((c, k) => [c.name, literalValue(l.value[at[k]], stmt.params)])),
    );
    if (keys.some((k) => Object.values(k).some((v) => v === undefined))) {
      return unavailable('clé primaire calculée par l’instruction');
    }
  } else if (pk.length === 1 && pk[0].autoIncrement && at[0] < 0 && result.insertId) {
    if (result.affectedRows === 1) keys = [{ [pk[0].name]: result.insertId }];
    else {
      const rows = await tx.queryAll(
        `SELECT ${quoteId(pk[0].name)} AS id FROM ${quoteId(info.table)} WHERE ${quoteId(pk[0].name)} >= ? LIMIT ${UNDO_MAX_ROWS + 1}`,
        [result.insertId],
      );
      // Une ligne ajoutée en même temps par quelqu'un d'autre : on ne devine pas.
      if (rows.length !== result.affectedRows) {
        return unavailable('identifiants créés non reconnus avec certitude');
      }
      keys = rows.map((r) => ({ [pk[0].name]: r.id }));
    }
  } else {
    return unavailable('clé primaire donnée par la base');
  }
  const statements = chunk(keys, 100).map((part) => {
    const where = whereKeys(pk, part);
    return { sql: `DELETE FROM ${quoteId(info.table)} WHERE ${where.sql}`, params: where.params };
  });
  return { available: true, statements };
}

/** Instructions inverses, après l'écriture. */
async function finish(tx, stmt, result, state, { privacyBypass }) {
  if (state.available === false) return state;
  let out;
  if (state.kind === 'insert') out = await undoInsert(tx, stmt, result, state);
  else if (state.kind === 'update') out = { available: true, statements: undoUpdate(state) };
  else out = { available: true, statements: undoDelete(state) };
  if (!out.available) return out;
  // Le nettoyage de sortie masquerait une valeur : l'inverse rendu serait faux.
  const scrub = privacyBypass ? scrubSecretsOnly : scrubValue;
  const text = JSON.stringify(out.statements);
  if (JSON.stringify(scrub(out.statements)) !== text) {
    return unavailable('une valeur serait masquée dans la réponse');
  }
  if (text.length > UNDO_MAX_CHARS) return unavailable('contenu trop volumineux');
  if (state.kind === 'delete' && state.rows.length && state.info.cascades.length) {
    out.warning = `Suppression en cascade possible dans ${state.info.cascades
      .map((c) => `${c.table} (${c.regle})`)
      .join(', ')} : l’annulation ne ramène pas ces lignes.`;
  }
  return out;
}

module.exports = { UNDO_MAX_ROWS, finish, fromClause, prepare, targetOf, whereKeys };
