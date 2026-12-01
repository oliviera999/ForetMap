'use strict';

const { queryOne, execute } = require('../database');
const { buildAuthzPayload } = require('./rbac');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value) {
  const email = String(value || '')
    .trim()
    .toLowerCase();
  return EMAIL_RE.test(email);
}

/** Email stable pour synchroniser un enseignant ForetMap sans adresse mail. */
function syntheticGlAdminEmail(teacherId) {
  const safe = String(teacherId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `foretmap-teacher-${safe}@gl.internal`;
}

function isMissingColumnError(err) {
  return err?.code === 'ER_BAD_FIELD_ERROR' || err?.errno === 1054;
}

const LINK_CONFLICT_ERROR = 'Cette adresse est rattachée à un autre compte maître du jeu.';

function linkConflictResult() {
  return { ok: false, status: 403, error: LINK_CONFLICT_ERROR };
}

function currentLinkOf(admin) {
  const raw = admin?.foretmap_user_id;
  return raw != null && String(raw) !== '' ? String(raw) : null;
}

/**
 * Situation d'une ligne `gl_admins` vis-à-vis de l'enseignant qui se connecte (A9, audit G&L) :
 *  - `free` : aucun lien → le lien est rempli ;
 *  - `own` : déjà liée à cet enseignant ;
 *  - `takeover` : liée à un compte ForetMap qui n'existe plus, ou désactivé (comportement
 *    antérieur gardé, sous-cas laissé à trancher, § 13.4 de l'audit) → reprise acceptée ;
 *  - `conflict` : liée à un autre compte ForetMap existant et actif → refus.
 */
async function classifyGlAdminLink(admin, teacherKey) {
  const current = currentLinkOf(admin);
  if (!current) return 'free';
  if (teacherKey && current === String(teacherKey)) return 'own';
  const owner = await queryOne('SELECT id, is_active FROM users WHERE id = ? LIMIT 1', [current]);
  if (owner && Number(owner.is_active)) return 'conflict';
  return 'takeover';
}

/**
 * Administrateur ForetMap (rôle RBAC admin ou permissions admin système).
 */
function isForetmapAdminForGl(authz) {
  if (!authz) return false;
  const slug = String(authz.roleSlug || '').toLowerCase();
  if (slug === 'admin') return true;
  const perms = Array.isArray(authz.permissions) ? authz.permissions : [];
  return perms.includes('admin.impersonate') || perms.includes('admin.roles.manage');
}

async function ensureGlAdminRecord({
  email,
  displayName,
  googleSub,
  role = 'admin',
  foretmapUserId = null,
  takeOverLink = false,
}) {
  const normalizedEmail = String(email || '')
    .trim()
    .toLowerCase();
  const safeRole = String(role || 'admin').toLowerCase() === 'mj' ? 'mj' : 'admin';
  let admin = await queryOne('SELECT * FROM gl_admins WHERE LOWER(email)=LOWER(?) LIMIT 1', [
    normalizedEmail,
  ]);
  if (!admin) {
    try {
      await execute(
        `INSERT INTO gl_admins (email, display_name, google_sub, role, foretmap_user_id, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())
         ON DUPLICATE KEY UPDATE
           display_name = VALUES(display_name),
           google_sub = COALESCE(VALUES(google_sub), google_sub),
           role = IF(foretmap_user_id IS NULL OR foretmap_user_id = VALUES(foretmap_user_id), VALUES(role), role),
           foretmap_user_id = COALESCE(foretmap_user_id, VALUES(foretmap_user_id)),
           last_seen = NOW(),
           updated_at = NOW()`,
        [
          normalizedEmail,
          displayName || normalizedEmail,
          googleSub || null,
          safeRole,
          foretmapUserId,
        ],
      );
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        admin = await queryOne('SELECT * FROM gl_admins WHERE LOWER(email)=LOWER(?) LIMIT 1', [
          normalizedEmail,
        ]);
      } else if (!isMissingColumnError(err)) {
        throw err;
      } else {
        await execute(
          `INSERT INTO gl_admins (email, display_name, google_sub, role, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, NOW(), NOW())
           ON DUPLICATE KEY UPDATE
             display_name = VALUES(display_name),
             google_sub = COALESCE(VALUES(google_sub), google_sub),
             role = VALUES(role),
             last_seen = NOW(),
             updated_at = NOW()`,
          [normalizedEmail, displayName || normalizedEmail, googleSub || null, safeRole],
        );
      }
    }
    if (!admin) {
      admin = await queryOne('SELECT * FROM gl_admins WHERE LOWER(email)=LOWER(?) LIMIT 1', [
        normalizedEmail,
      ]);
    }
  } else if (!Number(admin.is_active)) {
    // Ligne désactivée : rien n'est écrit (A9) ; l'appelant refuse la connexion.
    return admin;
  } else {
    // A9 : on ne remplit qu'un lien vide, sauf reprise explicite (compte lié disparu ou
    // désactivé, décidée par l'appelant) ; le rôle n'est imposé qu'à une ligne libre, déjà
    // liée à ce compte, ou reprise.
    const requestedLink = foretmapUserId != null ? String(foretmapUserId) : null;
    const currentLink = currentLinkOf(admin);
    const ownsRow =
      (takeOverLink && requestedLink) ||
      !currentLink ||
      (requestedLink && currentLink === requestedLink);
    const nextRole = ownsRow ? safeRole : admin.role;
    const linkSql =
      takeOverLink && requestedLink
        ? 'foretmap_user_id = ?'
        : 'foretmap_user_id = COALESCE(foretmap_user_id, ?)';
    try {
      await execute(
        `UPDATE gl_admins
            SET display_name = ?, google_sub = COALESCE(?, google_sub), role = ?, ${linkSql},
                last_seen = NOW(), updated_at = NOW()
          WHERE id = ?`,
        [
          displayName || admin.display_name || normalizedEmail,
          googleSub || null,
          nextRole,
          foretmapUserId,
          admin.id,
        ],
      );
    } catch (err) {
      if (!isMissingColumnError(err)) throw err;
      await execute(
        `UPDATE gl_admins
            SET display_name = ?, google_sub = COALESCE(?, google_sub), role = ?,
                last_seen = NOW(), updated_at = NOW()
          WHERE id = ?`,
        [
          displayName || admin.display_name || normalizedEmail,
          googleSub || null,
          nextRole,
          admin.id,
        ],
      );
    }
    admin = await queryOne('SELECT * FROM gl_admins WHERE id = ? LIMIT 1', [admin.id]);
  }
  return admin;
}

