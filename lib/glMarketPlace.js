'use strict';

/**
 * Marché v2 « Tenir à deux » (spec § 9) : place publique (annonces), dons immédiats, parures.
 *
 * - Annonce : `cherche` | `offre` | `propose` (les deux côtés). Répondre ouvre l'échange à deux
 *   existant (`gl_market_trades`), pré-rempli ; l'annonce se ferme à la conclusion.
 * - Don : des gemmes ou une copie de page à la fois, immédiat, sans accord ; le plafond du
 *   receveur est respecté, le surplus reste au donneur. La réponse ne dit ni combien est passé
 *   ni combien reste (S24, garde-fou 6 : bourses privées), seulement si le don fut partiel.
 * - Parure (M19) : achetée en gemmes par un élève, elle est **à lui toute l'année**
 *   (`gl_player_parures`, sa garde-robe). Il la pose sur la mascotte de son équipe du moment
 *   (`gl_game_parures`) et la range quand il veut ; elle ne s'échange pas, ne se rend plus au
 *   camp et n'a aucun effet de jeu.
 *
 * Ensemble unifié (M1) : une seule monnaie. Dans une classe qui joue « Tenir à deux », une
 * annonce, un don ou une parure ne parlent que de gemmes (`gemmesSeules`, `lib/glMarket.js`) ;
 * une annonce restée en cœurs expire seule. Le jeu classique (classe sans partie « Tenir »)
 * garde ses cœurs sous le réglage `gameplay.market_hearts_enabled`.
 */

const { queryAll, queryOne, execute, withTransaction } = require('../database');
const { getGameplaySettings } = require('./glSettings');
const {
  clampVitality,
  applyPlayerVitalityDelta,
  resolveVitalityCaps,
  normalizeVitalityCap,
} = require('./glVitality');
const { createTrade, updateOffer, remplacerOffres, gemmesSeules } = require('./glMarket');
const { assertPlayerOwnsFeuillets, deliverFeuillets } = require('./glMarketFeuillets');
const { upsertPlayerFeuilletState } = require('./glLoreFeuillets');
const { insertGameEvent } = require('./glGameEvents');
const { emitGlGameEvent } = require('./realtime');
const { httpError } = require('./shared/httpError');
const { isTenirGame, resolveTenirSettings } = require('./glTenir');

const makeHttpError = (message, status) => httpError(status, message);

const ANNONCE_TYPES = new Set(['cherche', 'offre', 'propose']);

function resolveMarketPlaceError(err) {
  const map = {
    ANNONCE_TYPE_INVALID: {
      status: 400,
      error: 'Type d’annonce invalide (cherche, offre, propose)',
    },
    ANNONCE_EMPTY: {
      status: 400,
      error: 'Une annonce porte au moins une gemme ou une page',
    },
    ANNONCE_NOT_FOUND: { status: 404, error: 'Annonce introuvable' },
    ANNONCE_NOT_OPEN: { status: 409, error: 'Cette annonce n’est plus ouverte' },
    ANNONCE_OWN: { status: 409, error: 'On ne répond pas à sa propre annonce' },
    ANNONCE_FORBIDDEN: { status: 403, error: 'Cette annonce n’est pas la vôtre' },
    // S25 (audit du 02/12/2026) : un échange figé par « J'accepte » ne prend pas les termes
    // d'une autre annonce. La sortie existe : l'annuler n'est pas bloqué par le gel.
    ANNONCE_ECHANGE_FIGE: {
      status: 409,
      error:
        'Tu as déjà un échange en cours avec cette personne, et une case « J’accepte » y est cochée. Termine-le ou annule-le dans l’onglet Échanges, puis réponds de nouveau.',
    },
    // S29 (audit du 03/12/2026) : l'échange repris ne peut pas prendre les termes de l'annonce
    // (page plus à l'auteur, échange clos entre-temps…). Rien n'est écrit ; rien sur le carnet
    // ni le solde de l'autre (garde-fou 6 : bourses privées).
    ANNONCE_REPRISE_IMPOSSIBLE: {
      status: 409,
      error:
        'Ton échange en cours avec cette personne ne peut pas prendre les termes de cette annonce. Termine-le ou annule-le dans l’onglet Échanges, puis réponds de nouveau.',
    },
    DON_EMPTY: { status: 400, error: 'Un don porte des gemmes ou une page, une chose à la fois' },
    DON_MULTIPLE: {
      status: 400,
      error: 'Un don : des gemmes ou une page, une seule chose à la fois',
    },
    DON_SELF: { status: 409, error: 'On ne se fait pas de don à soi-même' },
    DON_INSUFFICIENT: { status: 409, error: 'Solde insuffisant pour ce don' },
    // S24 (garde-fou 6) : refus générique — « déjà au maximum » dirait le solde du receveur.
    DON_RECEIVER_FULL: { status: 409, error: 'Ce don ne peut pas passer pour l’instant.' },
    HEARTS_NOT_TRADABLE: { status: 409, error: 'Le Marché n’échange que des gemmes et des pages' },
    PARURE_NOT_FOUND: { status: 404, error: 'Parure introuvable' },
    PARURE_NOT_BUYABLE: {
      status: 409,
      error: 'Cette parure n’est pas encore disponible au comptoir',
    },
    PARURE_CHAPTER: { status: 409, error: 'Cette parure n’est pas disponible dans ce monde' },
    PARURE_RESSOURCE: { status: 400, error: 'Une parure se paie en gemmes' },
    PARURE_INSUFFICIENT: { status: 409, error: 'Pas encore assez de gemmes pour cette parure' },
    PARURE_DEJA_ACQUISE: {
      status: 409,
      error: 'Tu as déjà cette parure : elle est dans ta garde-robe',
    },
    PARURE_PAS_A_TOI: { status: 404, error: 'Cette parure n’est pas dans ta garde-robe' },
    GARDE_ROBE_SPECTATEUR: {
      status: 403,
      error: 'Tu regardes ce tour : ta garde-robe rouvre quand il se termine',
    },
    PARURES_DISABLED: { status: 409, error: 'Les parures sont désactivées' },
    NO_LIVE_GAME: { status: 409, error: 'Aucune traversée en cours pour ta caravane' },
    PLAYER_NOT_FOUND: { status: 404, error: 'Destinataire introuvable' },
    PEER_NOT_IN_CLASS: { status: 403, error: 'Cette personne n’est pas dans ta caravane' },
  };
  if (err?.message && map[err.message]) return map[err.message];
  return null;
}

