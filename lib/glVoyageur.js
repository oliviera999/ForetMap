'use strict';

/**
 * Le voyageur — progression personnelle d'un joueur G&L, indépendante de l'équipe et de
 * l'action du professeur (audit `docs/AUDIT_EXPERIENCE_JOUEUR_GL_2026-10-03.md`, § 10–11).
 *
 * Deux regards, tirés du « pacte du seuil » (`docs/reference/gl/lore-deux-peuples.md`) :
 * - **proche** (gnome, observation) : espèces, glossaire scientifique, écosystèmes, QCM biomes ;
 * - **loin** (licorne, récit) : lexique lore, feuillets trouvés et lus, pages du monde,
 *   QCM lore, articles de « Mon journal » (plafonnés).
 *
 * Le niveau est CALCULÉ à chaque lecture à partir de tables existantes : aucune table de points,
 * aucune monnaie. Acquis, réponses justes et feuillets sont durables ; les points du journal
 * suivent les articles présents (un article supprimé ou vidé ne compte plus). Seule la consommation des sorts du grimoire est stockée
 * (`gl_voyageur_spell_uses`, migration 317).
 */

const { resolveGlPlayerActiveMembership } = require('./glPlayerMembership');
const { resolveResourceTitle } = require('./glLearnableResources');
const { SOURCES_RECUES_SQL, upsertPlayerFeuilletState } = require('./glLoreFeuillets');
const { getGlModulesSettings } = require('./glSettings');
const { readPresentationLayout } = require('./qcmChoices');
const { countWrittenJournalChars } = require('./shared/journalCore');

const READER_TYPE = 'gl_player';

/** Points nécessaires pour passer d'un niveau au suivant : 5, 10, 15, 20… (cumul 0, 5, 15, 30…). */
const LEVEL_STEP_POINTS = 5;
/** Points à regagner, après un lancer, pour recharger un sort. */
const SPELL_RECHARGE_POINTS = 5;
/** Articles du journal comptés au plus par semaine (on récompense l'écriture, pas le remplissage). */
const JOURNAL_ARTICLES_PER_WEEK = 2;
/** Longueur minimale d'un article pour qu'il compte, en caractères écrits par l'élève. */
const JOURNAL_MIN_CHARS = 40;

const STAGES = Object.freeze([
  { name: 'Graine', emoji: '🌰' },
  { name: 'Pousse', emoji: '🌱' },
  { name: 'Tige', emoji: '🌿' },
  { name: 'Arbrisseau', emoji: '🪴' },
  { name: 'Arbre', emoji: '🌳' },
  { name: 'Bosquet', emoji: '🌲' },
  { name: 'Forêt', emoji: '🏞️' },
  { name: 'Forêt ancienne', emoji: '🌌' },
]);

const AFFINITIES = Object.freeze({
  eveil: { key: 'eveil', label: 'Regard qui s’éveille', emoji: '👁️' },
  proche: { key: 'proche', label: 'Regard du proche', emoji: '🍄' },
  loin: { key: 'loin', label: 'Regard du loin', emoji: '🦄' },
  pacte: { key: 'pacte', label: 'Pacte du seuil', emoji: '🌗' },
});

/** Sources comptées dans chaque regard (clé → libellé affiché). */
const REGARD_SOURCES = Object.freeze({
  proche: [
    { key: 'species', label: 'Espèces étudiées' },
    { key: 'glossary', label: 'Termes du glossaire scientifique' },
    { key: 'ecosystem', label: 'Écosystèmes explorés' },
    { key: 'qcm', label: 'Questions des biomes réussies' },
    { key: 'defi', label: 'Défis de la Trame réussis' },
  ],
  loin: [
    { key: 'feuillets_found', label: 'Pages trouvées' },
    { key: 'feuillet', label: 'Pages lues' },
    { key: 'lore_glossary', label: 'Termes du lexique lore' },
    { key: 'content_page', label: 'Pages du monde lues' },
    { key: 'qcm_lore', label: 'Questions du lore réussies' },
    { key: 'journal', label: 'Articles de « Mon journal »' },
  ],
});

/**
 * Grimoire du voyageur : sorts personnels, hors chapitre, lançables à tout moment.
 * Chaque effet est borné et codé ici : aucun arbitrage du MJ n'est nécessaire.
 */
// « Tenir à deux » v2 (spec § 10) : niveaux 1 à 6, **un usage par chapitre** (la recharge par
// points a disparu, cf. docs/EVOLUTION.md) ; Messager reste réservé aux Deux Caravanes.
// Ensemble unifié (M23) : la Plume (niveau 5) est sortie — une page d'élève passe par le sort
// Lettre. « Seconde chance » n'est au grimoire que si un délai d'attente est en vigueur
// (`gameplay.tenir_delai_fiche_secondes` > 0) **et** qu'une fiche attend vraiment.
const VOYAGEUR_SPELLS = Object.freeze([
  {
    code: 'seconde_chance',
    name: 'Seconde chance',
    emoji: '🔁',
    regard: 'proche',
    levelRequired: 1,
    targetKind: 'cooldown',
    description: 'Après un « pas encore » sur une fiche, tu peux réessayer tout de suite.',
    emptyTargets: 'Aucune fiche n’est en attente : rien à lever pour l’instant.',
  },
  {
    code: 'loupe',
    name: 'Loupe',
    emoji: '🔍',
    regard: 'proche',
    levelRequired: 2,
    targetKind: 'qcm',
    description:
      'Quand tu réponds à la question d’une fiche, d’un mot ou d’une page, la Loupe écarte un choix qui n’est pas le bon. Elle ne donne jamais la réponse : il en reste toujours au moins deux.',
    emptyTargets:
      'La Loupe se lance depuis la question d’une fiche, d’un mot ou d’une page : cherche le bouton 🔍 Loupe.',
  },
  {
    code: 'memoire',
    name: 'Mémoire',
    emoji: '🪶',
    regard: 'loin',
    levelRequired: 3,
    targetKind: 'feuillet',
    description: 'Rend lisible une de tes pages qui a pâli.',
    emptyTargets: 'Aucune de tes pages n’a pâli.',
  },
  {
    code: 'flair',
    name: 'Flair',
    emoji: '🐾',
    regard: 'proche',
    levelRequired: 4,
    targetKind: 'fouille',
    description:
      'Une fouille à toi, en veillée : le paysage te dit froid, tiède ou chaud, sans question ; ton empreinte reste visible de la caravane.',
    emptyTargets: 'Le Flair se lance depuis le paysage, en veillée (bouton Fouiller).',
  },
  {
    code: 'messager',
    name: 'Messager',
    emoji: '📜',
    regard: 'loin',
    levelRequired: 6,
    targetKind: 'messager',
    perimetre: 'hors_perimetre',
    description: 'Réservé aux Deux Caravanes.',
    emptyTargets: 'Réservé aux Deux Caravanes.',
  },
]);

