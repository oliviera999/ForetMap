'use strict';

/**
 * Garde des modules pédagogiques activables — clés d'identification, individus suivis,
 * séances pédagogiques, observations d'espèces, fresques, tutoriels et Visite
 * (`ui.modules.{id_keys,individuals,pedago_sessions,species_observations,fresque,tutorials,visit}_enabled`).
 *
 * Décision du mainteneur (25/09/2026, révisée) : l'interrupteur éteint le module **pour les
 * élèves**, pas pour ceux qui le préparent. Module éteint :
 *  - un compte qui porte la **permission de gestion** du module passe, sur toutes les routes
 *    du module (lecture des brouillons, écriture, démonstration d'une séance) ;
 *  - tout autre appelant — élève, visiteur, invité non connecté — reçoit
 *    `503 { error: '… désactivé(e)s' }`, le même corps que les autres modules.
 *
 * Le forum et le carnet gardent leur propre convention (module éteint → fermé à tous, via
 * `requireModuleEnabled` de `lib/shared/moduleGate.js`) : cette garde ne les concerne pas.
 * Les récompenses et les statistiques n'ont aucune route de gestion et suivent aussi la garde commune.
 *
 * Miroir front : `resolvePedagoModuleAccess` (`src/utils/appAccess.js`).
 */

const {
  hasPermission,
  parseBearerToken,
  hydrateOptionalAuthFromTokenClaims,
  JWT_SECRET,
} = require('../middleware/requireTeacher');
const { verifyJwtToken } = require('./auth/jwtPipeline');
const { isModuleEnabled } = require('./shared/moduleGate');

/** Permission de gestion qui garde un module ouvert quand son interrupteur est éteint. */
const PEDAGO_MODULE_MANAGE_PERMISSIONS = Object.freeze({
  id_keys: 'id_keys.manage',
  individuals: 'individuals.manage',
  // Les séances se gèrent sous `plants.manage` (création, suivi, partage) : même clé ici.
  pedago_sessions: 'plants.manage',
  // Observations d'espèces : le validateur garde sa file d'examen, module éteint.
  species_observations: 'observations.validate',
  // Fresques : préparées et suivies par les gestionnaires de contenus pédagogiques.
  fresque: 'plants.manage',
  // Tutoriels et Visite (27/12/2026) : l'interrupteur ne masquait que l'onglet, tout se lisait
  // encore par appel direct. Même règle : fermé aux élèves et visiteurs, ouvert à qui prépare.
  tutorials: 'tutorials.manage',
  visit: 'visit.manage',
});

/** Module ouvert à ce lecteur (identité déjà résolue, `null` = anonyme) ? */
async function isPedagoModuleOpenFor(logicalKey, auth) {
  if (await isModuleEnabled('foret', logicalKey)) return true;
  return hasPermission(auth, PEDAGO_MODULE_MANAGE_PERMISSIONS[logicalKey]);
}

/**
 * Tutoriels liés d'une tâche ou d'un projet, module Tutoriels éteint : retirés pour qui ne les
 * gère pas. Sans cela, la carte de la tâche demandait de lire un document que le site ne sert plus.
 * @template {object} T
 * @param {T[]} rows
 * @returns {Promise<T[]>}
 */
async function withoutClosedTutorials(auth, rows) {
  if (await isPedagoModuleOpenFor('tutorials', auth)) return rows;
  return rows.map((row) => ({ ...row, tutorials_linked: [] }));
}

/**
 * Identité facultative : les routes de lecture de ces modules sont publiques, le jeton n'y
 * est donc pas exigé. Un jeton absent, invalide ou révoqué — ou un compte qui doit changer
 * son mot de passe (session facultative = anonyme) — vaut « pas gestionnaire ».
 */
async function resolveOptionalAuth(req) {
  if (req.auth) return req.auth;
  try {
    const token = parseBearerToken(req);
    if (!token) return null;
    const claims = verifyJwtToken(token, JWT_SECRET);
    return await hydrateOptionalAuthFromTokenClaims(claims);
  } catch {
    return null;
  }
}

/**
 * Middleware : module allumé → suite ; éteint → suite pour le gestionnaire, 503 sinon.
 * @param {keyof typeof PEDAGO_MODULE_MANAGE_PERMISSIONS} logicalKey
 * @param {string} message corps `error` du 503 (ex. « Séances pédagogiques désactivées »)
 */
function requirePedagoModuleOrManager(logicalKey, message) {
  const permission = PEDAGO_MODULE_MANAGE_PERMISSIONS[logicalKey];
  if (!permission) throw new Error(`Module pédagogique inconnu : ${logicalKey}`);
  return async function pedagoModuleGate(req, res, next) {
    try {
      if (await isModuleEnabled('foret', logicalKey)) return next();
      const auth = await resolveOptionalAuth(req);
      if (hasPermission(auth, permission)) return next();
      return res.status(503).json({ error: message });
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  PEDAGO_MODULE_MANAGE_PERMISSIONS,
  isPedagoModuleOpenFor,
  requirePedagoModuleOrManager,
  withoutClosedTutorials,
  resolveOptionalAuth,
};
