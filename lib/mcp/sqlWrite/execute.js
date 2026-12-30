'use strict';

/**
 * Exécution bornée des écritures directes du connecteur : `foretmap_sql_execute` (une
 * instruction), `foretmap_sql_batch` (plusieurs, tout ou rien) et `foretmap_rows` (lignes par
 * table et clé) passent toutes par ce module, donc par les mêmes refus, le même plafond, la même
 * confirmation et le même journal.
 *
 * - DML : une transaction pour toutes les instructions ; `dry_run` = exécute puis rollback ;
 *   dépassement de `max_affected_rows` → rollback + demande de confirmation ;
 *   `expect_rows` différent du compte obtenu → rollback ;
 * - retour en arrière : instructions inverses rendues quand elles sont exactes (`undo.js`) ;
 * - DDL / DCL : hors transaction (commit implicite MySQL) ; `dry_run` = validation seule.
 */

const { pool, withTransaction, execute: dbExecute } = require('../../../database');
const { withStatementTimeout } = require('../readDb');
const { getMcpConfig } = require('../config');
const { McpToolError } = require('../registry');
const { logAudit, logSecurityEvent } = require('../../auditLog');
const { nowDbTimestamp } = require('../../shared/isoTimestamp');
const { assertWritePrivacy, classifySql, maskSqlForAudit } = require('./classify');
const { buildBatchMigration, buildEquivalentMigration } = require('./migration');
const { hintsFor } = require('./hints');
const undo = require('./undo');
const { ensureConfirmed } = require('../confirm');
const { scrubSecretsOnly } = require('../secretGuard');
const { scrubValue } = require('../sqlGuard');

const SAMPLE_LIMIT = 10;
/** Valeur la plus haute de `max_affected_rows`. */
const MAX_AFFECTED_HARD = 100000;
const TOOL_NAME = 'foretmap_sql_execute';

let engineKind = null;

async function detectEngine(conn) {
  if (engineKind) return engineKind;
  const [rows] = await conn.query('SELECT VERSION() AS v');
  engineKind = /mariadb/i.test(String(rows?.[0]?.v || '')) ? 'mariadb' : 'mysql';
  return engineKind;
}

function resolveMaxAffected(args, cfg) {
  const fromArg = args?.max_affected_rows;
  if (fromArg == null) return cfg.sqlMaxAffectedRows;
  const n = Number(fromArg);
  if (!Number.isFinite(n) || n < 1 || n > MAX_AFFECTED_HARD) return cfg.sqlMaxAffectedRows;
  return Math.floor(n);
}

function scrubSample(rows, privacyBypass) {
  const fn = privacyBypass ? scrubSecretsOnly : scrubValue;
  return fn(rows);
}

/** Attente de verrou bornée pour le DML du connecteur (secondes). */
const MCP_LOCK_WAIT_TIMEOUT_S = 5;

/**
 * Exécute `fn` avec `innodb_lock_wait_timeout` ramené à 5 s sur la connexion de la
 * transaction, puis **rétablit** la valeur de session d'origine avant que la connexion ne
 * retourne au pool. Sans ce rétablissement, toutes les transactions suivantes servies par la
 * même connexion attendaient 5 s au lieu de 50 (audit du 19/11/2026, constat S11).
 *
 * `SET SESSION` + lecture préalable de `@@SESSION…` plutôt que `SET STATEMENT … FOR`
 * (MariaDB seul) : même comportement sous MySQL et MariaDB. Le `SET` n'est pas
 * transactionnel : il est rétabli même si la transaction est ensuite annulée.
 * @template T
 * @param {{ queryOne: Function, execute: Function }} tx
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function withShortLockWait(tx, fn) {
  let previous = null;
  let changed = false;
  try {
    const row = await tx.queryOne('SELECT @@SESSION.innodb_lock_wait_timeout AS v');
    const n = Number(row?.v);
    if (Number.isInteger(n) && n > 0) previous = n;
    await tx.execute(`SET SESSION innodb_lock_wait_timeout = ${MCP_LOCK_WAIT_TIMEOUT_S}`);
    changed = true;
  } catch {
    /* moteur sans cette variable : on continue sans borne dédiée */
  }
  try {
    return await fn();
  } finally {
    if (changed) {
      try {
        await tx.execute(
          previous != null
            ? `SET SESSION innodb_lock_wait_timeout = ${previous}`
            : 'SET SESSION innodb_lock_wait_timeout = DEFAULT',
        );
      } catch {
        /* connexion déjà perdue : elle ne sera pas réutilisée telle quelle */
      }
    }
  }
}

