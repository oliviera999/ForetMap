// O10 — helpers runtime à I/O partagés extraits de routes/gl/games.js (déplacement
// pur byte-identique). Ces fonctions à DB (readGameState, getPlayerGameMembership,
// ensurePlayerInGameClass, recordVitalityChangeEvent) et la résolution d'erreur
// roster (resolveRosterError) sont partagées par plusieurs sous-domaines de la
// route (roster, vitalité, événements, markers) : les sortir ici débloque le
// découpage futur en sous-routeurs sans import circulaire games.js↔sous-routeur.
const { queryAll, queryOne, execute: dbExecute } = require('../../database');
const {
  normalizeEventRow,
  replayGameEvents,
  insertGameEvent,
  redactGameEventsForViewer,
} = require('../glGameEvents');
const { getGameplaySettings } = require('../glSettings');
const { isRecitProfSeul } = require('../glChapterStoryAccess');
const { parseVitalityDelta, loadVitalityForGame } = require('../glVitality');
const { loadBiomesForChapterIds } = require('../glChapterBiomes');
const { loadSpellsForChapterIds } = require('../glChapterSpells');
const { sortOuvert } = require('../shared/glTenirEscalierCore');
const { MARKER_SELECT, formatMarkerRow } = require('../glMarkerRow');
const { normalizeOptionalString } = require('../shared/httpHelpers');
const { loadGameRosterForState } = require('../glRoster');
const { sansAlbum } = require('../glAlbumOlu');
const { isTenirGame } = require('../glTenir');
const { buildTenirBlock, filterBoursesForViewer, sansCoeurs } = require('../glTenirView');
const {
  sortMarkersByPath,
  resolveBoardPathStartIndex,
  targetMarkerAfterDice,
  teamPathIndex,
  normalizeBoardPathStartIndex,
} = require('../shared/glBoardPathCore');
const { MAX_DICE_COUNT, DICE_SIDES } = require('../glDiceRoll');

async function getPlayerGameMembership(gameId, playerId) {
  return queryOne(
    `SELECT team_id
       FROM gl_team_members
      WHERE game_id = ?
        AND player_id = ?
      LIMIT 1`,
    [gameId, playerId],
  );
}

function resolveRosterError(err) {
  if (err?.status === 404) {
    if (err.message === 'TEAM_NOT_FOUND') return { status: 404, error: 'Équipe introuvable' };
    if (err.message === 'PLAYER_NOT_FOUND') return { status: 404, error: 'Joueur introuvable' };
    if (err.message === 'GAME_NOT_FOUND') return { status: 404, error: 'Partie introuvable' };
    return { status: 404, error: 'Ressource introuvable' };
  }
  if (err?.status === 409 || err?.message === 'PLAYER_CLASS_MISMATCH') {
    return { status: 409, error: 'Le joueur n’appartient pas à la classe de cette partie' };
  }
  return null;
}

/**
 * Colonnes de quota par tour, sur liste fermée : jamais d'identifiant venu de la requête
 * dans le SQL (voir `claimTeamRoundAction`).
 */
const ROUND_ACTION_COLUMNS = {
  move: 'last_move_round_number',
  dice: 'last_dice_round_number',
};

/**
 * Réserve, pour une équipe, l'action « une seule fois par tour » (déplacement ou jet de dés).
 *
 * Les routes lisaient `last_*_round_number` puis, plus tard, l'écrivaient : entre les deux,
 * une seconde requête lisait la même valeur périmée. Deux clics simultanés — ou deux membres
 * de la même équipe — obtenaient donc deux déplacements ou deux jets pour le même tour.
 * L'UPDATE conditionnel ci-dessous fait lecture et écriture en une seule opération atomique :
 * la seconde ne touche aucune ligne, et l'appelant annule sa transaction.
 *
 * @param {'move'|'dice'} action
 * @returns {Promise<boolean>} `true` si le tour vient d'être consommé, `false` s'il l'était déjà.
 */
