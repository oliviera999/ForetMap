/**
 * Session du plan des personnels (proflyautey) — volontairement minuscule.
 *
 * Le plan public est un produit **sans session** : ni jeton, ni compte. Le plan des personnels
 * en a besoin, mais pas de tout l'appareillage de ForetMap (rafraîchissement glissant,
 * usurpation, snapshots élève, événements d'expiration). Il lui faut trois choses : recueillir
 * le jeton déposé par le retour OAuth dans `#oauth=`, le relire pour signer ses requêtes, et
 * l'oublier. D'où ce module plutôt qu'un import de `src/services/api.js`, qui embarquerait
 * dans le paquet du plan tout le cœur applicatif de ForetMap.
 *
 * Le jeton est un JWT ForetMap ordinaire (`product: 'foret'`) : il vaut aussi pour les
 * commentaires de contexte, ce qui permet le bouton « signaler / proposer » sur une fiche.
 */
import {
  safeLocalStorageGetItem,
  safeLocalStorageSetItem,
  safeLocalStorageRemoveItem,
} from '../shared/platform/browserStorage.js';
import { decodeBase64UrlJson } from '../shared/platform/base64UrlJson.js';

const TOKEN_STORAGE_KEY = 'staffplan_auth_token';

/**
 * Décode la charge base64url déposée par `buildOAuthFrontendRedirect` côté serveur (texte lu
 * en UTF-8, audit 2026-12-20, B7). Lève sur une charge illisible (géré par l'appelant).
 */
function decodeOAuthPayload(value) {
  return decodeBase64UrlJson(value);
}

/** Jeton mémorisé, ou `''`. */
export function getStaffToken() {
  return String(safeLocalStorageGetItem(TOKEN_STORAGE_KEY, '') || '');
}

/** Jeton remis après l'étape de double authentification (`/api/auth/totp/verify`). */
export function saveStaffToken(token) {
  const value = String(token || '').trim();
  if (value) safeLocalStorageSetItem(TOKEN_STORAGE_KEY, value);
}

export function clearStaffToken() {
  safeLocalStorageRemoveItem(TOKEN_STORAGE_KEY);
}

/** Message déposé pour l'écran d'entrée quand le serveur refuse un jeton mémorisé. */
export const STAFF_TOKEN_REFUSED_MESSAGE =
  'Votre session sur ce plan a expiré, ou votre compte n’y a plus accès. Reconnectez-vous ; si le plan reste fermé, demandez l’accès à un administrateur.';

/**
 * Le serveur a répondu « connexion requise » alors qu'un jeton était mémorisé : il a expiré,
 * ou le compte a perdu l'accès (profil changé, case décochée). On l'oublie — le garder
 * laissait sur l'appareil un jeton ForetMap valide que ce plan n'honore plus — et on dit
 * pourquoi l'écran d'entrée revient, au lieu de le laisser réapparaître sans explication.
 * Même canal que l'échec d'un retour Google (`staffplan:oauth-error`, lu par l'écran d'entrée).
 */
export function forgetRefusedStaffToken() {
  clearStaffToken();
  try {
    window.sessionStorage?.setItem?.('staffplan:oauth-error', STAFF_TOKEN_REFUSED_MESSAGE);
  } catch (_) {
    /* stockage indisponible : le jeton est oublié, le message est facultatif */
  }
}

/**
 * Consomme le fragment `#oauth=` / `#oauth_error=` du retour Google, au montage.
 *
 * Le fragment est retiré de l'URL (`history.replaceState`) avant tout : un jeton dans la barre
 * d'adresse se retrouve dans un signet, une capture d'écran ou un partage de lien.
 *
 * @returns {{ status: 'none' } | { status: 'ok' } | { status: 'error', code: string, role?: string }}
 */
export function consumeStaffOauthHash() {
  if (typeof window === 'undefined') return { status: 'none' };
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  if (!hashRaw) return { status: 'none' };
  const params = new URLSearchParams(hashRaw);
  const payloadRaw = params.get('oauth');
  const errorCode = params.get('oauth_error');
  if (!payloadRaw && !errorCode) return { status: 'none' };

  window.history.replaceState(
    {},
    document.title,
    `${window.location.pathname}${window.location.search}`,
  );

  if (errorCode) {
    // `role` : le profil que le serveur a vu sur le compte. Sans lui, « ce compte n'a pas
    // l'accès » n'apprend rien — ni à la personne, ni à l'administrateur qu'elle va voir.
    return { status: 'error', code: String(errorCode), role: String(params.get('role') || '') };
  }
  try {
    const payload = decodeOAuthPayload(payloadRaw);
    // Compte administrateur ou n3boss : pas encore de jeton, mais l'étape du second facteur
    // (double authentification), affichée avant le plan (`src/staff/main.jsx`).
    if (payload?.type === 'mfa' && payload?.mfaToken) {
      return { status: 'mfa', challenge: payload };
    }
    // `staff` est le retour du mode dédié à ce produit (`/api/auth/google/start?mode=staff`) :
    // il porte un jeton, que le compte soit enseignant ou non — un « Personnel » est un compte
    // de type élève. `teacher` reste accepté pour un retour émis par une version antérieure
    // (onglet resté ouvert pendant un déploiement).
    if ((payload?.type === 'staff' || payload?.type === 'teacher') && payload?.token) {
      safeLocalStorageSetItem(TOKEN_STORAGE_KEY, String(payload.token));
      return { status: 'ok' };
    }
    // Retour d'un autre mode (élève) : rien à mémoriser ici.
    return { status: 'error', code: 'oauth_staff_no_access' };
  } catch (_) {
    return { status: 'error', code: 'oauth_server_error' };
  }
}

