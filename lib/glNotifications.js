'use strict';

/**
 * Gnomes & Licornes — notifications gardées par le serveur (migrations 450 et 453,
 * table `gl_notifications`). Rangement commun avec ForetMap : `lib/shared/notificationStore.js`.
 *
 * Seuls les évènements **adressés à un joueur** et **utiles hors séance** sont gardés :
 *  - `badge`         un badge obtenu ou décerné (la nuit, à la clôture, par le prof) ;
 *  - `don`           un camarade lui a offert une page ou des gemmes au Marché ;
 *  - `page_offerte`  une équipe a offert une page à la caravane (l'absent la découvre ainsi) ;
 *  - `lettre`, `mentorat`, `chimere`  le prof a relu, écouté ou validé ce que l'élève a fait ;
 *  - `forum`         le prof a répondu dans un sujet que l'élève a ouvert.
 * Les moments de classe (narration du prof, page lue par le Passeur ou tenue par la caravane,
 * dés, Souffle…) restent dans le direct et le journal de partie.
 *
 * Règles : jamais pour une tablette d'équipe, la projection ou un invité (aucun compte joueur) ;
 * rien quand le module est éteint ; aucun solde, aucune bourse, aucun nom d'élève, aucun texte
 * recopié du prof hors le mot d'un badge ; l'émission part après la transaction, sans être attendue
 * (`fireAndForget`), et une panne ne fait jamais échouer l'action.
 */

const { queryAll, queryOne, execute } = require('../database');
const { emitGlNotificationToPlayers } = require('./realtime');
const { isModuleEnabled } = require('./shared/moduleGate');
const { truncate, fireAndForget, createNotificationStore } = require('./shared/notificationStore');
const { rewardAnnouncementText } = require('./shared/rewardsCore');
const { GL_REWARD_TIERS } = require('./glRewardsCatalog');
const textes = require('./glNotificationTextes');

const DEFAULT_RETENTION_DAYS = 60;
const TITLE_MAX = 200;
const BODY_MAX = 500;

const store = createNotificationStore({
  table: 'gl_notifications',
  ownerColumn: 'player_id',
  columns: 'id, kind, title, body, cible, dedupe_key, read_at, created_at',
  serialize: (row) => ({
    id: String(row.id),
    // Clé stable de l'évènement : un avis local qui porte la même s'efface devant celui-ci.
    key: row.dedupe_key == null ? null : String(row.dedupe_key),
    kind: String(row.kind),
    title: String(row.title),
    body: row.body == null ? '' : String(row.body),
    // Écran à ouvrir (« onglet » ou « onglet#endroit »), `null` s'il n'y a rien à ouvrir.
    cible: row.cible == null ? null : String(row.cible),
    read: row.read_at != null,
    created_at: row.created_at,
  }),
  retentionDays: DEFAULT_RETENTION_DAYS,
  purgeMessage: 'Notifications G&L anciennes purgées',
});

/** Un avis ouvert est lu. `false` : il n'existe pas, ou pas pour ce joueur. */
async function markGlNotificationRead(playerId, id) {
  const result = await execute(
    'UPDATE gl_notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = ? AND player_id = ?',
    [id, playerId],
  );
  return Number(result?.affectedRows) > 0;
}

/** « Vider » : toutes les notifications du joueur. */
async function clearGlNotifications(playerId) {
  const result = await execute('DELETE FROM gl_notifications WHERE player_id = ?', [playerId]);
  return Number(result?.affectedRows) || 0;
}

/**
 * Crée une notification par joueur actif et prévient ses écrans ouverts. À appeler **après** la
 * transaction de l'action.
 * @param {{ playerIds: Array<number|string>, kind: string, title: string, body?: string|null,
 *   cible?: string|null, dedupeKey?: string|null }} params
 * @returns {Promise<{ inserted: number }>}
 */