async function runDdlOrDcl({ classified, dryRun, user }) {
  const migration = buildEquivalentMigration(classified);
  if (dryRun) {
    await logAudit('mcp.sql.dry_run', 'mcp_sql', classified.subtype, null, {
      actorUserType: user.userType,
      actorUserId: user.userId,
      payload: {
        via: 'mcp',
        kind: classified.kind,
        tables: classified.tables,
        dry_run: true,
        executed: false,
        sql: maskSqlForAudit(classified.sql).slice(0, 2000),
        note: 'DDL/DCL : dry_run sans exécution (commit implicite MySQL)',
      },
    });
    return {
      dry_run: true,
      executed: false,
      note: 'DDL/DCL : dry_run ne fait que valider (commit implicite MySQL/MariaDB).',
      migration_sql: migration.migration_sql,
      suggested_filename: migration.suggested_filename,
      migration_warnings: migration.warnings,
      migration_reason: migration.reason,
    };
  }

  // Exécution hors transaction.
  const conn = await pool.getConnection();
  const started = Date.now();
  try {
    const engine = await detectEngine(conn);
    const cfg = getMcpConfig();
    const sql =
      classified.kind === 'ddl'
        ? withStatementTimeout(classified.sql, engine, cfg.statementTimeoutMs)
        : classified.sql;
    const [result] = await conn.query(sql);
    const affected = Number(result?.affectedRows || 0);
    await dbExecute(
      `INSERT INTO audit_log
        (action, target_type, target_id, details, actor_user_type, actor_user_id, result, created_at, occurred_at, payload_json)
       VALUES ('mcp.sql.execute', 'mcp_sql', ?, ?, ?, ?, 'success', ?, UTC_TIMESTAMP(), ?)`,
      [
        classified.subtype,
        maskSqlForAudit(classified.sql).slice(0, 500),
        user.userType || null,
        String(user.userId),
        nowDbTimestamp(),
        JSON.stringify({
          via: 'mcp',
          kind: classified.kind,
          subtype: classified.subtype,
          tables: classified.tables,
          affected_rows: affected,
          dry_run: false,
          sql: maskSqlForAudit(classified.sql).slice(0, 2000),
          duration_ms: Date.now() - started,
        }),
      ],
    );
    await logSecurityEvent('mcp.sql.execute', {
      actorUserType: user.userType,
      actorUserId: user.userId,
      targetType: 'mcp_sql',
      targetId: classified.subtype,
      payload: { kind: classified.kind, tables: classified.tables, affected_rows: affected },
    });
    return {
      dry_run: false,
      executed: true,
      affected_rows: affected,
      migration_sql: migration.migration_sql,
      suggested_filename: migration.suggested_filename,
      migration_warnings: migration.warnings,
      migration_reason: migration.reason,
    };
  } finally {
    conn.release();
  }
}

/** Lignes visées par un UPDATE / DELETE (dix au plus), pour montrer l'effet d'un essai. */
async function sampleRows(tx, stmt) {
  const { subtype, hasWhere } = stmt.classified;
  if (subtype !== 'update' && subtype !== 'delete') return null;
  const target = undo.targetOf(stmt);
  if (!target) return { note: 'échantillon indisponible (multi-tables)' };
  if (!hasWhere) return { note: 'échantillon indisponible (pas de WHERE)' };
  try {
    return await tx.queryAll(
      `SELECT * FROM ${undo.fromClause(target)} ${target.tail} LIMIT ${SAMPLE_LIMIT}`,
      target.tailParams,
    );
  } catch {
    return { note: 'échantillon indisponible' };
  }
}

/** Les mêmes lignes relues par leur clé après un UPDATE d'essai. */
async function sampleAfter(tx, state) {
  if (state?.kind !== 'update' || !state.rows.length) return undefined;
  const where = undo.whereKeys(state.pk, state.rows.slice(0, SAMPLE_LIMIT));
  return tx.queryAll(`SELECT * FROM \`${state.target.table}\` WHERE ${where.sql}`, where.params);
}

