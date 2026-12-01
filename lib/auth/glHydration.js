'use strict';

/**
 * Hydratation de l'auth Gnomes & Licornes — pendant GL de
 * `hydrateAuthFromTokenClaims` (ForetMap, `middleware/requireTeacher.js`).
 *
 * Pourquoi (audit B6, docs/AUDIT_BUGS_2026-07.md) : les permissions GL étaient lues
 * **telles quelles dans le JWT**. Retirer son rôle à un MJ, désactiver un joueur ou
 * supprimer son compte restait donc sans effet jusqu'à l'expiration du jeton (90 min par
 * défaut, jusqu'à 7 jours). Côté ForetMap la révocation est immédiate, car chaque requête
 * relit les droits en base — c'est ce comportement qui est repris ici.
 *
 * Deux sources partagées avec ForetMap :
 *  - le **catalogue RBAC** (`lib/rbac.js`) : les rôles `gl_admin` / `gl_mj` / `gl_player` /
 *    `gl_observateur` y figurent déjà avec leurs permissions ; GL n'a plus sa propre copie ;
 *  - le **pipeline JWT** (`lib/auth/jwtPipeline.js`) : vérification + contrainte de produit.
 *
 * Le jeton ne sert donc plus qu'à porter l'**identité** (`userType` + `userId`) et le
 * contexte de partie ; les **droits** sont toujours recalculés.
 */

const { buildAuthzPayloadForRoleSlug } = require('../rbac');
const { tokenEpochMatches } = require('./tokenEpoch');
const { resolveGlPlayerActiveMembership } = require('../glPlayerMembership');

const GL_GUEST_USER_TYPE = 'gl_guest';

/** Rôle RBAC de l'invité éphémère (aucune ligne en base : le jeton porte tout). */
const GL_GUEST_ROLE_SLUG = 'gl_observateur';

/**
 * Erreur d'infrastructure pendant l'hydratation (panne BDD…).
 * Doit donner un **503**, jamais un 401 : sinon le front déconnecte en boucle sur une
 * indisponibilité passagère (même raisonnement que `resolveAuthOrRespond` côté ForetMap).
 */
class GlAuthInfraError extends Error {
  constructor(cause) {
    super('gl_auth_hydration_failed');
    this.name = 'GlAuthInfraError';
    this.cause = cause;
  }
}

const hasOwn = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key);

function linkOf(row) {
  const raw = row?.foretmap_user_id;
  return raw != null && String(raw) !== '' ? String(raw) : null;
}

/**
 * Le jeton staff vaut-il encore pour la ligne `gl_admins` telle qu'elle est en base ?
 * (A21, audit G&L du 02/12/2026 ; décisions du prof du 01/12/2026.)
 *
 * `claims.staffUserId` est le compte ForetMap auquel la ligne était liée à l'émission
 * (`buildGlAdminClaims`). La présence se teste par `hasOwnProperty` : jsonwebtoken garde `null`
 * et perd `undefined`, donc « absent » (jeton émis avant la correction) et « nul » (ligne sans
 * lien à l'émission) se distinguent.
 *  - claim non nul : la ligne doit être liée à ce même compte, et l'époque concorder ;
 *  - claim nul : la ligne doit être encore sans lien (tolérance des lignes sans lien gardée) ;
 *  - claim absent (jeton ancien) : ligne liée et époque concordante, ou ligne sans lien
 *    (défaut du § 13.4, point 1, option b : fenêtre bornée par la durée d'un jeton).
 *
 * Fonction pure : `claims` porte `staffUserId` (éventuellement) et `tokenEpoch`.
 */
function staffBindingMatches(claims, row) {
  const link = linkOf(row);
  if (hasOwn(claims, 'staffUserId')) {
    const claim = claims.staffUserId;
    if (claim == null || String(claim) === '') return link == null;
    if (link == null || link !== String(claim)) return false;
    return tokenEpochMatches(claims, row.token_epoch);
  }
  if (link == null) return true;
  return tokenEpochMatches(claims, row.token_epoch);
}

