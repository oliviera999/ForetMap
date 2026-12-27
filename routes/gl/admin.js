const { getPasswordMinLength } = require('../../lib/passwordReset');
const express = require('express');
const bcrypt = require('bcryptjs');
const {
  queryAll,
  queryOne,
  execute,
  withTransaction,
  getDataWriteVersion,
} = require('../../database');
const { purgeGlPlayerAccount, deleteGlPlayerFiles } = require('../../lib/glPlayerPurge');
const { applyEmailChangeEffects } = require('../../lib/accounts/emailChange');
const { ACTIVE_TEAM_ID_SUBQUERY_SQL } = require('../../lib/glPlayerMembership');
const {
  GlPairingLockError,
  listPairingLocks,
  upsertPairingLock,
  deletePairingLock,
} = require('../../lib/glClassPairingLocks');
const { TEAM_POLICIES } = require('../../lib/gl/teamComposition');
const { requireGlPermission } = require('../../middleware/requireGlAuth');
const { logAudit } = require('../../lib/auditLog');
const { logGlSettingUpdate } = require('../../lib/gl/settingsAudit');
const { brandText } = require('../../lib/brand');
// Appelé par l'objet module : les tests observent la revérification des sockets (E33).
const realtime = require('../../lib/realtime');
const {
  upsertGlSetting,
  validateGlSettingValue,
  getGameplaySettings,
} = require('../../lib/glSettings');
const { getDefaultVitalityFromSettings } = require('../../lib/glVitality');
const {
  MAX_IMPORT_ROWS,
  PSEUDO_RE,
  PSEUDO_INVALID_MSG,
  normalizeOptionalString: normalizeImportOptionalString,
  resolveImportRows,
  buildCsvTemplate,
  buildXlsxTemplate,
} = require('../../lib/glPlayersImport');
const { importPlayersFromRows } = require('../../lib/gl/importPlayers');
const {
  saveMediaFromDataUrl,
  listMediaLibraryItems,
  parseMediaLibraryDeleteRequest,
  executeMediaLibraryDeleteRequest,
} = require('../../lib/mediaLibrary');
// Appelé par l'objet module pour `collectMediaLibraryUsage` (et non déstructuré) : les tests y
// substituent une fonction qui lève (audit G&L du 02/12/2026, C28).
const mediaLibraryUsage = require('../../lib/mediaLibraryUsage');

const { createMediaLibraryUsageCache } = mediaLibraryUsage;
const { loadMediaKeyIndex } = require('../../lib/glAssetManifest');
const { ensureGlBrandVariant } = require('../../lib/glBrandImages');
const { auditGlMediaKeys } = require('../../lib/glMediaKeysAudit');
const { auditMarkerPromises } = require('../../lib/glMarkerPromiseAudit');
const { listChapterRecitScenes, updateChapterSceneMeta } = require('../../lib/glChapterScenes');
const {
  INTRO_SETTINGS_KEY,
  loadDefaultIntroConfig,
  normalizeIntroConfig,
  getIntroConfigFromDb,
} = require('../../lib/glIntro');
const {
  loadDefaultGlHelpConfig,
  normalizeGlHelpConfig,
  getGlHelpConfigFromDb,
  saveGlHelpConfigToDb,
  GL_HELP_SETTINGS_KEY,
} = require('../../lib/glHelp');
const {
  analyzeContentLibraryBulk,
  applyContentLibraryBulk,
} = require('../../lib/contentLibraryBulk');
const {
  contentLibraryUploadMiddleware,
  readAnalyzeUploadPayload,
  readApplyUploadPayload,
  getContentLibraryLimits,
} = require('../../lib/contentLibraryUpload');
const {
  ensureForetmapGroupForGlClass,
  upsertForetmapUserForGlPlayer,
  syncForetmapUserForGlPlayer,
  removeGlClassGroupMembership,
  findForeignStudentAccountByEmail,
  findReusableStudentUserForGlPlayer,
  isBridgeAccount,
} = require('../../lib/glGroupBridge');
const {
  setGlPlayerPassword,
  isGlPseudoOtherAccountIdentifier,
} = require('../../lib/glPlayerIdentity');
const { deleteStudentById } = require('../../lib/studentDeletion');
const {
  buildGlIdentityReport,
  applyGlIdentityReconciliation,
} = require('../../lib/glIdentityReconcile');
const { sendXlsxAttachment, wrapXlsxRoute } = require('../../lib/glXlsxAttachment');
const {
  buildGlossaryTemplateWorkbook,
  buildGlossaryExportWorkbook,
  loadGlossaryExportRows,
} = require('../../lib/glGlossaryImport');
const {
  buildQcmTemplateWorkbook,
  buildQcmExportWorkbook,
  loadQcmExportRows,
} = require('../../lib/glQcmImport');
const {
  buildSpeciesTemplateWorkbook,
  buildSpeciesExportWorkbook,
  loadSpeciesExportRows,
} = require('../../lib/glSpeciesImport');

const router = express.Router();

/** Usage des médias G&L : même scan coûteux que côté ForetMap, même invalidation. */
const glMediaUsageCache = createMediaLibraryUsageCache({ writeVersion: getDataWriteVersion });

const { normalizeOptionalString } = require('../../lib/shared/httpHelpers');
const { neutralizeCsvFormula } = require('../../lib/shared/csvCell');
const asyncHandler = require('../../lib/asyncHandler');
const { sendSafeError } = require('../../lib/safeErrorResponse');
const { z, validate } = require('../../lib/validate');
const {
  normalizeBiomeSlugFilter,
  normalizePseudo,
  normalizePassword,
  parseOptionalBoolean,
  buildGeneratedPassword,
  PLAYER_EMAIL_RE,
  normalizePlayerEmail,
  ALLOWED_MODULE_SETTINGS,
  ALLOWED_GAMEPLAY_SETTINGS,
} = require('../../lib/gl/adminRouteHelpers');

// O7 — `limit` de la médiathèque GL : coercition permissive (repli sur 300 côté handler si
// absent/non numérique, comme l'ancien `Number.isFinite(Number(x)) ? x : 300`) — jamais de 400.
const glAdminMediaQuerySchema = z.object({ limit: z.coerce.number().optional().catch(undefined) });

// O7 — `classId` de GET /players et GET /players/export : coercition permissive reproduisant
// exactement l'ancienne lecture manuelle (`req.query?.classId ? Number(...) : null`, NaN/Infinity
// conservés et filtrés en aval comme avant) — jamais de 400 issu du schéma. Le 400 historique
// « classId invalide » de l'export reste décidé par le handler, condition inchangée
// (`classId != null && !Number.isFinite(classId)` ; pour `''`, l'ancien `Number('') === 0` et le
// nouveau `null` suivent la même branche : pas de 400, pas de filtre).
const glAdminPlayersQuerySchema = z
  .object({ classId: z.unknown().optional() })
  .transform((q) => ({ classId: q.classId ? Number(q.classId) : null }));

// O7 — `chapter` de GET /media-library/chapter-scenes : coercition permissive reproduisant
// exactement l'ancien `Number(req.query?.chapter)` (NaN conservé) ; le 400 historique
// « Paramètre chapter requis (0–5) » reste décidé par le handler, condition inchangée.
const glAdminChapterScenesQuerySchema = z
  .object({ chapter: z.unknown().optional() })
  .transform((q) => ({ chapter: Number(q.chapter) }));