async function claimTeamRoundAction(tx, { gameId, teamId, roundNumber, action }) {
  const column = ROUND_ACTION_COLUMNS[action];
  if (!column) throw new Error(`Action de tour inconnue: ${action}`);
  const round = Number(roundNumber);
  if (!Number.isFinite(round) || round <= 0) return true;
  const result = await tx.execute(
    `UPDATE gl_teams
        SET ${column} = ?,
            updated_at = NOW()
      WHERE id = ?
        AND game_id = ?
        AND COALESCE(${column}, 0) < ?`,
    [round, teamId, gameId, round],
  );
  return Number(result?.affectedRows || 0) > 0;
}

/**
 * Applique le déplacement d'une mascotte (UPDATE gl_teams) dans une transaction.
 * Partagé par /events (MJ) et la route joueur /teams/:teamId/move pour garantir la
 * même validation (repère existant) et la même écriture (position + consommation du tour).
 *
 * @param {{ markerId?: number|null, xp?: number|null, yp?: number|null, roundNumber?: number|null }} move
 *   `markerId` prioritaire ; sinon `xp`/`yp` (déplacement libre). `roundNumber` (>0) marque
 *   le tour comme consommé pour l'équipe (last_move_round_number).
 * @throws {Error} status 404 message MARKER_NOT_FOUND si le repère est introuvable — ou
 *   n'appartient pas au chapitre de la partie (audit sécurité 2026-09-30, GL4 : tout
 *   `markerId` était accepté, y compris celui d'un autre chapitre).
 */
async function applyTeamMoveTx(
  tx,
  { gameId, teamId, markerId = null, xp = null, yp = null, roundNumber = null },
) {
  const consumesRound = Number.isFinite(Number(roundNumber)) && Number(roundNumber) > 0;
  if (markerId != null) {
    const marker = await tx.queryOne(
      `SELECT m.id, m.x_pct, m.y_pct
         FROM gl_chapter_markers m
   INNER JOIN gl_games g ON g.chapter_id = m.chapter_id
        WHERE m.id = ? AND g.id = ?
        LIMIT 1`,
      [markerId, gameId],
    );
    if (!marker) {
      const err = new Error('MARKER_NOT_FOUND');
      err.status = 404;
      throw err;
    }
    await tx.execute(
      `UPDATE gl_teams
          SET position_marker_id = ?,
              position_x_pct = ?,
              position_y_pct = ?,
              ${consumesRound ? 'last_move_round_number = ?,' : ''}
              updated_at = NOW()
        WHERE id = ? AND game_id = ?`,
      consumesRound
        ? [
            markerId,
            Number(marker.x_pct),
            Number(marker.y_pct),
            Number(roundNumber),
            teamId,
            gameId,
          ]
        : [markerId, Number(marker.x_pct), Number(marker.y_pct), teamId, gameId],
    );
    return;
  }
  await tx.execute(
    `UPDATE gl_teams
        SET position_marker_id = NULL,
            position_x_pct = ?,
            position_y_pct = ?,
            ${consumesRound ? 'last_move_round_number = ?,' : ''}
            updated_at = NOW()
      WHERE id = ? AND game_id = ?`,
    consumesRound ? [xp, yp, Number(roundNumber), teamId, gameId] : [xp, yp, teamId, gameId],
  );
}

/**
 * Un évènement `move` consomme-t-il le jet de dés en attente de l'équipe ? Non pour un
 * déplacement automatique d'effet de case (`payload.source = 'marker_effect'`,
 * `lib/glMarkerEffectAutoMove.js`) ni pour un déplacement de sort (`payload.spell`,
 * `lib/glSpellEffectsApply.js`) ; oui pour tout autre `move` (joueur, MJ). Payload illisible :
 * consommé (lecture prudente, comportement antérieur).
 */
