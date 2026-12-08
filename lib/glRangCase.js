'use strict';

/**
 * Rang des zones de chasse sur le chemin d'un chapitre (audit G&L du 03/12/2026, C29, option B).
 *
 * `gl_chasse_zones.rang_case` vaut l'index, dans `sortMarkersByPath` (ordre `order_index` puis
 * `id`), du repère le plus proche du centre de la zone (`nearestMarkerRank`). Il est lu par le
 * voile (`lib/glVoile.js`) et la page témoin (`lib/glEscalier.js`). Avant ce module, il n'était
 * écrit que par la synchronisation du catalogue, « Revenir au contour » et le tracé : créer,
 * supprimer, réordonner ou déplacer une case laissait les rangs décalés.
 *
 * `recalculerRangsCasesTx` est appelé dans la transaction de chaque geste sur les repères
 * (création, modification de position ou d'ordre, suppression) et à la fin d'une
 * resynchronisation des repères par l'import. Il ne touche ni la géométrie ni
 * `polygone_modifie_at` : une zone dessinée à la main garde son tracé, seul son rang suit.
 *
 * Ce module porte aussi la reconnaissance d'un changement de STRUCTURE du chemin (camp ajouté
 * ou supprimé, ordre changé, case insérée ou supprimée au milieu) : la route demande alors
 * confirmation quand une partie `live` ou `paused` utilise le chapitre (409 `CHEMIN_EN_JEU`).
 */

const { sortMarkersByPath } = require('./shared/glBoardPathCore');
const { nearestMarkerRank } = require('./glTenirImport');

/** Changements de structure reconnus (valeur du champ `changement` du 409). */
const CHANGEMENTS_CHEMIN = Object.freeze([
  'camp_ajoute',
  'camp_supprime',
  'ordre',
  'insertion',
  'suppression',
]);

/**
 * Rangs des zones à centre connu, pur.
 * @param {Array<{ id: number, x_pct: number, y_pct: number, order_index?: number }>} markers
 * @param {Array<{ id: number, centre_x: number|null, centre_y: number|null }>} zones
 * @returns {Array<{ id: number, rang: number|null }>} une entrée par zone à centre non nul ;
 *   liste vide si le chapitre n'a aucun repère (rangs inchangés, § 13.4 point 9).
 */