/** Clé complète (ex. modules.zone_music_enabled) même si req.params.key est tronqué. */
function resolveSettingsKey(req) {
  const paramKey = normalizeOptionalString(req.params.key);
  let pathKey = null;
  const source = String(req.originalUrl || req.url || '');
  const match = source.match(/\/settings\/([^?#]+)/);
  if (match) {
    try {
      pathKey = normalizeOptionalString(decodeURIComponent(match[1]));
    } catch (_) {
      pathKey = normalizeOptionalString(match[1]);
    }
  }
  if (!pathKey) return paramKey;
  if (!paramKey) return pathKey;
  if (pathKey.length > paramKey.length && pathKey.startsWith(`${paramKey}.`)) return pathKey;
  if (paramKey.length > pathKey.length && paramKey.startsWith(`${pathKey}.`)) return paramKey;
  return paramKey;
}

/** Message du 409 « e-mail d'un élève ForetMap hors de la classe » (GL1). */
const EMAIL_FOREIGN_STUDENT_MSG =
  'E-mail déjà utilisé par un compte ForetMap (élève hors de cette classe G&L)';

/**
 * E-mail disponible pour un joueur : il vit sur le compte `users` lié (unification des
 * identités). Un élève ForetMap libre portant cet e-mail n'est pas un conflit s'il est un
 * compte miroir ou déjà membre du groupe de la classe — le pont le rapprochera ; un compte
 * non-élève, déjà lié à un autre joueur, ou un élève d'une AUTRE classe, si (GL1 : sinon le
 * MJ s'appropriait ce compte).
 *
 * @returns {Promise<true|{ error: string }>}
 */
async function checkEmailAvailable(email, excludedPlayerId = null, classId = null) {
  if (!email) return true;
  if (!(await ensureEmailAvailable(email, excludedPlayerId)))
    return { error: 'Email déjà utilisé' };
  if (classId != null) {
    const foreign = await findForeignStudentAccountByEmail(email, classId);
    if (foreign) {
      const linkedToThisPlayer =
        excludedPlayerId != null &&
        (await queryOne(
          'SELECT id FROM gl_players WHERE id = ? AND linked_foretmap_user_id = ? LIMIT 1',
          [excludedPlayerId, foreign.id],
        ));
      if (!linkedToThisPlayer) return { error: EMAIL_FOREIGN_STUDENT_MSG };
    }
  }
  return true;
}

async function ensureEmailAvailable(email, excludedPlayerId = null) {
  if (!email) return true;
  const existing = await queryOne(
    `SELECT u.id
       FROM users u
       LEFT JOIN gl_players p ON p.linked_foretmap_user_id = u.id
      WHERE LOWER(u.email) = LOWER(?)
        AND (u.user_type <> 'student' OR (p.id IS NOT NULL AND (? IS NULL OR p.id <> ?)))
      LIMIT 1`,
    [email, excludedPlayerId, excludedPlayerId],
  );
  return !existing;
}

async function ensureClassExists(classId) {
  const row = await queryOne('SELECT id, name FROM gl_classes WHERE id = ? LIMIT 1', [classId]);
  return row || null;
}

async function ensurePseudoAvailable(pseudo, excludedPlayerId = null) {
  const existing = excludedPlayerId
    ? await queryOne(
        'SELECT id FROM gl_players WHERE LOWER(pseudo) = LOWER(?) AND id <> ? LIMIT 1',
        [pseudo, excludedPlayerId],
      )
    : await queryOne('SELECT id FROM gl_players WHERE LOWER(pseudo) = LOWER(?) LIMIT 1', [pseudo]);
  return !existing;
}

/**
 * A6 (b), audit G&L du 01/12/2026 : un pseudo de jeu égal au pseudo ou à l'e-mail d'un AUTRE
 * compte `users` (enseignant, autre élève) est refusé — sauf le compte lié au joueur, ou celui
 * que le pont rapprocherait (même e-mail, ou même pseudo + prénom/nom).
 */
async function isPseudoFreeOfOtherAccounts(
  pseudo,
  { player = null, classId, email, firstName, lastName },
) {
  const ownUserId = player?.linked_foretmap_user_id || null;
  const reusable = ownUserId
    ? null
    : await findReusableStudentUserForGlPlayer({
        classId,
        email: email || null,
        pseudo,
        firstName,
        lastName,
        glPlayerId: player?.id ?? null,
      });
  return !(await isGlPseudoOtherAccountIdentifier(pseudo, {
    ownUserId,
    reusableUserId: reusable?.id || null,
  }));
}

router.get(
  '/classes',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      `SELECT c.id, c.name, c.school, c.is_active, c.is_demo, c.foretmap_group_id, c.created_at, c.updated_at,
              c.team_policy, c.team_size_default,
              COUNT(p.id) AS players_count,
              g.slug AS foretmap_group_slug, g.name AS foretmap_group_name
       FROM gl_classes c
  LEFT JOIN gl_players p ON p.class_id = c.id
  LEFT JOIN \`groups\` g ON g.id = c.foretmap_group_id
   GROUP BY c.id
   ORDER BY c.id DESC`,
    );
    return res.json(rows);
  }),
);

router.post(
  '/classes',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const name = normalizeOptionalString(req.body?.name);
    const school = normalizeOptionalString(req.body?.school);
    if (!name) return res.status(400).json({ error: 'Nom de classe requis' });
    const inserted = await execute(
      'INSERT INTO gl_classes (name, school, created_by, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
      [name, school, req.glAuth.userId],
    );
    const created = await queryOne('SELECT * FROM gl_classes WHERE id = ? LIMIT 1', [
      inserted.insertId,
    ]);
    // Profil ForetMap conféré par le groupe miroir : même garde que la console des groupes
    // (profil existant, hors jeu G&L ; MJ / admin G&L ne posent qu'un profil élève).
    let defaultRoleId;
    if (req.body?.defaultRoleId != null || req.body?.grantsN3beurAccess) {
      const { validateGroupDefaultRole } = require('../../lib/groupDefaultRolePolicy');
      const roleRef = req.body?.defaultRoleId != null ? req.body.defaultRoleId : 'eleve_novice';
      const roleCheck = await validateGroupDefaultRole(null, roleRef);
      if (!roleCheck.ok) return res.status(roleCheck.status).json({ error: roleCheck.error });
      if (Number(roleCheck.role?.rank || 0) >= 400) {
        return res
          .status(403)
          .json({ error: 'Un groupe de classe G&L ne confère pas un profil d’encadrement' });
      }
      defaultRoleId = roleCheck.roleId;
    }
    await ensureForetmapGroupForGlClass(created, { defaultRoleId });
    const enriched = await queryOne(
      `SELECT c.*, g.slug AS foretmap_group_slug, g.name AS foretmap_group_name
         FROM gl_classes c
         LEFT JOIN \`groups\` g ON g.id = c.foretmap_group_id
        WHERE c.id = ?
        LIMIT 1`,
      [created.id],
    );
    return res.status(201).json(enriched || created);
  }),
);

router.put(
  '/classes/:id',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne('SELECT id FROM gl_classes WHERE id = ? LIMIT 1', [id]);
    if (!existing) return res.status(404).json({ error: 'Classe introuvable' });

    const name = req.body?.name == null ? null : normalizeOptionalString(req.body?.name);
    // `school` n'est réécrit que si la clé est présente : `{ isActive }` seul (bouton
    // activer/désactiver) ne doit pas l'effacer ; une chaîne vide explicite le vide.
    const schoolProvided =
      req.body != null && Object.prototype.hasOwnProperty.call(req.body, 'school');
    const school = req.body?.school == null ? null : normalizeOptionalString(req.body?.school);
    const isActive = parseOptionalBoolean(req.body?.isActive);
    if (name != null && !name) return res.status(400).json({ error: 'Nom de classe invalide' });
    if (isActive === undefined)
      return res.status(400).json({ error: 'isActive doit être booléen' });
    // Politique d'équipes (lot v3 composition automatique) et taille visée par défaut.
    const teamPolicy =
      req.body?.teamPolicy == null ? null : String(req.body.teamPolicy).toLowerCase();
    if (teamPolicy != null && !TEAM_POLICIES.includes(teamPolicy)) {
      return res.status(400).json({
        error: `Politique d’équipes invalide (${TEAM_POLICIES.join(', ')})`,
      });
    }
    const teamSizeDefault =
      req.body?.teamSizeDefault == null ? null : Number(req.body.teamSizeDefault);
    if (
      teamSizeDefault != null &&
      (!Number.isInteger(teamSizeDefault) || teamSizeDefault < 2 || teamSizeDefault > 12)
    ) {
      return res.status(400).json({ error: 'Taille d’équipe par défaut invalide (2 à 12)' });
    }
    if (
      name == null &&
      !schoolProvided &&
      isActive == null &&
      teamPolicy == null &&
      teamSizeDefault == null
    ) {
      return res.status(400).json({ error: 'Aucune modification fournie' });
    }

    await execute(
      `UPDATE gl_classes
        SET name = COALESCE(?, name),
            school = IF(?, ?, school),
            is_active = COALESCE(?, is_active),
            team_policy = COALESCE(?, team_policy),
            team_size_default = COALESCE(?, team_size_default),
            updated_at = NOW()
      WHERE id = ?`,
      [
        name,
        schoolProvided ? 1 : 0,
        school,
        isActive == null ? null : isActive ? 1 : 0,
        teamPolicy,
        teamSizeDefault,
        id,
      ],
    );
    const updated = await queryOne('SELECT * FROM gl_classes WHERE id = ? LIMIT 1', [id]);
    return res.json(updated);
  }),
);

router.delete(
  '/classes/:id',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne('SELECT id FROM gl_classes WHERE id = ? LIMIT 1', [id]);
    if (!existing) return res.status(404).json({ error: 'Classe introuvable' });

    const playersRow = await queryOne('SELECT COUNT(*) AS c FROM gl_players WHERE class_id = ?', [
      id,
    ]);
    // Actifs OU inactifs : la cascade SQL (`fk_gl_players_class`) emporterait les joueurs sans
    // `purgeGlPlayerAccount` (comptes miroirs, traces et fichiers orphelins).
    if (Number(playersRow?.c || 0) > 0) {
      return res.status(409).json({
        error:
          'Suppression refusée : des joueurs (actifs ou inactifs) sont encore rattachés à cette classe. Supprimez-les ou changez-les de classe d’abord',
      });
    }
    const gamesRow = await queryOne(
      "SELECT COUNT(*) AS c FROM gl_games WHERE class_id = ? AND status <> 'ended'",
      [id],
    );
    if (Number(gamesRow?.c || 0) > 0) {
      return res.status(409).json({
        error: 'Suppression refusée : des parties non terminées existent pour cette classe',
      });
    }

    await execute('DELETE FROM gl_classes WHERE id = ?', [id]);
    return res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------------------------
// Verrous de paires (composition automatique, lot v3) — `gl.players.manage`, jamais joueur.
// ---------------------------------------------------------------------------------------------

function sendPairingLockError(res, err) {
  if (err instanceof GlPairingLockError) {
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

router.get(
  '/classes/:id/pairing-locks',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    try {
      return res.json({ locks: await listPairingLocks(req.params.id) });
    } catch (err) {
      if (sendPairingLockError(res, err)) return undefined;
      throw err;
    }
  }),
);

router.post(
  '/classes/:id/pairing-locks',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    try {
      const { lock, created } = await upsertPairingLock({
        classId: req.params.id,
        playerAId: req.body?.playerAId ?? req.body?.playerIds?.[0],
        playerBId: req.body?.playerBId ?? req.body?.playerIds?.[1],
        kind: req.body?.kind,
        actorId: req.glAuth?.userId != null ? String(req.glAuth.userId) : null,
        replace: req.body?.replace !== false,
      });
      return res.status(created ? 201 : 200).json({ ok: true, created, lock });
    } catch (err) {
      if (sendPairingLockError(res, err)) return undefined;
      throw err;
    }
  }),
);

