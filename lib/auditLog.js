'use strict';

/**
 * Journal d'audit et journal de sécurité — module de bibliothèque (lot 1 du plan de
 * convergence, `docs/AUDIT_CONVERGENCE_APPS_2026-09.md` §5.2).
 *
 * Historiquement, `logAudit` et `logSecurityEvent` étaient exportés par le ROUTEUR
 * `routes/audit.js`, importé comme tel par dix-huit fichiers dont deux routes G&L : un
 * couplage route → route qui rendait le journal impossible à appeler depuis `lib/` sans
 * tirer Express, les permissions et zod. Le routeur ré-exporte désormais ces fonctions
 * pour compatibilité, mais leur maison est ici.
 *
 * Deux tables, une seule fonction d'entrée : `logAudit` écrit dans `audit_log` puis
 * duplique l'événement dans `security_events` (`logSecurityEvent`), pour que les deux
 * journaux ne divergent jamais. Ni l'une ni l'autre ne lève : un échec d'écriture est
 * journalisé (Pino) et n'interrompt pas l'action métier appelante.
 */

const { queryOne, execute } = require('../database');
const { nowDbTimestamp } = require('./shared/isoTimestamp');
const { resolveActorFromReq } = require('./identity');
const logger = require('./logger');
const { mcpAuditFields } = require('./mcp/callContext');

/**
 * Identifiant `users` de l'acteur. Un joueur G&L est journalisé sous son compte lié ; un
 * acteur sans entrée `users` donne `null`.
 */
async function resolveCanonicalActorId(actorUserType, actorUserId) {
  if (!actorUserType || !actorUserId) return null;
  // Joueur G&L : ses identifiants sont des entiers `gl_players.id`, jamais des `users.id` ;
  // le compte canonique est celui qui lui est lié (unification des identités, migration 211).
  // Sans ce détour, chaque action de joueur était journalisée sans acteur canonique.
  if (String(actorUserType) === 'gl_player') {
    const player = await queryOne(
      'SELECT linked_foretmap_user_id FROM gl_players WHERE id = ? LIMIT 1',
      [String(actorUserId)],
    );
    return player?.linked_foretmap_user_id ? String(player.linked_foretmap_user_id) : null;
  }
  const existing = await queryOne('SELECT id FROM users WHERE id = ? LIMIT 1', [actorUserId]);
  return existing?.id ? String(existing.id) : null;
}

/**
 * Acteur écrit dans les deux journaux. Un MJ ou un administrateur du jeu (`gl_admins.id`,
 * entier) y figure sous son compte ForêtMap lié, comme un joueur : sans ce détour, ses actions
 * étaient journalisées sans auteur (D8, audit du 20/12/2026). La résolution reste propre au
 * journal : `resolveCanonicalActorId` sert aussi au suivi d'activité (`lib/userTracking.js`).
 */
async function resolveJournalActorId(actorUserType, actorUserId) {
  if (String(actorUserType) === 'gl_admin' && actorUserId) {
    const linked = await queryOne(
      `SELECT u.id FROM gl_admins a INNER JOIN users u ON u.id = a.foretmap_user_id
        WHERE a.id = ? LIMIT 1`,
      [String(actorUserId)],
    );
    return linked?.id ? String(linked.id) : null;
  }
  return resolveCanonicalActorId(actorUserType, actorUserId);
}

/**
 * Complète le payload journalisé de l'identité contrôlée pendant un « voir comme », et de
 * l'origine connecteur Claude (`via: 'mcp'`, outil, client OAuth) quand l'action vient d'un
 * appel d'outil MCP — requête interne du pont ou contexte d'appel (`lib/mcp/callContext.js`).
 * Rétrocompatible : hors MCP et hors prise de contrôle, la charge est inchangée.
 */
function withImpersonationPayload(payload, actorFromReq, req = null) {
  const mcp = mcpAuditFields(req);
  if (!actorFromReq?.onBehalfOf && !mcp.via) return payload || null;
  const out = { ...(payload || {}), ...mcp };
  if (actorFromReq?.onBehalfOf) out.on_behalf_of = actorFromReq.onBehalfOf;
  return out;
}