async function getPlayer(playerId) {
  const row = await queryOne(
    'SELECT id, class_id, pseudo, health_points, power_points FROM gl_players WHERE id = ? AND is_active = 1 LIMIT 1',
    [playerId],
  );
  if (!row) throw makeHttpError('PLAYER_NOT_FOUND', 404);
  return row;
}

/** Partie `live` la plus récente de la classe (ou `null`). */
async function findLiveGameForClass(classId) {
  return queryOne(
    `SELECT g.id, g.class_id, g.chapter_id, g.status, g.tenir_profil, g.tenir_overrides_json,
            g.tenir_surface, ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.class_id = ? AND g.status = 'live'
      ORDER BY g.id DESC LIMIT 1`,
    [classId],
  );
}

/**
 * Partie en cours de la classe, `live` ou `paused`, la plus récente (ou `null`). S6 : les
 * garde-fous « Tenir » du Marché (Marché coupé, retrait, spectateur, phase) tiennent aussi en
 * pause ; `findLiveGameForClass` reste celle des gestes qui exigent une partie `live`.
 */
async function findCurrentGameForClass(classId) {
  return queryOne(
    `SELECT g.id, g.class_id, g.chapter_id, g.status, g.tenir_profil, g.tenir_overrides_json,
            g.tenir_surface, ch.plateau_number
       FROM gl_games g LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.class_id = ? AND g.status IN ('live', 'paused')
      ORDER BY g.id DESC LIMIT 1`,
    [classId],
  );
}

/** Équipe du joueur dans la partie `live` de sa classe (`{ gameId, teamId, teamType }` ou null). */
async function findLiveMembership(playerId, classId) {
  const row = await queryOne(
    `SELECT tm.game_id, tm.team_id, t.type AS team_type
       FROM gl_team_members tm
       INNER JOIN gl_games g ON g.id = tm.game_id
       INNER JOIN gl_teams t ON t.id = tm.team_id
      WHERE tm.player_id = ? AND g.class_id = ? AND g.status = 'live'
      ORDER BY g.id DESC LIMIT 1`,
    [playerId, classId],
  );
  if (!row) return null;
  return { gameId: Number(row.game_id), teamId: Number(row.team_id), teamType: row.team_type };
}

function parseAmount(value) {
  if (value == null || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 99) throw makeHttpError('INVALID_AMOUNT', 400);
  return n;
}

function parseSide(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const feuillets = Array.isArray(src.feuillets)
    ? [...new Set(src.feuillets.map((c) => String(c || '').trim()).filter(Boolean))]
    : [];
  return { gemmes: parseAmount(src.gemmes), coeurs: parseAmount(src.coeurs), feuillets };
}

function sideIsEmpty(side) {
  return !side || (side.gemmes === 0 && !side.coeurs && side.feuillets.length === 0);
}

function parseJson(raw, fallback) {
  if (raw == null) return fallback;
  try {
    return JSON.parse(String(raw));
  } catch (_) {
    return fallback;
  }
}

function formatAnnonce(row, playersById, teamsByPlayer) {
  const player = playersById.get(Number(row.player_id)) || {};
  const team = teamsByPlayer.get(Number(row.player_id)) || null;
  return {
    id: Number(row.id),
    playerId: Number(row.player_id),
    pseudo: player.pseudo || null,
    teamName: team?.name || null,
    teamType: team?.type || null,
    type: String(row.type),
    cherche: parseJson(row.cherche_json, null),
    offre: parseJson(row.offre_json, null),
    statut: String(row.statut),
    tradeId: row.trade_id != null ? Number(row.trade_id) : null,
    createdAt: row.created_at,
    closedAt: row.closed_at || null,
  };
}

async function loadTeamsByPlayer(classId) {
  const live = await findLiveGameForClass(classId);
  const map = new Map();
  if (!live) return map;
  const rows = await queryAll(
    `SELECT tm.player_id, t.name, t.type FROM gl_team_members tm
       INNER JOIN gl_teams t ON t.id = tm.team_id WHERE tm.game_id = ?`,
    [live.id],
  );
  for (const r of rows) map.set(Number(r.player_id), { name: r.name, type: r.type });
  return map;
}