router.delete(
  '/classes/:id/pairing-locks/:lockId',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    try {
      return res.json(
        await deletePairingLock({ classId: req.params.id, lockId: req.params.lockId }),
      );
    } catch (err) {
      if (sendPairingLockError(res, err)) return undefined;
      throw err;
    }
  }),
);

// `team_id` = équipe de la partie active du joueur (gl_team_members), pas le pointeur global.
const PLAYER_ADMIN_SELECT = `
  SELECT p.id, p.class_id, ${ACTIVE_TEAM_ID_SUBQUERY_SQL} AS team_id, p.first_name, p.last_name, p.pseudo,
         p.is_active, p.linked_foretmap_user_id, p.last_seen, p.health_points, p.power_points,
         p.legacy_password_hash IS NOT NULL AS legacy_password_pending,
         u.email, u.password_must_reset, u.is_active AS account_is_active,
         u.auth_provider AS account_provider, u.pseudo AS account_pseudo,
         c.name AS class_name, c.is_demo AS class_is_demo
    FROM gl_players p
    LEFT JOIN users u ON u.id = p.linked_foretmap_user_id AND u.user_type = 'student'
    LEFT JOIN gl_classes c ON c.id = p.class_id`;

function toAdminPlayerRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    class_id: row.class_id,
    team_id: row.team_id,
    first_name: row.first_name,
    last_name: row.last_name,
    pseudo: row.pseudo,
    email: row.email || null,
    password_must_reset: Number(row.password_must_reset || 0),
    is_active: Number(row.is_active || 0),
    account_is_active: row.account_is_active == null ? null : Number(row.account_is_active),
    // « Compte élève » = vrai compte ForetMap (inscrit/importé côté ForetMap), par opposition
    // au compte miroir créé par le jeu.
    account_kind: !row.linked_foretmap_user_id
      ? null
      : row.account_provider === 'gl_bridge'
        ? 'bridge'
        : 'student',
    linked_foretmap_user_id: row.linked_foretmap_user_id || null,
    legacy_password_pending: !!Number(row.legacy_password_pending || 0),
    last_seen: row.last_seen,
    health_points: row.health_points,
    power_points: row.power_points,
    class_name: row.class_name || null,
    is_demo: Number(row.class_is_demo) === 1,
  };
}

router.get(
  '/players',
  requireGlPermission('gl.players.manage'),
  validate({ query: glAdminPlayersQuerySchema }),
  asyncHandler(async (req, res) => {
    const classId = req.validatedQuery?.classId;
    const rows = classId
      ? await queryAll(`${PLAYER_ADMIN_SELECT} WHERE p.class_id = ? ORDER BY p.id DESC`, [classId])
      : await queryAll(`${PLAYER_ADMIN_SELECT} ORDER BY p.id DESC`);
    return res.json(rows.map(toAdminPlayerRow));
  }),
);

router.post(
  '/players',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const firstName = normalizeImportOptionalString(req.body?.firstName);
    const lastName = normalizeImportOptionalString(req.body?.lastName);
    const pseudo = normalizePseudo(req.body?.pseudo);
    const password = normalizePassword(req.body?.password) || normalizePassword(req.body?.pin);
    const classId = Number(req.body?.classId);
    const passwordMustResetInput = req.body?.passwordMustReset;
    const email = normalizePlayerEmail(req.body?.email);
    if (!firstName || !lastName || !pseudo || !Number.isFinite(classId)) {
      return res.status(400).json({ error: 'Prénom, nom, pseudo et classId requis' });
    }
    if (email && !PLAYER_EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Email invalide' });
    }
    if (!PSEUDO_RE.test(pseudo)) {
      return res.status(400).json({ error: PSEUDO_INVALID_MSG });
    }
    const minPasswordLen = await getPasswordMinLength();
    if (password && password.length < minPasswordLen) {
      return res
        .status(400)
        .json({ error: `Mot de passe trop court (min ${minPasswordLen} caractères)` });
    }
    const cls = await ensureClassExists(classId);
    if (!cls) {
      return res.status(404).json({ error: 'Classe introuvable' });
    }
    const pseudoAvailable =
      (await ensurePseudoAvailable(pseudo)) &&
      (await isPseudoFreeOfOtherAccounts(pseudo, { classId, email, firstName, lastName }));
    if (!pseudoAvailable) {
      return res.status(409).json({ error: 'Pseudo déjà utilisé' });
    }
    if (email) {
      const emailCheck = await checkEmailAvailable(email, null, classId);
      if (emailCheck !== true) return res.status(409).json({ error: emailCheck.error });
    }
    const generated = !password;
    const effectivePassword = password || buildGeneratedPassword();
    const passwordMustReset =
      passwordMustResetInput == null ? generated : !!parseOptionalBoolean(passwordMustResetInput);
    const passwordHash = await bcrypt.hash(effectivePassword, 10);
    const gameplayDefaults = getDefaultVitalityFromSettings(await getGameplaySettings());
    // Le compte `users` (créé, ou élève ForetMap existant rapproché) porte le mot de passe.
    const foretmapLink = await upsertForetmapUserForGlPlayer({
      classId,
      firstName,
      lastName,
      pseudo,
      email,
      passwordHash,
      passwordMustReset,
    });
    if (!foretmapLink.ok) {
      return res.status(500).json({ error: foretmapLink.error || 'Liaison ForetMap impossible' });
    }
    try {
      await execute(
        `INSERT INTO gl_players
        (class_id, first_name, last_name, pseudo,
         linked_foretmap_user_id, is_active, health_points, power_points, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, NOW(), NOW())`,
        [
          classId,
          firstName,
          lastName,
          pseudo,
          foretmapLink.user.id,
          gameplayDefaults.health,
          gameplayDefaults.power,
        ],
      );
    } catch (err) {
      // Pas de miroir `users` orphelin si le profil de jeu n'a pas pu être créé (CDG-34).
      if (foretmapLink.created) {
        await execute("DELETE FROM users WHERE id = ? AND auth_provider = 'gl_bridge'", [
          foretmapLink.user.id,
        ]);
      }
      throw err;
    }
    // Compte existant rapproché : il garde son mot de passe, donc pas de reset forcé sauf
    // demande explicite du MJ (CDG-47).
    if (
      !foretmapLink.created &&
      passwordMustResetInput != null &&
      parseOptionalBoolean(passwordMustResetInput) === true
    ) {
      await execute('UPDATE users SET password_must_reset = 1, updated_at = NOW() WHERE id = ?', [
        foretmapLink.user.id,
      ]);
    }
    const created = await queryOne(
      `${PLAYER_ADMIN_SELECT} WHERE p.class_id = ? AND p.pseudo = ? ORDER BY p.id DESC LIMIT 1`,
      [classId, pseudo],
    );
    // Le mot de passe généré n'est restitué qu'ICI, une seule fois : il n'est stocké nulle
    // part en clair. Compte rapproché : son mot de passe ForetMap est conservé, rien à afficher.
    return res.status(201).json({
      ...toAdminPlayerRow(created),
      reusedExisting: !!foretmapLink.reusedExisting,
      emailConflict: !!foretmapLink.emailConflict,
      generatedPassword: generated && !foretmapLink.reusedExisting ? effectivePassword : null,
    });
  }),
);

