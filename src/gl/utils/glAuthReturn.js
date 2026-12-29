/**
 * Ce que l'écran de connexion fait d'une session qui s'ouvre : retour OAuth, onglet d'arrivée.
 * À part de `glAppShellHelpers.js`, qui porte toute la navigation du jeu.
 */
import { isModuleEnabled } from '../constants/modules.js';
import { isGlGuest } from './glGuestMode.js';
import { decodeBase64UrlJson as decodeSharedBase64UrlJson } from '../../shared/platform/base64UrlJson.js';

/**
 * Décode un payload base64url (retour OAuth dans le hash d'URL) en objet JSON, texte lu en
 * UTF-8 (audit 2026-12-20, B7) ; `null` si invalide.
 */
export function decodeBase64UrlJson(value) {
  try {
    return decodeSharedBase64UrlJson(value);
  } catch (_) {
    return null;
  }
}

export function isGlAdminRole(auth) {
  return auth?.userType === 'gl_admin';
}

/**
 * Onglet d'atterrissage : console du prof pour le staff, découverte pour invité, « Mon sac » pour
 * les élèves (le chemin si le module est éteint). `modules` absent (connexion, avant le premier
 * chargement de la config) = défauts : la garde de visibilité d'AppGL corrige ensuite.
 */
export function defaultTabForGlAuth(auth, modules = null) {
  if (isGlGuest(auth)) return 'discovery';
  if (isGlAdminRole(auth)) return 'mj';
  if (modules && !isModuleEnabled(modules, 'voyageurEnabled')) return 'maps';
  return 'seuil';
}

/**
 * Interprète le retour OAuth lu par `parseOauthHash` (`src/shared/platform/oauthHash.js`) :
 * - `null` s'il n'y en a pas ;
 * - `{ kind: 'error', code }` pour un refus serveur ;
 * - `{ kind: 'session', token, auth }` pour un payload staff/joueur valide ;
 * - `{ kind: 'invalid' }` pour un payload illisible ou d'un type inconnu.
 */
export function readGlOauthReturn(retour) {
  if (!retour) return null;
  if (retour.error) return { kind: 'error', code: retour.error };
  const payload = decodeBase64UrlJson(retour.payload);
  const isKnownType = payload?.type === 'gl_staff' || payload?.type === 'gl_player';
  if (isKnownType && payload?.token) {
    return { kind: 'session', token: payload.token, auth: payload.auth || null };
  }
  return { kind: 'invalid' };
}