/** Identité GL courante, relue en base. `null` = compte supprimé ou désactivé. */
async function loadGlIdentity(claims, deps) {
  const { queryOne } = deps;
  const userType = String(claims?.userType || '');
  const userId = String(claims?.userId || '');
  if (!userId) return null;

  if (userType === 'gl_player') {
    // Depuis l'unification des identités (migration 211), l'état de compte du joueur —
    // actif, « doit changer son mot de passe », époque de jeton — vit sur le compte `users`
    // lié : une désactivation côté ForetMap coupe aussi le jeu, sans attendre l'expiration.
    const row = await queryOne(
      `SELECT p.id, p.class_id, p.is_active,
              u.is_active AS user_is_active, u.password_must_reset, u.token_epoch
         FROM gl_players p
         LEFT JOIN users u ON u.id = p.linked_foretmap_user_id AND u.user_type = 'student'
        WHERE p.id = ? LIMIT 1`,
      [userId],
    );
    if (!row || !Number(row.is_active)) return null;
    if (row.user_is_active != null && !Number(row.user_is_active)) return null;
    if (!tokenEpochMatches(claims, row.token_epoch)) return null;
    return {
      userType: 'gl_player',
      userId: String(row.id),
      roleSlug: 'gl_player',
      // Le rattachement classe/équipe suit la base, pas le jeton : un joueur déplacé de
      // classe ne conserve pas l'ancienne portée jusqu'à expiration.
      classId: row.class_id != null ? Number(row.class_id) : null,
      tokenTeamId: claims?.teamId != null ? Number(claims.teamId) : null,
      // Même contrat que les permissions (B6) : le drapeau « doit changer son MDP »
      // est relu en base. Sinon, après un POST /change-password réussi (DB=0), le JWT
      // conserve passwordMustReset=true et le middleware bloque toute la session.
      passwordMustReset: !!Number(row.password_must_reset || 0),
    };
  }

  if (userType === 'gl_admin') {
    const row = await loadActiveGlStaff(userId, deps);
    if (!row) return null;
    // Session ouverte depuis Moodle (LTI) : elle n'existe que pour une ligne staff liée à
    // l'enseignant. Une ligne détachée depuis (ou jamais liée) ne vaut pas pour cette voie
    // (AC1, audit 2026-09-30) ; la connexion directe G&L garde sa tolérance historique.
    if (String(claims?.authSource || '') === 'lti' && row.foretmap_user_id == null) return null;
    // A21 : le jeton doit avoir été émis au compte auquel la ligne est liée aujourd'hui.
    if (!staffBindingMatches(claims, row)) return null;
    // Le rôle vient de la base : rétrograder un admin en MJ prend effet immédiatement.
    const isMj = String(row.role || 'admin').toLowerCase() === 'mj';
    return {
      userType: 'gl_admin',
      userId: String(row.id),
      roleSlug: isMj ? 'gl_mj' : 'gl_admin',
      displayName: row.display_name || null,
      classId: null,
    };
  }

  return null;
}

/**
 * Pendant une prise de contrôle, l'identité hydratée est celle du **joueur** ; l'acteur
 * (staff GL) doit rester valide à chaque requête, comme côté ForetMap
 * (`hydrateAuthFromTokenClaims` revérifie `admin.impersonate`). Sans ce contrôle, un MJ
 * désactivé — ou rétrogradé hors du staff — gardait le contrôle du compte joueur jusqu'à
 * l'expiration du jeton, alors que ses propres droits, eux, étaient bien révoqués.
 *
 * Les rôles admis sont ceux qu'exige la route d'ouverture (`POST /admin/impersonate`) :
 * un staff GL actif dont le rôle en base est `admin` ou `mj`.
 *
 * @returns {Promise<boolean>} `false` = la prise de contrôle n'est plus légitime.
 */
async function actorStillMayImpersonate(claims, deps) {
  if (!claims?.impersonating) return true;
  if (String(claims.actorUserType || '') !== 'gl_admin' || claims.actorUserId == null) {
    return false;
  }
  const actor = await loadActiveGlStaff(claims.actorUserId, deps);
  if (!actor) return false;
  const role = String(actor.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'mj') return false;
  // Même contrat que ForetMap : un changement de mot de passe de l'enseignant lié
  // révoque la prise de contrôle (l'époque snapshotée à l'ouverture, `actorTokenEpoch`).
  // A21 : même contrôle de lien que la session staff (`actorStaffUserId`, présence gardée).
  const actorClaims = { tokenEpoch: claims.actorTokenEpoch };
  if (hasOwn(claims, 'actorStaffUserId')) actorClaims.staffUserId = claims.actorStaffUserId;
  return staffBindingMatches(actorClaims, actor);
}