/** Regard nourri par chaque source (miroir de REGARD_SOURCES), pour le « +1 » immédiat. */
const GAIN_REGARD_BY_SOURCE = Object.freeze(
  Object.fromEntries(
    Object.entries(REGARD_SOURCES).flatMap(([regard, sources]) =>
      sources.map((src) => [src.key, regard]),
    ),
  ),
);

/**
 * Gain immédiat à renvoyer au client (`voyageurGain`) après un geste qui vient de faire
 * grandir le voyageur : `{ proche, loin }` (points gagnés), ou null si rien à montrer
 * (pas un joueur, module éteint, source non comptée).
 * @param {object} glAuth
 * @param {string[]} sources clés de REGARD_SOURCES réellement gagnées par ce geste
 */
async function voyageurGainFor(glAuth, sources = []) {
  if (String(glAuth?.userType || '') !== 'gl_player') return null;
  const gain = { proche: 0, loin: 0 };
  for (const source of sources) {
    const regard = GAIN_REGARD_BY_SOURCE[source];
    if (regard) gain[regard] += 1;
  }
  if (!gain.proche && !gain.loin) return null;
  try {
    const modules = await getGlModulesSettings();
    if (!modules.voyageurEnabled) return null;
  } catch (_err) {
    return null;
  }
  return gain;
}

/**
 * Gestes de mascotte (S6) : débloqués par le niveau du JOUEUR, joués par la mascotte de son
 * ÉQUIPE actuelle (la mascotte reste celle de l'équipe). Effet purement visuel, côté client.
 */
const MASCOT_GESTURES = Object.freeze([
  {
    code: 'salut',
    name: 'Saluer',
    emoji: '👋',
    levelRequired: 5,
    bubble: { gnome: 'Bonjour, voyageur !', unicorn: 'Salut à toi, voyageur !' },
  },
  {
    code: 'danse',
    name: 'Danser',
    emoji: '🎶',
    levelRequired: 6,
    bubble: { gnome: 'Une danse des racines !', unicorn: 'Une ronde dans le vent !' },
  },
  {
    code: 'cri',
    name: 'Cri du peuple',
    emoji: '📣',
    levelRequired: 7,
    bubble: { gnome: 'Par le bas, on retrouve !', unicorn: 'Par le haut, on se souvient !' },
  },
]);

function buildGestures(level) {
  return MASCOT_GESTURES.map((g) => ({ ...g, unlocked: level >= g.levelRequired }));
}

const SPELL_BY_CODE = new Map(VOYAGEUR_SPELLS.map((s) => [s.code, s]));

function makeError(code, status, message) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

/** Points cumulés requis pour atteindre `level` (niveau 1 = 0 point). */
function pointsForLevel(level) {
  const n = Math.max(1, Math.trunc(Number(level) || 1));
  return (LEVEL_STEP_POINTS * n * (n - 1)) / 2;
}

/** Niveau atteint avec `points` (≥ 1). */
function levelForPoints(points) {
  const p = Math.max(0, Math.trunc(Number(points) || 0));
  let level = 1;
  while (pointsForLevel(level + 1) <= p) level += 1;
  return level;
}

function stageForLevel(level) {
  const idx = Math.min(STAGES.length - 1, Math.max(0, Math.trunc(level) - 1));
  return STAGES[idx];
}

/** Penchant : éveil tant que peu de points, sinon proche / loin / pacte selon la part. */
function affinityFor(prochePoints, loinPoints) {
  const total = prochePoints + loinPoints;
  if (total < 6) return AFFINITIES.eveil;
  const share = prochePoints / total;
  if (share >= 0.6) return AFFINITIES.proche;
  if (share <= 0.4) return AFFINITIES.loin;
  return AFFINITIES.pacte;
}

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/**
 * Compte du journal de plusieurs joueurs (source `journal` du regard du loin) : par semaine
 * (`YEARWEEK(created_at, 3)`), au plus `JOURNAL_ARTICLES_PER_WEEK` articles d'au moins
 * `JOURNAL_MIN_CHARS` caractères **écrits par l'élève** (`countWrittenJournalChars` : ni balise,
 * ni image, ni encart). `CHAR_LENGTH`, toujours supérieur ou égal, écarte les articles trop courts
 * sans les lire. Source unique des comptes d'un joueur et d'une classe.
 * @returns {Promise<Map<number, number>>} joueurs sans article compté absents
 */