/** Erreur d'une instruction : message lisible, et sa place dans le lot. */
function statementError(err, index, count) {
  const { readableSqlError } = require('../tools/sqlSelect');
  const readable = readableSqlError(err);
  if (count > 1 && readable?.name === 'McpToolError') {
    const out = new McpToolError(
      `Instruction ${index + 1} sur ${count} : ${readable.message} — rien n’a été écrit`,
      readable.code,
    );
    return Object.assign(out, {
      affectedRows: readable.affectedRows,
      needsConfirm: readable.needsConfirm,
    });
  }
  return readable;
}

async function auditStatement(tx, stmt, affected, { user, tool, index, count, durationMs }) {
  const { classified } = stmt;
  const text = maskSqlForAudit(classified.rendered);
  await tx.execute(
    `INSERT INTO audit_log
      (action, target_type, target_id, details, actor_user_type, actor_user_id, result, created_at, occurred_at, payload_json)
     VALUES ('mcp.sql.execute', 'mcp_sql', ?, ?, ?, ?, 'success', ?, UTC_TIMESTAMP(), ?)`,
    [
      classified.subtype,
      text.slice(0, 500),
      user.userType || null,
      String(user.userId),
      nowDbTimestamp(),
      JSON.stringify({
        via: 'mcp',
        tool,
        kind: classified.kind,
        subtype: classified.subtype,
        tables: classified.tables,
        affected_rows: affected,
        dry_run: false,
        sql: text.slice(0, 2000),
        duration_ms: durationMs,
        batch: count > 1 ? { index: index + 1, count } : undefined,
      }),
    ],
  );
}

/** Toutes les instructions dans une transaction ; `dryRun` l'annule après lecture des effets. */
async function runDmlOnce(tx, { statements, dryRun, maxAffected, confirmed, user, tool, bypass }) {
  const count = statements.length;
  const budget = { rows: undo.UNDO_MAX_ROWS };
  const results = [];
  const undos = [];
  const durations = [];
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const stmt = statements[index];
    const { classified, params, expectRows } = stmt;
    const started = Date.now();
    try {
      const before = dryRun ? await sampleRows(tx, stmt) : null;
      let state;
      try {
        state = await undo.prepare(tx, stmt, { privacyBypass: bypass, budget });
      } catch (err) {
        // Table inconnue, clause fausse : c'est l'instruction qui le dira, avec son message.
        if (err?.code === 'ER_LOCK_DEADLOCK' || err?.code === 'ER_LOCK_WAIT_TIMEOUT') throw err;
        state = { available: false, reason: 'lignes d’origine non relues' };
      }
      const result = await tx.execute(classified.sql, params);
      const affected = Number(result.affectedRows || 0);
      total += affected;
      if (expectRows != null && affected !== expectRows) {
        throw new McpToolError(
          `${affected} ligne(s) touchée(s), ${expectRows} attendue(s) : annulé`,
          'MCP_SQL_EXPECT',
        );
      }
      // Le plafond ne s'applique qu'à une exécution réelle non encore confirmée.
      // En dry_run on remonte affectedRows sans bloquer (l'admin voit l'ampleur).
      if (!dryRun && !confirmed && total > maxAffected) {
        const err = new McpToolError(
          `Plafond dépassé : ${total} ligne(s) affectée(s) (max ${maxAffected}). Confirmation requise.`,
          'MCP_SQL_MAX_AFFECTED',
        );
        err.affectedRows = total;
        err.needsConfirm = true;
        throw err;
      }
      const back = await undo.finish(tx, stmt, { ...result, affectedRows: affected }, state, {
        privacyBypass: bypass,
      });
      undos.push(back);
      results.push({
        subtype: classified.subtype,
        tables: classified.tables,
        affected_rows: affected,
        insert_id: result.insertId || null,
        sample: before,
        sample_after: dryRun ? await sampleAfter(tx, state) : undefined,
      });
      durations.push(Date.now() - started);
    } catch (err) {
      throw statementError(err, index, count);
    }
  }
  // Journal en fin de transaction : une ligne écrite entre deux instructions changerait la valeur
  // de `LAST_INSERT_ID()` que lit la suivante.
  if (!dryRun) {
    for (const [index, stmt] of statements.entries()) {
      await auditStatement(tx, stmt, results[index].affected_rows, {
        user,
        tool,
        index,
        count,
        durationMs: durations[index],
      });
    }
  }
  return { results, total, undo: mergeUndo(undos, { dryRun }) };
}