async function listAnnonces(playerId) {
  const self = await getPlayer(playerId);
  // M1 : dans une classe « Tenir », une annonce restée en cœurs a expiré seule.
  await gemmesSeules(self.class_id);
  const rows = await queryAll(
    `SELECT * FROM gl_market_annonces WHERE class_id = ? AND statut = 'ouverte' ORDER BY id DESC LIMIT 200`,
    [self.class_id],
  );
  const playerIds = [...new Set(rows.map((r) => Number(r.player_id)))];
  const playersById = new Map();
  if (playerIds.length) {
    const players = await queryAll(
      `SELECT id, pseudo FROM gl_players WHERE id IN (${playerIds.map(() => '?').join(', ')})`,
      playerIds,
    );
    for (const p of players) playersById.set(Number(p.id), p);
  }
  const teamsByPlayer = await loadTeamsByPlayer(self.class_id);
  return rows.map((r) => formatAnnonce(r, playersById, teamsByPlayer));
}

async function createAnnonce(playerId, { type, cherche, offre }) {
  const self = await getPlayer(playerId);
  const kind = String(type || '').trim();
  if (!ANNONCE_TYPES.has(kind)) throw makeHttpError('ANNONCE_TYPE_INVALID', 400);
  const chercheSide = kind === 'offre' ? null : parseSide(cherche);
  const offreSide = kind === 'cherche' ? null : parseSide(offre);
  if (kind === 'cherche' && sideIsEmpty(chercheSide)) throw makeHttpError('ANNONCE_EMPTY', 400);
  if (kind === 'offre' && sideIsEmpty(offreSide)) throw makeHttpError('ANNONCE_EMPTY', 400);
  if (kind === 'propose' && (sideIsEmpty(chercheSide) || sideIsEmpty(offreSide))) {
    throw makeHttpError('ANNONCE_EMPTY', 400);
  }
  const settings = await getGameplaySettings();
  const gemmes = await gemmesSeules(self.class_id, settings);
  if (
    (gemmes || !settings.marketHeartsEnabled) &&
    ((offreSide?.coeurs || 0) > 0 || (chercheSide?.coeurs || 0) > 0)
  ) {
    throw makeHttpError('HEARTS_NOT_TRADABLE', 409);
  }
  // M1 : une annonce d'une classe « Tenir » ne porte pas de clé `coeurs`.
  if (gemmes) {
    if (chercheSide) delete chercheSide.coeurs;
    if (offreSide) delete offreSide.coeurs;
  }
  const insert = await execute(
    `INSERT INTO gl_market_annonces (class_id, player_id, type, cherche_json, offre_json, statut, created_at)
     VALUES (?, ?, ?, ?, ?, 'ouverte', NOW())`,
    [
      self.class_id,
      self.id,
      kind,
      chercheSide ? JSON.stringify(chercheSide) : null,
      offreSide ? JSON.stringify(offreSide) : null,
    ],
  );
  await recordClassEvent(self.class_id, 'annonce', {
    annonceId: Number(insert.insertId),
    type: kind,
  });
  const row = await queryOne('SELECT * FROM gl_market_annonces WHERE id = ? LIMIT 1', [
    insert.insertId,
  ]);
  const teamsByPlayer = await loadTeamsByPlayer(self.class_id);
  return formatAnnonce(row, new Map([[Number(self.id), self]]), teamsByPlayer);
}

async function deleteAnnonce(playerId, annonceId) {
  const row = await queryOne('SELECT * FROM gl_market_annonces WHERE id = ? LIMIT 1', [annonceId]);
  if (!row) throw makeHttpError('ANNONCE_NOT_FOUND', 404);
  if (Number(row.player_id) !== Number(playerId)) throw makeHttpError('ANNONCE_FORBIDDEN', 403);
  if (String(row.statut) !== 'ouverte') throw makeHttpError('ANNONCE_NOT_OPEN', 409);
  await execute(`UPDATE gl_market_annonces SET statut = 'fermee', closed_at = NOW() WHERE id = ?`, [
    annonceId,
  ]);
  return { ok: true };
}

/** Erreurs métier d'un pré-remplissage de reprise : 409 `ANNONCE_REPRISE_IMPOSSIBLE`. */
const ERREURS_REPRISE = new Set([
  'FEUILLET_NOT_OWNED',
  'FEUILLETS_NOT_TRADABLE',
  'HEARTS_NOT_TRADABLE',
  'TOO_MANY_FEUILLETS',
  'INVALID_OFFER',
  'TRADE_NOT_NEGOTIATING',
  'TRADE_NOT_FOUND',
]);

/** Part donnée par un côté d'une annonce ; une part non couverte vaut zéro. */
function partDe(playerId, side) {
  const parsed = side ? parseSide(side) : { gemmes: 0, coeurs: 0, feuillets: [] };
  return {
    playerId,
    offerHealth: parsed.coeurs,
    offerPower: parsed.gemmes,
    offerFeuillets: parsed.feuillets,
  };
}

/**
 * Audit du 03/12/2026, S29 et S30 (option A) : un échange en cours repris depuis une autre
 * annonce prend **tous** ses termes, en une seule transaction — l'auteur donne `offre`, le
 * répondant `cherche`, une part non couverte vaut zéro. Le détachement de l'ancienne annonce, le
 * rattachement de la nouvelle et `annonce_id` s'écrivent dans la même transaction. Échange figé
 * (relu sous verrou) → `ANNONCE_ECHANGE_FIGE` ; tout autre refus métier → 409
 * `ANNONCE_REPRISE_IMPOSSIBLE` ; dans les deux cas, rien n'est écrit.
 */
