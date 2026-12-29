'use strict';

/**
 * Remet à l'heure les dates lues en base, à la sortie du connecteur.
 *
 * Les colonnes écrites par `NOW()` portent l'heure **locale** du serveur SQL, mais mysql2 les relit
 * comme de l'UTC (pool `timezone: 'Z'`) : en production, « 15:38Z » pour 14:38 UTC (constat F5
 * de `docs/AUDIT_MCP_GL_2026-12-29.md`). Corriger la base entière est une décision à part ; ici, on
 * ne touche ni aux données ni au moteur, seulement à ce que le connecteur affiche.
 *
 * MySQL fait la conversion (`CONVERT_TZ` depuis le fuseau de la session) : l'heure d'été suit
 * d'elle-même. Les charges d'évènements (`payload`) sont écrites par Node, déjà en UTC : ignorées.
 */

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const CLES_DEJA_UTC = new Set(['payload']);
const LOT = 200;

function estDate(v) {
  return v instanceof Date ? !Number.isNaN(v.getTime()) : typeof v === 'string' && ISO_RE.test(v);
}

const cleDe = (v) => (v instanceof Date ? v.toISOString() : v);

function parcourir(valeur, surDate) {
  if (estDate(valeur)) return surDate(cleDe(valeur));
  if (Array.isArray(valeur)) return valeur.map((v) => parcourir(v, surDate));
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    return Object.fromEntries(
      Object.entries(valeur).map(([k, v]) => [k, CLES_DEJA_UTC.has(k) ? v : parcourir(v, surDate)]),
    );
  }
  return valeur;
}

/**
 * Copie de `sortie` avec ses dates en vrai UTC (chaînes ISO). Une conversion impossible laisse la
 * date telle quelle.
 * @param {{ queryOne: (sql: string, params: unknown[]) => Promise<object|null> }} db même
 *   connexion que la lecture : le fuseau de sa session est celui de `NOW()`
 * @param {object} sortie
 */
async function heuresVraies(db, sortie) {
  const vues = new Set();
  parcourir(sortie, (iso) => {
    vues.add(iso);
    return iso;
  });
  if (!vues.size) return sortie;
  const dates = [...vues];
  const vraies = new Map();
  for (let i = 0; i < dates.length; i += LOT) {
    const lot = dates.slice(i, i + LOT);
    const colonnes = lot.map(
      (_, j) => `CONVERT_TZ(CAST(? AS DATETIME(3)), @@session.time_zone, '+00:00') AS d${j}`,
    );
    const row = await db.queryOne(
      `SELECT ${colonnes.join(', ')}`,
      lot.map((iso) => iso.slice(0, 23).replace('T', ' ').replace('Z', '')),
    );
    lot.forEach((iso, j) => {
      const v = row?.[`d${j}`];
      if (v != null) vraies.set(iso, new Date(v instanceof Date ? v : `${v}Z`).toISOString());
    });
  }
  return parcourir(sortie, (iso) => vraies.get(iso) || iso);
}

module.exports = { heuresVraies };
