'use strict';

const { queryAll, queryOne, execute, withTransaction } = require('../database');
const {
  clampVitality,
  applyPlayerVitalityDelta,
  resolveVitalityCaps,
  wouldGainExceedCap,
  VITALITY_MAX,
} = require('./glVitality');
const { getGameplaySettings } = require('./glSettings');
const { isTenirGame, classeJoueTenir } = require('./glTenir');
const {
  normalizeFeuilletCodes,
  assertFeuilletsTradable,
  assertPlayerOwnsFeuillets,
  replaceSideFeuillets,
  loadSideFeuilletsByPlayer,
  loadSideFeuilletsByTradeAndPlayer,
  deliverFeuillets,
  resolveFeuilletTradeError,
} = require('./glMarketFeuillets');
const { httpError } = require('./shared/httpError');
/** Signature historique `(message, status)` du marché / des sorts. */
const makeHttpError = (message, status) => httpError(status, message);

/**
 * Ensemble unifié (M1) — une seule monnaie. Une classe qui joue « Tenir à deux » n'échange
 * que des gemmes et des pages : `gemmesSeules(classId)` le dit, et ferme au passage ce qui
 * parlait encore de cœurs (un échange en cours est annulé, une annonce ouverte expire) —
 * rien n'attend, personne n'a rien à faire. Une seule fois tant que la classe reste « Tenir » :
 * plus aucun cœur ne peut alors entrer sur le Marché (`assertHeartsTradable`). Dès qu'une classe
 * est vue au jeu classique, ici ou au dépôt d'une offre en cœurs, elle est à refermer de nouveau
 * à son retour.
 */
const classesPurgees = new Set();
async function gemmesSeules(classId, gameplay = null) {
  const id = Number(classId);
  if (!(id > 0)) return false;
  const settings = gameplay || (await getGameplaySettings());
  if (!(await classeJoueTenir({ queryOne }, id, settings))) {
    classesPurgees.delete(id);
    return false;
  }
  if (!classesPurgees.has(id)) {
    await execute(
      `UPDATE gl_market_trades t SET t.status = 'cancelled', t.updated_at = NOW()
        WHERE t.class_id = ? AND t.status = 'negotiating'
          AND EXISTS (SELECT 1 FROM gl_market_trade_sides s
                       WHERE s.trade_id = t.id AND s.offer_health > 0)`,
      [id],
    );
    try {
      await execute(
        `UPDATE gl_market_annonces SET statut = 'expiree', closed_at = NOW()
          WHERE class_id = ? AND statut = 'ouverte'
            AND (COALESCE(JSON_VALUE(cherche_json, '$.coeurs'), 0) > 0
              OR COALESCE(JSON_VALUE(offre_json, '$.coeurs'), 0) > 0)`,
        [id],
      );
    } catch (err) {
      // Base sans la place du Marché (migration 330 absente) : rien à faire expirer.
      if (err?.errno !== 1146 && err?.code !== 'ER_NO_SUCH_TABLE') throw err;
    }
    classesPurgees.add(id);
  }
  return true;
}

const MIN_MESSAGE_LEN = 2;
const MAX_MESSAGE_LEN = 2000;

function normalizePlayerPair(playerAId, playerBId) {
  const a = Number(playerAId);
  const b = Number(playerBId);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) {
    const err = new Error('INVALID_PLAYER_IDS');
    err.status = 400;
    throw err;
  }
  if (a === b) {
    const err = new Error('SAME_PLAYER');
    err.status = 400;
    throw err;
  }
  return a < b ? { low: a, high: b } : { low: b, high: a };
}

function parseOfferAmount(value) {
  if (value == null) return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    const err = new Error('INVALID_OFFER');
    err.status = 400;
    throw err;
  }
  return clampVitality(n);
}

