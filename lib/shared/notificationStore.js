'use strict';

/**
 * Rangement des notifications adressées à un compte, commun aux deux produits : ForetMap
 * (`lib/notifications.js`, table `notifications`) et Gnomes & Licornes (`lib/glNotifications.js`,
 * table `gl_notifications`). Lecture, « tout marquer lu » et purge ne diffèrent que
 * par la table et la colonne du compte. L'écriture reste à chaque produit : destinataires, cible
 * et temps réel n'ont rien de commun.
 *
 * `table`, `ownerColumn` et `columns` viennent du code, jamais d'une requête.
 */

const database = require('../../database');
const logger = require('../logger');

const DEFAULT_LIST_LIMIT = 30;
const MAX_LIST_LIMIT = 100;

function truncate(value, max) {
  const text = String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/**
 * Lance une notification sans l'attendre ; toute erreur est journalisée, jamais propagée : elle
 * ne fait jamais échouer l'action de l'élève ou du prof.
 */
function fireAndForget(fn, context = {}) {
  Promise.resolve()
    .then(fn)
    .catch((err) => logger.warn({ err, ...context }, 'Notification métier non émise'));
}

function normalizeListLimit(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIST_LIMIT;
  return Math.min(parsed, MAX_LIST_LIMIT);
}

/**
 * @param {{ table: string, ownerColumn: string, columns: string, serialize: (row: object) => object,
 *   retentionDays: number, purgeMessage: string }} config
 */
function createNotificationStore(config) {
  const { table, ownerColumn, columns, serialize, retentionDays, purgeMessage } = config;

  /**
   * Notifications d'un compte, de la plus récente à la plus ancienne. `before` (id) pagine.
   * @returns {Promise<{ items: object[], unread_count: number }>}
   */
  async function list(ownerId, { limit, before } = {}) {
    const beforeId = parseInt(before, 10);
    const params = [ownerId];
    let beforeClause = '';
    if (Number.isFinite(beforeId) && beforeId > 0) {
      beforeClause = 'AND id < ?';
      params.push(String(beforeId));
    }
    // LIMIT en chaîne : mysql2 encode un nombre JS en DOUBLE, refusé par MySQL pour LIMIT.
    params.push(String(normalizeListLimit(limit)));
    const rows = await database.queryAll(
      `SELECT ${columns} FROM ${table}
        WHERE ${ownerColumn} = ? ${beforeClause}
        ORDER BY id DESC
        LIMIT ?`,
      params,
    );
    const unread = await database.queryOne(
      `SELECT COUNT(*) AS c FROM ${table} WHERE ${ownerColumn} = ? AND read_at IS NULL`,
      [ownerId],
    );
    return { items: rows.map(serialize), unread_count: Number(unread?.c || 0) };
  }

  async function markAllRead(ownerId) {
    const result = await database.execute(
      `UPDATE ${table} SET read_at = NOW() WHERE ${ownerColumn} = ? AND read_at IS NULL`,
      [ownerId],
    );
    return Number(result?.affectedRows) || 0;
  }

  /** Purge quotidienne : les notifications plus anciennes que la rétention sont supprimées. */
  async function purgeOld(opts = {}) {
    const db = opts.db || database;
    const days = Math.max(1, Math.floor(Number(opts.olderThanDays) || retentionDays));
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await db.execute(`DELETE FROM ${table} WHERE created_at < ?`, [cutoff]);
    const purged = Number(result?.affectedRows) || 0;
    if (purged > 0) logger.info({ purged, days }, purgeMessage);
    return { purged, days };
  }

  return Object.freeze({ list, markAllRead, purgeOld });
}

module.exports = { truncate, fireAndForget, createNotificationStore };