/**
 * Ligne `gl_admins` d'un staff GL **encore légitime**, ou `null`.
 *
 * Le staff GL est un enseignant ForetMap (CDG-12) : quand la ligne est liée à un compte
 * `users`, celui-ci doit être un enseignant actif qui détient toujours `teacher.access`.
 * Retirer ce droit ou désactiver l'enseignant coupe donc la session MJ en cours, et une
 * prise de contrôle ouverte par lui. Une ligne sans compte lié (données antérieures à
 * l'exigence du compte enseignant à la connexion) reste acceptée ici : toute nouvelle connexion
 * la rattache (`resolveGlStaffLogin`), et la révocation s'applique dès lors. Le jeton, lui, doit
 * avoir été émis pour ce même état de lien (`staffBindingMatches`, A21).
 */
async function loadActiveGlStaff(adminId, deps) {
  const { queryOne } = deps;
  const row = await queryOne(
    `SELECT a.id, a.role, a.display_name, a.is_active, a.foretmap_user_id,
            u.is_active AS user_is_active, u.token_epoch,
            (SELECT 1
               FROM user_roles ur
               INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
              WHERE ur.user_type = 'teacher' AND ur.user_id = u.id AND ur.is_primary = 1
                AND rp.permission_key = 'teacher.access'
              LIMIT 1) AS teacher_access
       FROM gl_admins a
       LEFT JOIN users u ON u.id = a.foretmap_user_id AND u.user_type = 'teacher'
      WHERE a.id = ? LIMIT 1`,
    [String(adminId)],
  );
  if (!row || !Number(row.is_active)) return null;
  if (row.foretmap_user_id != null) {
    if (row.user_is_active == null || !Number(row.user_is_active)) return null;
    if (!Number(row.teacher_access)) return null;
  }
  return row;
}

/**
 * Construit `req.glAuth` à partir de claims **déjà vérifiés**, en relisant les droits en base.
 *
 * @param {object} claims claims JWT vérifiés (produit `gl` déjà contraint)
 * @param {{ queryOne: Function }} deps injection BDD (tests)
 * @returns {Promise<object|null>} payload d'auth, ou `null` si l'identité n'est plus valide
 * @throws {GlAuthInfraError} en cas de panne d'infrastructure
 */