/**
 * Rattachement d'un gl_admin existant (display_name/google_sub/foretmap_user_id) avec repli
 * sans `foretmap_user_id` si la colonne manque (base pas encore migrée) — factorise le double
 * try/catch dupliqué. Le lien n'est rempli que s'il est vide (A9), sauf `takeOver` : reprise
 * d'une ligne dont le compte lié n'existe plus ou est désactivé (`classifyGlAdminLink`).
 */
async function touchGlAdminLink({ adminId, displayName, googleSub, teacherKey, takeOver = false }) {
  const linkSql =
    takeOver && teacherKey
      ? 'foretmap_user_id = ?'
      : 'foretmap_user_id = COALESCE(foretmap_user_id, ?)';
  try {
    await execute(
      `UPDATE gl_admins
          SET display_name = COALESCE(?, display_name),
              google_sub = COALESCE(?, google_sub),
              ${linkSql},
              last_seen = NOW(),
              updated_at = NOW()
        WHERE id = ?`,
      [displayName || null, googleSub || null, teacherKey, adminId],
    );
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
    await execute(
      `UPDATE gl_admins
          SET display_name = COALESCE(?, display_name),
              google_sub = COALESCE(?, google_sub),
              last_seen = NOW(),
              updated_at = NOW()
        WHERE id = ?`,
      [displayName || null, googleSub || null, adminId],
    );
  }
}

async function findGlAdminByForetmapUserId(teacherId) {
  if (teacherId == null) return null;
  try {
    return await queryOne('SELECT * FROM gl_admins WHERE foretmap_user_id = ? LIMIT 1', [
      String(teacherId),
    ]);
  } catch (err) {
    if (isMissingColumnError(err)) return null;
    throw err;
  }
}