function resolveMarketError(err) {
  const map = {
    INVALID_PLAYER_IDS: { status: 400, error: 'Identifiants joueurs invalides' },
    SAME_PLAYER: { status: 400, error: 'Impossible d’échanger avec soi-même' },
    INVALID_OFFER: { status: 400, error: 'Montant d’offre invalide' },
    PLAYER_NOT_FOUND: { status: 404, error: 'Joueur introuvable' },
    PEER_NOT_FOUND: { status: 404, error: 'Camarade introuvable' },
    PEER_WRONG_CLASS: { status: 403, error: 'Ce joueur n’est pas dans ta classe' },
    TRADE_NOT_FOUND: { status: 404, error: 'Échange introuvable' },
    TRADE_NOT_NEGOTIATING: { status: 409, error: 'Cet échange n’est plus en cours' },
    TRADE_FROZEN: {
      status: 409,
      error:
        'Les offres sont figées tant qu’une case « J’accepte » est cochée : décoche la tienne, ou demande à l’autre de décocher la sienne.',
    },
    ACTIVE_TRADE_EXISTS: { status: 409, error: 'Un échange est déjà en cours avec ce joueur' },
    EMPTY_TRADE: {
      status: 400,
      error: 'Au moins un joueur doit proposer quelque chose (des gemmes ou une page)',
    },
    HEARTS_NOT_TRADABLE: {
      status: 409,
      error: 'Le Marché n’échange que des gemmes et des pages',
    },
    INSUFFICIENT_BALANCE: { status: 409, error: 'Solde insuffisant pour finaliser l’échange' },
    VITALITY_CAP_EXCEEDED: {
      status: 409,
      error:
        'Cet échange ferait dépasser le plafond de la bourse d’un joueur : rien n’est transféré',
    },
    NOT_PARTICIPANT: { status: 403, error: 'Tu ne participes pas à cet échange' },
    INVALID_MESSAGE: {
      status: 400,
      error: `Message invalide (${MIN_MESSAGE_LEN}-${MAX_MESSAGE_LEN} caractères)`,
    },
    NO_CLASS: { status: 400, error: 'Classe introuvable pour ce joueur' },
  };
  if (err?.message && map[err.message]) return map[err.message];
  return resolveFeuilletTradeError(err);
}

async function getPlayerRow(playerId) {
  const row = await queryOne(
    `SELECT id, class_id, pseudo, is_active, health_points, power_points
       FROM gl_players
      WHERE id = ?
      LIMIT 1`,
    [playerId],
  );
  if (!row) {
    throw makeHttpError('PLAYER_NOT_FOUND', 404);
  }
  return row;
}

async function assertPeerInSameClass(selfPlayerId, peerPlayerId) {
  const self = await getPlayerRow(selfPlayerId);
  if (!self.class_id) {
    throw makeHttpError('NO_CLASS', 400);
  }
  const peer = await getPlayerRow(peerPlayerId);
  if (!peer.is_active) {
    throw makeHttpError('PEER_NOT_FOUND', 404);
  }
  if (Number(peer.class_id) !== Number(self.class_id)) {
    throw makeHttpError('PEER_WRONG_CLASS', 403);
  }
  return { self, peer, classId: Number(self.class_id) };
}

function formatSideRow(row, playersById, feuilletsByPlayer = null, { gemmes = false } = {}) {
  const player = playersById.get(Number(row.player_id)) || {};
  const side = {
    playerId: Number(row.player_id),
    pseudo: player.pseudo || null,
    offerPower: Number(row.offer_power) || 0,
    offerFeuillets: feuilletsByPlayer?.get(Number(row.player_id)) || [],
    accepted: !!Number(row.accepted),
    acceptedAt: row.accepted_at || null,
  };
  // M1 : dans une classe « Tenir », un échange ne sert aucun cœur — ni aucun solde (bourses
  // privées, garde-fou 6 : le partenaire peut être d'une autre équipe ; chacun lit sa bourse
  // sur son propre profil).
  if (!gemmes) {
    side.offerHealth = Number(row.offer_health) || 0;
    side.healthPoints = player.health_points != null ? clampVitality(player.health_points) : null;
    side.powerPoints = player.power_points != null ? clampVitality(player.power_points) : null;
  }
  return side;
}

function formatMessageRow(row, playersById) {
  const player = playersById.get(Number(row.author_player_id)) || {};
  return {
    id: Number(row.id),
    authorPlayerId: Number(row.author_player_id),
    authorPseudo: player.pseudo || null,
    body: row.body,
    createdAt: row.created_at,
  };
}

async function loadPlayersForTrade(trade) {
  const ids = [trade.player_low_id, trade.player_high_id];
  const rows = await queryAll(
    `SELECT id, pseudo, health_points, power_points
       FROM gl_players
      WHERE id IN (?, ?)`,
    ids,
  );
  const map = new Map();
  for (const row of rows) {
    map.set(Number(row.id), row);
  }
  return map;
}