async function loadJournalCounts(db, playerIds) {
  const rows = await db.queryAll(
    `SELECT player_id, YEARWEEK(created_at, 3) AS wk, body_markdown
       FROM gl_player_journal_articles
      WHERE player_id IN (${playerIds.map(() => '?').join(', ')}) AND CHAR_LENGTH(body_markdown) >= ?`,
    [...playerIds, JOURNAL_MIN_CHARS],
  );
  const byWeek = new Map();
  const totals = new Map();
  for (const row of rows || []) {
    const week = `${row.player_id}|${row.wk}`;
    const counted = byWeek.get(week) || 0;
    if (counted >= JOURNAL_ARTICLES_PER_WEEK) continue;
    if (countWrittenJournalChars(row.body_markdown) < JOURNAL_MIN_CHARS) continue;
    byWeek.set(week, counted + 1);
    const id = Number(row.player_id);
    totals.set(id, (totals.get(id) || 0) + 1);
  }
  return totals;
}

/**
 * Compte du journal d'un joueur. Lu avant et après l'enregistrement d'un article pour savoir
 * s'il vient de compter (`voyageurGain`).
 */
async function loadJournalCount(db, playerId) {
  const id = Number(playerId);
  return (await loadJournalCounts(db, [id])).get(id) || 0;
}

/** Comptes bruts par source, tirés des tables existantes. */
async function loadVoyageurCounts(db, playerId) {
  const readerId = String(playerId);
  const [acks, qcm, feuillets, journal] = await Promise.all([
    db.queryAll(
      `SELECT target_type, COUNT(*) AS cnt
         FROM gl_learning_acknowledgements
        WHERE reader_user_type = ? AND reader_user_id = ?
        GROUP BY target_type`,
      [READER_TYPE, readerId],
    ),
    db.queryAll(
      `SELECT question_dataset, COUNT(DISTINCT question_code) AS cnt
         FROM gl_qcm_attempts
        WHERE reader_user_type = ? AND reader_user_id = ? AND is_correct = 1
        GROUP BY question_dataset`,
      [READER_TYPE, readerId],
    ),
    db.queryOne(
      `SELECT COUNT(*) AS cnt
         FROM gl_player_feuillet_states
        WHERE player_id = ? AND status IN ('discovered', 'read', 'held', 'effaced')
          AND acquired_via NOT IN ${SOURCES_RECUES_SQL}`,
      [Number(playerId)],
    ),
    loadJournalCount(db, playerId),
  ]);
  const counts = {};
  for (const row of acks || []) counts[String(row.target_type)] = toCount(row.cnt);
  for (const row of qcm || []) counts[String(row.question_dataset)] = toCount(row.cnt);
  counts.feuillets_found = toCount(feuillets?.cnt);
  counts.journal = journal;
  // Défis de la Trame (lot 3) : un point de regard par unité réussie, seul ou avec son équipe.
  try {
    const defis = await db.queryOne(
      'SELECT COUNT(DISTINCT type, unite) AS cnt FROM gl_trame_reussites WHERE player_id = ?',
      [Number(playerId)],
    );
    counts.defi = toCount(defis?.cnt);
  } catch (_) {
    counts.defi = 0;
  }
  return counts;
}

/**
 * Comptes de toute une liste de joueurs (S5, statistiques de classe du MJ) : quatre requêtes
 * groupées, jamais une par élève. @returns {Promise<Map<number, object>>}
 */