/**
 * Détermine si un compte peut se connecter en MJ/Admin GL.
 * - Admin ForetMap → gl_admins role admin (création / synchro auto).
 * - Compte déjà présent dans gl_admins (mj ou admin) → autorisé.
 */
async function findGlAdminByLoginIdentifier(loginIdentifier) {
  const key = String(loginIdentifier || '')
    .trim()
    .toLowerCase();
  if (!key) return null;
  return queryOne('SELECT * FROM gl_admins WHERE LOWER(email) = LOWER(?) LIMIT 1', [key]);
}

function collectLoginKeys(loginIdentifier, alternateLoginIdentifiers = []) {
  const keys = [];
  const push = (raw) => {
    const key = String(raw || '')
      .trim()
      .toLowerCase();
    if (!key || keys.includes(key)) return;
    keys.push(key);
  };
  push(loginIdentifier);
  for (const alt of alternateLoginIdentifiers) push(alt);
  return keys;
}

/**
 * Rattache et renvoie la première ligne active trouvée par identifiant. Une ligne liée à un
 * autre enseignant actif est écartée (A9) ; `conflicts.seen` le signale à l'appelant pour qu'il
 * réponde le refus explicite plutôt que le message générique.
 */
async function resolveGlAdminByLoginKeys({
  loginKeys,
  teacherKey,
  displayName,
  googleSub,
  conflicts = { seen: false },
}) {
  for (const key of loginKeys) {
    const byLogin = await findGlAdminByLoginIdentifier(key);
    if (!byLogin || !Number(byLogin.is_active)) continue;
    const link = await classifyGlAdminLink(byLogin, teacherKey);
    if (link === 'conflict') {
      conflicts.seen = true;
      continue;
    }
    if (teacherKey) {
      await touchGlAdminLink({
        adminId: byLogin.id,
        displayName,
        googleSub,
        teacherKey,
        takeOver: link === 'takeover',
      });
    }
    const admin = await queryOne('SELECT * FROM gl_admins WHERE id = ? LIMIT 1', [byLogin.id]);
    const glRole = String(admin?.role || 'mj').toLowerCase() === 'admin' ? 'admin' : 'mj';
    return { ok: true, admin, glRole };
  }
  return null;
}

