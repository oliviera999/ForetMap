const express = require('express');
const db = require('../../../database');
const { queryOne, execute } = db;
const { requireGlPermission } = require('../../../middleware/requireGlAuth');
const { normalizeEventRow, insertGameEvent } = require('../../../lib/glGameEvents');
const { emitGlGameEvent } = require('../../../lib/realtime');
const asyncHandler = require('../../../lib/asyncHandler');
const {
  sortMarkersByPath,
  resolveBoardMovementMode,
  resolveBoardPathStartIndex,
  startMarker,
} = require('../../../lib/glBoardPath');
const { parseId } = require('../../../lib/shared/httpHelpers');
const {
  grantStartingFeuilletsForGame,
  grantClosingFeuilletsForGame,
} = require('../../../lib/glFeuilletBundleGrant');
const logger = require('../../../lib/logger');
const { getGameplaySettings } = require('../../../lib/glSettings');
const { isTenirGame, loadOrCreateTenirState } = require('../../../lib/glTenir');
const { emitGlGameEvent: emitTenirEvent } = require('../../../lib/realtime');

const router = express.Router();

/**
 * Dernier plateau du voyage : en partie classique, c'est là que la liasse de fin se remet
 * d'elle-même. En partie « Tenir », elle part quand le prof ouvre le double fond de la boîte
 * (`POST /api/gl/copiste/ouvrir`), plus à la clôture.
 * L'année se joue en 4 plateaux depuis la fusion des chapitres 4 et 5 (taïga → toundra) ;
 * le chapitre « Toundra arctique » mis de côté n'a plus de plateau.
 */
const LAST_PLATEAU = 4;

/** Transitions autorisées — alignées sur `gameLifecycleAction` (bandeau MJ). */
const ALLOWED_FROM = Object.freeze({
  live: Object.freeze(['draft', 'paused']),
  paused: Object.freeze(['live']),
  ended: Object.freeze(['live', 'paused']),
});

const TRANSITION_ERROR = Object.freeze({
  live: 'La partie ne peut être démarrée que depuis un brouillon ou une pause',
  paused: 'Seule une partie en cours peut être mise en pause',
  ended: 'Seule une partie en cours ou en pause peut être terminée',
});

async function placeTeamsOnPathStart(tx, gameId, gameRow) {
  if (!gameRow?.chapter_id) return;
  if (resolveBoardMovementMode(gameRow) !== 'numbered_path') return;
  const markerRows = await tx.queryAll(
    `SELECT id, x_pct, y_pct, order_index
       FROM gl_chapter_markers
      WHERE chapter_id = ?
      ORDER BY order_index ASC, id ASC`,
    [gameRow.chapter_id],
  );
  const sorted = sortMarkersByPath(markerRows);
  const start = startMarker(sorted, resolveBoardPathStartIndex(gameRow));
  if (!start?.marker) return;
  // Mêmes valeurs pour toutes les équipes : un seul UPDATE sur la partie.
  await tx.execute(
    `UPDATE gl_teams
        SET position_marker_id = ?,
            position_x_pct = ?,
            position_y_pct = ?,
            updated_at = NOW()
      WHERE game_id = ?`,
    [start.marker.id, Number(start.marker.x_pct), Number(start.marker.y_pct), gameId],
  );
}

