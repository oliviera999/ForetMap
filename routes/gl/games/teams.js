const express = require('express');
const db = require('../../../database');
const { queryOne, execute } = db;
const { requireGlPermission, hasGlPermission } = require('../../../middleware/requireGlAuth');
const { normalizeOptionalString, parseId } = require('../../../lib/shared/httpHelpers');
const asyncHandler = require('../../../lib/asyncHandler');
const { sendSafeError } = require('../../../lib/safeErrorResponse');
const logger = require('../../../lib/logger');
const { grantStartingFeuilletsToTeam } = require('../../../lib/glFeuilletBundleGrant');
const {
  GlTeamCompositionError,
  buildCompositionProposal,
  applyComposition,
  getClassMixingRate,
} = require('../../../lib/glTeamComposition');
const { revalidateGlGameRoom } = require('../../../lib/realtime');
const { couleursLibres, couleurPrise } = require('../../../lib/shared/glFanionsCore');

const router = express.Router();

/** Longueurs des colonnes `gl_teams` (P9) : au-delà, 400 au lieu d'un 500 `Data too long`. */
const TEAM_NAME_MAX = 140;
const TEAM_MASCOT_MAX = 120;
/** Couleur d'équipe : `#rrggbb` (tient dans `gl_teams.color VARCHAR(32)`). */
const TEAM_COLOR_RE = /^#[0-9a-f]{6}$/i;

/**
 * Contrôle de longueur et de format des champs d'équipe (P9). Un champ `null` n'est pas contrôlé.
 * @returns {string|null} message d'erreur, ou `null` si tout est valide
 */
function teamFieldsError({ name = null, mascotId = null, color = null }) {
  if (name != null && name.length > TEAM_NAME_MAX) {
    return `Nom d’équipe trop long (${TEAM_NAME_MAX} caractères au plus)`;
  }
  if (mascotId != null && mascotId.length > TEAM_MASCOT_MAX) {
    return `Identifiant de mascotte trop long (${TEAM_MASCOT_MAX} caractères au plus)`;
  }
  if (color != null && !TEAM_COLOR_RE.test(color)) {
    return 'Couleur d’équipe invalide (format #rrggbb attendu)';
  }
  return null;
}

/**
 * Composition automatique (docs/GL_EQUIPES_AUTO_CONCEPTION.md) : outre `gl.team.manage`, la
 * route touche aux affectations de joueurs — même exigence que le roster (`gl.players.manage`).
 */
function requireTeamCompositionRights(req, res) {
  if (!hasGlPermission(req.glAuth, 'gl.players.manage')) {
    res.status(403).json({ error: 'Permission insuffisante (gl.players.manage requise)' });
    return false;
  }
  return true;
}

function sendCompositionError(res, err) {
  if (err instanceof GlTeamCompositionError) {
    // AP2 : erreur typée, mais un statut 5xx n'expose pas son message.
    if (Number(err.status) >= 500) {
      sendSafeError(res, err);
      return true;
    }
    res.status(err.status || 400).json({ error: err.message, code: err.code });
    return true;
  }
  return false;
}

router.post(
  '/games/:id/teams/compose/preview',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!requireTeamCompositionRights(req, res)) return undefined;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      const proposal = await buildCompositionProposal({
        gameId,
        recipe: body.recipe,
        teamCount: body.teamCount,
        teamSize: body.teamSize,
        seed: body.seed,
        includeInactive: body.includeInactive === true,
        weightsOverride: body.weightsOverride,
        pins: body.pins,
        startWith: body.startWith,
      });
      return res.json(proposal);
    } catch (err) {
      if (sendCompositionError(res, err)) return undefined;
      throw err;
    }
  }),
);

router.get(
  '/games/:id/teams/compose/mixing-rate',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    try {
      return res.json(await getClassMixingRate({ gameId }));
    } catch (err) {
      if (sendCompositionError(res, err)) return undefined;
      throw err;
    }
  }),
);

router.post(
  '/games/:id/teams/compose/apply',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    if (!requireTeamCompositionRights(req, res)) return undefined;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      const result = await applyComposition({
        gameId,
        teams: body.teams,
        replaceExisting: body.replaceExisting === true,
        recipe: body.recipe,
        seed: body.seed,
        actor: req.glAuth,
      });
      // Rebrassage : les tablettes d'équipe ouvertes ne valent plus (lot 2) — chacune rescanne
      // le code de la classe et touche la mascotte de sa nouvelle équipe.
      await require('../../../lib/glGuestToken').revokeTeamSessions(require('../../../database'), {
        gameId,
      });
      // A19 : les sockets des tablettes révoquées sortent aussitôt de la salle (par défense : la
      // composition n'a lieu qu'en brouillon). Pas d'`await`, ne rejette jamais.
      revalidateGlGameRoom(gameId);
      return res.status(201).json({
        ok: true,
        gameId,
        replaced: result.replaced,
        teams: result.teams,
        event: result.event,
      });
    } catch (err) {
      if (sendCompositionError(res, err)) return undefined;
      throw err;
    }
  }),
);