async function resolveGlStaffLogin({
  email,
  displayName,
  googleSub,
  teacherId = null,
  loginIdentifier = null,
  alternateLoginIdentifiers = [],
}) {
  const normalizedEmail = String(email || '')
    .trim()
    .toLowerCase();
  const emailIsValid = isValidEmail(normalizedEmail);
  const teacherKey = teacherId != null ? String(teacherId) : null;
  const loginKeys = collectLoginKeys(loginIdentifier, alternateLoginIdentifiers);
  const conflicts = { seen: false };

  // Le staff G&L est un enseignant ForetMap, quelle que soit la voie de connexion (mot de
  // passe **ou** Google) : sans compte `users` enseignant, pas de session MJ — une ligne
  // `gl_admins` seule ne porte ni `is_active`, ni époque de jeton, ni `teacher.access`
  // (CDG-12). Le compte se crée depuis ForetMap ; la ligne `gl_admins` s'y rattache ensuite.
  if (!teacherKey) {
    return {
      ok: false,
      status: 403,
      error:
        'Accès réservé aux enseignants ForetMap : connectez-vous avec un compte enseignant (ou demandez sa création).',
    };
  }

  if (teacherKey) {
    const authz = await buildAuthzPayload('teacher', teacherKey, false);
    if (!authz?.permissions?.includes('teacher.access')) {
      return {
        ok: false,
        status: 403,
        error: 'Ce compte enseignant n’a pas les droits maître du jeu.',
      };
    }

    const linked = await findGlAdminByForetmapUserId(teacherKey);
    if (linked && Number(linked.is_active)) {
      const glRole = String(linked.role || 'mj').toLowerCase() === 'admin' ? 'admin' : 'mj';
      return { ok: true, admin: linked, glRole };
    }

    const byLoginKeys = await resolveGlAdminByLoginKeys({
      loginKeys,
      teacherKey,
      displayName,
      googleSub,
      conflicts,
    });
    if (byLoginKeys) return byLoginKeys;

    if (isForetmapAdminForGl(authz)) {
      const recordEmail = emailIsValid ? normalizedEmail : syntheticGlAdminEmail(teacherKey);
      // A9 : la ligne trouvée par adresse est examinée AVANT toute écriture — désactivée,
      // elle le reste (réactivation = geste explicite dans l'administration du jeu, CDG-47) ;
      // liée à un autre enseignant actif, elle n'est ni reprise ni promue `admin`.
      const existingRecord = await queryOne(
        'SELECT * FROM gl_admins WHERE LOWER(email)=LOWER(?) LIMIT 1',
        [recordEmail],
      );
      if (existingRecord && !Number(existingRecord.is_active)) {
        return { ok: false, status: 403, error: 'Accès maître du jeu désactivé pour ce compte.' };
      }
      const link = existingRecord ? await classifyGlAdminLink(existingRecord, teacherKey) : 'free';
      if (link === 'conflict') return linkConflictResult();
      const admin = await ensureGlAdminRecord({
        email: recordEmail,
        displayName,
        googleSub,
        role: 'admin',
        foretmapUserId: teacherKey,
        takeOverLink: link === 'takeover',
      });
      if (!Number(admin?.is_active)) {
        return { ok: false, status: 403, error: 'Accès maître du jeu désactivé pour ce compte.' };
      }
      // Garde de course : une ligne liée entre-temps à un autre compte n'est pas rendue.
      const finalLink = currentLinkOf(admin);
      if (finalLink && finalLink !== teacherKey) return linkConflictResult();
      return { ok: true, admin, glRole: 'admin' };
    }
  }

  if (!emailIsValid) {
    const byLoginKeys = await resolveGlAdminByLoginKeys({
      loginKeys,
      teacherKey,
      displayName,
      googleSub,
      conflicts,
    });
    if (byLoginKeys) return byLoginKeys;
    if (conflicts.seen) return linkConflictResult();
    return {
      ok: false,
      status: 403,
      error:
        'Accès réservé aux administrateurs ForetMap ou aux comptes MJ enregistrés dans Gnomes & Licornes.',
    };
  }

  // Candidats : la ligne de l'adresse, puis celles des identifiants de connexion. Une ligne
  // liée à un autre enseignant actif est écartée (A9).
  const candidates = [
    await queryOne('SELECT * FROM gl_admins WHERE LOWER(email)=LOWER(?) LIMIT 1', [
      normalizedEmail,
    ]),
  ];
  for (const key of loginKeys) candidates.push(await findGlAdminByLoginIdentifier(key));
  for (const existing of candidates) {
    if (!existing || !Number(existing.is_active)) continue;
    const link = await classifyGlAdminLink(existing, teacherKey);
    if (link === 'conflict') {
      conflicts.seen = true;
      continue;
    }
    if (googleSub || displayName || teacherKey) {
      await touchGlAdminLink({
        adminId: existing.id,
        displayName,
        googleSub,
        teacherKey,
        takeOver: link === 'takeover',
      });
    }
    const admin = await queryOne('SELECT * FROM gl_admins WHERE id = ? LIMIT 1', [existing.id]);
    const glRole = String(admin?.role || 'mj').toLowerCase() === 'admin' ? 'admin' : 'mj';
    return { ok: true, admin, glRole };
  }
  if (conflicts.seen) return linkConflictResult();

  return {
    ok: false,
    status: 403,
    error:
      'Accès réservé aux administrateurs ForetMap ou aux comptes MJ enregistrés dans Gnomes & Licornes.',
  };
}

function buildGlAdminClaims(admin, glRole) {
  const role = String(glRole || admin?.role || 'admin').toLowerCase() === 'mj' ? 'mj' : 'admin';
  const displayName = admin?.display_name || admin?.email || 'MJ';
  return {
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: role === 'mj' ? 'gl_mj' : 'gl_admin',
    displayName,
  };
}

module.exports = {
  isForetmapAdminForGl,
  ensureGlAdminRecord,
  resolveGlStaffLogin,
  buildGlAdminClaims,
};