/**
 * Événement de sécurité (connexion, refus, changement de droits…).
 * @param {string} action
 * @param {{ req?: object, actorUserType?: string, actorUserId?: string, actorUserCanonicalId?: string,
 *   targetType?: string, targetId?: string, result?: string, reason?: string, payload?: object }} [options]
 */
async function logSecurityEvent(action, options = {}) {
  try {
    const req = options.req || null;
    const actorFromReq = resolveActorFromReq(req);
    const actorUserType = options.actorUserType || actorFromReq.actorUserType || null;
    const actorLegacyUserId = options.actorUserId || actorFromReq.actorUserId || null;
    const actorUserId =
      options.actorUserCanonicalId ||
      (await resolveJournalActorId(actorUserType, actorLegacyUserId));
    const payloadObject = withImpersonationPayload(options.payload, actorFromReq, req);
    const payload = payloadObject ? JSON.stringify(payloadObject) : null;
    await execute(
      // `occurred_at` est en heure LOCALE serveur depuis l'origine de la table, et rien ne
      // permet de recaler l'historique a posteriori (pas de second horodatage de référence,
      // contrairement à `audit_log.created_at`). On garde donc NOW() : une colonne
      // homogène en local vaut mieux qu'une discontinuité de fuseau au milieu du journal.
      // Voir docs/AUDIT_BDD_2026-08.md §4.4.
      `INSERT INTO security_events
        (occurred_at, actor_user_id, actor_user_type, action, target_type, target_id, result, reason, ip_address, user_agent, payload_json)
       VALUES (NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actorUserId,
        actorUserType,
        action,
        options.targetType || null,
        options.targetId || null,
        options.result || 'success',
        options.reason || null,
        req?.ip || null,
        req?.headers?.['user-agent'] || null,
        payload,
      ],
    );
  } catch (err) {
    // Ne pas bloquer la route appelante — mais ne pas se taire non plus : c'est par ce
    // silence que les deux journaux pouvaient diverger sans que personne ne le sache.
    logger.warn({ err, action }, 'Écriture security_events en échec');
  }
}

/**
 * Enregistre une action dans l'audit log (et la duplique dans le journal de sécurité).
 * @param {string} action
 * @param {string} targetType
 * @param {string|number|null} targetId
 * @param {string|null} details
 * @param {{ req?: object, actorUserType?: string, actorUserId?: string, actorUserCanonicalId?: string,
 *   result?: string, reason?: string, payload?: object }} [options]
 */
async function logAudit(action, targetType, targetId, details, options = {}) {
  try {
    const req = options.req || null;
    const actorFromReq = resolveActorFromReq(req);
    const actorUserType = options.actorUserType || actorFromReq.actorUserType || null;
    const actorLegacyUserId = options.actorUserId || actorFromReq.actorUserId || null;
    const actorUserId =
      options.actorUserCanonicalId ||
      (await resolveJournalActorId(actorUserType, actorLegacyUserId));
    const payloadObject = withImpersonationPayload(options.payload, actorFromReq, req);
    const payload = payloadObject ? JSON.stringify(payloadObject) : null;
    await execute(
      // `occurred_at` en UTC_TIMESTAMP() et non NOW() : la colonne décrit le MÊME instant
      // que `created_at`, qui est de l'ISO-8601 UTC. Avec NOW() les deux divergeaient de
      // l'offset Europe/Paris (+1 h ou +2 h selon la saison) sur toutes les lignes.
      // La migration 188 a recalé l'historique depuis `created_at`, qui fait foi.
      `INSERT INTO audit_log
        (action, target_type, target_id, details, actor_user_type, actor_user_id, result, created_at, occurred_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?)`,
      [
        action,
        targetType,
        targetId || null,
        details || null,
        actorUserType,
        actorUserId,
        options.result || 'success',
        nowDbTimestamp(),
        payload,
      ],
    );
    await logSecurityEvent(action, {
      req,
      actorUserType,
      actorUserCanonicalId: actorUserId,
      targetType,
      targetId,
      result: options.result || 'success',
      reason: options.reason || null,
      payload: options.payload || null,
    });
  } catch (err) {
    // Ne pas bloquer l'action principale si l'audit échoue — mais laisser une trace.
    logger.warn({ err, action }, 'Écriture audit_log en échec');
  }
}

module.exports = { logAudit, logSecurityEvent, resolveCanonicalActorId };