router.post(
  '/games/:id/teams/mirror',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    const dryRun = req.body?.dryRun !== false;
    const { mirrorGameTeams } = require('../../../lib/moodle/teamsMirror');
    const { logAudit } = require('../../../lib/auditLog');
    try {
      const report = await mirrorGameTeams({ gameId, dryRun });
      if (report.error) return res.status(409).json({ error: report.error, report });
      if (!dryRun) {
        await logAudit('moodle_teams_mirror', 'gl_game', String(gameId), 'apply', {
          req,
          payload: {
            created: report.created?.length || 0,
            missing: report.missingIdentities?.length || 0,
          },
        });
      }
      return res.json(report);
    } catch (err) {
      if (err.status === 503) {
        return res
          .status(503)
          .json({ error: err.message, code: err.code || 'MOODLE_NOT_CONFIGURED' });
      }
      if (err.status && err.status < 500) {
        return res.status(err.status).json({ error: err.message });
      }
      throw err;
    }
  }),
);

router.post(
  '/games/:id/teams',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    if (!gameId) return res.status(400).json({ error: 'Identifiant de partie invalide' });
    const name = normalizeOptionalString(req.body?.name);
    const type = String(req.body?.type || '').toLowerCase();
    const mascotId = normalizeOptionalString(req.body?.mascotId);
    const color = normalizeOptionalString(req.body?.color);
    if (!name) return res.status(400).json({ error: 'Nom d’équipe requis' });
    if (!['gnome', 'unicorn'].includes(type))
      return res.status(400).json({ error: 'Type équipe invalide' });
    const fieldsError = teamFieldsError({ name, mascotId, color });
    if (fieldsError) return res.status(400).json({ error: fieldsError });
    let insertResult = null;
    try {
      // Sous le verrou de la partie : deux créations simultanées ne prennent pas la même couleur.
      await db.withTransaction(async (tx) => {
        const gameRow = await tx.queryOne(
          'SELECT id FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE',
          [gameId],
        );
        if (!gameRow) return;
        const prises = (
          await tx.queryAll('SELECT color FROM gl_teams WHERE game_id = ?', [gameId])
        ).map((t) => t.color);
        insertResult = await tx.execute(
          `INSERT INTO gl_teams (game_id, name, type, mascot_id, position_marker_id, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, ?, NOW(), NOW())`,
          [
            gameId,
            name,
            type,
            mascotId,
            // `DEC-195` : la couleur demandée si elle est libre, sinon la première libre.
            color && !couleurPrise(color, prises) ? color : couleursLibres(1, prises)[0],
          ],
        );
      });
    } catch (err) {
      if (err && err.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(409).json({ error: 'Partie supprimée entre-temps' });
      }
      throw err;
    }
    if (!insertResult) return res.status(404).json({ error: 'Partie introuvable' });
    const team = await queryOne('SELECT * FROM gl_teams WHERE id = ? LIMIT 1', [
      insertResult?.insertId,
    ]);
    // Équipe créée après le démarrage : elle reçoit le même lot d'ouverture que les autres.
    const game = await queryOne('SELECT status FROM gl_games WHERE id = ? LIMIT 1', [gameId]);
    if (team && ['live', 'paused'].includes(String(game?.status || '').toLowerCase())) {
      try {
        await grantStartingFeuilletsToTeam(db, {
          gameId,
          teamId: Number(team.id),
          actorId: req.glAuth.userId,
        });
      } catch (err) {
        logger.warn({ err, gameId, teamId: team.id }, 'Feuillets d’ouverture non attribués');
      }
    }
    return res.status(201).json(team);
  }),
);