async function reprendreEchange(tradeId, annonceId, { auteurId, repondantId, offre, cherche }) {
  try {
    return await remplacerOffres(tradeId, [partDe(auteurId, offre), partDe(repondantId, cherche)], {
      apres: async (tx) => {
        await tx.execute(
          `UPDATE gl_market_annonces SET trade_id = NULL
            WHERE trade_id = ? AND id <> ? AND statut = 'ouverte'`,
          [tradeId, annonceId],
        );
        await tx.execute(
          'UPDATE gl_market_annonces SET trade_id = ? WHERE id = ? AND trade_id IS NULL',
          [tradeId, annonceId],
        );
        await tx.execute('UPDATE gl_market_trades SET annonce_id = ? WHERE id = ?', [
          annonceId,
          tradeId,
        ]);
      },
    });
  } catch (err) {
    if (err?.message === 'TRADE_FROZEN') throw makeHttpError('ANNONCE_ECHANGE_FIGE', 409);
    if (ERREURS_REPRISE.has(err?.message)) throw makeHttpError('ANNONCE_REPRISE_IMPOSSIBLE', 409);
    throw err;
  }
}

/**
 * Répondre à une annonce : ouvre (ou reprend) l'échange à deux et le pré-remplit.
 * `propose` : l'auteur offre `offre`, le répondant offre `cherche` ; `offre` : seul l'auteur
 * est pré-rempli ; `cherche` : seul le répondant est pré-rempli.
 */
async function repondreAnnonce(playerId, annonceId) {
  const row = await queryOne('SELECT * FROM gl_market_annonces WHERE id = ? LIMIT 1', [annonceId]);
  if (!row) throw makeHttpError('ANNONCE_NOT_FOUND', 404);
  if (String(row.statut) !== 'ouverte') throw makeHttpError('ANNONCE_NOT_OPEN', 409);
  if (Number(row.player_id) === Number(playerId)) throw makeHttpError('ANNONCE_OWN', 409);
  const self = await getPlayer(playerId);
  if (Number(self.class_id) !== Number(row.class_id)) throw makeHttpError('PEER_NOT_IN_CLASS', 403);
  // M1 : une annonce d'avant qui parlait de cœurs vient d'expirer — refus propre, rien n'attend.
  if (await gemmesSeules(self.class_id)) {
    const encore = await queryOne('SELECT statut FROM gl_market_annonces WHERE id = ? LIMIT 1', [
      annonceId,
    ]);
    if (String(encore?.statut) !== 'ouverte') throw makeHttpError('ANNONCE_NOT_OPEN', 409);
  }
  let trade;
  let existant = false;
  try {
    trade = await createTrade(playerId, Number(row.player_id));
  } catch (err) {
    if (err?.message === 'ACTIVE_TRADE_EXISTS' && err.trade) {
      trade = err.trade;
      existant = true;
    } else throw err;
  }
  // S25 : un échange repris déjà figé garderait les termes d'une autre annonce — refus, rien
  // n'est détaché ni rattaché.
  if (trade.frozen) throw makeHttpError('ANNONCE_ECHANGE_FIGE', 409);
  const offre = parseJson(row.offre_json, null);
  const cherche = parseJson(row.cherche_json, null);
  if (existant) {
    const lien = await queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ? LIMIT 1', [
      trade.id,
    ]);
    // S29, S30 : reprise depuis une **autre** annonce (ou un échange ouvert sans annonce).
    // Répondre deux fois à la même annonce garde le comportement ci-dessous (§ 13.4, point 5).
    if (lien?.annonce_id == null || Number(lien.annonce_id) !== Number(annonceId)) {
      return reprendreEchange(trade.id, annonceId, {
        auteurId: Number(row.player_id),
        repondantId: Number(playerId),
        offre,
        cherche,
      });
    }
  }
  const fill = async (sidePlayerId, side) => {
    if (!side || sideIsEmpty(parseSide(side))) return;
    const parsed = parseSide(side);
    try {
      trade = await updateOffer(trade.id, sidePlayerId, {
        offerHealth: parsed.coeurs,
        offerPower: parsed.gemmes,
        offerFeuillets: parsed.feuillets,
      });
    } catch (err) {
      // S25 : figé entre la lecture et le pré-remplissage (« J'accepte » coché entre-temps).
      if (err?.message === 'TRADE_FROZEN') throw makeHttpError('ANNONCE_ECHANGE_FIGE', 409);
      // Une page vendue entre-temps ou un solde insuffisant : l'échange reste ouvert, à ajuster.
    }
  };
  await fill(Number(row.player_id), offre);
  await fill(Number(playerId), cherche);
  // Échange neuf, ou même annonce une seconde fois (une reprise depuis une autre annonce est
  // passée par `reprendreEchange`). S19 : une autre annonce encore rattachée à cet échange en est
  // détachée, et reste ouverte, pour que la conclusion (`closeAnnoncesForTradeTx`) ne la ferme
  // pas à tort.
  await execute(
    `UPDATE gl_market_annonces SET trade_id = NULL
      WHERE trade_id = ? AND id <> ? AND statut = 'ouverte'`,
    [trade.id, annonceId],
  );
  await execute('UPDATE gl_market_annonces SET trade_id = ? WHERE id = ? AND trade_id IS NULL', [
    trade.id,
    annonceId,
  ]);
  // S8 : l'échange porte son annonce, même ouvert par un second répondant (`trade_id` ne garde
  // que la première réponse). S19 : un échange repris prend l'annonce à laquelle on répond.
  await execute('UPDATE gl_market_trades SET annonce_id = ? WHERE id = ?', [annonceId, trade.id]);
  return trade;
}

/**
 * Appelé à la conclusion d'un échange (depuis `settleTradeInTx`) : l'annonce liée passe `conclue`.
 * Lien par `gl_market_trades.annonce_id` (S8 : vaut aussi pour un second répondant), et par
 * `gl_market_annonces.trade_id` pour un échange ouvert avant la migration 401.
 */