const GENERIC_FAILURE = 'La connexion n’a pas abouti. Réessayez.';

/**
 * Messages des codes d'erreur OAuth rencontrés depuis ce produit.
 *
 * Tous les codes que le serveur sait émettre sont traités : un code non listé retombait sur
 * « La connexion n'a pas abouti », qui ne dit ni ce qui a échoué ni quoi faire — c'est
 * exactement ce que voyaient les personnels refusés à tort par le mode enseignant.
 */
export function staffOauthErrorMessage(code, roleLabel = '') {
  const role = String(roleLabel || '').trim();
  const withRole = (message) =>
    role ? `${message} Profil vu par le serveur : « ${role} ».` : message;
  switch (String(code || '')) {
    case 'oauth_email_not_allowed':
      return 'Ce compte Google n’appartient pas au domaine autorisé par l’établissement.';
    case 'oauth_staff_no_access':
    case 'oauth_teacher_no_role':
      return withRole(
        'Connexion réussie, mais ce compte n’a pas encore l’accès au plan des personnels.',
      );
    case 'oauth_staff_account_not_found':
    case 'oauth_teacher_account_not_found':
    case 'oauth_account_not_found':
      return 'Aucun compte de l’établissement n’est rattaché à cette adresse. Demandez la création d’un compte à un administrateur, ou entrez par le code partagé s’il est activé.';
    case 'oauth_teacher_email_is_student':
      return 'Cette adresse est rattachée à un compte n3beur : elle n’ouvre pas le plan des personnels.';
    case 'oauth_teacher_inactive':
    case 'oauth_account_inactive':
      return 'Ce compte est désactivé. Contactez un administrateur.';
    case 'oauth_google_refused':
      return 'Connexion Google annulée.';
    case 'oauth_teacher_google_disabled':
      return 'La connexion Google des enseignants est désactivée par l’établissement.';
    case 'oauth_student_google_disabled':
      return 'La connexion Google est désactivée pour ce type de compte par l’établissement.';
    case 'oauth_account_mismatch':
      return 'Cette adresse est déjà rattachée à une autre identité Google.';
    case 'oauth_google_linked_elsewhere':
      return 'Ce compte Google est déjà rattaché à un autre compte de l’établissement (souvent un ancien compte élève). Demandez à un administrateur de fusionner les deux comptes.';
    case 'oauth_missing_id_token':
    case 'oauth_invalid_token':
    case 'oauth_claims_invalid':
      return 'Google n’a pas confirmé l’identité de ce compte. Réessayez ; si l’échec persiste, prévenez un administrateur.';
    case 'oauth_server_error':
      return 'Erreur du serveur pendant la connexion. Réessayez ; si l’échec persiste, prévenez un administrateur.';
    case 'oauth_not_configured':
      return 'La connexion Google n’est pas configurée sur ce serveur.';
    case 'oauth_invalid_state':
    case 'oauth_missing_code':
    case 'oauth_code_expired':
      return 'La session de connexion a expiré avant le retour de Google. Réessayez.';
    case 'oauth_client_rejected':
      return 'Google refuse la configuration de connexion de ce serveur. Prévenez un administrateur.';
    case 'oauth_google_unreachable':
      return 'Le serveur n’a pas pu joindre Google. Réessayez dans quelques minutes.';
    default:
      // Le code voyage avec le message : sans lui, un échec non prévu ne se diagnostique pas
      // (le fragment `#oauth_error=` est effacé de l'adresse dès l'arrivée sur la page).
      // Seul un identifiant de code est repris : le fragment vient de l'adresse, qu'un tiers
      // peut forger — il ne doit pas pouvoir y glisser une phrase de son choix.
      return /^[a-z_]{1,48}$/.test(String(code || ''))
        ? `La connexion n’a pas abouti (code : ${code}). Réessayez.`
        : GENERIC_FAILURE;
  }
}
