/**
 * Transport du Plan Lyautey (lot 4) — produit **sans session** : aucun jeton, aucun cookie,
 * aucune redirection d'authentification. On réutilise le transport partagé
 * (`fetchJsonWithRetry` : réessais réseau et passerelle, message utilisateur unique) sans
 * les crochets de session de ForetMap ni de G&L.
 */
import { withAppBase } from '../shared/appBase.js';
import { erreurHttpLisible } from '../shared/apiErrorText.js';
import { buildApiHttpErrorMessage } from '../shared/apiTransport.js';
import { fetchJsonWithRetry } from '../shared/fetchJsonWithRetry.js';
import { reportUsage } from '../shared/usage/reportUsage.js';
import { PLAN_VARIANT, STAFF_PLAN_VARIANT } from './utils/planVariants.js';

/**
 * @param {string} path chemin API (`/api/plan/...`, `/api/staff-plan/...`).
 * @param {string} [method]
 * @param {unknown} [body]
 * @param {() => string|null} [getToken] jeton à signer — seul le plan des personnels en a un.
 * @param {{ cache?: RequestCache }} [options] ex. `cache: 'no-store'` après déconnexion.
 */
export async function planApi(path, method = 'GET', body, getToken = null, options = {}) {
  const { cache } = options;
  return fetchJsonWithRetry(
    path,
    { method, body, ...(cache ? { cache } : {}) },
    {
      resolveUrl: withAppBase,
      ...(getToken ? { getToken } : {}),
      buildHttpError: ({ res, errBody, sawGatewayResponse }) => {
        const { errMsg, reqId } = buildApiHttpErrorMessage({
          res,
          errBody,
          authToken: getToken ? getToken() : null,
          sawGatewayResponse,
        });
        return erreurHttpLisible({ errMsg, reqId, status: res.status, body: errBody });
      },
    },
  );
}

/**
 * Charge du plan (carte, réglages, catégories, lieux, parcours), pour la variante demandée
 * (`src/plan/utils/planVariants.js` : plan public ou plan des personnels).
 *
 * Jamais de code d'accès dans cette adresse : un lien porteur du code (`?code=`, QR code
 * interne) est d'abord échangé par `submitPlanAccessCode` — le code voyage dans le corps d'un
 * `POST` —, puis la charge est lue avec le seul laissez-passer. Une lecture `?code=` finissait
 * dans le cache du service worker et dans les journaux de requêtes.
 *
 * @param {string} [mapId]
 * @param {object} [variant]
 * @param {{ bypassCache?: boolean }} [options] `bypassCache` : lecture après déconnexion
 *   (`cache: 'no-store'`) pour ne pas rouvrir le plan depuis une copie SW / HTTP.
 */
export async function fetchPlanContent(mapId = '', variant = PLAN_VARIANT, options = {}) {
  const params = new URLSearchParams();
  if (mapId) params.set('map_id', mapId);
  const suffix = params.toString() ? `?${params}` : '';
  const cache = options.bypassCache ? 'no-store' : undefined;
  return planApi(
    `${variant.apiBase}/content${suffix}`,
    'GET',
    undefined,
    variant.getToken,
    cache ? { cache } : {},
  );
}

/**
 * Saisie du code d'accès ou du mot de passe (lot 8) : pose le laissez-passer côté serveur.
 * `via: 'link'` signale un code porté par un lien (`?code=`, QR code) que le plan échange :
 * le serveur l'accepte pour un code d'accès, le refuse (403) pour un mot de passe.
 * @param {string} code
 * @param {object} [variant]
 * @param {{ via?: 'form'|'link' }} [options]
 */
export async function submitPlanAccessCode(code, variant = PLAN_VARIANT, { via = 'form' } = {}) {
  const body = via === 'link' ? { code, via: 'link' } : { code };
  return planApi(`${variant.apiBase}/access`, 'POST', body);
}

/**
 * Déconnexion : le serveur oublie le laissez-passer (cookie `HttpOnly`, hors de portée du
 * navigateur), l'appelant oublie ensuite le jeton local (`variant.clearToken`).
 *
 * Le jeton est signé sur l'appel : sans lui, la route du plan des personnels répondrait
 * quand même `200`, mais le journal d'audit ne saurait pas qui a rendu son laissez-passer.
 */
export async function submitPlanLogout(variant = PLAN_VARIANT) {
  return planApi(`${variant.apiBase}/logout`, 'POST', {}, variant.getToken);
}

/**
 * Message « je signale / je propose » attaché à un lieu : un commentaire de contexte
 * (`context_comments`, `context_type` `zone` ou `marker`). Réutiliser cette table plutôt que
 * d'inventer une boîte de réception met le message **sous le lieu concerné**, là où un
 * administrateur le retrouve avec son contexte — et lui donne d'emblée la modération, les
 * photos et le signalement déjà en place.
 *
 * L'envoi passe par la porte de cette surface (`POST /api/staff-plan/report`) et non par
 * `POST /api/context-comments` : ce dernier refuse les profils en lecture seule, dont
 * `personnel` — le profil même des agents à qui ce plan s'adresse.
 */
export async function submitPlaceSuggestion({ contextType, contextId, body, mapId }, variant) {
  const base = variant?.apiBase || STAFF_PLAN_VARIANT.apiBase;
  // `mapId` : carte affichée, sans quoi le serveur ne cherche le lieu que sur la carte par
  // défaut (audit du 19/11/2026, C6). Omise si inconnue : le serveur prend alors la carte
  // par défaut, comme avant.
  const payload = { contextType, contextId, body };
  if (mapId) payload.mapId = String(mapId);
  return planApi(`${base}/report`, 'POST', payload, variant?.getToken);
}

/**
 * Coquille d'accueil du plan des personnels : titre et disponibilité du code, servis avant
 * toute authentification. Le plan public n'en a pas besoin — sa charge est publique.
 */
export async function fetchPlanShellSettings(variant = PLAN_VARIANT) {
  return planApi(`${variant.apiBase}/settings`);
}

/**
 * Compteur d'usage anonyme du plan (`POST /api/usage`) — l'envoi lui-même est partagé par les
 * trois produits depuis le lot 8 (`src/shared/usage/reportUsage.js`).
 * @param {string} event événement de la liste blanche produit (`lib/usage.js`).
 * @param {string} [key] clé libre bornée (identifiant de lieu, terme cherché…).
 */
export function reportPlanUsage(event, key = '', variant = PLAN_VARIANT) {
  reportUsage(variant.usageProduct, event, key, withAppBase);
}