async function closeAnnoncesForTradeTx(tx, tradeId) {
  const trade = await tx.queryOne('SELECT annonce_id FROM gl_market_trades WHERE id = ? LIMIT 1', [
    tradeId,
  ]);
  const annonceId = trade?.annonce_id != null ? Number(trade.annonce_id) : null;
  await tx.execute(
    `UPDATE gl_market_annonces SET statut = 'conclue', closed_at = NOW()
      WHERE (trade_id = ? OR id = ?) AND statut = 'ouverte'`,
    [tradeId, annonceId ?? 0],
  );
}

/** À la clôture d'une partie : les annonces ouvertes de la classe expirent. */
async function expireAnnoncesForClassTx(tx, classId) {
  await tx.execute(
    `UPDATE gl_market_annonces SET statut = 'expiree', closed_at = NOW() WHERE class_id = ? AND statut = 'ouverte'`,
    [classId],
  );
}

async function recordClassEvent(
  classId,
  eventType,
  payload,
  { teamId = null, actorId = null } = {},
) {
  const live = await findLiveGameForClass(classId);
  if (!live) return null;
  const evt = await insertGameEvent(
    { execute, queryOne },
    { gameId: Number(live.id), teamId, actorType: 'team', actorId, eventType, payload },
  );
  emitGlGameEvent(Number(live.id), evt);
  return evt;
}

/**
 * Don immédiat. Une seule chose à la fois : `gemmes` OU `feuilletCode` (`coeurs` : jeu
 * classique seulement — refusé dans une classe « Tenir », M1).
 *
 * S24 (garde-fou 6, bourses privées) : la réponse ne porte aucun chiffre. `transferred` et
 * `surplus` laissaient deviner le solde du receveur (plafond − solde) ; seul `partiel` dit
 * qu'une partie du don est restée au donneur. Choix du prof (01/12/2026) : l'évènement de classe
 * `don` garde, lui, la quantité passée.
 * @returns {{ ok: true, partiel: boolean }}
 */