router.put(
  '/players/:id',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne(
      `SELECT p.id, p.pseudo, p.class_id, p.linked_foretmap_user_id, p.first_name, p.last_name,
              u.auth_provider AS user_auth_provider, u.email AS user_email
         FROM gl_players p
         LEFT JOIN users u ON u.id = p.linked_foretmap_user_id
        WHERE p.id = ? LIMIT 1`,
      [id],
    );
    if (!existing) return res.status(404).json({ error: 'Joueur introuvable' });

    const firstName = normalizeImportOptionalString(req.body?.firstName);
    const lastName = normalizeImportOptionalString(req.body?.lastName);
    const classId = req.body?.classId == null ? null : Number(req.body.classId);
    const pseudo = req.body?.pseudo == null ? null : normalizePseudo(req.body?.pseudo);
    const emailProvided =
      req.body != null && Object.prototype.hasOwnProperty.call(req.body, 'email');
    const email = emailProvided ? normalizePlayerEmail(req.body.email) : undefined;
    const isActive = parseOptionalBoolean(req.body?.isActive);

    if (firstName != null && !firstName) return res.status(400).json({ error: 'Prénom invalide' });
    if (emailProvided && email && !PLAYER_EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Email invalide' });
    }
    if (lastName != null && !lastName) return res.status(400).json({ error: 'Nom invalide' });
    if (isActive === undefined)
      return res.status(400).json({ error: 'isActive doit être booléen' });
    if (pseudo != null && !PSEUDO_RE.test(pseudo)) {
      return res.status(400).json({ error: PSEUDO_INVALID_MSG });
    }
    if (Number.isFinite(classId)) {
      const cls = await ensureClassExists(classId);
      if (!cls) return res.status(404).json({ error: 'Classe introuvable' });
      // L'appartenance aux parties (`gl_team_members`) ne suit pas la classe : changer de
      // classe en cours de partie laisserait le joueur dans les parties de l'ancienne tout
      // en le faisant disparaître de leur effectif. Refus tant qu'une partie n'est pas finie.
      if (classId !== Number(existing.class_id)) {
        const openGame = await queryOne(
          `SELECT g.id
             FROM gl_team_members tm
             INNER JOIN gl_games g ON g.id = tm.game_id
            WHERE tm.player_id = ? AND g.class_id = ? AND g.status <> 'ended'
            LIMIT 1`,
          [id, existing.class_id],
        );
        if (openGame) {
          return res.status(409).json({
            error:
              'Changement de classe refusé : ce joueur est dans une équipe d’une partie non terminée de sa classe actuelle. Retirez-le de l’équipe ou terminez la partie d’abord',
            code: 'GL_PLAYER_IN_OPEN_GAME',
          });
        }
      }
    }
    if (pseudo != null) {
      const pseudoAvailable = await ensurePseudoAvailable(pseudo, id);
      if (!pseudoAvailable) return res.status(409).json({ error: 'Pseudo déjà utilisé' });
      // A6 (b) : seul un pseudo changé est contrôlé ; les pseudos existants restent.
      const changed =
        pseudo.toLowerCase() !==
        String(existing.pseudo || '')
          .trim()
          .toLowerCase();
      if (
        changed &&
        !(await isPseudoFreeOfOtherAccounts(pseudo, {
          player: existing,
          classId: Number.isFinite(classId) ? classId : existing.class_id,
          email: emailProvided ? email : existing.user_email,
          firstName: firstName ?? existing.first_name,
          lastName: lastName ?? existing.last_name,
        }))
      ) {
        return res.status(409).json({ error: 'Pseudo déjà utilisé' });
      }
    }
    // GL1 : l'e-mail d'un VRAI compte élève (non miroir) n'appartient qu'à son titulaire. Le
    // réécrire ici permettait au MJ d'y mettre sa propre adresse, puis de passer par
    // « mot de passe oublié » pour prendre le compte ForetMap de l'élève.
    const linkedIsRealAccount =
      !!existing.linked_foretmap_user_id &&
      !isBridgeAccount({ auth_provider: existing.user_auth_provider });
    if (emailProvided && linkedIsRealAccount) {
      const current = String(existing.user_email || '')
        .trim()
        .toLowerCase();
      const next = String(email || '')
        .trim()
        .toLowerCase();
      if (current !== next) {
        return res.status(403).json({
          error:
            'E-mail non modifiable : ce joueur utilise son propre compte ForetMap (seul l’élève peut changer son e-mail)',
          code: 'GL_PLAYER_REAL_ACCOUNT',
        });
      }
    }
    if (emailProvided && email) {
      const targetClassId = Number.isFinite(classId) ? classId : existing.class_id;
      const emailCheck = await checkEmailAvailable(email, id, targetClassId);
      if (emailCheck !== true) return res.status(409).json({ error: emailCheck.error });
    }

    await execute(
      `UPDATE gl_players SET
         first_name = COALESCE(?, first_name),
         last_name = COALESCE(?, last_name),
         pseudo = COALESCE(?, pseudo),
         class_id = COALESCE(?, class_id),
         is_active = COALESCE(?, is_active),
         updated_at = NOW()
       WHERE id = ?`,
      [
        firstName,
        lastName,
        pseudo,
        Number.isFinite(classId) ? classId : null,
        isActive == null ? null : isActive ? 1 : 0,
        id,
      ],
    );
    // Le compte lié suit : identité et groupe de classe ; l'e-mail s'y écrit (source unique)
    // — sur un compte miroir seulement : jamais `forceEmail` depuis la console MJ (GL1).
    const syncResult = await syncForetmapUserForGlPlayer(id, emailProvided ? { email } : {});
    if (!syncResult.ok) {
      return res
        .status(500)
        .json({ error: syncResult.error || 'Synchronisation ForetMap impossible' });
    }
    if (emailProvided && email == null && isBridgeAccount(syncResult.user)) {
      await execute('UPDATE users SET email = NULL, updated_at = NOW() WHERE id = ?', [
        syncResult.user.id,
      ]);
    }
    if (emailProvided && !syncResult.emailConflict) {
      await applyEmailChangeEffects({
        userId: syncResult.user.id,
        previousEmail: existing.user_email,
        nextEmail: email,
        displayName: pseudo ?? existing.pseudo,
        changedBy: 'admin',
      });
    }
    const updated = await queryOne(`${PLAYER_ADMIN_SELECT} WHERE p.id = ? LIMIT 1`, [id]);
    // Un e-mail déjà pris ailleurs n'est pas écrit : le dire, comme `POST /players` (CDG-34).
    if (syncResult.emailConflict) {
      return res.json({ ...toAdminPlayerRow(updated), emailConflict: true });
    }
    return res.json(toAdminPlayerRow(updated));
  }),
);

/**
 * DELETE /api/gl/admin/players/:id — supprime le profil de jeu.
 *
 * Le compte `users` lié n'est supprimé que s'il s'agit du compte MIROIR créé par le jeu
 * (`auth_provider = 'gl_bridge'`) : un vrai compte élève ForetMap reste, et quitte simplement
 * le groupe de sa classe GL. Avant l'unification, le miroir orphelin restait actif, membre du
 * groupe, capable de se connecter (audit comptes 2026-09, C2).
 */
router.delete(
  '/players/:id',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const existing = await queryOne(
      `SELECT p.id, p.class_id, p.linked_foretmap_user_id, u.auth_provider
         FROM gl_players p
         LEFT JOIN users u ON u.id = p.linked_foretmap_user_id
        WHERE p.id = ? LIMIT 1`,
      [id],
    );
    if (!existing) return res.status(404).json({ error: 'Joueur introuvable' });

    const activeGames = await queryOne(
      `SELECT COUNT(*) AS c
       FROM gl_team_members tm
 INNER JOIN gl_games g ON g.id = tm.game_id
      WHERE tm.player_id = ? AND g.status IN ('draft', 'live', 'paused')`,
      [id],
    );
    if (Number(activeGames?.c || 0) > 0) {
      return res
        .status(409)
        .json({ error: 'Suppression refusée : joueur engagé dans une partie en cours' });
    }

    // Effacement complet (RG3, audit RGPD du 30/09/2026) : équipes, jetons, traces
    // d'apprentissage, forum, commentaires, traces de partie anonymisées, contributions aux
    // sortilèges (qui ne bloquent plus : 409 systématique auparavant), puis fichiers.
    let playerFiles = null;
    try {
      await withTransaction(async (tx) => {
        playerFiles = await purgeGlPlayerAccount(tx, id);
        await tx.execute('DELETE FROM gl_players WHERE id = ?', [id]);
      });
    } catch (err) {
      // Filet : une clé étrangère RESTRICT ajoutée plus tard ne doit pas devenir un 500.
      if (err && (err.errno === 1451 || err.code === 'ER_ROW_IS_REFERENCED_2')) {
        return res.status(409).json({
          error: 'Suppression refusée : ce joueur est encore référencé par des données de jeu.',
        });
      }
      throw err;
    }
    deleteGlPlayerFiles(playerFiles);
    let accountDeleted = false;
    if (existing.linked_foretmap_user_id) {
      if (String(existing.auth_provider || '') === 'gl_bridge') {
        const result = await deleteStudentById(existing.linked_foretmap_user_id, {
          skipLinkedGlPlayer: true,
        });
        accountDeleted = !!result.ok;
      } else {
        await removeGlClassGroupMembership(existing.linked_foretmap_user_id, existing.class_id);
      }
    }
    await logAudit('gl_player_delete', 'gl_player', String(id), 'Suppression joueur GL', {
      req,
      payload: {
        linked_user_id: existing.linked_foretmap_user_id || null,
        account_deleted: accountDeleted,
      },
    });
    return res.json({ ok: true, accountDeleted });
  }),
);

// G5 — l'ancien doublon POST /players/:id/reset-pin (héritage PIN) est supprimé ;
// `password` accepte encore l'alias `pin` en compatibilité silencieuse, à retirer à terme.
router.post(
  '/players/:id/reset-password',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const password = normalizePassword(req.body?.password) || normalizePassword(req.body?.pin);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });
    const minPasswordLen = await getPasswordMinLength();
    if (!password || password.length < minPasswordLen) {
      return res
        .status(400)
        .json({ error: `Mot de passe requis (min ${minPasswordLen} caractères)` });
    }
    const existing = await queryOne(
      `SELECT p.id, u.auth_provider FROM gl_players p
         LEFT JOIN users u ON u.id = p.linked_foretmap_user_id
        WHERE p.id = ? LIMIT 1`,
      [id],
    );
    if (!existing) return res.status(404).json({ error: 'Joueur introuvable' });
    // Un joueur rattaché à un **vrai** compte ForetMap n'a pas de mot de passe « de jeu » :
    // le MJ ne réécrit que les comptes miroirs (`gl_bridge`). Sinon `gl.players.manage`
    // donnait le mot de passe ForetMap de n'importe quel élève rapproché (CDG-04).
    if (existing.auth_provider && existing.auth_provider !== 'gl_bridge') {
      return res.status(403).json({
        error:
          'Ce joueur utilise son compte ForetMap : réinitialisation depuis ForetMap (fiche du compte) ou « mot de passe oublié »',
        code: 'GL_PLAYER_REAL_ACCOUNT',
      });
    }
    const mustReset = parseOptionalBoolean(req.body?.passwordMustReset) === true;
    // Source unique `users` ; révoque les sessions en cours du joueur.
    await setGlPlayerPassword(id, { password, mustReset });
    await logAudit(
      'gl_player_reset_password',
      'gl_player',
      String(id),
      'Réinitialisation mot de passe joueur',
      {
        req,
        payload: { must_reset: mustReset },
      },
    );
    return res.json({ ok: true });
  }),
);