/** Annulation d'un appel : tout, ou rien avec la raison — jamais une moitié. */
function mergeUndo(list, { dryRun }) {
  const missing = list.findIndex((u) => !u.available);
  if (missing >= 0) {
    const place = list.length > 1 ? `instruction ${missing + 1} : ` : '';
    return { undo_available: false, undo_reason: `${place}${list[missing].reason}` };
  }
  const warnings = [...new Set(list.map((u) => u.warning).filter(Boolean))];
  const out = { undo_available: true };
  if (warnings.length) out.undo_warnings = warnings;
  // Ordre inverse : la dernière écriture se défait en premier.
  const statements = [...list].reverse().flatMap((u) => u.statements);
  if (!dryRun && statements.length) out.undo = statements;
  return out;
}

async function runDml(opts) {
  try {
    return await withTransaction((tx) =>
      withShortLockWait(tx, async () => {
        const done = await runDmlOnce(tx, opts);
        if (opts.dryRun) {
          // Forcer le rollback après avoir collecté le résultat.
          const err = new Error('MCP_DRY_RUN_ROLLBACK');
          err.code = 'MCP_DRY_RUN_ROLLBACK';
          err.dryRunResult = done;
          throw err;
        }
        return done;
      }),
    );
  } catch (err) {
    if (err?.code !== 'MCP_DRY_RUN_ROLLBACK') throw err;
    for (const [i, { classified }] of opts.statements.entries()) {
      await logAudit('mcp.sql.dry_run', 'mcp_sql', classified.subtype, null, {
        actorUserType: opts.user.userType,
        actorUserId: opts.user.userId,
        payload: {
          via: 'mcp',
          tool: opts.tool,
          kind: classified.kind,
          tables: classified.tables,
          affected_rows: err.dryRunResult.results[i]?.affected_rows,
          dry_run: true,
          sql: maskSqlForAudit(classified.rendered).slice(0, 2000),
        },
      });
    }
    return err.dryRunResult;
  }
}

/** Classe une instruction ; un refus est journalisé. */
async function classifyOrLog(entry, user, place = '', privacyBypass = false) {
  try {
    const params = entry.params || [];
    const classified = classifySql(entry.sql, params);
    assertWritePrivacy(classified, privacyBypass);
    return { classified, params, expectRows: entry.expect_rows ?? null };
  } catch (err) {
    await logAudit('mcp.sql.refused', 'mcp_sql', null, err.message, {
      actorUserType: user.userType,
      actorUserId: user.userId,
      result: 'failure',
      payload: { sql: maskSqlForAudit(String(entry.sql || '')).slice(0, 500) },
    });
    if (place && err?.name === 'McpToolError') {
      throw new McpToolError(`${place}${err.message}`, err.code);
    }
    throw err;
  }
}

function summaryOf(statements, dryRun) {
  const lines = statements.map(({ classified }) =>
    [
      `${classified.kind.toUpperCase()} ${classified.subtype}`,
      classified.tables.length ? `tables: ${classified.tables.join(', ')}` : null,
      dryRun ? 'dry_run' : 'execute',
      !classified.hasWhere ? 'SANS WHERE' : null,
      classified.confirmReasons.includes('unfiltered_where')
        ? 'WHERE non sélectif (toutes les lignes)'
        : null,
      classified.confirmReasons.includes('authz_table') ? 'table d’autorisation' : null,
    ]
      .filter(Boolean)
      .join(' — '),
  );
  return lines.length > 1 ? `${lines.length} instructions : ${lines.join(' ; ')}` : lines[0];
}

/**
 * Exécute une liste d'instructions DML déjà classées : confirmation, plafond, transaction.
 * @param {Array<{ classified: object, params: Array, expectRows: number|null }>} statements
 * @returns {Promise<object>} réponse d'outil (`results`, `affected_rows`, `undo`…) ou demande de
 *   confirmation
 */