function formatTradeRow(
  trade,
  { sides, messages, playersById, feuilletsByPlayer, gemmes = false },
) {
  return {
    id: Number(trade.id),
    classId: Number(trade.class_id),
    status: trade.status,
    frozen: !!trade.frozen_at,
    frozenAt: trade.frozen_at || null,
    initiatorPlayerId: Number(trade.initiator_player_id),
    createdAt: trade.created_at,
    updatedAt: trade.updated_at,
    completedAt: trade.completed_at || null,
    sides: sides.map((row) => formatSideRow(row, playersById, feuilletsByPlayer, { gemmes })),
    messages: messages.map((row) => formatMessageRow(row, playersById)),
  };
}

/**
 * Charge les payloads d'une page d'échanges en requêtes GROUPÉES : une requête
 * par table (échanges, côtés, messages, feuillets, joueurs) quel que soit le
 * nombre d'échanges, au lieu de quatre requêtes par échange. Toute la classe
 * recharge sa page de marché sur `gl:market:trade-changed` : le coût doit rester
 * constant.
 * @returns {Promise<Map<number, object>>} payloads indexés par id d'échange
 */
async function buildTradePayloadsByIds(tradeIds) {
  const byId = new Map();
  const ids = [...new Set(tradeIds.map((id) => Number(id)))].filter(
    (id) => Number.isFinite(id) && id > 0,
  );
  if (!ids.length) return byId;
  const marks = ids.map(() => '?').join(', ');

  const trades = await queryAll(`SELECT * FROM gl_market_trades WHERE id IN (${marks})`, ids);
  if (!trades.length) return byId;

  // Les ORDER BY par échange (côtés par joueur, messages par id) survivent au
  // groupement : le tri global se partitionne tel quel par trade_id.
  const sideRows = await queryAll(
    `SELECT * FROM gl_market_trade_sides WHERE trade_id IN (${marks}) ORDER BY player_id ASC`,
    ids,
  );
  const messageRows = await queryAll(
    `SELECT * FROM gl_market_trade_messages WHERE trade_id IN (${marks}) ORDER BY id ASC`,
    ids,
  );
  const feuilletsByTrade = await loadSideFeuilletsByTradeAndPlayer({ queryAll }, ids);

  const playerIds = [
    ...new Set(trades.flatMap((t) => [Number(t.player_low_id), Number(t.player_high_id)])),
  ];
  const playersById = new Map();
  if (playerIds.length) {
    const playerRows = await queryAll(
      `SELECT id, pseudo, health_points, power_points
         FROM gl_players
        WHERE id IN (${playerIds.map(() => '?').join(', ')})`,
      playerIds,
    );
    for (const row of playerRows) {
      playersById.set(Number(row.id), row);
    }
  }

  const sidesByTrade = new Map();
  for (const row of sideRows) {
    const key = Number(row.trade_id);
    if (!sidesByTrade.has(key)) sidesByTrade.set(key, []);
    sidesByTrade.get(key).push(row);
  }
  const messagesByTrade = new Map();
  for (const row of messageRows) {
    const key = Number(row.trade_id);
    if (!messagesByTrade.has(key)) messagesByTrade.set(key, []);
    messagesByTrade.get(key).push(row);
  }

  // M1 : une classe « Tenir » ne voit aucun cœur dans ses échanges (une lecture par classe).
  const gameplay = await getGameplaySettings();
  const gemmesParClasse = new Map();
  for (const trade of trades) {
    const cid = Number(trade.class_id);
    if (!gemmesParClasse.has(cid)) {
      gemmesParClasse.set(cid, await classeJoueTenir({ queryOne }, cid, gameplay));
    }
  }

  for (const trade of trades) {
    const tradeId = Number(trade.id);
    byId.set(
      tradeId,
      formatTradeRow(trade, {
        gemmes: gemmesParClasse.get(Number(trade.class_id)) === true,
        sides: sidesByTrade.get(tradeId) || [],
        messages: messagesByTrade.get(tradeId) || [],
        playersById,
        feuilletsByPlayer: feuilletsByTrade.get(tradeId) || new Map(),
      }),
    );
  }
  return byId;
}

async function buildTradePayload(tradeId) {
  const payloads = await buildTradePayloadsByIds([tradeId]);
  return payloads.get(Number(tradeId)) || null;
}