router.get(
  '/players/import/template',
  requireGlPermission('gl.players.manage'),
  wrapXlsxRoute(async (req, res) => {
    const format = String(req.query?.format || 'csv').toLowerCase();
    if (format === 'xlsx') {
      return sendXlsxAttachment(res, await buildXlsxTemplate(), 'foretmap-gl-modele-joueurs.xlsx');
    }
    const csv = buildCsvTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="foretmap-gl-modele-joueurs.csv"');
    return res.send(csv);
  }),
);

/** Modèles / exports contenus (même URLs que routes /api/gl/admin/… sur routeurs dédiés). */
router.get(
  '/glossary/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (_req, res) =>
    sendXlsxAttachment(
      res,
      await buildGlossaryTemplateWorkbook(),
      'foretmap-gl-modele-glossaire.xlsx',
    ),
  ),
);

router.get(
  '/glossary/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const rows = await loadGlossaryExportRows({ queryAll }, { statut });
    return sendXlsxAttachment(
      res,
      await buildGlossaryExportWorkbook(rows),
      'foretmap-gl-export-glossaire.xlsx',
    );
  }),
);

router.get(
  '/qcm/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (_req, res) =>
    sendXlsxAttachment(res, await buildQcmTemplateWorkbook(), 'foretmap-gl-modele-qcm.xlsx'),
  ),
);

router.get(
  '/qcm/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const biomeSlug = normalizeBiomeSlugFilter(req.query?.biomeSlug);
    const categorieSlug = normalizeOptionalString(req.query?.categorieSlug);
    const data = await loadQcmExportRows({ queryAll }, { statut, biomeSlug, categorieSlug });
    return sendXlsxAttachment(
      res,
      await buildQcmExportWorkbook(data),
      'foretmap-gl-export-qcm.xlsx',
    );
  }),
);

/*
 * Cohérence des plateaux : ce que chaque case **annonce** à l'élève contre ce que le moteur
 * **applique**. Les deux champs (`effet_mecanique`, texte libre, et `event_config_json`,
 * seule config exécutée) sont saisis séparément et rien ne les relie — une case peut donc
 * afficher « Bonne réponse : +2 gemmes » sans qu'une seule gemme ne soit créditée.
 *
 * Diagnostic pur : rien n'est modifié, aucune case n'est corrigée. Le MJ voit l'écart et
 * décide — soit câbler l'effet, soit retirer la promesse du texte.
 */
router.get(
  '/plateaux/coherence',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const chapterId = req.query?.chapterId != null ? Number(req.query.chapterId) : null;
    const onlyIssues = String(req.query?.onlyIssues ?? 'true') !== 'false';
    const params = [];
    let where = '';
    if (Number.isFinite(chapterId) && chapterId > 0) {
      where = 'WHERE m.chapter_id = ?';
      params.push(chapterId);
    }
    const markers = await queryAll(
      `SELECT m.id, m.chapter_id, m.label, m.event_type, m.effet_mecanique,
              m.event_config_json, m.qcm_categorie_slug, m.qcm_question_code,
              m.order_index, c.slug AS chapter_slug, c.title AS chapter_title
         FROM gl_chapter_markers m
         LEFT JOIN gl_chapters c ON c.id = m.chapter_id
         ${where}
        ORDER BY m.chapter_id ASC, m.order_index ASC, m.id ASC`,
      params,
    );
    const report = auditMarkerPromises(markers);
    const chapterLabels = {};
    for (const m of markers) {
      if (m.chapter_id == null) continue;
      chapterLabels[String(m.chapter_id)] = m.chapter_title || m.chapter_slug || null;
    }
    return res.json({
      total: report.total,
      counts: report.counts,
      byCode: report.byCode,
      byChapter: report.byChapter,
      chapterLabels,
      markers: onlyIssues ? report.rows.filter((r) => r.severity !== 'ok') : report.rows,
    });
  }),
);

router.get(
  '/species/import/template',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (_req, res) =>
    sendXlsxAttachment(
      res,
      await buildSpeciesTemplateWorkbook(),
      'foretmap-gl-modele-biocenose.xlsx',
    ),
  ),
);

router.get(
  '/species/export',
  requireGlPermission('gl.content.manage'),
  wrapXlsxRoute(async (req, res) => {
    const statutRaw = String(req.query?.statut || 'actif').toLowerCase();
    const statut = statutRaw === 'all' ? 'all' : 'actif';
    const biomeSlug = normalizeBiomeSlugFilter(req.query?.biomeSlug);
    const data = await loadSpeciesExportRows({ queryAll }, { statut, biomeSlug });
    return sendXlsxAttachment(
      res,
      await buildSpeciesExportWorkbook(data),
      'foretmap-gl-export-biocenose.xlsx',
    );
  }),
);

// O-audit — logique d'import extraite dans lib/gl/importPlayers.js (validation + création +
// rapport identiques) ; la vérification d'unicité pseudo/email y est bornée aux valeurs du
// fichier (`WHERE … IN (…)`) au lieu de charger toute la table gl_players.
router.post(
  '/players/import',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const dryRun = !!req.body?.dryRun;
    let parsedRows;
    try {
      parsedRows = await resolveImportRows(req.body || {});
    } catch (err) {
      return sendSafeError(res, err, {
        fallbackMessage: 'Fichier import invalide',
        trustPlainErrors: true,
        req,
      });
    }
    if (!Array.isArray(parsedRows) || parsedRows.length === 0) {
      return res.status(400).json({ error: 'Fichier import vide ou sans lignes exploitables' });
    }
    if (parsedRows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (max ${MAX_IMPORT_ROWS})` });
    }
    const report = await importPlayersFromRows(parsedRows, { dryRun });
    if (!dryRun && report.totals.created > 0) {
      await logAudit('gl_players_import', 'gl_player', null, 'Import de joueurs GL', {
        req,
        payload: { created: report.totals.created, reused_existing: report.totals.reused_existing },
      });
    }
    return res.json({ report });
  }),
);

/**
 * Réconciliation identités GL ↔ ForetMap (audit comptes 2026-09, C7/E3).
 * GET : rapport (totaux + échantillons). POST : rejoue le pont (liens, groupes) ; avec
 * `{ deleteOrphanBridgeAccounts: true }`, supprime aussi les comptes miroirs orphelins.
 */
router.get(
  '/players/reconcile',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (_req, res) => {
    return res.json(await buildGlIdentityReport());
  }),
);

router.post(
  '/players/reconcile',
  requireGlPermission('gl.players.manage'),
  asyncHandler(async (req, res) => {
    const deleteOrphanBridgeAccounts =
      parseOptionalBoolean(req.body?.deleteOrphanBridgeAccounts) === true;
    // Supprimer des lignes `users` (même des miroirs orphelins) est réservé à l'admin du jeu (CDG-17).
    if (deleteOrphanBridgeAccounts && String(req.glAuth?.roleSlug || '') !== 'gl_admin') {
      return res.status(403).json({
        error: 'La suppression des comptes miroirs orphelins est réservée à un admin du jeu',
      });
    }
    const result = await applyGlIdentityReconciliation({ deleteOrphanBridgeAccounts });
    await logAudit('gl_players_reconcile', 'gl_player', null, 'Réconciliation identités GL', {
      req,
      payload: { backfill: result.backfill, orphans: result.orphans, deleteOrphanBridgeAccounts },
    });
    return res.json(result);
  }),
);

router.get(
  '/players/export',
  requireGlPermission('gl.players.manage'),
  validate({ query: glAdminPlayersQuerySchema }),
  asyncHandler(async (req, res) => {
    const classId = req.validatedQuery?.classId;
    if (classId != null && !Number.isFinite(classId)) {
      return res.status(400).json({ error: 'classId invalide' });
    }
    // Les joueurs fictifs de la classe de démonstration ne sortent jamais dans un export.
    const rows = classId
      ? await queryAll(
          `${PLAYER_ADMIN_SELECT} WHERE p.class_id = ? AND COALESCE(c.is_demo, 0) = 0 ORDER BY p.id DESC`,
          [classId],
        )
      : await queryAll(
          `${PLAYER_ADMIN_SELECT} WHERE COALESCE(c.is_demo, 0) = 0 ORDER BY p.id DESC`,
        );
    // Format inchangé (séparateur `,`, cellules entre guillemets) ; les guillemets seuls ne
    // neutralisent pas une formule (`"=HYPERLINK(…)"` est relu comme formule) : apostrophe AP3.
    const escapeCsv = (value) => `"${neutralizeCsvFormula(value).replace(/"/g, '""')}"`;
    const header = ['ID', 'Prenom', 'Nom', 'Pseudo', 'Email', 'Classe', 'Actif', 'Compte'].join(
      ',',
    );
    const lines = rows.map((row) =>
      [
        row.id,
        row.first_name || '',
        row.last_name || '',
        row.pseudo || '',
        row.email || '',
        row.class_name || '',
        Number(row.is_active) ? 'oui' : 'non',
        row.account_provider === 'gl_bridge'
          ? 'miroir'
          : row.linked_foretmap_user_id
            ? 'eleve'
            : '',
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [header, ...lines].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="foretmap-gl-joueurs.csv"');
    return res.send(csv);
  }),
);