function rangsCases(markers, zones) {
  const list = Array.isArray(markers) ? markers : [];
  if (list.length === 0) return [];
  const out = [];
  for (const z of Array.isArray(zones) ? zones : []) {
    if (z?.centre_x == null || z?.centre_y == null) continue;
    const x = Number(z.centre_x);
    const y = Number(z.centre_y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({ id: Number(z.id), rang: nearestMarkerRank(list, { x, y }) });
  }
  return out;
}

/**
 * Recalcule `rang_case` des zones d'un chapitre, dans la transaction de l'appelant.
 * N'écrit que les zones dont le rang change. Ne verrouille pas le chapitre : l'appelant l'a
 * fait d'abord (ordre des verrous : chapitre, repères, équipes, zones).
 * @param {{ queryAll: Function, execute: Function }} db
 * @param {number} chapterId
 * @returns {Promise<number>} nombre de zones réécrites
 */
async function recalculerRangsCasesTx(db, chapterId) {
  const id = Number(chapterId);
  if (!Number.isFinite(id) || id <= 0) return 0;
  const markers = await db.queryAll(
    'SELECT id, x_pct, y_pct, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
    [id],
  );
  if (!markers || markers.length === 0) return 0;
  const zones = await db.queryAll(
    `SELECT id, centre_x, centre_y, rang_case FROM gl_chasse_zones
      WHERE chapter_id = ? AND centre_x IS NOT NULL AND centre_y IS NOT NULL
      ORDER BY id ASC FOR UPDATE`,
    [id],
  );
  const actuels = new Map(
    (zones || []).map((z) => [Number(z.id), z.rang_case == null ? null : Number(z.rang_case)]),
  );
  let ecrites = 0;
  for (const { id: zoneId, rang } of rangsCases(markers, zones)) {
    if (actuels.get(zoneId) === rang) continue;
    await db.execute('UPDATE gl_chasse_zones SET rang_case = ?, updated_at = NOW() WHERE id = ?', [
      rang,
      zoneId,
    ]);
    ecrites += 1;
  }
  return ecrites;
}

/** Suite des identifiants du chemin, dans l'ordre de jeu. */
function idsDuChemin(markers) {
  return sortMarkersByPath(Array.isArray(markers) ? markers : []).map((m) => Number(m.id));
}

/**
 * Changement de structure d'une création (ou d'une duplication) : `camp_ajoute` si la case
 * devient la dernière, `insertion` sinon ; `null` dans un chapitre vide.
 * L'identifiant de la nouvelle case est plus grand que tous les autres (auto-incrément) : à
 * `order_index` égal, elle se range après.
 */
function changementCreation(markers, orderIndex) {
  const list = Array.isArray(markers) ? markers : [];
  if (list.length === 0) return null;
  const nouveau = { id: Number.MAX_SAFE_INTEGER, order_index: Number(orderIndex) || 0 };
  const apres = idsDuChemin([...list, nouveau]);
  return apres[apres.length - 1] === nouveau.id ? 'camp_ajoute' : 'insertion';
}

/** Changement d'une suppression : `camp_supprime` (dernière case) ou `suppression`. */
function changementSuppression(markers, markerId) {
  const avant = idsDuChemin(markers);
  const id = Number(markerId);
  if (!avant.includes(id)) return null;
  return avant[avant.length - 1] === id ? 'camp_supprime' : 'suppression';
}

/**
 * Changement d'un `PUT` d'`orderIndex` : `ordre` si la suite des identifiants change, `null`
 * sinon (le studio renvoie `orderIndex` à chaque enregistrement).
 */
function changementOrdre(markers, markerId, orderIndex) {
  const list = Array.isArray(markers) ? markers : [];
  const id = Number(markerId);
  const avant = idsDuChemin(list);
  const apres = idsDuChemin(
    list.map((m) =>
      Number(m.id) === id
        ? { ...m, order_index: Number(orderIndex) || 0, orderIndex: undefined }
        : m,
    ),
  );
  return avant.join(',') === apres.join(',') ? null : 'ordre';
}

/** Message du 409 `CHEMIN_EN_JEU`, selon le changement. */
function messageCheminEnJeu(changement) {
  switch (changement) {
    case 'camp_ajoute':
      return 'Une partie en cours utilise ce chemin : la nouvelle case deviendra le camp, et les équipes déjà arrivées en repartiront.';
    case 'camp_supprime':
      return 'Une partie en cours utilise ce chemin : la case d’avant deviendra le camp, et les équipes qui y sont y entreront sans arrivée.';
    case 'ordre':
      return 'Une partie en cours utilise ce chemin : l’ordre des cases changera pour les équipes.';
    default:
      return 'Une partie utilise ce chapitre : les équipes plus loin changeront de numéro de case.';
  }
}

/** Parties `live` ou `paused` qui utilisent le chapitre (format du 409 `CHEMIN_EN_JEU`). */
async function partiesEnJeuTx(db, chapterId) {
  const rows = await db.queryAll(
    `SELECT id, name, status FROM gl_games
      WHERE chapter_id = ? AND status IN ('live', 'paused')
      ORDER BY id ASC`,
    [Number(chapterId)],
  );
  return (rows || []).map((r) => ({
    gameId: Number(r.id),
    gameName: r.name,
    gameStatus: String(r.status),
  }));
}

module.exports = {
  CHANGEMENTS_CHEMIN,
  rangsCases,
  recalculerRangsCasesTx,
  idsDuChemin,
  changementCreation,
  changementSuppression,
  changementOrdre,
  messageCheminEnJeu,
  partiesEnJeuTx,
};