async function donner(donneurId, { receveurId, gemmes, coeurs, feuilletCode }) {
  const receiverId = Number(receveurId);
  if (!Number.isFinite(receiverId) || receiverId <= 0) throw makeHttpError('PLAYER_NOT_FOUND', 404);
  if (receiverId === Number(donneurId)) throw makeHttpError('DON_SELF', 409);
  const g = parseAmount(gemmes);
  const c = parseAmount(coeurs);
  const code = feuilletCode ? String(feuilletCode).trim() : '';
  const kinds = [g > 0, c > 0, !!code].filter(Boolean).length;
  if (kinds === 0) throw makeHttpError('DON_EMPTY', 400);
  if (kinds > 1) throw makeHttpError('DON_MULTIPLE', 400);
  const donneur = await getPlayer(donneurId);
  const receveur = await getPlayer(receiverId);
  if (Number(donneur.class_id) !== Number(receveur.class_id))
    throw makeHttpError('PEER_NOT_IN_CLASS', 403);
  const settings = await getGameplaySettings();
  if (
    c > 0 &&
    (!settings.marketHeartsEnabled || (await gemmesSeules(donneur.class_id, settings)))
  ) {
    throw makeHttpError('HEARTS_NOT_TRADABLE', 409);
  }
  const caps = resolveVitalityCaps(settings);
  const live = await findLiveGameForClass(donneur.class_id);
  const membership = live ? await findLiveMembership(donneurId, donneur.class_id) : null;

  let transferred = 0;
  let surplus = 0;
  await withTransaction(async (tx) => {
    if (code) {
      const giverStates = await assertPlayerOwnsFeuillets(donneurId, [code]);
      await deliverFeuillets(tx, { giverStates, receiverId, codes: [code] });
      const state = giverStates.get(code) || {};
      await upsertPlayerFeuilletState(tx, {
        playerId: receiverId,
        feuilletCode: code,
        status: 'discovered',
        effacementPct: Number(state.effacement_pct) || 0,
        acquiredVia: 'echange',
        discoveredByPlayerId: state.discovered_by_player_id || null,
        discoveredByName: state.discovered_by_name || null,
        discoveredSource: 'don',
      });
      transferred = 1;
    } else {
      const giver = await tx.queryOne(
        'SELECT health_points, power_points FROM gl_players WHERE id = ? LIMIT 1 FOR UPDATE',
        [donneurId],
      );
      const taker = await tx.queryOne(
        'SELECT health_points, power_points FROM gl_players WHERE id = ? LIMIT 1 FOR UPDATE',
        [receiverId],
      );
      const wanted = g > 0 ? g : c;
      const giverBalance =
        g > 0 ? clampVitality(giver.power_points) : clampVitality(giver.health_points);
      if (giverBalance < wanted) throw makeHttpError('DON_INSUFFICIENT', 409);
      const cap =
        g > 0 ? normalizeVitalityCap(caps.maxPower) : normalizeVitalityCap(caps.maxHealth);
      const takerBalance =
        g > 0 ? clampVitality(taker.power_points) : clampVitality(taker.health_points);
      transferred = Math.max(0, Math.min(wanted, cap - takerBalance));
      surplus = wanted - transferred;
      if (transferred === 0) throw makeHttpError('DON_RECEIVER_FULL', 409);
      await applyPlayerVitalityDelta(tx, {
        playerId: donneurId,
        healthDelta: c > 0 ? -transferred : 0,
        powerDelta: g > 0 ? -transferred : 0,
        caps,
        cause: 'don',
        gameId: live ? Number(live.id) : null,
      });
      await applyPlayerVitalityDelta(tx, {
        playerId: receiverId,
        healthDelta: c > 0 ? transferred : 0,
        powerDelta: g > 0 ? transferred : 0,
        caps,
        cause: 'don',
        gameId: live ? Number(live.id) : null,
      });
    }
    await tx.execute(
      `INSERT INTO gl_market_dons (class_id, game_id, donneur_id, receveur_id, gemmes, coeurs, feuillet_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        donneur.class_id,
        live ? Number(live.id) : null,
        donneurId,
        receiverId,
        g > 0 ? transferred : 0,
        c > 0 ? transferred : 0,
        code || null,
      ],
    );
  });
  await recordClassEvent(
    donneur.class_id,
    'don',
    {
      donneurId: Number(donneurId),
      receveurId: receiverId,
      gemmes: g > 0 ? transferred : 0,
      ...(c > 0 ? { coeurs: transferred } : {}),
      feuilletCode: code || null,
    },
    { teamId: membership?.teamId ?? null, actorId: String(donneurId) },
  );
  return { ok: true, partiel: surplus > 0 };
}

/**
 * Pastille texte d'une parure sans image (choix C10) : initiale du nom, portée par la mascotte
 * de l'équipe tant que l'`asset` est nul. Jamais un nom d'oiseau ni un mot interdit : le nom
 * vient du catalogue déjà contrôlé.
 */
function parurePastille(row) {
  const nom = String(row?.nom || '').trim();
  const mot = nom.replace(/^(la |le |les |l'|l’|un |une )/i, '').trim();
  return { texte: (mot[0] || nom[0] || '?').toUpperCase(), titre: nom };
}

/** Type effectif : une parure sans image se porte en pastille (`asset` nul), quel que soit son type. */
function parureTypeEffectif(row) {
  return row?.asset ? String(row.type || 'pastille') : 'pastille';
}

function formatParure(row) {
  return {
    code: String(row.code),
    nom: String(row.nom || ''),
    description: row.description || null,
    prix: Number(row.prix) || 0,
    // M1 : une seule monnaie — une parure se paie en gemmes.
    ressource: 'gemmes',
    rare: Number(row.rare) === 1,
    chapitreMin: Number(row.chapitre_min) || 1,
    type: String(row.type || 'pastille'),
    typeEffectif: parureTypeEffectif(row),
    asset: row.asset || null,
    pelage: row.pelage || null,
    pastille: row.asset ? null : parurePastille(row),
    // C10 : achetable même sans image (pastille texte sur la mascotte).
    achetable: true,
  };
}

function isMissingTable(err) {
  return err?.errno === 1146 || err?.code === 'ER_NO_SUCH_TABLE';
}

/** Codes des parures d'un élève (sa garde-robe). Base pas encore migrée : aucune. */
async function loadGardeRobeRows(db, playerId) {
  try {
    return await db.queryAll(
      `SELECT pp.parure_code, pp.prix, pp.created_at, p.nom, p.description, p.type, p.asset,
              p.pelage, p.rare, p.chapitre_min
         FROM gl_player_parures pp INNER JOIN gl_tenir_parures p ON p.code = pp.parure_code
        WHERE pp.player_id = ? ORDER BY pp.id ASC`,
      [playerId],
    );
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}

/** Parures posées sur la mascotte d'une équipe (une ligne par pose, la plus ancienne d'abord). */
async function loadPosees(db, gameId, teamId) {
  return db.queryAll(
    `SELECT gp.id, gp.parure_code, gp.achetee_par, gp.prix, gp.created_at, p.nom, p.type, p.asset, p.pelage
       FROM gl_game_parures gp INNER JOIN gl_tenir_parures p ON p.code = gp.parure_code
      WHERE gp.game_id = ? AND gp.team_id = ? AND gp.rendue_at IS NULL ORDER BY gp.id ASC`,
    [gameId, teamId],
  );
}

/**
 * Catalogue du comptoir + parures posées sur la mascotte de l'équipe du joueur + sa garde-robe
 * (M19 : ce qu'il a acheté, gardé toute l'année).
 */
async function listParures(playerId) {
  const self = await getPlayer(playerId);
  const rows = await queryAll(
    'SELECT * FROM gl_tenir_parures WHERE actif = 1 ORDER BY chapitre_min ASC, prix ASC, code ASC',
  );
  const live = await findLiveGameForClass(self.class_id);
  const plateau = live?.plateau_number != null ? Number(live.plateau_number) : null;
  const membership = live ? await findLiveMembership(playerId, self.class_id) : null;
  const worn = membership
    ? await loadPosees({ queryAll }, membership.gameId, membership.teamId)
    : [];
  const miennes = await loadGardeRobeRows({ queryAll }, playerId);
  const acquises = new Set(miennes.map((m) => String(m.parure_code)));
  const poseesParMoi = new Set(
    worn.filter((w) => Number(w.achetee_par) === Number(playerId)).map((w) => w.parure_code),
  );
  return {
    catalogue: rows.map((r) => ({
      ...formatParure(r),
      disponible: plateau == null || Number(r.chapitre_min) <= plateau,
      acquise: acquises.has(String(r.code)),
    })),
    portees: worn.map((w) => ({
      id: Number(w.id),
      code: String(w.parure_code),
      nom: w.nom,
      type: w.type,
      typeEffectif: parureTypeEffectif(w),
      asset: w.asset,
      pelage: w.pelage,
      pastille: w.asset ? null : parurePastille(w),
      acheteePar: w.achetee_par != null ? Number(w.achetee_par) : null,
      ressource: 'gemmes',
      prix: Number(w.prix) || 0,
      createdAt: w.created_at,
    })),
    gardeRobe: miennes.map((m) => ({
      code: String(m.parure_code),
      nom: m.nom,
      description: m.description || null,
      rare: Number(m.rare) === 1,
      type: m.type,
      typeEffectif: parureTypeEffectif(m),
      asset: m.asset,
      pelage: m.pelage,
      pastille: m.asset ? null : parurePastille(m),
      acquiseLe: m.created_at,
      posee: poseesParMoi.has(m.parure_code),
    })),
    // Sans équipe dans une partie en cours, la garde-robe se regarde mais rien ne se pose.
    peutPoser: !!membership,
    teamId: membership?.teamId ?? null,
    gameId: membership?.gameId ?? null,
  };
}

/** Parures portées par les équipes d'une partie (affichage sur la mascotte), sans doublon. */
async function listParuresForGame(gameId) {
  const rows = await queryAll(
    `SELECT gp.team_id, gp.parure_code, p.nom, p.type, p.asset, p.pelage
       FROM gl_game_parures gp INNER JOIN gl_tenir_parures p ON p.code = gp.parure_code
      WHERE gp.game_id = ? AND gp.rendue_at IS NULL ORDER BY gp.id ASC`,
    [gameId],
  );
  const byTeam = {};
  for (const r of rows) {
    const key = String(r.team_id);
    if (!byTeam[key]) byTeam[key] = [];
    // Deux élèves d'une équipe peuvent poser la même parure : la mascotte la porte une fois.
    if (byTeam[key].some((p) => p.code === String(r.parure_code))) continue;
    byTeam[key].push({
      code: String(r.parure_code),
      nom: r.nom,
      type: r.type,
      typeEffectif: parureTypeEffectif(r),
      asset: r.asset,
      pelage: r.pelage,
      pastille: r.asset ? null : parurePastille(r),
    });
  }
  return byTeam;
}

/**
 * Pose une parure sur la mascotte de l'équipe (dans la transaction de l'appelant). Une parure
 * déjà posée ne bouge pas ; une parure rangée puis reposée reprend sa ligne, **sans nouvel
 * évènement** : le journal de la classe ne dit « porte une nouvelle parure » qu'à la première
 * pose d'une parure par son propriétaire dans la partie.
 */
async function poserSurMascotteTx(tx, { membership, playerId, parure, prix = 0 }) {
  const ligne = await tx.queryOne(
    `SELECT id, rendue_at FROM gl_game_parures
      WHERE game_id = ? AND team_id = ? AND parure_code = ? AND achetee_par = ?
      ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [membership.gameId, membership.teamId, parure.code, playerId],
  );
  if (ligne && !ligne.rendue_at) return { id: Number(ligne.id), deja: true, event: null };
  if (ligne) {
    await tx.execute('UPDATE gl_game_parures SET rendue_at = NULL WHERE id = ?', [ligne.id]);
    return { id: Number(ligne.id), deja: false, event: null };
  }
  const insert = await tx.execute(
    `INSERT INTO gl_game_parures (game_id, team_id, parure_code, achetee_par, ressource, prix, created_at)
     VALUES (?, ?, ?, ?, 'gemmes', ?, NOW())`,
    [membership.gameId, membership.teamId, parure.code, playerId, prix],
  );
  const event = await insertGameEvent(tx, {
    gameId: membership.gameId,
    teamId: membership.teamId,
    actorType: 'team',
    actorId: String(playerId),
    eventType: 'parure',
    payload: { parureCode: parure.code, nom: parure.nom, teamId: membership.teamId },
  });
  return { id: Number(insert.insertId), deja: false, event };
}

/**
 * Droits de la garde-robe, rejoués par le serveur (garde-fou 9) : les parures ne sont pas
 * coupées pour la partie, et l'élève n'est pas spectateur d'un tour ouvert (absent ou en
 * retrait : il regarde, il ne touche à rien — M13).
 */
async function assertGardeRobeOuverte(playerId, classId, membership) {
  const live = await findLiveGameForClass(classId);
  if (!live || Number(live.id) !== Number(membership.gameId)) return;
  const settings = await getGameplaySettings();
  if (!isTenirGame(settings, live)) return;
  if (resolveTenirSettings(settings, live).parures === false) {
    throw makeHttpError('PARURES_DISABLED', 409);
  }
  const round = await queryOne(
    `SELECT r.phase, r.round_number FROM gl_games g
       INNER JOIN gl_game_rounds r ON r.game_id = g.id AND r.round_number = g.current_round_number
      WHERE g.id = ? LIMIT 1`,
    [Number(live.id)],
  );
  if (!round?.phase || round.phase === 'clos') return;
  const { estSpectateur } = require('./glEquipeEtat');
  if (
    await estSpectateur(
      { queryOne },
      { gameId: Number(live.id), playerId, roundNumber: Number(round.round_number) || 0 },
    )
  ) {
    throw makeHttpError('GARDE_ROBE_SPECTATEUR', 403);
  }
}

/**
 * Achat au comptoir (M19) : payée en gemmes, la parure entre dans la garde-robe de l'élève —
 * elle est à lui toute l'année — et se pose aussitôt sur la mascotte de son équipe. Une parure
 * déjà acquise ne se rachète pas. `ressource` : seul `gemmes` est admis (M1).
 */
async function acheterParure(playerId, code, ressource) {
  const self = await getPlayer(playerId);
  const parure = await queryOne(
    'SELECT * FROM gl_tenir_parures WHERE code = ? AND actif = 1 LIMIT 1',
    [code],
  );
  if (!parure) throw makeHttpError('PARURE_NOT_FOUND', 404);
  if (ressource != null && ressource !== '' && String(ressource).toLowerCase() !== 'gemmes') {
    throw makeHttpError('PARURE_RESSOURCE', 400);
  }
  // C10 : une parure sans image se porte en pastille texte ; elle reste achetable.
  const live = await findLiveGameForClass(self.class_id);
  if (!live) throw makeHttpError('NO_LIVE_GAME', 409);
  const settings = await getGameplaySettings();
  if (isTenirGame(settings, live) && resolveTenirSettings(settings, live).parures === false) {
    throw makeHttpError('PARURES_DISABLED', 409);
  }
  if (live.plateau_number != null && Number(parure.chapitre_min) > Number(live.plateau_number)) {
    throw makeHttpError('PARURE_CHAPTER', 409);
  }
  const membership = await findLiveMembership(playerId, self.class_id);
  if (!membership) throw makeHttpError('NO_LIVE_GAME', 409);
  const prix = Number(parure.prix) || 0;
  let result;
  await withTransaction(async (tx) => {
    const row = await tx.queryOne(
      'SELECT power_points FROM gl_players WHERE id = ? LIMIT 1 FOR UPDATE',
      [playerId],
    );
    const acquise = await tx.queryOne(
      'SELECT id FROM gl_player_parures WHERE player_id = ? AND parure_code = ? LIMIT 1',
      [playerId, parure.code],
    );
    if (acquise) throw makeHttpError('PARURE_DEJA_ACQUISE', 409);
    if (clampVitality(row.power_points) < prix) throw makeHttpError('PARURE_INSUFFICIENT', 409);
    await applyPlayerVitalityDelta(tx, {
      playerId,
      healthDelta: 0,
      powerDelta: -prix,
      cause: 'parure',
      gameId: membership.gameId,
    });
    await tx.execute(
      `INSERT INTO gl_player_parures (player_id, parure_code, prix, game_id, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [playerId, parure.code, prix, membership.gameId],
    );
    const pose = await poserSurMascotteTx(tx, { membership, playerId, parure, prix });
    result = {
      id: pose.id,
      code: parure.code,
      teamId: membership.teamId,
      prix,
      ressource: 'gemmes',
      event: pose.event,
    };
  });
  if (result.event) emitGlGameEvent(membership.gameId, result.event);
  return result;
}

/** La parure du catalogue que l'élève possède, ou 404 `PARURE_PAS_A_TOI`. */
async function parureDeLaGardeRobe(playerId, code) {
  const parure = await queryOne(
    `SELECT p.* FROM gl_player_parures pp INNER JOIN gl_tenir_parures p ON p.code = pp.parure_code
      WHERE pp.player_id = ? AND pp.parure_code = ? LIMIT 1`,
    [playerId, String(code || '')],
  );
  if (!parure) throw makeHttpError('PARURE_PAS_A_TOI', 404);
  return parure;
}

/**
 * Garde-robe (M19) : l'élève pose une de SES parures sur la mascotte de son équipe du moment —
 * c'est ainsi qu'elle le suit d'un chapitre à l'autre, quand les équipes changent. Gratuit,
 * sans limite ; rejouer le geste ne fait rien de plus.
 */
async function poserParure(playerId, code) {
  const self = await getPlayer(playerId);
  const parure = await parureDeLaGardeRobe(playerId, code);
  const membership = await findLiveMembership(playerId, self.class_id);
  if (!membership) throw makeHttpError('NO_LIVE_GAME', 409);
  await assertGardeRobeOuverte(playerId, self.class_id, membership);
  let pose;
  await withTransaction(async (tx) => {
    pose = await poserSurMascotteTx(tx, { membership, playerId, parure, prix: 0 });
  });
  if (pose.event) emitGlGameEvent(membership.gameId, pose.event);
  return { code: parure.code, teamId: membership.teamId, posee: true, deja: pose.deja };
}

/** Garde-robe : l'élève range une parure qu'il avait posée (elle reste à lui). */
async function rangerParure(playerId, code) {
  const self = await getPlayer(playerId);
  const parure = await parureDeLaGardeRobe(playerId, code);
  const membership = await findLiveMembership(playerId, self.class_id);
  if (!membership) throw makeHttpError('NO_LIVE_GAME', 409);
  await assertGardeRobeOuverte(playerId, self.class_id, membership);
  await execute(
    `UPDATE gl_game_parures SET rendue_at = NOW()
      WHERE game_id = ? AND team_id = ? AND parure_code = ? AND achetee_par = ? AND rendue_at IS NULL`,
    [membership.gameId, membership.teamId, parure.code, playerId],
  );
  return { code: parure.code, teamId: membership.teamId, posee: false };
}

module.exports = {
  ANNONCE_TYPES,
  resolveMarketPlaceError,
  findCurrentGameForClass,
  findLiveGameForClass,
  findLiveMembership,
  listAnnonces,
  createAnnonce,
  deleteAnnonce,
  repondreAnnonce,
  closeAnnoncesForTradeTx,
  expireAnnoncesForClassTx,
  donner,
  listParures,
  listParuresForGame,
  parurePastille,
  parureTypeEffectif,
  acheterParure,
  poserParure,
  rangerParure,
};
