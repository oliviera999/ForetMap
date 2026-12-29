'use strict';

/**
 * Lecture **lexicale** d'une instruction SQL déjà contrôlée (`assertPlainSqlText`, analyse
 * syntaxique) : repérer ce qui est hors chaîne et hors parenthèses, pour
 *
 * - lier des **paramètres** `?` (`countPlaceholders`, `renderForAnalysis`, `renderLiterals`) ;
 * - borner un `SELECT` **sans l'envelopper** (`applyWindow`) : dans `SELECT * FROM (…) LIMIT n`,
 *   MariaDB abandonne l'`ORDER BY` de la sous-requête, et les lignes rendues étaient les mauvaises
 *   (audit du 29/12/2026, F1) ;
 * - relire les lignes visées par un `UPDATE` / `DELETE` (`topLevelTail`).
 *
 * Chaînes et identifiants : `'…'`, `"…"`, `` `…` ``, délimiteur doublé, et antislash
 * d'échappement dans les chaînes (mode SQL par défaut). Aucun commentaire possible : ils sont
 * refusés en amont.
 */

const crypto = require('node:crypto');
const mysql = require('mysql2');
const { McpToolError } = require('./registry');

/**
 * Parcourt le texte et appelle `visit(index, depth)` pour chaque caractère hors chaîne.
 * `visit` peut renvoyer un nombre : la reprise se fait à cet index.
 */
function scan(sql, visit) {
  const text = String(sql);
  let depth = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') {
      i += 1;
      while (i < text.length) {
        if (text[i] === '\\' && c !== '`') i += 2;
        else if (text[i] === c && text[i + 1] === c) i += 2;
        else if (text[i] === c) break;
        else i += 1;
      }
      i += 1;
      continue;
    }
    if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    const next = visit(i, depth);
    i = typeof next === 'number' && next > i ? next : i + 1;
  }
}

function placeholderPositions(sql) {
  const out = [];
  scan(sql, (i) => {
    if (sql[i] === '?') out.push(i);
  });
  return out;
}

function countPlaceholders(sql) {
  return placeholderPositions(String(sql)).length;
}

/** Vérifie que le nombre de `?` et de paramètres concorde. */
function assertParams(sql, params) {
  const expected = countPlaceholders(sql);
  const given = Array.isArray(params) ? params.length : 0;
  if (expected !== given) {
    throw new McpToolError(
      `${expected} paramètre(s) « ? » dans l’instruction, ${given} valeur(s) dans params`,
      'MCP_SQL_PARAMS',
    );
  }
}

function replacePlaceholders(sql, render) {
  const positions = placeholderPositions(sql);
  let out = '';
  let from = 0;
  positions.forEach((pos, n) => {
    out += sql.slice(from, pos) + render(n);
    from = pos + 1;
  });
  return out + sql.slice(from);
}

function renderNumber(value) {
  if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) {
    throw new McpToolError('Nombre hors bornes dans params : le passer en texte', 'MCP_SQL_PARAMS');
  }
  // Espace devant un négatif : `a-?` ne doit pas devenir le commentaire `a--1`.
  return value < 0 ? ` ${value}` : String(value);
}

/**
 * Texte destiné à l'**analyse** seulement : chaque `?` devient un littéral inoffensif. Une chaîne
 * simple (lettres, chiffres, `%`, `_`) est gardée, pour que `LIKE ?` avec `%` soit reconnu comme
 * un filtre vide ; toute autre devient une empreinte (deux valeurs égales gardent la même).
 */
function renderForAnalysis(sql, params = []) {
  return replacePlaceholders(sql, (n) => {
    const v = params[n];
    if (v == null) return 'NULL';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'number') return renderNumber(v);
    const s = String(v);
    if (/^[A-Za-z0-9 %_]{0,64}$/.test(s)) return `'${s}'`;
    return `'p${crypto.createHash('sha1').update(s).digest('hex').slice(0, 16)}'`;
  });
}

/** Texte exécutable ou versable en migration : chaque `?` devient sa valeur échappée. */
function renderLiterals(sql, params = []) {
  return replacePlaceholders(sql, (n) => {
    const v = params[n];
    if (typeof v === 'number') return renderNumber(v);
    return mysql.escape(v === undefined ? null : v);
  });
}

const WORD_RE = /[A-Za-z0-9_$]/;

/** Index du **dernier** mot-clé hors chaîne et hors parenthèses, ou -1. */
function lastTopLevelKeyword(sql, keyword) {
  const text = String(sql);
  const re = new RegExp(`^${keyword}(?![A-Za-z0-9_$])`, 'i');
  let found = -1;
  scan(text, (i, depth) => {
    if (depth !== 0 || (i > 0 && (WORD_RE.test(text[i - 1]) || text[i - 1] === '.'))) return;
    if (re.test(text.slice(i, i + keyword.length + 1))) found = i;
  });
  return found;
}

/** Index du premier des mots-clés hors chaîne et hors parenthèses, ou -1. */
function firstTopLevelKeyword(sql, keywords) {
  const text = String(sql);
  let found = -1;
  scan(text, (i, depth) => {
    if (found >= 0 || depth !== 0) return;
    if (i > 0 && (WORD_RE.test(text[i - 1]) || text[i - 1] === '.')) return;
    const word = /^[A-Za-z]+/.exec(text.slice(i, i + 20))?.[0]?.toUpperCase();
    if (word && keywords.includes(word)) found = i;
  });
  return found;
}

/**
 * Borne un `SELECT` à une fenêtre `limit` / `offset` en gardant son tri. Un `LIMIT` écrit par
 * l'appelant est respecté : la fenêtre s'applique à l'intérieur.
 * @returns {{ sql: string, limit: number, own: number|null }} `limit` : lignes demandées au plus
 */
function applyWindow(sql, { limit, offset = 0 }) {
  const text = String(sql).trim();
  const at = lastTopLevelKeyword(text, 'LIMIT');
  if (at < 0) {
    return { sql: `${text} LIMIT ${limit} OFFSET ${offset}`, limit, own: null };
  }
  const tail = text.slice(at);
  const m =
    /^LIMIT\s+(\d+)\s*(?:(,)\s*(\d+)|OFFSET\s+(\d+))?\s*$/i.exec(tail) ||
    (() => {
      throw new McpToolError(
        'Clause LIMIT non reconnue : l’écrire « LIMIT n », « LIMIT n OFFSET m », ou utiliser les paramètres limit et offset',
        'MCP_SQL_LIMIT',
      );
    })();
  const own = Number(m[2] ? m[3] : m[1]);
  const ownOffset = Number(m[2] ? m[1] : m[4] || 0);
  const left = Math.max(0, own - offset);
  const take = Math.min(limit, left);
  return {
    sql: `${text.slice(0, at).trimEnd()} LIMIT ${take} OFFSET ${ownOffset + offset}`,
    limit: take,
    own: left,
  };
}

/** Fin d'un `UPDATE` / `DELETE` mono-table : `WHERE … ORDER BY … LIMIT …`, sans `RETURNING`. */
function topLevelTail(sql) {
  const text = String(sql);
  const start = firstTopLevelKeyword(text, ['WHERE', 'ORDER', 'LIMIT', 'RETURNING']);
  if (start < 0) return '';
  const end = lastTopLevelKeyword(text, 'RETURNING');
  return text.slice(start, end >= 0 ? end : undefined).trim();
}

module.exports = {
  applyWindow,
  assertParams,
  countPlaceholders,
  lastTopLevelKeyword,
  renderForAnalysis,
  renderLiterals,
  topLevelTail,
};