async function notifyGlPlayers({
  playerIds,
  kind,
  title,
  body = null,
  cible = null,
  dedupeKey = null,
}) {
  const ids = [...new Set((playerIds || []).map(Number))].filter(
    (n) => Number.isInteger(n) && n > 0,
  );
  const titre = truncate(title, TITLE_MAX);
  if (!ids.length || !titre || !kind) return { inserted: 0 };
  if (!(await isModuleEnabled('gl', 'notifications'))) return { inserted: 0 };
  const actifs = await queryAll(
    `SELECT id FROM gl_players WHERE id IN (${ids.map(() => '?').join(', ')}) AND is_active = 1`,
    ids,
  );
  const recus = [];
  // Une ligne par requête : chacune ne verrouille qu'un joueur à la fois (clé étrangère), et ne
  // peut donc pas bloquer une transaction de jeu qui en verrouille plusieurs.
  for (const { id } of actifs) {
    const result = await execute(
      `INSERT IGNORE INTO gl_notifications (player_id, kind, title, body, cible, dedupe_key)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, kind, titre, body ? truncate(body, BODY_MAX) : null, cible, dedupeKey],
    );
    if (Number(result?.affectedRows) > 0) recus.push(id);
  }
  emitGlNotificationToPlayers(recus, { kind });
  return { inserted: recus.length };
}

/** Badges obtenus dans une même action : un seul avis. Rien si le module des badges est éteint. */
async function annoncerBadges(playerId, awarded) {
  const badges = (awarded || []).filter(Boolean);
  const texte = rewardAnnouncementText(badges, { tiers: GL_REWARD_TIERS });
  if (!texte || !(await isModuleEnabled('gl', 'rewards'))) return { inserted: 0 };
  // La note vient du prof ou du jeu (mission secrète, erreur du jour) : elle ne s'attribue pas.
  const mot = badges.length === 1 && badges[0].note ? badges[0].note : null;
  return notifyGlPlayers({
    playerIds: [playerId],
    kind: 'badge',
    title: texte.title,
    body: mot || texte.body,
    cible: 'seuil#badges',
    dedupeKey: `badge:${badges[0].key}`,
  });
}

/** Don au Marché : celui qui reçoit sait quoi, jamais combien il a ni qui a combien. */
async function annoncerDon(receveurId, { feuilletCode = null, gemmes = 0 } = {}) {
  const texte = feuilletCode
    ? textes.donDePage(await titreDePage(feuilletCode))
    : textes.donDeRessources(Number(gemmes) > 0 ? 'des gemmes' : 'des cœurs');
  return notifyGlPlayers({ playerIds: [receveurId], kind: 'don', ...texte });
}

/** Titre d'une page, ou `null` si la page se tait (même règle que le carnet). */
async function titreDePage(feuilletCode) {
  // Chargé à l'appel : `glLoreFeuillets` tire tout le carnet.
  const { pagesSansTitre } = require('./glLoreFeuillets');
  if ((await pagesSansTitre({ queryAll })).has(String(feuilletCode))) return null;
  const page = await queryOne(
    'SELECT titre FROM gl_lore_feuillets WHERE feuillet_code = ? LIMIT 1',
    [feuilletCode],
  );
  return page?.titre || null;
}

/** Page offerte à la caravane : les élèves de la partie qui viennent de la recevoir, absents compris. */
async function annoncerPageOfferte(gameId, { feuilletCode, titre = null, equipe = null }) {
  const rows = await queryAll(
    `SELECT DISTINCT tm.player_id
       FROM gl_team_members tm
       JOIN gl_player_feuillet_states s ON s.player_id = tm.player_id
      WHERE tm.game_id = ? AND s.feuillet_code = ? AND s.acquired_via = 'offerte'`,
    [gameId, feuilletCode],
  );
  return notifyGlPlayers({
    playerIds: rows.map((r) => r.player_id),
    kind: 'page_offerte',
    ...textes.pageOfferte({ titre, equipe }),
    dedupeKey: truncate(`page_offerte:${gameId}:${feuilletCode}`, 120),
  });
}

async function annoncerReponseDuProf(playerId, kind, statut) {
  const texte = textes.REPONSES_DU_PROF[`${kind}:${statut}`];
  if (!texte || !playerId) return { inserted: 0 };
  return notifyGlPlayers({ playerIds: [playerId], kind, ...texte });
}

/** Le prof a répondu dans un sujet du forum : seul l'élève qui l'a ouvert est prévenu. */
async function annoncerReponseForum(threadId, postId) {
  const sujet = await queryOne(
    `SELECT title, author_user_id FROM gl_forum_threads
      WHERE id = ? AND is_deleted = 0 AND author_user_type = 'gl_player' LIMIT 1`,
    [threadId],
  );
  if (!sujet) return { inserted: 0 };
  return notifyGlPlayers({
    playerIds: [sujet.author_user_id],
    kind: 'forum',
    ...textes.reponseForum(sujet.title),
    dedupeKey: `forum:${postId}`,
  });
}

module.exports = {
  DEFAULT_RETENTION_DAYS,
  fireAndForget,
  notifyGlPlayers,
  listGlNotifications: store.list,
  markGlNotificationRead,
  markAllGlNotificationsRead: store.markAllRead,
  clearGlNotifications,
  purgeOldGlNotifications: store.purgeOld,
  annoncerBadges,
  annoncerDon,
  annoncerPageOfferte,
  annoncerReponseDuProf,
  annoncerReponseForum,
};