function moveConsumesDiceRoll(payloadJson) {
  let payload;
  try {
    payload =
      payloadJson && typeof payloadJson === 'object'
        ? payloadJson
        : JSON.parse(payloadJson || '{}');
  } catch (_) {
    return true;
  }
  if (!payload || typeof payload !== 'object') return true;
  if (payload.source === 'marker_effect') return false;
  if (payload.spell != null && payload.spell !== '') return false;
  return true;
}

/**
 * Mode « repères numérotés » : la destination d'un déplacement JOUEUR doit être celle que
 * donne le dernier jet de dés de l'équipe (audit sécurité 2026-09-30, GL4).
 *
 * - Un jet `dice_roll` (tiré par le serveur) non encore suivi d'un déplacement de l'équipe
 *   fixe la seule destination admise : `targetMarkerAfterDice(position, total)`.
 * - Sans jet en attente : refus si les dés virtuels sont activés (il faut lancer d'abord) ;
 *   sinon (dés physiques, résultat inconnu du serveur) on admet seulement une avance de 1 à
 *   `MAX_DICE_COUNT × DICE_SIDES` cases — LIMITE documentée : le serveur ne peut pas vérifier
 *   un dé lancé hors de l'application.
 *
 * @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>}
 */
async function checkNumberedPathPlayerMove(
  tx,
  { gameId, teamId, game, markerId, virtualDiceEnabled },
) {
  const markers = sortMarkersByPath(
    await tx.queryAll(
      'SELECT id, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
      [game.chapter_id],
    ),
  );
  // Verrou de ligne : deux déplacements simultanés ne consomment pas le même jet.
  const team = await tx.queryOne(
    'SELECT id, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [teamId, gameId],
  );
  const startIndex = resolveBoardPathStartIndex(game);
  const lastRoll = await tx.queryOne(
    `SELECT id, payload_json FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'dice_roll'
      ORDER BY id DESC LIMIT 1`,
    [gameId, teamId],
  );
  // P10 (audit G&L 19/11) : seul un déplacement qui consomme le jet (joueur ou MJ) le clôt. Un
  // déplacement automatique d'effet de case ou un déplacement de sort le laisse en attente ;
  // la destination est alors recalculée depuis la position courante (verrouillée ci-dessus).
  let pendingRoll = false;
  if (lastRoll) {
    const movesAfterRoll = await tx.queryAll(
      `SELECT payload_json FROM gl_game_events
        WHERE game_id = ? AND team_id = ? AND event_type = 'move' AND id > ?
        ORDER BY id ASC`,
      [gameId, teamId, lastRoll.id],
    );
    pendingRoll = !movesAfterRoll.some((row) => moveConsumesDiceRoll(row.payload_json));
  }
  if (pendingRoll) {
    let total = null;
    try {
      total = Number(JSON.parse(lastRoll.payload_json || '{}')?.total);
    } catch (_) {
      total = null;
    }
    const target = targetMarkerAfterDice(markers, team, total, startIndex);
    if (!target?.marker || Number(target.marker.id) !== Number(markerId)) {
      return {
        ok: false,
        status: 409,
        error: 'Destination incompatible avec le dernier jet de dés',
      };
    }
    return { ok: true };
  }
  if (virtualDiceEnabled) {
    return { ok: false, status: 409, error: 'Lancez les dés avant de déplacer la mascotte' };
  }
  const current = teamPathIndex(team, markers);
  const base = current != null ? current : normalizeBoardPathStartIndex(startIndex);
  const targetIdx = markers.findIndex((m) => Number(m.id) === Number(markerId));
  const steps = targetIdx - base;
  if (targetIdx < 0 || steps < 1 || steps > MAX_DICE_COUNT * DICE_SIDES) {
    return { ok: false, status: 409, error: 'Destination hors de portée d’un jet de dés' };
  }
  return { ok: true };
}

/**
 * État complet d'une partie.
 * @param {number} gameId
 * @param {{ viewer?: { kind: 'mj'|'player'|'projection', playerId?: number|null } }} [options]
 *   `viewer` : filtre des bourses (spec « Tenir à deux » § 8) et permissions du bloc `tenir`.
 *   Sans spectateur (appels internes, MJ), tout est servi.
 */