async function findActiveTradeForPair(classId, playerLowId, playerHighId) {
  return queryOne(
    `SELECT id FROM gl_market_trades
      WHERE class_id = ? AND player_low_id = ? AND player_high_id = ? AND status = 'negotiating'
      LIMIT 1`,
    [classId, playerLowId, playerHighId],
  );
}

async function settleTradeInTx(tx, tradeId) {
  const trade = await tx.queryOne(
    'SELECT * FROM gl_market_trades WHERE id = ? LIMIT 1 FOR UPDATE',
    [tradeId],
  );
  if (!trade || trade.status !== 'negotiating') {
    throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
  }

  const sides = await tx.queryAll(
    'SELECT * FROM gl_market_trade_sides WHERE trade_id = ? ORDER BY player_id ASC',
    [tradeId],
  );
  if (sides.length !== 2 || !sides.every((s) => Number(s.accepted) === 1)) {
    throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
  }

  const lowSide = sides.find((s) => Number(s.player_id) === Number(trade.player_low_id));
  const highSide = sides.find((s) => Number(s.player_id) === Number(trade.player_high_id));
  const lowHealth = Number(lowSide.offer_health) || 0;
  const lowPower = Number(lowSide.offer_power) || 0;
  const highHealth = Number(highSide.offer_health) || 0;
  const highPower = Number(highSide.offer_power) || 0;

  const feuilletsByPlayer = await loadSideFeuilletsByPlayer(tx, tradeId);
  const lowCodes = (feuilletsByPlayer.get(Number(trade.player_low_id)) || []).map(
    (f) => f.feuilletCode,
  );
  const highCodes = (feuilletsByPlayer.get(Number(trade.player_high_id)) || []).map(
    (f) => f.feuilletCode,
  );

  if (lowHealth + lowPower + highHealth + highPower + lowCodes.length + highCodes.length === 0) {
    throw makeHttpError('EMPTY_TRADE', 400);
  }

  // Second verrou : une offre a pu être posée avant que le réglage ne bascule.
  // On refuse la finalisation plutôt que d'ignorer silencieusement une partie de
  // l'offre acceptée par les deux joueurs.
  await assertHeartsTradable(lowHealth + highHealth, Number(trade.class_id));
  await assertFeuilletsTradable([...lowCodes, ...highCodes]);

  const playerLow = await tx.queryOne(
    'SELECT id, health_points, power_points FROM gl_players WHERE id = ? LIMIT 1 FOR UPDATE',
    [trade.player_low_id],
  );
  const playerHigh = await tx.queryOne(
    'SELECT id, health_points, power_points FROM gl_players WHERE id = ? LIMIT 1 FOR UPDATE',
    [trade.player_high_id],
  );

  if (!playerLow || !playerHigh) {
    throw makeHttpError('PLAYER_NOT_FOUND', 404);
  }

  if (
    clampVitality(playerLow.health_points) < lowHealth ||
    clampVitality(playerLow.power_points) < lowPower ||
    clampVitality(playerHigh.health_points) < highHealth ||
    clampVitality(playerHigh.power_points) < highPower
  ) {
    throw makeHttpError('INSUFFICIENT_BALANCE', 409);
  }

  // Le plafond de jeu s'applique aussi au troc : sans cela, le marché serait le
  // contournement évident du plafond (« donne-moi tes cœurs, je suis à 5 »).
  // On REFUSE l'échange plutôt que de rogner le gain : un `applyDeltaWithCap`
  // silencieux débiterait le donneur et jetterait la monnaie (même principe que
  // HEARTS_NOT_TRADABLE — « refuser, jamais amputer en silence »).
  const caps = resolveVitalityCaps(await getGameplaySettings());
  const lowHealthDelta = -lowHealth + highHealth;
  const lowPowerDelta = -lowPower + highPower;
  const highHealthDelta = -highHealth + lowHealth;
  const highPowerDelta = -highPower + lowPower;
  if (
    wouldGainExceedCap(playerLow.health_points, lowHealthDelta, caps.maxHealth) ||
    wouldGainExceedCap(playerLow.power_points, lowPowerDelta, caps.maxPower) ||
    wouldGainExceedCap(playerHigh.health_points, highHealthDelta, caps.maxHealth) ||
    wouldGainExceedCap(playerHigh.power_points, highPowerDelta, caps.maxPower)
  ) {
    throw makeHttpError('VITALITY_CAP_EXCEEDED', 409);
  }
  await applyPlayerVitalityDelta(tx, {
    playerId: trade.player_low_id,
    healthDelta: lowHealthDelta,
    powerDelta: lowPowerDelta,
    caps,
    cause: 'echange',
  });
  await applyPlayerVitalityDelta(tx, {
    playerId: trade.player_high_id,
    healthDelta: highHealthDelta,
    powerDelta: highPowerDelta,
    caps,
    cause: 'echange',
  });

  // Feuillets : copie vers l'équipe courante du receveur. La possession du
  // donneur est relue ici (et non au dépôt de l'offre) pour que l'effacement
  // transmis soit celui du moment de l'échange.
  if (lowCodes.length) {
    const giverStates = await assertPlayerOwnsFeuillets(trade.player_low_id, lowCodes);
    await deliverFeuillets(tx, {
      giverStates,
      receiverId: trade.player_high_id,
      codes: lowCodes,
    });
  }
  if (highCodes.length) {
    const giverStates = await assertPlayerOwnsFeuillets(trade.player_high_id, highCodes);
    await deliverFeuillets(tx, {
      giverStates,
      receiverId: trade.player_low_id,
      codes: highCodes,
    });
  }

  await tx.execute(
    `UPDATE gl_market_trades
        SET status = 'completed', completed_at = NOW(), updated_at = NOW()
      WHERE id = ?`,
    [tradeId],
  );
  // Place publique (« Tenir à deux ») : l'annonce qui a ouvert cet échange est conclue.
  // Chargé à l'appel : glMarketPlace dépend de ce module.
  await require('./glMarketPlace').closeAnnoncesForTradeTx(tx, tradeId);
}