router.get(
  '/settings',
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      'SELECT `key`, value_json, updated_at FROM gl_settings ORDER BY `key` ASC',
    );
    const out = {};
    for (const row of rows) {
      try {
        out[row.key] = JSON.parse(row.value_json);
      } catch (_) {
        out[row.key] = row.value_json;
      }
    }
    return res.json({ settings: out });
  }),
);

/*
 * PUT /settings/:key — la validation des valeurs vit dans le registre déclaratif
 * `GL_SETTINGS_REGISTRY` (`lib/glSettings.js`, noyau `lib/shared/settingsRegistryCore.js`) :
 * types, bornes et messages d'erreur historiques (`errorMessage`) y sont déclarés, la route
 * ne fait plus que les gardes de clé. Une clé hors registre (`platform.title`…) est persistée
 * telle quelle, comme avant.
 */
router.put(
  '/settings/:key',
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    const key = resolveSettingsKey(req);
    if (!key) return res.status(400).json({ error: 'Clé invalide' });
    let value = req.body?.value ?? null;
    if (key.startsWith('modules.')) {
      if (!ALLOWED_MODULE_SETTINGS.has(key)) {
        return res.status(400).json({ error: 'Clé module inconnue' });
      }
      if (typeof value !== 'boolean') {
        return res.status(400).json({ error: 'La valeur d’un module doit être booléenne' });
      }
    }
    if (key.startsWith('gameplay.') && !ALLOWED_GAMEPLAY_SETTINGS.has(key)) {
      return res.status(400).json({ error: 'Clé gameplay inconnue' });
    }
    const checked = validateGlSettingValue(key, value);
    if (checked.error) return res.status(400).json({ error: checked.error });
    value = checked.value;
    if (key === 'ui.map.plateau_marker_size_percent') {
      // Fuite connue, conservée telle quelle pour ce lot : ce réglage est un réglage
      // ForetMap (`app_settings`, source unique du ratio repères/plateau) écrit depuis
      // l'admin GL. À rapatrier dans un registre commun product-aware (audit convergence
      // 2026-09, §4.6 / §5.2) plutôt que de dupliquer la clé côté `gl_settings`.
      const { setSetting } = require('../../lib/settings');
      const n = Number(value);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 50 || n > 200) {
        return res.status(400).json({ error: 'La valeur doit être un entier entre 50 et 200' });
      }
      await setSetting('ui.map.plateau_marker_size_percent', n, {
        userType: 'gl',
        userId: req.glAuth.userId,
      });
      await logGlSettingUpdate(req, key, n);
      return res.json({ ok: true });
    }
    // `upsertGlSetting` invalide le magasin (et le snapshot de test du domaine concerné) :
    // plus d'invalidation manuelle par préfixe de clé.
    await upsertGlSetting(key, value, req.glAuth.userId);
    await logGlSettingUpdate(req, key, value);
    return res.json({ ok: true });
  }),
);

router.get(
  '/content',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const rows = await queryAll(
      `SELECT slug, title, updated_by, updated_at
       FROM gl_content_pages
      ORDER BY updated_at DESC, slug ASC`,
    );
    return res.json(
      rows.map((row) => ({
        slug: row.slug,
        title: row.title,
        updatedBy: row.updated_by || null,
        updatedAt: row.updated_at || null,
      })),
    );
  }),
);

router.get(
  '/content/intro',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const config = await getIntroConfigFromDb();
    return res.json(config);
  }),
);

router.put(
  '/content/intro',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const normalized = normalizeIntroConfig(req.body);
    // Pas de cache à invalider : getIntroConfigFromDb relit gl_settings à chaque appel.
    await upsertGlSetting(INTRO_SETTINGS_KEY, normalized, req.glAuth.userId);
    await logAudit(
      'gl_settings_intro_update',
      'gl_setting',
      INTRO_SETTINGS_KEY,
      'Introduction du jeu mise à jour',
      { req },
    );
    return res.json(normalized);
  }),
);

router.post(
  '/content/intro/reset',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const normalized = normalizeIntroConfig(loadDefaultIntroConfig());
    // Pas de cache à invalider : getIntroConfigFromDb relit gl_settings à chaque appel.
    await upsertGlSetting(INTRO_SETTINGS_KEY, normalized, req.glAuth.userId);
    await logAudit(
      'gl_settings_intro_reset',
      'gl_setting',
      INTRO_SETTINGS_KEY,
      'Introduction du jeu réinitialisée',
      { req },
    );
    return res.json(normalized);
  }),
);

router.get(
  '/content/help',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const config = await getGlHelpConfigFromDb();
    return res.json(config);
  }),
);

router.put(
  '/content/help',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const normalized = await saveGlHelpConfigToDb(req.body, req.glAuth.userId);
    await logAudit(
      'gl_settings_help_update',
      'gl_setting',
      GL_HELP_SETTINGS_KEY,
      'Textes d’aide du jeu mis à jour',
      { req },
    );
    return res.json(normalized);
  }),
);

router.post(
  '/content/help/reset',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const normalized = await saveGlHelpConfigToDb(loadDefaultGlHelpConfig(), req.glAuth.userId);
    await logAudit(
      'gl_settings_help_reset',
      'gl_setting',
      GL_HELP_SETTINGS_KEY,
      'Textes d’aide du jeu réinitialisés',
      { req },
    );
    return res.json(normalized);
  }),
);

router.get(
  '/media-library',
  requireGlPermission('gl.content.manage'),
  validate({ query: glAdminMediaQuerySchema }),
  asyncHandler(async (req, res) => {
    const limit = req.validatedQuery?.limit;
    const items = listMediaLibraryItems(Number.isFinite(limit) ? limit : 300, { app: 'gl' });
    return res.json({ items });
  }),
);

router.get(
  '/media-library/usage',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const usage = await mediaLibraryUsage.collectMediaLibraryUsage(
      { queryAll },
      { app: 'gl', cache: glMediaUsageCache },
    );
    return res.json({ usage });
  }),
);

// Audit des conventions médiathèque (équivalent admin de scripts/audit-gl-media-keys.mjs) :
// ressources requises manquantes, clés récit suspectes (typos), clés non branchées.
router.get(
  '/media-library/audit',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    const report = auditGlMediaKeys(loadMediaKeyIndex());
    return res.json({ report });
  }),
);

// Scènes de récit conventionnelles d'un chapitre (0 = prologue), avec métas.
router.get(
  '/media-library/chapter-scenes',
  requireGlPermission('gl.content.manage'),
  validate({ query: glAdminChapterScenesQuerySchema }),
  asyncHandler(async (req, res) => {
    const chapterNumber = req.validatedQuery?.chapter;
    if (!Number.isInteger(chapterNumber) || chapterNumber < 0 || chapterNumber > 5) {
      return res.status(400).json({ error: 'Paramètre chapter requis (0–5)' });
    }
    return res.json({ chapter: chapterNumber, scenes: listChapterRecitScenes(chapterNumber) });
  }),
);

// Métas éditoriales d'une scène de récit : légende, ordre d'affichage, couverture.
router.patch(
  '/media-library/scene-meta',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const stableKey = String(req.body?.stable_key || req.body?.stableKey || '').trim();
      if (!stableKey) return res.status(400).json({ error: 'stable_key requis' });
      const patch = {};
      if ('caption' in (req.body || {})) patch.caption = req.body.caption;
      if ('order' in (req.body || {})) patch.order = req.body.order;
      if ('cover' in (req.body || {})) patch.cover = req.body.cover === true;
      const scene = updateChapterSceneMeta(stableKey, patch);
      await logAudit(
        'media_scene_meta_update',
        'gl_media_library',
        stableKey,
        'Mise à jour méta scène de récit (médiathèque GL)',
        { req, payload: patch },
      );
      return res.json({ scene });
    } catch (err) {
      if (Number.isFinite(err?.status)) {
        return res.status(err.status).json({ error: err.message || 'Mise à jour impossible' });
      }
      throw err;
    }
  }),
);

router.post(
  '/media-library',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      const mediaData = String(req.body?.media_data || '').trim();
      if (!mediaData) return res.status(400).json({ error: 'media_data requis' });
      const originalName =
        String(req.body?.original_name || req.body?.originalName || '').trim() || null;
      const saved = await saveMediaFromDataUrl(mediaData, { originalName, app: 'gl' });
      // Image de marque (héros, vignettes de l'accueil) : variante WebP allégée, rangée à
      // côté ; l'original reste tel quel dans la médiathèque. `optimized` vaut `null` quand
      // rien n'a été produit (image déjà légère, `sharp` absent) : l'appelant garde `url`.
      if (String(req.body?.usage || '').trim() === 'brand' && saved.mediaType === 'image') {
        const variant = await ensureGlBrandVariant(saved.url, { profile: 'slot' });
        saved.optimized =
          variant.status === 'creee' || variant.status === 'existante'
            ? {
                url: variant.url,
                size: variant.bytesAfter,
                width: variant.width ?? null,
                height: variant.height ?? null,
              }
            : null;
      }
      return res.status(201).json(saved);
    } catch (err) {
      if (Number.isFinite(err?.status)) {
        return res.status(err.status).json({ error: err.message || 'Upload média refusé' });
      }
      throw err;
    }
  }),
);

/** Chemins gardés dans la ligne d'audit d'une suppression (le reste est compté, pas listé). */
const MEDIA_DELETE_AUDIT_MAX_PATHS = 20;