async function loadVoyageurCountsForPlayers(db, playerIds = []) {
  const ids = [...new Set(playerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const out = new Map(ids.map((id) => [id, {}]));
  if (!ids.length) return out;
  const marks = ids.map(() => '?').join(', ');
  const readerIds = ids.map(String);
  const [acks, qcm, feuillets, journal] = await Promise.all([
    db.queryAll(
      `SELECT reader_user_id, target_type, COUNT(*) AS cnt
         FROM gl_learning_acknowledgements
        WHERE reader_user_type = ? AND reader_user_id IN (${marks})
        GROUP BY reader_user_id, target_type`,
      [READER_TYPE, ...readerIds],
    ),
    db.queryAll(
      `SELECT reader_user_id, question_dataset, COUNT(DISTINCT question_code) AS cnt
         FROM gl_qcm_attempts
        WHERE reader_user_type = ? AND reader_user_id IN (${marks}) AND is_correct = 1
        GROUP BY reader_user_id, question_dataset`,
      [READER_TYPE, ...readerIds],
    ),
    db.queryAll(
      `SELECT player_id, COUNT(*) AS cnt
         FROM gl_player_feuillet_states
        WHERE player_id IN (${marks}) AND status IN ('discovered', 'read', 'held', 'effaced')
          AND acquired_via NOT IN ${SOURCES_RECUES_SQL}
        GROUP BY player_id`,
      ids,
    ),
    loadJournalCounts(db, ids),
  ]);
  const bucket = (id) => out.get(Number(id));
  for (const r of acks || []) {
    const b = bucket(r.reader_user_id);
    if (b) b[String(r.target_type)] = toCount(r.cnt);
  }
  for (const r of qcm || []) {
    const b = bucket(r.reader_user_id);
    if (b) b[String(r.question_dataset)] = toCount(r.cnt);
  }
  for (const r of feuillets || []) {
    const b = bucket(r.player_id);
    if (b) b.feuillets_found = toCount(r.cnt);
  }
  for (const [id, cnt] of journal) {
    const b = bucket(id);
    if (b) b.journal = cnt;
  }
  try {
    const defis = await db.queryAll(
      `SELECT player_id, COUNT(DISTINCT type, unite) AS cnt FROM gl_trame_reussites
        WHERE player_id IN (${marks}) GROUP BY player_id`,
      ids,
    );
    for (const r of defis || []) {
      const b = bucket(r.player_id);
      if (b) b.defi = toCount(r.cnt);
    }
  } catch (_) {
    /* table absente : aucun défi compté */
  }
  return out;
}

/** Résumé compact du voyageur pour une ligne de statistiques de classe. */
function summarizeVoyageur(counts) {
  const p = buildVoyageurProgress(counts);
  return {
    level: p.level,
    points: p.points,
    stage: p.stage,
    affinity: p.affinity,
    proche: p.regards.proche.points,
    loin: p.regards.loin.points,
  };
}

/** Vue du niveau à partir des comptes (pure, testable sans base). */
function buildVoyageurProgress(counts = {}) {
  const regards = {};
  for (const regard of ['proche', 'loin']) {
    const sources = REGARD_SOURCES[regard].map((src) => ({
      key: src.key,
      label: src.label,
      count: toCount(counts[src.key]),
    }));
    regards[regard] = {
      points: sources.reduce((sum, s) => sum + s.count, 0),
      sources,
    };
  }
  const points = regards.proche.points + regards.loin.points;
  const level = levelForPoints(points);
  const levelStart = pointsForLevel(level);
  const nextLevelAt = pointsForLevel(level + 1);
  return {
    points,
    level,
    stage: stageForLevel(level),
    affinity: affinityFor(regards.proche.points, regards.loin.points),
    levelStart,
    nextLevelAt,
    pointsToNextLevel: nextLevelAt - points,
    regards,
  };
}

/** État d'un sort du grimoire pour un joueur (pur). */
function buildSpellState(spell, { level, points, useRow, currentGameId = null }) {
  const unlocked = level >= spell.levelRequired;
  const usesCount = toCount(useRow?.uses_count);
  // Un usage par chapitre : rechargé dès que la partie en cours n'est plus celle du dernier usage.
  const lastGameId = useRow?.last_used_game_id != null ? Number(useRow.last_used_game_id) : null;
  const usedThisChapter =
    usesCount > 0 && currentGameId != null && lastGameId != null && lastGameId === currentGameId;
  const horsPerimetre = spell.perimetre === 'hors_perimetre';
  // Sans traversée en cours, « un usage par chapitre » n'a pas de chapitre : le sort attend.
  const horsExpedition = currentGameId == null;
  const charged = unlocked && !usedThisChapter && !horsPerimetre;
  return {
    code: spell.code,
    name: spell.name,
    emoji: spell.emoji,
    regard: spell.regard,
    levelRequired: spell.levelRequired,
    description: spell.description,
    targetKind: spell.targetKind,
    perimetre: spell.perimetre || 'inclus',
    unlocked,
    charged,
    horsExpedition,
    usesCount,
    usedThisChapter,
    pointsToRecharge: 0,
    // Compat : `points` reste exposé pour l'affichage du niveau.
    points,
  };
}

async function loadSpellUses(db, playerId) {
  const rows = await db.queryAll(
    `SELECT spell_code, uses_count, last_used_points, last_used_game_id
       FROM gl_voyageur_spell_uses
      WHERE player_id = ?`,
    [Number(playerId)],
  );
  return new Map((rows || []).map((r) => [String(r.spell_code), r]));
}

/** Expédition en cours : partie et équipe actives du joueur, ou null. */
async function loadExpedition(db, playerId) {
  const membership = await resolveGlPlayerActiveMembership(playerId, { queryOne: db.queryOne });
  if (!membership?.gameId || !membership?.teamId) return null;
  const row = await db.queryOne(
    `SELECT g.id AS game_id, g.name AS game_name, g.status AS game_status, g.tenir_profil,
            c.title AS chapter_title, c.plateau_number AS chapter_plateau,
            t.id AS team_id, t.name AS team_name, t.type AS team_type,
            t.mascot_id, t.color
       FROM gl_games g
       JOIN gl_teams t ON t.game_id = g.id
       LEFT JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE g.id = ? AND t.id = ?
      LIMIT 1`,
    [membership.gameId, membership.teamId],
  );
  if (!row) return null;
  const mates = await db.queryAll(
    `SELECT p.pseudo
       FROM gl_team_members tm
       JOIN gl_players p ON p.id = tm.player_id
      WHERE tm.game_id = ? AND tm.team_id = ? AND tm.player_id <> ? AND p.is_active = 1
      ORDER BY p.pseudo ASC
      LIMIT 12`,
    [membership.gameId, membership.teamId, Number(playerId)],
  );
  // Partie « Tenir à deux » : le Seuil n'y propose les défis de la Trame que dans ce cas.
  const { getGameplaySettings } = require('./glSettings');
  const { isTenirGame } = require('./glTenir');
  const tenir = isTenirGame(await getGameplaySettings(), row);
  // Lot `mascottes-2` : la mascotte de l'équipe en cours, peinte dans « Mon sac » même quand le
  // catalogue du client ne l'a pas (pack publié seulement).
  const { getGlMascotPortraits } = require('./glUnifiedMascotCatalog');
  const portraits = await getGlMascotPortraits([row.mascot_id]);
  return {
    gameId: Number(row.game_id),
    gameName: row.game_name,
    gameStatus: String(row.game_status || ''),
    tenir,
    chapterTitle: row.chapter_title || null,
    chapterPlateau: Number(row.chapter_plateau) || null,
    teamId: Number(row.team_id),
    teamName: row.team_name,
    teamType: row.team_type === 'unicorn' ? 'unicorn' : 'gnome',
    mascotId: row.mascot_id || null,
    mascotImage: portraits.get(String(row.mascot_id || ''))?.image || null,
    mascotCadre: portraits.get(String(row.mascot_id || ''))?.cadre || null,
    color: row.color || null,
    teammates: (mates || []).map((m) => m.pseudo).filter(Boolean),
  };
}

/**
 * « Mes traversées » (S2) : expéditions terminées du joueur, de la plus récente à la plus
 * ancienne — la collection de compagnons et de compagnons de route de l'année. Calculée
 * depuis `gl_team_members` + `gl_games` (statut `ended`) : aucune table.
 */
async function loadTraversees(db, playerId, { limit = 20 } = {}) {
  const rows = await db.queryAll(
    `SELECT g.id AS game_id, g.name AS game_name, g.updated_at AS ended_at,
            c.title AS chapter_title, c.plateau_number AS chapter_plateau,
            t.id AS team_id, t.name AS team_name, t.type AS team_type, t.mascot_id, t.color
       FROM gl_team_members tm
       JOIN gl_games g ON g.id = tm.game_id
       JOIN gl_teams t ON t.id = tm.team_id
       LEFT JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE tm.player_id = ? AND g.status = 'ended'
      ORDER BY g.updated_at DESC, g.id DESC
      LIMIT ${Math.max(1, Math.min(50, Math.trunc(Number(limit) || 20)))}`,
    [Number(playerId)],
  );
  if (!rows?.length) return [];
  const teamIds = rows.map((r) => Number(r.team_id));
  const mates = await db.queryAll(
    `SELECT tm.team_id, p.pseudo
       FROM gl_team_members tm
       JOIN gl_players p ON p.id = tm.player_id
      WHERE tm.team_id IN (${teamIds.map(() => '?').join(', ')}) AND tm.player_id <> ?
      ORDER BY p.pseudo ASC`,
    [...teamIds, Number(playerId)],
  );
  const matesByTeam = new Map();
  for (const m of mates || []) {
    const key = Number(m.team_id);
    if (!matesByTeam.has(key)) matesByTeam.set(key, []);
    matesByTeam.get(key).push(m.pseudo);
  }
  return rows.map((r) => ({
    gameId: Number(r.game_id),
    gameName: r.game_name,
    chapterTitle: r.chapter_title || null,
    chapterPlateau: Number(r.chapter_plateau) || null,
    endedAt: r.ended_at || null,
    teamName: r.team_name,
    teamType: r.team_type === 'unicorn' ? 'unicorn' : 'gnome',
    mascotId: r.mascot_id || null,
    color: r.color || null,
    teammates: (matesByTeam.get(Number(r.team_id)) || []).filter(Boolean),
  }));
}

/** Une fiche attend-elle la fin de son délai ? (`locked_until` est en UTC.) */
async function aUneFicheEnAttente(db, playerId) {
  const row = await db.queryOne(
    `SELECT 1 AS ok FROM gl_resource_gating_cooldowns
      WHERE reader_user_type = ? AND reader_user_id = ? AND locked_until > UTC_TIMESTAMP()
      LIMIT 1`,
    [READER_TYPE, String(playerId)],
  );
  return !!row;
}

/** « Mémoire » a-t-elle une page à rendre lisible ? */
async function aUnePagePalie(db, playerId) {
  return (await listSpellTargets(db, playerId, 'memoire')).items.length > 0;
}

/** Vue complète du Seuil pour un joueur. */
async function buildVoyageurView(db, playerId) {
  const [counts, uses, expedition, traversees] = await Promise.all([
    loadVoyageurCounts(db, playerId),
    loadSpellUses(db, playerId),
    loadExpedition(db, playerId),
    loadTraversees(db, playerId),
  ]);
  const progress = buildVoyageurProgress(counts);
  const currentGameId =
    expedition && ['live', 'paused'].includes(expedition.gameStatus) ? expedition.gameId : null;
  // « Seconde chance » ne se montre que si une fiche attend vraiment (`DEC-193`).
  const ficheEnAttente =
    (await require('./glDelaiFiche').delaiFicheActif()) && (await aUneFicheEnAttente(db, playerId));
  const grimoire = VOYAGEUR_SPELLS.filter(
    (spell) => ficheEnAttente || spell.targetKind !== 'cooldown',
  ).map((spell) =>
    buildSpellState(spell, {
      level: progress.level,
      points: progress.points,
      useRow: uses.get(spell.code),
      currentGameId,
    }),
  );
  // « Mémoire » dit si elle sert à cet instant : le sac fermé, pendant le tour, la tait sinon.
  const memoire = grimoire.find((s) => s.code === 'memoire');
  if (memoire?.charged) memoire.aUneCible = await aUnePagePalie(db, playerId);
  // L'expédition affichée en face « Mon expédition » n'est pas répétée dans les souvenirs.
  const pastTraversees = traversees.filter((t) => t.gameId !== expedition?.gameId);
  // « Tenir à deux » : titres (honneurs, sceaux, missions) et badges, affichés dans Mes traversées.
  let titres = [];
  let badges = [];
  try {
    const { listPlayerTitres, listPlayerBadges } = require('./glTenirBadges');
    [titres, badges] = await Promise.all([
      listPlayerTitres(db, playerId),
      listPlayerBadges(db, playerId),
    ]);
  } catch (err) {
    if (err?.code !== 'MODULE_NOT_FOUND' && err?.errno !== 1146) throw err;
  }
  const titresByGame = new Map();
  for (const t of titres) {
    const key = t.gameId != null ? Number(t.gameId) : 0;
    if (!titresByGame.has(key)) titresByGame.set(key, []);
    titresByGame.get(key).push(t.libelle);
  }
  // Ensemble unifié (M23) : sa Lettre (à écrire, en relecture, à réécrire) et son Mentorat.
  const pages = await require('./glLettreMentorat').buildVueDuJoueur(db, playerId);
  // Ensemble unifié (M19) : le but de l'année (la Consécration, grisée, avec son prix) — pour
  // un élève dont l'expédition joue « Tenir à deux ».
  const but = expedition?.tenir ? await require('./glButDeLAnnee').butDeLAnnee(db) : null;
  // M19 : la garde-robe — les parures achetées, gardées toute l'année (vide : rien à l'écran).
  let gardeRobe = null;
  try {
    const vue = await require('./glMarketPlace').listParures(playerId);
    if (vue.gardeRobe.length) gardeRobe = { parures: vue.gardeRobe, peutPoser: vue.peutPoser };
  } catch (err) {
    // Compte sans classe active, base sans le comptoir : le Seuil s'affiche sans garde-robe.
    if (!err?.status && err?.errno !== 1146) throw err;
  }
  return {
    ...progress,
    grimoire,
    butDeLAnnee: but,
    gardeRobe,
    lettre: pages.lettre,
    mentorat: pages.mentorat,
    expedition,
    traversees: pastTraversees.map((t) => ({ ...t, titres: titresByGame.get(t.gameId) || [] })),
    titres: titres.map((t) => ({ code: t.code, famille: t.famille, libelle: t.libelle })),
    badges: badges.map((b) => ({
      code: b.code,
      nom: b.nom,
      icone: b.icone,
      awardedAt: b.awarded_at,
    })),
    gestures: buildGestures(progress.level),
  };
}

function requireSpell(code) {
  const spell = SPELL_BY_CODE.get(String(code || ''));
  if (!spell) throw makeError('UNKNOWN_SPELL', 404, 'Sort inconnu');
  return spell;
}

/** Cibles possibles d'un sort pour un joueur. */
async function listSpellTargets(db, playerId, code) {
  const spell = requireSpell(code);
  if (spell.targetKind === 'qcm') {
    // La cible de la Loupe est la question affichée : rien à choisir depuis le Seuil.
    return { spell: spell.code, items: [], emptyMessage: spell.emptyTargets };
  }
  if (spell.targetKind === 'cooldown') {
    // `locked_until` est en UTC (`lib/learningGatingCooldown.js`, P10) : comparé à l'UTC, quel que
    // soit le fuseau de la session.
    const rows = await db.queryAll(
      `SELECT resource_type, resource_ref, locked_until
         FROM gl_resource_gating_cooldowns
        WHERE reader_user_type = ? AND reader_user_id = ? AND locked_until > UTC_TIMESTAMP()
        ORDER BY locked_until ASC
        LIMIT 50`,
      [READER_TYPE, String(playerId)],
    );
    const items = [];
    for (const row of rows || []) {
      const title = await resolveResourceTitle(db, row.resource_type, row.resource_ref);
      items.push({
        target: `${row.resource_type}:${row.resource_ref}`,
        resourceType: row.resource_type,
        resourceRef: row.resource_ref,
        label: title || row.resource_ref,
        lockedUntil: row.locked_until,
      });
    }
    return { spell: spell.code, items, emptyMessage: spell.emptyTargets };
  }
  // Mémoire : feuillets trouvés encore effacés (vue carnet = le moins effacé des sources).
  const rows = await db.queryAll(
    `SELECT src.feuillet_code, MIN(src.effacement_pct) AS pct, f.titre
       FROM (
         SELECT s.feuillet_code, s.status, s.effacement_pct
           FROM gl_game_feuillet_states s
           JOIN gl_team_members tm ON tm.game_id = s.game_id AND tm.team_id = s.team_id
          WHERE tm.player_id = ?
         UNION ALL
         SELECT p.feuillet_code, p.status, p.effacement_pct
           FROM gl_player_feuillet_states p
          WHERE p.player_id = ?
       ) src
       JOIN gl_lore_feuillets f ON f.feuillet_code = src.feuillet_code
      WHERE src.status IN ('discovered', 'read', 'held', 'effaced')
      GROUP BY src.feuillet_code, f.titre
     HAVING MIN(src.effacement_pct) > 0
      ORDER BY f.titre ASC
      LIMIT 50`,
    [Number(playerId), Number(playerId)],
  );
  return {
    spell: spell.code,
    items: (rows || []).map((r) => ({
      target: String(r.feuillet_code),
      label: r.titre || r.feuillet_code,
      effacementPct: toCount(r.pct),
    })),
    emptyMessage: spell.emptyTargets,
  };
}

async function applySecondeChance(tx, playerId, target) {
  const sep = String(target || '').indexOf(':');
  const resourceType = sep > 0 ? target.slice(0, sep) : '';
  const resourceRef = sep > 0 ? target.slice(sep + 1) : '';
  if (!resourceType || !resourceRef) throw makeError('INVALID_TARGET', 400, 'Cible invalide');
  const res = await tx.execute(
    `DELETE FROM gl_resource_gating_cooldowns
      WHERE reader_user_type = ? AND reader_user_id = ?
        AND resource_type = ? AND resource_ref = ? AND locked_until > UTC_TIMESTAMP()`,
    [READER_TYPE, String(playerId), resourceType, resourceRef],
  );
  if (!res.affectedRows) {
    throw makeError('TARGET_NOT_FOUND', 404, 'Aucun délai d’attente en cours sur cette fiche');
  }
  return { resourceType, resourceRef };
}

async function applyMemoire(tx, playerId, target) {
  const code = String(target || '').trim();
  if (!code) throw makeError('INVALID_TARGET', 400, 'Cible invalide');
  const found = await tx.queryOne(
    `SELECT MIN(src.effacement_pct) AS pct
       FROM (
         SELECT s.effacement_pct, s.status
           FROM gl_game_feuillet_states s
           JOIN gl_team_members tm ON tm.game_id = s.game_id AND tm.team_id = s.team_id
          WHERE tm.player_id = ? AND s.feuillet_code = ?
         UNION ALL
         SELECT p.effacement_pct, p.status
           FROM gl_player_feuillet_states p
          WHERE p.player_id = ? AND p.feuillet_code = ?
       ) src
      WHERE src.status IN ('discovered', 'read', 'held', 'effaced')`,
    [Number(playerId), code, Number(playerId), code],
  );
  if (found?.pct == null || toCount(found.pct) === 0) {
    throw makeError('TARGET_NOT_FOUND', 404, 'Cette page n’a pas pâli : elle se lit déjà.');
  }
  // La possession propre garde toujours le moins effacé (LEAST) : poser 0 rend le feuillet
  // lisible partout où le carnet le montre, sans toucher aux états d'équipe.
  await upsertPlayerFeuilletState(tx, {
    playerId: Number(playerId),
    feuilletCode: code,
    status: 'read',
    effacementPct: 0,
  });
  return { feuilletCode: code, previousEffacementPct: toCount(found.pct) };
}

/**
 * Loupe : relit l'ordre des choix dans le jeton de présentation (sans le consommer) et la
 * bonne lettre en base, puis désigne au hasard une mauvaise réponse à écarter. Refusée sous
 * trois choix : écarter un faux parmi deux donnerait la réponse.
 */
async function applyLoupe(tx, _playerId, target) {
  let layout;
  try {
    layout = readPresentationLayout(target);
  } catch (err) {
    throw makeError('INVALID_TARGET', 400, err?.message || 'Question invalide');
  }
  const isLore = /^LQCM\d+$/i.test(layout.questionCode);
  const row = await tx.queryOne(
    `SELECT reponse_correcte FROM ${isLore ? 'gl_qcm_lore_questions' : 'gl_qcm_questions'}
      WHERE question_code = ? LIMIT 1`,
    [layout.questionCode],
  );
  const correct = String(row?.reponse_correcte || '')
    .trim()
    .toUpperCase();
  if (!correct) throw makeError('TARGET_NOT_FOUND', 404, 'Question introuvable');
  const wrongIds = layout.choiceLetters
    .map((letter, id) => (letter === correct ? null : id))
    .filter((id) => id != null);
  if (layout.choiceLetters.length < 3 || wrongIds.length < 2) {
    throw makeError(
      'TOO_FEW_CHOICES',
      409,
      'La Loupe a besoin d’au moins trois réponses : elle ne donne jamais la bonne.',
    );
  }
  const eliminatedChoiceId = require('./glRandom').pick(wrongIds);
  return { questionCode: layout.questionCode, eliminatedChoiceId };
}

/**
 * Lance un sort du grimoire. Vérifie niveau et charge sous verrou de ligne, applique
 * l'effet, puis consomme la charge — le tout dans une transaction.
 */
async function castVoyageurSpell({ db, withTransaction }, playerId, code, target) {
  const spell = requireSpell(code);
  if (spell.perimetre === 'hors_perimetre') {
    throw makeError('SPELL_HORS_PERIMETRE', 409, 'Ce sort est réservé aux Deux Caravanes');
  }
  const counts = await loadVoyageurCounts(db, playerId);
  const progress = buildVoyageurProgress(counts);
  if (progress.level < spell.levelRequired) {
    throw makeError('SPELL_LOCKED', 409, `Ce sort s’ouvre au niveau ${spell.levelRequired}`);
  }
  // Sans délai d'attente en vigueur, « Seconde chance » n'a rien à lever (M23).
  if (spell.targetKind === 'cooldown' && !(await require('./glDelaiFiche').delaiFicheActif())) {
    throw makeError(
      'SPELL_SANS_OBJET',
      409,
      'Aucun délai d’attente : une fiche se retente tout de suite.',
    );
  }
  const expedition = await loadExpedition(db, playerId);
  const currentGameId =
    expedition && ['live', 'paused'].includes(expedition.gameStatus) ? expedition.gameId : null;
  return withTransaction(async (tx) => {
    await tx.execute(
      `INSERT IGNORE INTO gl_voyageur_spell_uses (player_id, spell_code, uses_count, last_used_points)
       VALUES (?, ?, 0, 0)`,
      [Number(playerId), spell.code],
    );
    const useRow = await tx.queryOne(
      `SELECT uses_count, last_used_points, last_used_game_id
         FROM gl_voyageur_spell_uses
        WHERE player_id = ? AND spell_code = ?
        FOR UPDATE`,
      [Number(playerId), spell.code],
    );
    const state = buildSpellState(spell, {
      level: progress.level,
      points: progress.points,
      useRow,
      currentGameId,
    });
    if (state.horsExpedition) {
      throw makeError(
        'SPELL_HORS_EXPEDITION',
        409,
        'Ce sort se lance pendant une traversée, avec ton équipe',
      );
    }
    if (!state.charged) {
      throw makeError(
        'SPELL_NOT_CHARGED',
        409,
        'Ce sort a déjà servi dans ce monde : il revient à la prochaine traversée',
      );
    }
    let effect;
    if (spell.targetKind === 'cooldown') effect = await applySecondeChance(tx, playerId, target);
    else if (spell.targetKind === 'qcm') effect = await applyLoupe(tx, playerId, target);
    else if (spell.targetKind === 'fouille')
      effect = await applyFlair(tx, playerId, target, expedition);
    else effect = await applyMemoire(tx, playerId, target);
    await tx.execute(
      `UPDATE gl_voyageur_spell_uses
          SET uses_count = uses_count + 1,
              last_used_points = ?,
              last_used_at = NOW(),
              last_target = ?,
              last_used_game_id = ?
        WHERE player_id = ? AND spell_code = ?`,
      [
        progress.points,
        String(
          effect?.questionCode || effect?.label || (typeof target === 'string' ? target : ''),
        ).slice(0, 160),
        currentGameId,
        Number(playerId),
        spell.code,
      ],
    );
    const after = buildSpellState(spell, {
      level: progress.level,
      points: progress.points,
      useRow: {
        uses_count: toCount(useRow?.uses_count) + 1,
        last_used_points: progress.points,
        last_used_game_id: currentGameId,
      },
      currentGameId,
    });
    return { spell: after, effect };
  });
}

/** Refus du Flair pendant un tour ou une pause (S7) : texte visible d'un élève. */
const FLAIR_HORS_VEILLEE_MESSAGE = 'Le Flair se lance à la veillée, entre deux tours de jeu.';

/**
 * Flair (niveau 4) : une fouille personnelle en veillée — verdict seulement (froid / tiède /
 * chaud ; « chaud » dans une zone), empreinte partagée, jamais de question ni de page.
 * `target` : `"x,y"` normalisés 0–1 ou `{ x, y }`.
 */
async function applyFlair(tx, playerId, target, expedition) {
  if (!expedition?.gameId || !expedition?.teamId) {
    throw makeError('NO_EXPEDITION', 409, 'Le Flair se lance pendant une expédition');
  }
  let x;
  let y;
  if (target && typeof target === 'object') {
    x = Number(target.x);
    y = Number(target.y);
  } else {
    const [sx, sy] = String(target || '').split(',');
    x = Number(sx);
    y = Number(sy);
  }
  const chasse = require('./glChasse');
  const point = chasse.normalizePoint(x, y);
  if (!point)
    throw makeError('INVALID_TARGET', 400, 'Point de fouille invalide (x, y entre 0 et 1)');
  const { getGameplaySettings } = require('./glSettings');
  const { resolveTenirSettings, isTenirGame } = require('./glTenir');
  const game = await tx.queryOne(
    `SELECT g.id, g.chapter_id, g.status, g.tenir_profil, g.tenir_overrides_json, ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id WHERE g.id = ? LIMIT 1`,
    [expedition.gameId],
  );
  const settings = await getGameplaySettings();
  if (!game || !isTenirGame(settings, game)) {
    throw makeError('NO_EXPEDITION', 409, 'Le Flair se lance pendant une traversée, en veillée');
  }
  // S7 : « en veillée » (règles § 10) = partie en cours et aucun tour ouvert (phase `clos` ou
  // pas de tour). Refus dans la transaction, avant toute écriture : la charge reste intacte.
  const round = await tx.queryOne(
    `SELECT r.phase FROM gl_games g
       INNER JOIN gl_game_rounds r ON r.game_id = g.id AND r.round_number = g.current_round_number
      WHERE g.id = ? LIMIT 1`,
    [game.id],
  );
  if (String(game.status) !== 'live' || (round?.phase && round.phase !== 'clos')) {
    throw makeError('FLAIR_HORS_VEILLEE', 409, FLAIR_HORS_VEILLEE_MESSAGE);
  }
  const resolved = resolveTenirSettings(settings, game);
  const zones = await chasse.loadZonesForGame(tx, game, resolved);
  const pages = await chasse.loadPages(tx, game.id);
  const zone = chasse.findZoneAtPoint(zones, point);
  let verdict;
  if (zone && !chasse.ETATS_TROUVEES.has(pages.get(zone.id)?.etat || 'endormie')) verdict = 'chaud';
  else {
    const near = chasse.nearestSleepingZone(zones, pages, point);
    verdict = near ? chasse.verdictForDistance(near.distance, resolved.fouille_seuils) : 'froid';
  }
  await tx.execute(
    `INSERT INTO gl_game_chasse_empreintes (game_id, team_id, player_id, round_number, x, y, verdict, created_at)
     VALUES (?, ?, ?, 0, ?, ?, ?, NOW())`,
    [game.id, expedition.teamId, Number(playerId), point.x, point.y, verdict],
  );
  await chasse.setKraaTx(tx, game.id, { ...point, etat: verdict });
  const { insertGameEvent } = require('./glGameEvents');
  await insertGameEvent(tx, {
    gameId: game.id,
    teamId: expedition.teamId,
    actorType: 'team',
    actorId: String(playerId),
    eventType: 'fouille',
    payload: { roundNumber: 0, x: point.x, y: point.y, verdict, flair: true },
  });
  return { verdict, x: point.x, y: point.y, label: `flair ${verdict}` };
}

module.exports = {
  LEVEL_STEP_POINTS,
  SPELL_RECHARGE_POINTS,
  JOURNAL_ARTICLES_PER_WEEK,
  JOURNAL_MIN_CHARS,
  STAGES,
  AFFINITIES,
  REGARD_SOURCES,
  VOYAGEUR_SPELLS,
  MASCOT_GESTURES,
  buildGestures,
  pointsForLevel,
  levelForPoints,
  stageForLevel,
  affinityFor,
  buildVoyageurProgress,
  buildSpellState,
  loadJournalCount,
  loadVoyageurCounts,
  loadVoyageurCountsForPlayers,
  summarizeVoyageur,
  buildVoyageurView,
  listSpellTargets,
  castVoyageurSpell,
  voyageurGainFor,
};