async function assertTradeParticipant(tradeId, playerId) {
  const trade = await queryOne('SELECT * FROM gl_market_trades WHERE id = ? LIMIT 1', [tradeId]);
  if (!trade) {
    throw makeHttpError('TRADE_NOT_FOUND', 404);
  }
  const pid = Number(playerId);
  if (pid !== Number(trade.player_low_id) && pid !== Number(trade.player_high_id)) {
    throw makeHttpError('NOT_PARTICIPANT', 403);
  }
  return trade;
}

/**
 * Camarades de classe. « Tenir à deux » (spec § 8) : les bourses ne sont servies que pour les
 * coéquipiers du joueur dans la partie `live` de la classe ; les autres camarades apparaissent
 * sans solde (le nom d'équipe reste visible). Hors mode tenir, comportement historique.
 */
async function listClassmates(playerId) {
  const self = await getPlayerRow(playerId);
  if (!self.class_id) return [];
  const rows = await queryAll(
    `SELECT id, pseudo, health_points, power_points
       FROM gl_players
      WHERE class_id = ? AND is_active = 1 AND id <> ?
      ORDER BY pseudo ASC`,
    [self.class_id, playerId],
  );
  const live = await queryOne(
    `SELECT id, tenir_profil FROM gl_games WHERE class_id = ? AND status = 'live' ORDER BY id DESC LIMIT 1`,
    [self.class_id],
  );
  const settings = await getGameplaySettings();
  const tenirMode = !!live && isTenirGame(settings, live);
  // M1 : une classe « Tenir » ne sert que des gemmes, même hors partie en cours.
  const gemmes = await gemmesSeules(self.class_id, settings);
  const teamsByPlayer = new Map();
  if (live) {
    const members = await queryAll(
      `SELECT tm.player_id, tm.team_id, t.name, t.type FROM gl_team_members tm
         INNER JOIN gl_teams t ON t.id = tm.team_id WHERE tm.game_id = ?`,
      [live.id],
    );
    for (const m of members) {
      teamsByPlayer.set(Number(m.player_id), {
        teamId: Number(m.team_id),
        name: m.name,
        type: m.type,
      });
    }
  }
  const selfTeamId = teamsByPlayer.get(Number(playerId))?.teamId ?? null;
  return rows.map((row) => {
    const team = teamsByPlayer.get(Number(row.id)) || null;
    const sameTeam = selfTeamId != null && team?.teamId === selfTeamId;
    const out = {
      id: Number(row.id),
      pseudo: row.pseudo,
      teamId: team?.teamId ?? null,
      teamName: team?.name ?? null,
      teamType: team?.type ?? null,
    };
    // Bourses privées (garde-fou 6) : dans une classe « Tenir », seule sa propre équipe — que
    // la partie soit en cours, en pause, close, ou la suivante encore en préparation.
    if (!(tenirMode || gemmes) || sameTeam) {
      if (!gemmes) out.healthPoints = clampVitality(row.health_points);
      out.powerPoints = clampVitality(row.power_points);
    }
    return out;
  });
}