async function updateGameStatus(req, res, nextStatus) {
  const gameId = parseId(req.params.id);
  if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
  const gameRow = await queryOne(
    `SELECT g.id, g.status, g.chapter_id, g.board_movement_mode, g.board_path_start_index,
            g.tenir_profil, g.class_id, ch.plateau_number
       FROM gl_games g
       LEFT JOIN gl_chapters ch ON ch.id = g.chapter_id
      WHERE g.id = ? LIMIT 1`,
    [gameId],
  );
  if (!gameRow) return res.status(404).json({ error: 'Partie introuvable' });

  const current = String(gameRow.status || '').toLowerCase();
  const allowed = ALLOWED_FROM[nextStatus] || [];
  if (!allowed.includes(current)) {
    return res.status(409).json({
      error: TRANSITION_ERROR[nextStatus] || 'Transition de statut impossible',
    });
  }

  const gameplay = await getGameplaySettings();
  const tenirMode = isTenirGame(gameplay, gameRow);

  // « Tenir à deux », clôture : le passage à `ended` et le Seuil (caravane, honneurs, parures
  // rendues, annonces expirées…) sont une seule transaction. Si le Seuil échoue, la partie
  // reste `live` et le prof peut réessayer ; sans cela, un `ended` déjà écrit rendait le
  // Seuil impossible à rejouer (409 « Transition impossible »).
  let seuil = null;
  const firstStart = nextStatus === 'live' && current === 'draft';
  if (firstStart) {
    // P11 : premier démarrage atomique. Passage à `live`, mode de déplacement, placement sur la
    // case départ et état « Tenir » forment une seule transaction : si l'un échoue, la partie
    // reste en brouillon et le prof peut relancer `/start`. Le placement n'a lieu qu'ici :
    // reprendre après pause ne doit pas téléporter les équipes (la doc MJ promet une reprise).
    let claimedRows = 0;
    await db.withTransaction(async (tx) => {
      const claimed = await tx.execute(
        'UPDATE gl_games SET status = ?, updated_at = NOW() WHERE id = ? AND status = ?',
        [nextStatus, gameId, current],
      );
      claimedRows = Number(claimed?.affectedRows) || 0;
      if (!claimedRows) return;
      let boardRow = gameRow;
      // « Tenir à deux » impose le chemin numéroté (dés, voile, chasse).
      if (tenirMode && resolveBoardMovementMode(gameRow) !== 'numbered_path') {
        await tx.execute("UPDATE gl_games SET board_movement_mode = 'numbered_path' WHERE id = ?", [
          gameId,
        ]);
        boardRow = { ...gameRow, board_movement_mode: 'numbered_path' };
      }
      await placeTeamsOnPathStart(tx, gameId, boardRow);
      if (tenirMode) await loadOrCreateTenirState(tx, gameId);
    });
    if (!claimedRows) {
      return res.status(409).json({ error: 'La partie a changé d’état, réessayez' });
    }
  } else if (nextStatus === 'ended' && tenirMode) {
    const { cloreTenirPartieTx } = require('../../../lib/glSeuil');
    let claimedRows = 0;
    // Une erreur du Seuil remonte à asyncHandler : la transaction est annulée, la partie reste en cours.
    await db.withTransaction(async (tx) => {
      const claimed = await tx.execute(
        'UPDATE gl_games SET status = ?, updated_at = NOW() WHERE id = ? AND status = ?',
        [nextStatus, gameId, current],
      );
      claimedRows = Number(claimed?.affectedRows) || 0;
      if (!claimedRows) return;
      seuil = await cloreTenirPartieTx(tx, {
        gameId,
        actorId: req.glAuth.userId,
        settings: gameplay,
      });
    });
    if (!claimedRows) {
      return res.status(409).json({ error: 'La partie a changé d’état, réessayez' });
    }
  } else {
    const claimed = await execute(
      'UPDATE gl_games SET status = ?, updated_at = NOW() WHERE id = ? AND status = ?',
      [nextStatus, gameId, current],
    );
    if (!claimed?.affectedRows) {
      return res.status(409).json({ error: 'La partie a changé d’état, réessayez' });
    }
  }
  if (nextStatus === 'live') {
    // Compléments du premier démarrage « Tenir », en best-effort après la transaction : pages
    // de chasse et héritages ne doivent pas empêcher de jouer.
    if (firstStart) {
      if (tenirMode) {
        try {
          const { initChassePagesForGame } = require('../../../lib/glChasse');
          await initChassePagesForGame(db, gameId);
        } catch (err) {
          if (err?.code !== 'MODULE_NOT_FOUND')
            logger.warn({ err, gameId }, 'Pages de chasse non initialisées');
        }
        try {
          const { appliquerHeritagesTx } = require('../../../lib/glHeritage');
          await db.withTransaction((tx) =>
            appliquerHeritagesTx(tx, { gameId, classId: gameRow.class_id, settings: gameplay }),
          );
        } catch (err) {
          if (err?.code !== 'MODULE_NOT_FOUND')
            logger.warn({ err, gameId }, 'Héritages non appliqués');
        }
      }
    }
    // Feuillets d'ouverture : chaque équipe démarre avec le cadre du récit en main.
    // Best-effort — un corpus sans feuillet d'ouverture ne doit pas empêcher de jouer.
    // Rejoué à la reprise : idempotent pour les équipes déjà pourvues, utile si le MJ a
    // ajouté une équipe pendant la pause.
    try {
      await grantStartingFeuilletsForGame(db, { gameId, actorId: req.glAuth.userId });
    } catch (err) {
      logger.warn({ err, gameId }, 'Feuillets d’ouverture non attribués');
    }
  }
  // Fin du voyage : la liasse du copiste est remise en bloc. Réservée au dernier
  // plateau — `cop-finale` et `cop-close` expliquent que le carnet de Sélène s'arrête
  // sur un mot suspendu, ce qui dévoilerait la fin s'il restait des chapitres à jouer.
  // Une classe qui s'arrête avant passe par la remise manuelle (route dédiée du MJ).
  // « Tenir à deux » : le Seuil (caravane, honneurs, parures rendues, annonces expirées…).
  if (nextStatus === 'ended' && tenirMode) {
    try {
      const { revokeProjectionToken } = require('../../../lib/glProjection');
      await revokeProjectionToken(db, gameId);
      for (const evt of seuil?.events || []) emitTenirEvent(gameId, evt);
      // Badges individuels (moteur commun, jamais de ressource) : chaque membre est réévalué à
      // la clôture (Passeur de seuil, Deux peuples…). `gl_player_badges` reste en lecture seule.
      try {
        const { glRewards } = require('../../../lib/glRewards');
        const members = await db.queryAll(
          'SELECT DISTINCT player_id FROM gl_team_members WHERE game_id = ?',
          [gameId],
        );
        for (const m of members) {
          await glRewards.evaluate(String(m.player_id), {
            source: { type: 'game_ended', ref: String(gameId) },
          });
        }
      } catch (err) {
        logger.warn({ err, gameId }, 'Badges non évalués à la clôture');
      }
    } catch (err) {
      // Le Seuil est déjà engagé : jeton et badges sont des compléments, pas une raison d'échec.
      logger.warn({ err, gameId }, 'Compléments de clôture « Tenir à deux » en échec');
    }
  }
  // Décision 42 (24/11/2026) : en « Tenir », la clôture du plateau 4 ne remet plus la liasse de
  // fin de Sélène (le mot suspendu, le cri de l'oiseau) — le camp du plateau 4 se joue parfois
  // des semaines avant juin. Elle part avec le double fond, sur un geste du prof.
  if (nextStatus === 'ended' && !tenirMode && Number(gameRow.plateau_number) === LAST_PLATEAU) {
    try {
      await grantClosingFeuilletsForGame(db, { gameId, actorId: req.glAuth.userId });
    } catch (err) {
      logger.warn({ err, gameId }, 'Liasse de fin non remise');
    }
  }

  const normalized = await insertGameEvent(db, {
    gameId,
    actorType: 'mj',
    actorId: req.glAuth.userId,
    eventType: 'game_status',
    payload: { status: nextStatus },
  });
  emitGlGameEvent(gameId, normalized);
  return res.json({ ok: true, status: nextStatus });
}

router.post(
  '/games/:id/start',
  requireGlPermission('gl.game.manage'),
  asyncHandler((req, res) => updateGameStatus(req, res, 'live')),
);
router.post(
  '/games/:id/pause',
  requireGlPermission('gl.game.manage'),
  asyncHandler((req, res) => updateGameStatus(req, res, 'paused')),
);
router.post(
  '/games/:id/end',
  requireGlPermission('gl.game.manage'),
  asyncHandler((req, res) => updateGameStatus(req, res, 'ended')),
);

module.exports = router;