async function readGameState(gameId, { viewer = null } = {}) {
  const game = await queryOne(
    `SELECT g.id, g.class_id, g.chapter_id, g.name, g.status, g.current_team_id,
            g.current_round_number, g.current_round_started_at,
            g.zone_content_retrigger,
            g.lore_feuillet_retrigger, g.lore_effacement_enabled,
            g.lore_gemme_costs_enabled, g.lore_heart_rewards_enabled,
            g.board_movement_mode, g.board_path_start_index,
            g.tenir_profil, g.tenir_overrides_json, g.tenir_surface,
            g.is_demo, g.created_by, g.created_at, g.updated_at,
            c.name AS class_name,
            ch.slug AS chapter_slug, ch.title AS chapter_title, ch.biome, ch.map_image_url,
            ch.plateau_number AS chapter_plateau_number,
            ch.map_markers_visible AS chapter_map_markers_visible,
            ch.map_zones_visible AS chapter_map_zones_visible,
            ch.story_markdown, ch.biotope_markdown, ch.biocenose_markdown, ch.sortileges_markdown
       FROM gl_games g
  LEFT JOIN gl_classes c ON c.id = g.class_id
  LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.id = ?
      LIMIT 1`,
    [gameId],
  );
  if (!game) return null;
  game.tenir_overrides_json = sansAlbum(game.tenir_overrides_json);
  // Épilogue réservé au prof (`CHAPITRES_RECIT_PROF_SEUL`) : aucun récit pour un élève, une
  // tablette d'équipe ou la projection.
  if (viewer && viewer.kind !== 'mj' && isRecitProfSeul(game.chapter_slug)) {
    game.story_markdown = '';
  }

  if (game.chapter_id != null) {
    const chapterId = Number(game.chapter_id);
    const biomesMap = await loadBiomesForChapterIds({ queryAll }, [chapterId]);
    game.chapter_biomes = biomesMap.get(chapterId) || [];
    const spellsMap = await loadSpellsForChapterIds({ queryAll }, [chapterId]);
    game.chapter_spells = spellsMap.get(chapterId) || [];
  } else {
    game.chapter_biomes = [];
    game.chapter_spells = [];
  }

  const teams = await queryAll(
    `SELECT t.id, t.game_id, t.name, t.type, t.mascot_id, t.position_marker_id, t.color, t.created_at, t.updated_at,
            t.last_move_round_number, t.last_dice_round_number,
            t.position_x_pct AS free_position_x_pct, t.position_y_pct AS free_position_y_pct,
            m.label AS position_label, m.x_pct AS marker_position_x_pct, m.y_pct AS marker_position_y_pct,
            COALESCE(t.position_x_pct, m.x_pct, 50) AS position_x_pct,
            COALESCE(t.position_y_pct, m.y_pct, 50) AS position_y_pct
       FROM gl_teams t
  LEFT JOIN gl_chapter_markers m ON m.id = t.position_marker_id
      WHERE t.game_id = ?
      ORDER BY t.id ASC`,
    [gameId],
  );
  // Mode classique : une équipe a « déjà bougé » ce tour si son dernier déplacement
  // correspond au tour courant (et qu'un tour est lancé).
  const currentRoundNumber = Number(game.current_round_number) || 0;
  for (const team of teams) {
    team.hasMovedThisRound =
      currentRoundNumber > 0 && Number(team.last_move_round_number || 0) >= currentRoundNumber;
    team.hasRolledDiceThisRound =
      currentRoundNumber > 0 && Number(team.last_dice_round_number || 0) >= currentRoundNumber;
  }
  // « Tenir à deux » : titre majoritaire des membres (honneur d'une partie antérieure), sous la mascotte.
  if (game.tenir_profil) {
    try {
      const { titresMajoritairesParEquipe } = require('../glHonneurs');
      const titres = await titresMajoritairesParEquipe({ queryAll, queryOne }, gameId);
      for (const team of teams) team.titre = titres.get(Number(team.id)) ?? null;
    } catch (err) {
      if (err?.code !== 'MODULE_NOT_FOUND' && err?.errno !== 1146) throw err;
    }
  }
  const eventsRaw = await queryAll(
    `SELECT id, game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at
       FROM gl_game_events
      WHERE game_id = ?
      ORDER BY id ASC`,
    [gameId],
  );
  const events = eventsRaw.map(normalizeEventRow);
  const markerRows = await queryAll(
    `SELECT ${MARKER_SELECT}
       FROM gl_chapter_markers
      WHERE chapter_id = ?
      ORDER BY order_index ASC, id ASC`,
    [game.chapter_id],
  );
  const markers = markerRows.map(formatMarkerRow);
  const scoreRows = await queryAll(
    'SELECT team_id, score, last_reason FROM gl_team_scores WHERE game_id = ?',
    [gameId],
  );
  const scores = {};
  for (const row of scoreRows) {
    scores[row.team_id] = { score: Number(row.score) || 0, lastReason: row.last_reason || null };
  }
  const pendingRows = await queryAll(
    `SELECT id, team_id, player_id, action_type, payload_json, created_at
       FROM gl_action_requests
      WHERE game_id = ? AND status = 'pending'
      ORDER BY id ASC`,
    [gameId],
  );
  const pendingActions = pendingRows.map((row) => {
    let payload = {};
    try {
      payload = row.payload_json ? JSON.parse(row.payload_json) : {};
    } catch (_) {
      payload = {};
    }
    return {
      id: Number(row.id),
      teamId: row.team_id != null ? Number(row.team_id) : null,
      playerId: row.player_id != null ? Number(row.player_id) : null,
      actionType: String(row.action_type || ''),
      payload,
      createdAt: row.created_at,
    };
  });
  const replay = replayGameEvents(eventsRaw, {
    gameStatus: game.status,
    currentTeamId: game.current_team_id,
    currentRoundNumber: game.current_round_number,
    teamsById: Object.fromEntries(teams.map((team) => [team.id, team])),
    positionsByTeamId: Object.fromEntries(
      teams.map((team) => [
        Number(team.id),
        {
          markerId: team.position_marker_id != null ? Number(team.position_marker_id) : null,
          xp: team.position_x_pct != null ? Number(team.position_x_pct) : null,
          yp: team.position_y_pct != null ? Number(team.position_y_pct) : null,
        },
      ]),
    ),
    markersByTeamId: Object.fromEntries(
      teams.map((team) => [
        Number(team.id),
        team.position_marker_id != null ? Number(team.position_marker_id) : null,
      ]),
    ),
  });
  const settings = await getGameplaySettings();
  const vitality = await loadVitalityForGame(queryAll, queryOne, gameId, settings.vitalityEnabled);
  const roster = await loadGameRosterForState(queryAll, gameId, {
    vitalityEnabled: settings.vitalityEnabled,
  });
  const tenirGame = isTenirGame(settings, game);
  const viewerTeamId =
    viewer?.kind === 'team' && viewer.teamId != null
      ? Number(viewer.teamId)
      : viewer?.kind === 'player' && viewer.playerId != null
        ? (roster.find((r) => Number(r.playerId) === Number(viewer.playerId))?.teamId ?? null)
        : null;
  const tenir = await buildTenirBlock(
    { queryOne, queryAll, execute: dbExecute },
    {
      game,
      settings,
      viewer: viewer || { kind: 'mj', playerId: null },
      teamOfViewer: viewerTeamId,
    },
  );
  // Grimoire d'une partie « Tenir » : un sort fermé (éteint par son réglage, comme Relance, ou pas
  // encore ouvert par l'escalier du chapitre 1) n'est servi à aucun écran — ni au catalogue de
  // l'élève, ni au choix d'un sort. Le serveur le refuse de toute façon (409 `SPELL_ESCALIER`).
  // Un sort sorti du grimoire (M6, M17 : la Lumière `SL050`, Nommer…) reste en base `propose`,
  // parfois encore rattaché à un chapitre (migration 333) : il n'est pas lançable (409
  // `SPELL_NOT_OFFICIEL`), il n'est donc servi à personne — son texte de note de règle portait
  // des identifiants internes (rapport `textes-1`).
  if (tenirGame && tenir?.settings && Array.isArray(game.chapter_spells)) {
    game.chapter_spells = game.chapter_spells.filter(
      (s) => s.tenir_v2 && s.statut === 'officiel' && sortOuvert(tenir.settings, s.spell_code),
    );
  }
  // Événements marqués `private: true` (retrait, chapardeur, nid, note Team Spirit, sort en
  // partie tenir) : prof seul. Le replay (`timeline`) est expurgé de la même façon — le banc de
  // simulation a relevé qu'il servait les contributions d'un sort à une autre équipe.
  const lecteur = { ...viewer, teamId: viewerTeamId };
  const visibleEvents =
    viewer && viewer.kind !== 'mj' ? redactGameEventsForViewer(events, lecteur) : events;
  if (viewer && viewer.kind !== 'mj') {
    replay.timeline = redactGameEventsForViewer(replay.timeline, lecteur);
  }
  const state = {
    game,
    teams,
    markers,
    events: visibleEvents,
    scores,
    pendingActions,
    replay,
    vitality,
    roster,
    tenir,
  };
  if (viewer) return filterBoursesForViewer(state, viewer, { tenirGame });
  // Sans spectateur (appel interne) : une partie « Tenir » ne sert tout de même aucun cœur (M1).
  return tenirGame ? sansCoeurs(state) : state;
}