async function listTradesForPlayer(playerId, { page = 1, pageSize = 20 } = {}) {
  const offset = (Math.max(1, page) - 1) * pageSize;
  const pid = Number(playerId);
  // M1 : un échange qui parlait encore de cœurs se ferme seul dans une classe « Tenir ».
  const moi = await queryOne('SELECT class_id FROM gl_players WHERE id = ? LIMIT 1', [pid]);
  if (moi?.class_id) await gemmesSeules(moi.class_id);
  const totalRow = await queryOne(
    `SELECT COUNT(*) AS c FROM gl_market_trades
      WHERE (player_low_id = ? OR player_high_id = ?)
        AND status IN ('negotiating', 'completed')`,
    [pid, pid],
  );
  // G5 (audit 2026-09) : LIMIT/OFFSET paramétrés, passés en chaîne (le protocole préparé
  // de mysql2 encode un nombre JS en DOUBLE, refusé par MySQL pour LIMIT).
  const rows = await queryAll(
    `SELECT id FROM gl_market_trades
      WHERE (player_low_id = ? OR player_high_id = ?)
        AND status IN ('negotiating', 'completed')
      ORDER BY
        CASE status WHEN 'negotiating' THEN 0 ELSE 1 END,
        updated_at DESC,
        id DESC
      LIMIT ? OFFSET ?`,
    [pid, pid, String(Number(pageSize)), String(offset)],
  );
  const payloads = await buildTradePayloadsByIds(rows.map((row) => row.id));
  const items = [];
  for (const row of rows) {
    const payload = payloads.get(Number(row.id));
    if (payload) items.push(payload);
  }
  return {
    items,
    page: Math.max(1, page),
    pageSize,
    total: Number(totalRow?.c || 0),
  };
}

async function createTrade(initiatorPlayerId, peerPlayerId) {
  const { classId } = await assertPeerInSameClass(initiatorPlayerId, peerPlayerId);
  const { low, high } = normalizePlayerPair(initiatorPlayerId, peerPlayerId);

  const existing = await findActiveTradeForPair(classId, low, high);
  if (existing) {
    const payload = await buildTradePayload(existing.id);
    const err = makeHttpError('ACTIVE_TRADE_EXISTS', 409);
    err.trade = payload;
    throw err;
  }

  const result = await withTransaction(async (tx) => {
    const insert = await tx.execute(
      `INSERT INTO gl_market_trades
        (class_id, player_low_id, player_high_id, status, initiator_player_id, created_at, updated_at)
       VALUES (?, ?, ?, 'negotiating', ?, NOW(), NOW())`,
      [classId, low, high, initiatorPlayerId],
    );
    const tradeId = Number(insert.insertId);
    await tx.execute(
      `INSERT INTO gl_market_trade_sides (trade_id, player_id, offer_health, offer_power, accepted)
       VALUES (?, ?, 0, 0, 0), (?, ?, 0, 0, 0)`,
      [tradeId, low, tradeId, high],
    );
    return tradeId;
  });

  return buildTradePayload(result);
}

/**
 * Les cœurs ne circulent sur le Marché que si `gameplay.market_hearts_enabled` est vrai
 * (faux par défaut). Un cœur peut être retiré pour un écart de conduite : le laisser
 * s'échanger permettrait de racheter — ou de se faire offrir — la sanction.
 * Ensemble unifié (M1) : dans une classe qui joue « Tenir à deux », ils ne circulent jamais,
 * quel que soit ce réglage — il n'y a qu'une monnaie, les gemmes.
 */
async function assertHeartsTradable(healthAmount, classId = null) {
  if (!healthAmount) return;
  const gameplay = await getGameplaySettings();
  if (gameplay.marketHeartsEnabled !== true) {
    throw makeHttpError('HEARTS_NOT_TRADABLE', 409);
  }
  if (classId != null && (await classeJoueTenir({ queryOne }, classId, gameplay))) {
    throw makeHttpError('HEARTS_NOT_TRADABLE', 409);
  }
  // Un cœur entre sur le Marché : si la classe revient à « Tenir », il faudra le refermer.
  classesPurgees.delete(Number(classId));
}