router.put(
  '/games/:id/teams/:teamId',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const teamId = parseId(req.params.teamId);
    if (!gameId || !teamId) return res.status(400).json({ error: 'Identifiants invalides' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = body.name == null ? null : normalizeOptionalString(body.name);
    const type = body.type == null ? null : String(body.type || '').toLowerCase();
    // P2 : la mascotte ne change que si `mascotId` est présent dans le corps ; `mascotId: null`
    // (choix « Aucune » de la console) la retire, son absence la garde.
    const hasMascot = Object.hasOwn(body, 'mascotId');
    const mascotId = hasMascot ? normalizeOptionalString(body.mascotId) : null;
    const color = body.color == null ? null : normalizeOptionalString(body.color);
    if (name != null && !name) return res.status(400).json({ error: 'Nom d’équipe invalide' });
    if (type != null && !['gnome', 'unicorn'].includes(type)) {
      return res.status(400).json({ error: 'Type équipe invalide' });
    }
    if (name == null && type == null && !hasMascot && color == null) {
      return res.status(400).json({ error: 'Aucune modification fournie' });
    }
    const lengthError = teamFieldsError({ name, mascotId });
    if (lengthError) return res.status(400).json({ error: lengthError });

    let outcome = null;
    await db.withTransaction(async (tx) => {
      // Verrou de la partie : un démarrage concurrent attend la fin de cette mise à jour (P13).
      const gameRow = await tx.queryOne(
        'SELECT id, status FROM gl_games WHERE id = ? LIMIT 1 FOR UPDATE',
        [gameId],
      );
      const existing = gameRow
        ? await tx.queryOne(
            'SELECT id, type, color FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
            [teamId, gameId],
          )
        : null;
      if (!existing) {
        outcome = { status: 404, body: { error: 'Équipe introuvable' } };
        return;
      }
      // P9 : une couleur hors motif n'est refusée que si elle change — la console renvoie la
      // couleur actuelle, qui peut dater d'avant ce contrôle.
      if (color != null && color !== existing.color) {
        const colorError = teamFieldsError({ color });
        if (colorError) {
          outcome = { status: 400, body: { error: colorError } };
          return;
        }
        // `DEC-195` : deux équipes d'une partie n'ont jamais la même couleur.
        const autres = await tx.queryAll(
          'SELECT color FROM gl_teams WHERE game_id = ? AND id <> ?',
          [gameId, teamId],
        );
        if (
          couleurPrise(
            color,
            autres.map((t) => t.color),
          )
        ) {
          outcome = {
            status: 409,
            body: {
              error: 'Une autre équipe porte déjà cette couleur : choisissez-en une autre',
              code: 'COULEUR_PRISE',
            },
          };
          return;
        }
      }
      // P13 : le peuple se fixe au démarrage, pour toutes les parties (« Tenir à deux » : défis
      // ouverts, pages de la chasse ; jeu classique : décision du prof du 01/12/2026). La console
      // renvoie toujours `type` : seul un type différent est refusé.
      if (
        type != null &&
        type !== String(existing.type) &&
        String(gameRow.status || '').toLowerCase() !== 'draft'
      ) {
        outcome = {
          status: 409,
          body: {
            error: 'Partie démarrée : le peuple d’une équipe ne change plus',
            code: 'PEUPLE_VERROUILLE',
          },
        };
        return;
      }
      await tx.execute(
        `UPDATE gl_teams
          SET name = COALESCE(?, name),
              type = COALESCE(?, type),
              mascot_id = IF(?, ?, mascot_id),
              color = COALESCE(?, color),
              updated_at = NOW()
        WHERE id = ? AND game_id = ?`,
        [name, type, hasMascot ? 1 : 0, mascotId, color, teamId, gameId],
      );
    });
    if (outcome) return res.status(outcome.status).json(outcome.body);
    const updated = await queryOne('SELECT * FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1', [
      teamId,
      gameId,
    ]);
    return res.json(updated);
  }),
);

router.delete(
  '/games/:id/teams/:teamId',
  requireGlPermission('gl.team.manage'),
  asyncHandler(async (req, res) => {
    const gameId = parseId(req.params.id);
    const teamId = parseId(req.params.teamId);
    if (!gameId || !teamId) return res.status(400).json({ error: 'Identifiants invalides' });
    const existing = await queryOne(
      'SELECT id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1',
      [teamId, gameId],
    );
    if (!existing) return res.status(404).json({ error: 'Équipe introuvable' });
    const members = await queryOne(
      'SELECT COUNT(*) AS c FROM gl_team_members WHERE game_id = ? AND team_id = ?',
      [gameId, teamId],
    );
    if (Number(members?.c || 0) > 0) {
      return res.status(409).json({ error: 'Suppression refusée : équipe avec joueurs assignés' });
    }
    await execute('DELETE FROM gl_teams WHERE id = ? AND game_id = ?', [teamId, gameId]);
    return res.json({ ok: true });
  }),
);

module.exports = router;