router.delete(
  '/media-library',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    try {
      // Audit du 01/12/2026, C23 : « tout effacer » réservé à l'administrateur du jeu et refusé
      // tant qu'un média est utilisé ; toute suppression est journalisée.
      const parsed = parseMediaLibraryDeleteRequest(req.body || {});
      if (parsed.mode === 'clear_all') {
        if (String(req.glAuth?.roleSlug || '') !== 'gl_admin') {
          return res
            .status(403)
            .json({ error: 'Vider la médiathèque est réservé à un administrateur du jeu' });
        }
        // Scan frais et strict, sans cache : la décision ne doit pas reposer sur un usage périmé
        // ni sur une source illisible (audit du 02/12/2026, C28 : toute panne du contrôle
        // refuse la suppression, sans rien effacer ni journaliser).
        let usage;
        try {
          usage = await mediaLibraryUsage.collectMediaLibraryUsage(
            { queryAll },
            { app: 'gl', strict: true },
          );
        } catch (err) {
          req.log?.warn?.(
            { err, code: err?.code },
            'Médiathèque G&L : usage illisible, « tout effacer » refusé',
          );
          return res.status(503).json({
            error: 'Médiathèque non vidée : l’usage des médias n’a pas pu être vérifié. Réessayez.',
            code: 'USAGE_ILLISIBLE',
          });
        }
        const utilises = Object.keys(usage || {}).filter((key) => Number(usage[key]?.count) > 0);
        if (utilises.length) {
          return res.status(409).json({
            error: `Médiathèque non vidée : ${utilises.length} média(s) encore utilisé(s). Supprimez d'abord les médias inutilisés un à un.`,
            code: 'MEDIAS_UTILISES',
            utilises: utilises.length,
          });
        }
      }
      const payload = executeMediaLibraryDeleteRequest(req.body || {}, { app: 'gl' });
      const results = Array.isArray(payload?.results) ? payload.results : [];
      // `audit_log.target_id` : 64 caractères ; le chemin complet reste dans `paths`.
      const single = parsed.mode === 'single' ? parsed.relativePath : '';
      const target = !single ? parsed.mode : single.length <= 64 ? single : `…${single.slice(-63)}`;
      await logAudit('gl_media_delete', 'gl_media_library', target, 'Suppression de média G&L', {
        req,
        payload: {
          mode: parsed.mode,
          total: Number(payload?.total) || 0,
          deleted: Number(payload?.deleted) || 0,
          failed: Number(payload?.failed) || 0,
          paths: results
            .filter((row) => row?.ok)
            .slice(0, MEDIA_DELETE_AUDIT_MAX_PATHS)
            .map((row) => String(row.relativePath || '')),
        },
      });
      return res.json(payload);
    } catch (err) {
      if (Number.isFinite(err?.status)) {
        return res.status(err.status).json({ error: err.message || 'Suppression média refusée' });
      }
      throw err;
    }
  }),
);

router.post(
  '/content-library/analyze',
  requireGlPermission('gl.content.manage'),
  contentLibraryUploadMiddleware,
  asyncHandler(async (req, res) => {
    try {
      const uploadPayload = readAnalyzeUploadPayload(req);
      const payload = await analyzeContentLibraryBulk({ queryAll, execute }, uploadPayload);
      await logAudit(
        'content_library_analyze',
        'gl_content_library',
        'bulk',
        'Analyse import bibliothèque contenu GL',
        {
          req,
          payload: {
            total: payload.summary?.total || 0,
            applyable: payload.summary?.applyable || 0,
            errors: payload.summary?.errors || 0,
          },
        },
      );
      return res.json(payload);
    } catch (err) {
      if (Number.isFinite(err?.status)) {
        return res.status(err.status).json({ error: err.message || 'Analyse impossible' });
      }
      throw err;
    }
  }),
);

router.get(
  '/content-library/limits',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (_req, res) => {
    return res.json(getContentLibraryLimits());
  }),
);

router.post(
  '/content-library/apply',
  requireGlPermission('gl.content.manage'),
  contentLibraryUploadMiddleware,
  asyncHandler(async (req, res) => {
    try {
      const uploadPayload = readApplyUploadPayload(req);
      const payload = await applyContentLibraryBulk({ queryAll, execute }, uploadPayload, {
        createdBy: req.glAuth?.userId != null ? Number(req.glAuth.userId) : null,
      });
      await logAudit(
        'content_library_apply',
        'gl_content_library',
        'bulk',
        'Application import bibliothèque contenu GL',
        {
          req,
          payload: {
            total: payload.summary?.total || 0,
            applied: payload.summary?.applied || 0,
            failed: payload.summary?.failed || 0,
          },
        },
      );
      return res.json(payload);
    } catch (err) {
      if (Number.isFinite(err?.status)) {
        return res.status(err.status).json({ error: err.message || 'Application impossible' });
      }
      throw err;
    }
  }),
);

// ---------------------------------------------------------------------
// Comptes maître du jeu (`gl_admins`) : liste et détachement du compte ForetMap (recours A9,
// décision du prof du 01/12/2026). Réservé à l'administrateur du jeu.
// ---------------------------------------------------------------------

function isGlAdminRole(req) {
  return String(req.glAuth?.roleSlug || '') === 'gl_admin';
}

function formatGlStaffAdminRow(row) {
  const linkedId = row.foretmap_user_id != null ? String(row.foretmap_user_id) : null;
  return {
    id: Number(row.id),
    email: row.email || '',
    displayName: row.display_name || row.email || '',
    role: String(row.role || 'mj').toLowerCase() === 'admin' ? 'admin' : 'mj',
    isActive: Number(row.is_active) === 1,
    lastSeen: row.last_seen || null,
    foretmapUserId: linkedId,
    // Compte ForetMap lié : `null` si aucun lien ; `exists: false` si le compte a disparu.
    linkedForetmapUser: linkedId
      ? {
          id: linkedId,
          exists: row.user_id != null,
          displayName: row.user_display_name || row.user_pseudo || row.user_email || null,
          email: row.user_email || null,
          isActive: row.user_id != null ? Number(row.user_is_active) === 1 : false,
        }
      : null,
  };
}

const GL_STAFF_ADMIN_SELECT = `
  SELECT a.id, a.email, a.display_name, a.role, a.is_active, a.last_seen, a.foretmap_user_id,
         u.id AS user_id, u.display_name AS user_display_name, u.pseudo AS user_pseudo,
         u.email AS user_email, u.is_active AS user_is_active
    FROM gl_admins a
    LEFT JOIN users u ON u.id = a.foretmap_user_id`;

/** GET /staff — comptes maître du jeu et leur compte ForetMap lié (administrateur seul). */
router.get(
  '/staff',
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    if (!isGlAdminRole(req)) {
      return res.status(403).json({ error: 'Réservé à un administrateur du jeu' });
    }
    const rows = await queryAll(
      `${GL_STAFF_ADMIN_SELECT} ORDER BY a.is_active DESC, a.display_name ASC, a.id ASC`,
    );
    return res.json({ items: rows.map(formatGlStaffAdminRow) });
  }),
);

/**
 * POST /staff/:id/detacher-foretmap — met `foretmap_user_id` à `NULL` (A9, recours) : la
 * prochaine connexion d'un enseignant avec cette adresse rattache la ligne à son compte.
 * 404 ligne inconnue ; 409 aucun lien, ou son propre compte (il s'en couperait).
 */
router.post(
  '/staff/:id/detacher-foretmap',
  requireGlPermission('gl.settings.manage'),
  asyncHandler(async (req, res) => {
    if (!isGlAdminRole(req)) {
      return res.status(403).json({ error: 'Réservé à un administrateur du jeu' });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide' });
    }
    const row = await queryOne(`${GL_STAFF_ADMIN_SELECT} WHERE a.id = ? LIMIT 1`, [id]);
    if (!row) return res.status(404).json({ error: 'Compte maître du jeu introuvable' });
    if (row.foretmap_user_id == null) {
      // Audit du 02/12/2026, E33 : le nom du logiciel vient de la marque.
      return res.status(409).json({
        error: brandText(
          'Ce compte n’est rattaché à aucun compte {app}',
          'Ce compte n’est rattaché à aucun compte du site',
        ),
      });
    }
    if (String(row.id) === String(req.glAuth?.userId) && req.glAuth?.userType === 'gl_admin') {
      return res
        .status(409)
        .json({ error: 'Vous ne pouvez pas détacher votre propre compte maître du jeu' });
    }
    const previous = String(row.foretmap_user_id);
    // Garde : n'écrit que si le lien n'a pas changé entre-temps.
    const result = await execute(
      'UPDATE gl_admins SET foretmap_user_id = NULL, updated_at = NOW() WHERE id = ? AND foretmap_user_id = ?',
      [id, previous],
    );
    if (!Number(result?.affectedRows)) {
      return res.status(409).json({ error: 'Le lien a changé entre-temps : rechargez la liste' });
    }
    await logAudit(
      'gl_staff_detach_foretmap',
      'gl_admin',
      String(id),
      brandText(
        'Compte maître du jeu détaché de son compte {app}',
        'Compte maître du jeu détaché de son compte du site',
      ),
      {
        req,
        payload: {
          previous_foretmap_user_id: previous,
          previous_user_exists: row.user_id != null,
          previous_user_active: row.user_id != null ? Number(row.user_is_active) === 1 : false,
          role: String(row.role || ''),
        },
      },
    );
    // Coupure immédiate de l'ancien titulaire (audit du 02/12/2026, E33) : ses sockets G&L sont
    // revérifiées tout de suite, sans attendre la passe périodique. Audit du 03/12/2026, A27 :
    // seules les sockets de ce compte et ses prises de contrôle, hors du verrou de la passe
    // périodique (qui ne faisait rien si une passe était en cours). Par l'objet module, pour que
    // le test la remplace. Ne rejette jamais.
    void Promise.resolve()
      .then(() => realtime.revalidateGlStaffSockets(id))
      .catch(() => {});
    const updated = await queryOne(`${GL_STAFF_ADMIN_SELECT} WHERE a.id = ? LIMIT 1`, [id]);
    return res.json(formatGlStaffAdminRow(updated));
  }),
);