/**
 * Contrôles d'une part d'échange, avant toute écriture : montants, cœurs (M1), pages
 * échangeables et possédées. Renvoie la part normalisée.
 */
async function validerOffre(playerId, { offerHealth, offerPower, offerFeuillets }) {
  const health = parseOfferAmount(offerHealth);
  const power = parseOfferAmount(offerPower);
  const feuilletCodes = normalizeFeuilletCodes(offerFeuillets);
  await assertHeartsTradable(health, health ? (await getPlayerRow(playerId)).class_id : null);
  await assertFeuilletsTradable(feuilletCodes);
  await assertPlayerOwnsFeuillets(playerId, feuilletCodes);
  return { playerId: Number(playerId), health, power, feuilletCodes };
}

/** Échange relu sous verrou : en négociation, participants, non figé. */
async function lockTradeForOfferTx(tx, tradeId, playerIds) {
  const trade = await tx.queryOne(
    'SELECT * FROM gl_market_trades WHERE id = ? LIMIT 1 FOR UPDATE',
    [tradeId],
  );
  if (!trade) throw makeHttpError('TRADE_NOT_FOUND', 404);
  if (trade.status !== 'negotiating') throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
  for (const pid of playerIds) {
    if (pid !== Number(trade.player_low_id) && pid !== Number(trade.player_high_id)) {
      throw makeHttpError('NOT_PARTICIPANT', 403);
    }
  }
  if (trade.frozen_at) {
    throw makeHttpError('TRADE_FROZEN', 409);
  }
  return trade;
}

async function writeOfferTx(tx, tradeId, { playerId, health, power, feuilletCodes }) {
  await tx.execute(
    `UPDATE gl_market_trade_sides
        SET offer_health = ?, offer_power = ?
      WHERE trade_id = ? AND player_id = ?`,
    [health, power, tradeId, playerId],
  );
  await replaceSideFeuillets(tx, { tradeId, playerId, codes: feuilletCodes });
}

async function updateOffer(tradeId, playerId, { offerHealth, offerPower, offerFeuillets }) {
  const offre = await validerOffre(playerId, { offerHealth, offerPower, offerFeuillets });

  await withTransaction(async (tx) => {
    await lockTradeForOfferTx(tx, tradeId, [offre.playerId]);
    await writeOfferTx(tx, tradeId, offre);
    await tx.execute('UPDATE gl_market_trades SET updated_at = NOW() WHERE id = ?', [tradeId]);
  });

  return buildTradePayload(tradeId);
}

/**
 * Audit du 03/12/2026, S29 et S30 : remplace **toutes** les parts données d'un échange en une
 * seule transaction. Chaque part est validée avant toute écriture ; puis, sous le verrou de
 * l'échange (statut, participants, gel relu — « J'accepte » attend ce verrou), les parts sont
 * écrites et `apres(tx)` s'exécute dans la même transaction (rattachement d'annonce). Une erreur
 * n'écrit rien. `offres` : `[{ playerId, offerHealth?, offerPower?, offerFeuillets? }]`.
 */
async function remplacerOffres(tradeId, offres, { apres = null } = {}) {
  const validees = [];
  for (const o of offres) validees.push(await validerOffre(o.playerId, o));

  await withTransaction(async (tx) => {
    await lockTradeForOfferTx(
      tx,
      tradeId,
      validees.map((o) => o.playerId),
    );
    for (const o of validees) await writeOfferTx(tx, tradeId, o);
    await tx.execute('UPDATE gl_market_trades SET updated_at = NOW() WHERE id = ?', [tradeId]);
    if (apres) await apres(tx);
  });

  return buildTradePayload(tradeId);
}