async function hydrateGlAuthFromClaims(claims, deps) {
  if (!claims) return null;

  const isGuest = String(claims.userType || '') === GL_GUEST_USER_TYPE;

  let identity;
  let authz;
  let membership = null;
  let guestValidity = null;
  try {
    if (!(await actorStillMayImpersonate(claims, deps))) return null;
    if (isGuest) {
      // Validité du jeton invité relue à chaque requête (audit G&L 30/11, A11) : demande de
      // tablette en attente ou refusée, projection révoquée, mode découverte coupé.
      const { evaluateGlGuestToken } = require('./glGuestValidity');
      guestValidity = await evaluateGlGuestToken(claims, deps);
      // Jeton de découverte émis avant la coupure du mode : la session ne vaut plus rien.
      if (guestValidity.kind === 'decouverte' && !guestValidity.valid) return null;
    }
    // L'invité n'a pas de ligne en base : son identité reste portée par le jeton, mais ses
    // permissions viennent quand même du catalogue RBAC (rôle `gl_observateur`).
    identity = isGuest
      ? {
          userType: GL_GUEST_USER_TYPE,
          userId: String(claims.userId || ''),
          roleSlug: GL_GUEST_ROLE_SLUG,
          classId: null,
        }
      : await loadGlIdentity(claims, deps);
    if (!identity) return null;
    authz = await buildAuthzPayloadForRoleSlug(identity.roleSlug, identity.userType);
    if (identity.userType === 'gl_player') {
      // L'équipe suit la base, par partie (`gl_team_members`) : un joueur réaffecté pendant
      // sa session change d'équipe sans attendre un nouveau jeton. La partie portée par le
      // jeton est préférée ; à défaut d'appartenance en base, le claim du jeton fait foi.
      membership = await resolveGlPlayerActiveMembership(identity.userId, {
        preferredGameId: claims.gameId,
        preferredTeamId: identity.tokenTeamId,
        queryOne: deps.queryOne,
      });
    }
  } catch (err) {
    throw new GlAuthInfraError(err);
  }
  if (!authz) return null;
  if (isGuest && !identity.userId) return null;

  const teamId =
    membership?.teamId ??
    (identity.tokenTeamId != null && Number.isFinite(identity.tokenTeamId)
      ? identity.tokenTeamId
      : null);

  // Tablette en attente ou refusée, projection révoquée : l'identité reste (la tablette lit
  // encore où en est sa demande), mais sans aucune permission.
  const permissions = guestValidity && !guestValidity.valid ? [] : authz.permissions;

  const glAuth = {
    product: 'gl',
    userType: identity.userType,
    userId: identity.userId,
    roleSlug: authz.roleSlug,
    // TOUJOURS recalculées : le tableau `permissions` du jeton n'est plus jamais lu.
    permissions,
    displayName: String(identity.displayName || claims.displayName || ''),
    classId: identity.classId ?? (claims.classId || null),
    teamId: identity.userType === 'gl_player' ? teamId : claims.teamId || null,
    gameId: claims.gameId || null,
    // Projection « Tenir à deux » (lecture seule d'une partie) : le claim voyage avec l'invité ;
    // sa validité (révocation) est vérifiée ici (A11 : sinon aucune permission) et par
    // `canAccessGlGame` à chaque lecture de la partie.
    ...(isGuest && claims.projection && typeof claims.projection === 'object'
      ? {
          projection: {
            gameId: Number(claims.projection.gameId) || null,
            jti: String(claims.projection.jti || ''),
          },
        }
      : {}),
    // Session d'équipe (tablette de classe, lot 2) : le claim voyage avec l'invité ; sa
    // validité (révocation, expiration, partie close) est vérifiée ici (A11), puis reprise
    // par le middleware `requireGlAuthOrTeam` (`validateTeamSession`) et `canAccessGlGame`.
    ...(isGuest && claims.team_session && typeof claims.team_session === 'object'
      ? {
          teamSession: {
            gameId: Number(claims.team_session.gameId) || null,
            teamId: Number(claims.team_session.teamId) || null,
            jti: String(claims.team_session.jti || ''),
          },
        }
      : {}),
    // Joueur : valeur base (cf. loadGlIdentity). Autres profils : claim JWT (pas de colonne).
    passwordMustReset:
      identity.userType === 'gl_player' ? !!identity.passwordMustReset : !!claims.passwordMustReset,
    ...(claims.impersonating && claims.actorUserType && claims.actorUserId != null
      ? {
          impersonating: true,
          impersonatedBy: {
            userType: String(claims.actorUserType),
            userId: String(claims.actorUserId),
            roleSlug: String(claims.actorRoleSlug || ''),
          },
        }
      : {}),
  };
  // Repères de la session (A21, A22) pour la prise de contrôle : expiration, début de session,
  // époque et compte d'émission du jeton, et ceux de l'acteur pendant une prise de contrôle.
  // Non énumérable : `GET /me` renvoie `req.glAuth` tel quel, ils n'en sortent jamais.
  Object.defineProperty(glAuth, 'session', {
    value: {
      exp: Number(claims.exp) || null,
      sessionStartedAt: Number(claims.sessionStartedAt) || null,
      tokenEpoch: Number(claims.tokenEpoch || 0),
      staffUserId: hasOwn(claims, 'staffUserId') ? (claims.staffUserId ?? null) : null,
      hasStaffUserId: hasOwn(claims, 'staffUserId'),
      ...(claims.impersonating
        ? {
            actorTokenEpoch: Number(claims.actorTokenEpoch || 0),
            actorSessionStartedAt: Number(claims.actorSessionStartedAt) || null,
            actorStaffUserId: hasOwn(claims, 'actorStaffUserId')
              ? (claims.actorStaffUserId ?? null)
              : null,
            hasActorStaffUserId: hasOwn(claims, 'actorStaffUserId'),
          }
        : {}),
    },
    enumerable: false,
  });
  if (guestValidity?.kind === 'team_session') {
    // Résultat du contrôle, repris par `validateTeamSession` (pas de seconde lecture). Non
    // énumérable : il ne sort jamais dans une réponse ni dans une copie de l'objet.
    Object.defineProperty(glAuth, 'teamSessionVerifiee', {
      value: guestValidity.session,
      enumerable: false,
    });
  }
  return glAuth;
}

module.exports = {
  GL_GUEST_USER_TYPE,
  GL_GUEST_ROLE_SLUG,
  GlAuthInfraError,
  loadGlIdentity,
  actorStillMayImpersonate,
  staffBindingMatches,
  hydrateGlAuthFromClaims,
};