// ---------------------------------------------------------------------
// « Tenir à deux » : zones de chasse (catalogue, géométrie dessinée dans l'éditeur).
// Les polygones ne sortent que par ces routes d'administration (`gl.content.manage`).
// ---------------------------------------------------------------------
const {
  computeZoneGeometry,
  isValidPolygon,
  codeRepriseContour,
} = require('../../lib/glTenirImport');
// Appelé par l'objet module (et non déstructuré) : les tests y substituent le jeu d'exemple.
const glTenirSync = require('../../lib/glTenirSync');
const { sortMarkersByPath: sortChasseMarkers } = require('../../lib/shared/glBoardPathCore');

function formatChasseZoneAdminRow(row) {
  let polygone = null;
  try {
    polygone = row.polygone_json ? JSON.parse(row.polygone_json) : null;
  } catch (_) {
    polygone = null;
  }
  return {
    id: Number(row.id),
    zoneKey: String(row.zone_key),
    chapterId: row.chapter_id != null ? Number(row.chapter_id) : null,
    plateau: Number(row.plateau),
    feuilletCode: String(row.feuillet_code),
    titrePrive: row.titre_prive || '',
    indice: row.indice || '',
    polygone,
    polygoneRef: row.polygone_ref || null,
    centre: row.centre_x != null ? { x: Number(row.centre_x), y: Number(row.centre_y) } : null,
    rangCase: row.rang_case != null ? Number(row.rang_case) : null,
    geometriePrete: Number(row.geometrie_prete) === 1,
    questionCode: row.question_code || null,
    themeSecours: row.theme_secours || null,
    ordre: Number(row.ordre) || 0,
    actif: Number(row.actif) === 1,
    // Contour dessiné ou effacé à l'écran (`polygone_modifie_at`) : le fichier ne le réécrit
    // plus ; « Revenir au contour du fichier » lève la marque (audit du 01/12/2026, C22).
    modifieEcran: row.polygone_modifie_at != null,
    updatedAt: row.updated_at || null,
  };
}

/** GET /chasse-zones?plateau= — zones de chasse avec géométrie (prof seulement). */
router.get(
  '/chasse-zones',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const plateau = req.query?.plateau != null ? Number(req.query.plateau) : null;
    const rows =
      Number.isFinite(plateau) && plateau > 0
        ? await queryAll(
            'SELECT * FROM gl_chasse_zones WHERE plateau = ? ORDER BY ordre ASC, id ASC',
            [plateau],
          )
        : await queryAll('SELECT * FROM gl_chasse_zones ORDER BY plateau ASC, ordre ASC, id ASC');
    return res.json({ items: rows.map(formatChasseZoneAdminRow) });
  }),
);

/** PUT /chasse-zones/:zoneKey/polygone { polygone } — dessine (ou efface) la géométrie. */
router.put(
  '/chasse-zones/:zoneKey/polygone',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const zoneKey = String(req.params.zoneKey || '').trim();
    const zone = await queryOne('SELECT * FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1', [
      zoneKey,
    ]);
    if (!zone) return res.status(404).json({ error: 'Zone de chasse introuvable' });
    const polygone = req.body?.polygone;
    // Dessin comme effacement posent `polygone_modifie_at` : la synchronisation du fichier ne
    // réécrit plus cette géométrie (audit du 30/11/2026, C18, migration 400).
    if (polygone === null) {
      await execute(
        `UPDATE gl_chasse_zones SET polygone_json = NULL, centre_x = NULL, centre_y = NULL, rang_case = NULL,
                geometrie_prete = 0, polygone_modifie_at = NOW(), updated_at = NOW() WHERE zone_key = ?`,
        [zoneKey],
      );
      await logAudit(
        'gl_chasse_zone_polygone_efface',
        'gl_chasse_zone',
        zoneKey,
        'Polygone de zone de chasse effacé',
        { req, payload: { avait: zone.polygone_json != null } },
      );
      const cleared = await queryOne('SELECT * FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1', [
        zoneKey,
      ]);
      return res.json(formatChasseZoneAdminRow(cleared));
    }
    if (!isValidPolygon(polygone)) {
      return res
        .status(400)
        .json({ error: 'Polygone invalide : au moins 3 points [x, y] dans [0, 1]' });
    }
    const markers = zone.chapter_id
      ? await queryAll(
          'SELECT id, x_pct, y_pct, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
          [zone.chapter_id],
        )
      : [];
    const geo = computeZoneGeometry(
      polygone.map(([x, y]) => [Number(x), Number(y)]),
      sortChasseMarkers(markers),
    );
    await execute(
      `UPDATE gl_chasse_zones SET polygone_json = ?, centre_x = ?, centre_y = ?, rang_case = ?,
              geometrie_prete = 1, polygone_modifie_at = NOW(), updated_at = NOW() WHERE zone_key = ?`,
      [JSON.stringify(geo.polygone), geo.centre.x, geo.centre.y, geo.rangCase, zoneKey],
    );
    // Audit du 30/11/2026, C19 : signature de `logAudit` (action, type, cible, détails, options).
    await logAudit(
      'gl_chasse_zone_polygone',
      'gl_chasse_zone',
      zoneKey,
      'Polygone de zone de chasse dessiné',
      { req, payload: { points: geo.polygone.length, rangCase: geo.rangCase } },
    );
    const updated = await queryOne('SELECT * FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1', [
      zoneKey,
    ]);
    return res.json(formatChasseZoneAdminRow(updated));
  }),
);

/** Message de refus de « Revenir au contour du fichier », par code (audit du 02/12/2026, C27). */
const REPRISE_CONTOUR_MESSAGES = {
  ZONE_ABSENTE_FICHIER:
    'Cette zone n’existe pas dans le fichier du catalogue : aucun contour à reprendre',
  ZONE_ABSENTE_BASE: 'Zone de chasse introuvable',
  PLATEAU_DIFFERENT:
    'Dans le fichier du catalogue, cette zone est sur un autre plateau : contour non repris',
  SANS_CONTOUR: 'Le fichier du catalogue ne donne aucun contour pour cette zone',
  CONTOUR_INVALIDE: 'Le contour de cette zone dans le fichier du catalogue est invalide',
  // Audit du 03/12/2026, C33 : `chasse-zones.json` manque sur le serveur.
  FICHIER_ABSENT: 'Le fichier du catalogue des zones de chasse est absent du serveur',
};

/**
 * POST /chasse-zones/:zoneKey/revenir-fichier — reprend le seul contour de cette zone depuis
 * `chasse-zones.json` (polygone, centre, case la plus proche) et lève la marque « modifié à
 * l'écran » (audit du 01/12/2026, C22 ; géométrie seule depuis l'audit du 02/12/2026, C27 :
 * indice, question, ordre et activation ne bougent pas). 404 zone inconnue ; 409 avec `code`
 * (`ZONE_ABSENTE_FICHIER`, `PLATEAU_DIFFERENT`, `SANS_CONTOUR`, `CONTOUR_INVALIDE`,
 * `FICHIER_ABSENT`) et `details`.
 */
router.post(
  '/chasse-zones/:zoneKey/revenir-fichier',
  requireGlPermission('gl.content.manage'),
  asyncHandler(async (req, res) => {
    const zoneKey = String(req.params.zoneKey || '').trim();
    const zone = await queryOne('SELECT * FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1', [
      zoneKey,
    ]);
    if (!zone) return res.status(404).json({ error: 'Zone de chasse introuvable' });
    const report = await glTenirSync.reloadChasseZoneFromFile(
      { queryOne, queryAll, execute },
      zoneKey,
    );
    if (report.refuse || report.upserted !== 1) {
      const code = codeRepriseContour(report);
      return res.status(409).json({
        error:
          REPRISE_CONTOUR_MESSAGES[code] ||
          'Contour du fichier introuvable ou invalide pour cette zone',
        ...(code ? { code } : {}),
        details: [...report.errors],
      });
    }
    const updated = await queryOne('SELECT * FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1', [
      zoneKey,
    ]);
    await logAudit(
      'gl_chasse_zone_reset',
      'gl_chasse_zone',
      zoneKey,
      'Zone de chasse remise au contour du fichier',
      {
        req,
        payload: {
          avaitContour: zone.polygone_json != null,
          etaitModifieeEcran: zone.polygone_modifie_at != null,
          rangCase: updated?.rang_case != null ? Number(updated.rang_case) : null,
        },
      },
    );
    return res.json(formatChasseZoneAdminRow(updated));
  }),
);

module.exports = router;
module.exports.glAdminMediaQuerySchema = glAdminMediaQuerySchema; // exporté pour test no-DB du contrat O7
module.exports.glAdminPlayersQuerySchema = glAdminPlayersQuerySchema; // exporté pour test no-DB du contrat O7
module.exports.glAdminChapterScenesQuerySchema = glAdminChapterScenesQuerySchema; // exporté pour test no-DB du contrat O7