async function setAccepted(tradeId, playerId, accepted) {
  let classId = null;

  await withTransaction(async (tx) => {
    const trade = await tx.queryOne(
      'SELECT * FROM gl_market_trades WHERE id = ? LIMIT 1 FOR UPDATE',
      [tradeId],
    );
    if (!trade) throw makeHttpError('TRADE_NOT_FOUND', 404);
    if (trade.status !== 'negotiating') throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
    classId = Number(trade.class_id);

    const pid = Number(playerId);
    if (pid !== Number(trade.player_low_id) && pid !== Number(trade.player_high_id)) {
      throw makeHttpError('NOT_PARTICIPANT', 403);
    }

    if (accepted) {
      await tx.execute(
        `UPDATE gl_market_trade_sides
            SET accepted = 1, accepted_at = NOW()
          WHERE trade_id = ? AND player_id = ?`,
        [tradeId, playerId],
      );
    } else {
      await tx.execute(
        `UPDATE gl_market_trade_sides
            SET accepted = 0, accepted_at = NULL
          WHERE trade_id = ? AND player_id = ?`,
        [tradeId, playerId],
      );
    }

    const sides = await tx.queryAll(
      'SELECT accepted FROM gl_market_trade_sides WHERE trade_id = ?',
      [tradeId],
    );
    const anyAccepted = sides.some((s) => Number(s.accepted) === 1);
    const allAccepted = sides.length === 2 && sides.every((s) => Number(s.accepted) === 1);

    if (anyAccepted && !trade.frozen_at) {
      await tx.execute(
        'UPDATE gl_market_trades SET frozen_at = NOW(), updated_at = NOW() WHERE id = ?',
        [tradeId],
      );
    } else if (!anyAccepted && trade.frozen_at) {
      await tx.execute(
        'UPDATE gl_market_trades SET frozen_at = NULL, updated_at = NOW() WHERE id = ?',
        [tradeId],
      );
    } else {
      await tx.execute('UPDATE gl_market_trades SET updated_at = NOW() WHERE id = ?', [tradeId]);
    }

    if (allAccepted) {
      await settleTradeInTx(tx, tradeId);
    }
  });

  const payload = await buildTradePayload(tradeId);
  return { trade: payload, classId };
}

async function cancelTrade(tradeId, playerId) {
  let classId = null;
  await withTransaction(async (tx) => {
    const trade = await tx.queryOne(
      'SELECT * FROM gl_market_trades WHERE id = ? LIMIT 1 FOR UPDATE',
      [tradeId],
    );
    if (!trade) throw makeHttpError('TRADE_NOT_FOUND', 404);
    if (trade.status !== 'negotiating') throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
    classId = Number(trade.class_id);
    const pid = Number(playerId);
    if (pid !== Number(trade.player_low_id) && pid !== Number(trade.player_high_id)) {
      throw makeHttpError('NOT_PARTICIPANT', 403);
    }
    await tx.execute(
      `UPDATE gl_market_trades SET status = 'cancelled', updated_at = NOW() WHERE id = ?`,
      [tradeId],
    );
  });
  const payload = await buildTradePayload(tradeId);
  return { trade: payload, classId };
}

async function appendMessage(tradeId, playerId, bodyRaw) {
  const body = String(bodyRaw || '').trim();
  if (body.length < MIN_MESSAGE_LEN || body.length > MAX_MESSAGE_LEN) {
    throw makeHttpError('INVALID_MESSAGE', 400);
  }

  const trade = await assertTradeParticipant(tradeId, playerId);
  if (trade.status !== 'negotiating') {
    throw makeHttpError('TRADE_NOT_NEGOTIATING', 409);
  }

  const result = await execute(
    `INSERT INTO gl_market_trade_messages (trade_id, author_player_id, body, created_at)
     VALUES (?, ?, ?, NOW())`,
    [tradeId, playerId, body],
  );
  await execute('UPDATE gl_market_trades SET updated_at = NOW() WHERE id = ?', [tradeId]);

  const message = await queryOne('SELECT * FROM gl_market_trade_messages WHERE id = ? LIMIT 1', [
    result.insertId,
  ]);
  const playersById = await loadPlayersForTrade(trade);
  return {
    tradeId: Number(tradeId),
    classId: Number(trade.class_id),
    message: formatMessageRow(message, playersById),
  };
}

module.exports = {
  VITALITY_MAX,
  MIN_MESSAGE_LEN,
  MAX_MESSAGE_LEN,
  normalizePlayerPair,
  parseOfferAmount,
  resolveMarketError,
  listClassmates,
  listTradesForPlayer,
  createTrade,
  buildTradePayload,
  gemmesSeules,
  assertTradeParticipant,
  updateOffer,
  remplacerOffres,
  setAccepted,
  appendMessage,
  cancelTrade,
};