async function ensurePlayerInGameClass(playerId, gameId) {
  const row = await queryOne(
    `SELECT p.id
       FROM gl_players p
 INNER JOIN gl_games g ON g.class_id = p.class_id
      WHERE p.id = ? AND g.id = ?
      LIMIT 1`,
    [playerId, gameId],
  );
  if (!row) {
    const err = new Error('PLAYER_CLASS_MISMATCH');
    err.status = 409;
    throw err;
  }
}

/**
 * Écrit l'évènement `vitality_change` d'un geste sur une bourse et renvoie la ligne insérée,
 * normalisée (prête pour `emitGlGameEvent`, S11 : jamais « le dernier évènement de la partie »).
 *
 * `tenir: true` (partie « Tenir à deux », S13, garde-fou 6 « bourses privées ») : le payload est
 * privé ; un joueur ou la projection n'en reçoivent que les deltas (`publicKeys`), jamais les
 * soldes des élèves (`results`) ni le motif (`reason`). Le tout reste en base : le prof le relit
 * par HTTP et `lib/glPlayerStats.js` relit `results`. Hors « Tenir », le payload est inchangé.
 */
async function recordVitalityChangeEvent(
  tx,
  { gameId, teamId, actorId, healthDelta, powerDelta, reason, results, tenir = false },
) {
  const payload = {
    healthDelta: parseVitalityDelta(healthDelta),
    powerDelta: parseVitalityDelta(powerDelta),
    reason: normalizeOptionalString(reason),
    results,
  };
  if (tenir) {
    payload.private = true;
    payload.publicKeys = ['healthDelta', 'powerDelta'];
  }
  return insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: 'mj',
    actorId,
    eventType: 'vitality_change',
    payload,
  });
}

module.exports = {
  getPlayerGameMembership,
  resolveRosterError,
  claimTeamRoundAction,
  applyTeamMoveTx,
  checkNumberedPathPlayerMove,
  moveConsumesDiceRoll,
  readGameState,
  ensurePlayerInGameClass,
  recordVitalityChangeEvent,
};