async function runStatements(statements, args, ctx, tool) {
  const user = ctx.user;
  const bypass = !!ctx.privacyBypass;
  const dryRun = !!args.dry_run;
  const maxAffected = resolveMaxAffected(args, getMcpConfig());
  const summary = summaryOf(statements, dryRun);

  // Première passe : confirmation pour raisons structurelles (sans WHERE, autorisations).
  const gate = await ensureConfirmed({
    tool,
    args,
    user,
    summary,
    needsConfirm: statements.some((s) => s.classified.requiresConfirm) && !dryRun,
  });
  if (!gate.proceed) return gate.response;

  const opts = { statements, dryRun, maxAffected, user, tool, bypass };
  let confirmationId = gate.confirmationId;
  let done;
  try {
    done = await runDml({ ...opts, confirmed: !!gate.confirmationId || gate.skipped });
  } catch (err) {
    if (err?.code !== 'MCP_SQL_MAX_AFFECTED') throw err;
    // Demande de confirmation avec le nombre de lignes dans le résumé.
    const gate2 = await ensureConfirmed({
      tool,
      args,
      user,
      summary: `${summary} — ${err.affectedRows} ligne(s) > plafond ${maxAffected}`,
      needsConfirm: true,
    });
    if (!gate2.proceed) {
      return {
        ...gate2.response,
        affected_rows_detected: err.affectedRows,
        max_affected_rows: maxAffected,
      };
    }
    confirmationId = gate2.confirmationId;
    done = await runDml({ ...opts, confirmed: true });
  }

  const tables = [...new Set(statements.flatMap((s) => s.classified.tables))].sort();
  if (!dryRun) {
    await logSecurityEvent('mcp.sql.execute', {
      actorUserType: user.userType,
      actorUserId: user.userId,
      targetType: 'mcp_sql',
      targetId: statements.length > 1 ? 'batch' : statements[0].classified.subtype,
      payload: { kind: 'dml', tables, affected_rows: done.total, statements: statements.length },
    });
  }
  const migration = buildBatchMigration(statements.map((s) => s.classified));
  const hints = [...new Set(statements.flatMap((s) => hintsFor(s.classified)))];
  const scrub = (rows) => (rows == null ? rows : scrubSample(rows, bypass));
  return {
    kind: 'dml',
    tables,
    dry_run: dryRun,
    rolled_back: dryRun || undefined,
    affected_rows: done.total,
    results: done.results.map((r) => ({
      ...r,
      sample: scrub(r.sample),
      sample_after: scrub(r.sample_after),
    })),
    ...done.undo,
    avertissements: hints.length ? hints : undefined,
    migration_sql: migration.migration_sql,
    suggested_filename: migration.suggested_filename,
    migration_warnings: migration.warnings,
    migration_reason: migration.reason,
    reminder: migration.migration_sql
      ? 'Verser migration_sql dans migrations/NNN_*.sql par PR.'
      : undefined,
    confirmation_id: confirmationId,
  };
}

/** `foretmap_sql_execute` : une instruction (DML, DDL ou DCL). */
async function sqlExecute(args, ctx) {
  const stmt = await classifyOrLog(args, ctx.user, '', !!ctx.privacyBypass);
  const { classified } = stmt;
  if (classified.kind !== 'dml') {
    const dryRun = !!args.dry_run;
    const gate = await ensureConfirmed({
      tool: TOOL_NAME,
      args,
      user: ctx.user,
      summary: summaryOf([stmt], dryRun),
      needsConfirm: classified.requiresConfirm && !dryRun,
    });
    if (!gate.proceed) return gate.response;
    return {
      ...((await runDdlOrDcl({ classified, dryRun, user: ctx.user })) || {}),
      kind: classified.kind,
      subtype: classified.subtype,
      tables: classified.tables,
      confirmation_id: gate.confirmationId,
    };
  }
  const out = await runStatements([stmt], args, ctx, TOOL_NAME);
  if (!out.results) return out;
  // Une seule instruction : son résultat est remonté à la racine de la réponse.
  const { results, ...rest } = out;
  return { ...rest, ...results[0] };
}

/** `foretmap_sql_batch` : plusieurs INSERT / UPDATE / DELETE, tout ou rien. */
async function sqlBatch(args, ctx) {
  const statements = [];
  for (const [i, entry] of args.statements.entries()) {
    const place = `Instruction ${i + 1} sur ${args.statements.length} : `;
    const stmt = await classifyOrLog(entry, ctx.user, place, !!ctx.privacyBypass);
    if (stmt.classified.kind !== 'dml') {
      throw new McpToolError(
        `${place}un lot n’accepte que INSERT, REPLACE, UPDATE, DELETE (une écriture de structure valide aussitôt la transaction)`,
        'MCP_SQL_WRITE_REJECTED',
      );
    }
    statements.push(stmt);
  }
  return runStatements(statements, args, ctx, 'foretmap_sql_batch');
}

module.exports = {
  MAX_AFFECTED_HARD,
  TOOL_NAME,
  classifyOrLog,
  resolveMaxAffected,
  runStatements,
  sqlBatch,
  sqlExecute,
  withShortLockWait,
};
