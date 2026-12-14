/**
 * Helpers purs du shell AppGL (O6), extraits de `src/gl/AppGL.jsx` :
 * onglet mémorisé, rôle admin, payload OAuth du hash d'URL, view model de
 * partie et filtrage des onglets selon modules / gameplay.
 * Aucun état React ici — uniquement des dérivations.
 */
import {
  GL_TAB_STORAGE_KEY,
  GL_PLAYER_TABS,
  GL_MJ_TAB,
  GL_STAFF_VIEW_TABS,
  GL_ADMIN_EXTRA_TABS,
  GL_VALID_TABS,
  GL_DISCOVERY_TAB,
  GL_GUEST_TAB_IDS,
  GL_GUEST_PROFILE_TAB_IDS,
  GL_PARENTS_TAB,
  GL_SEUIL_TAB,
  GL_CARNET_SUB_TABS,
  GL_CARNET_TAB,
  GL_NATURE_SUB_TABS,
  GL_NATURE_TAB,
  GL_CARAVANE_SUB_TABS,
  GL_CARAVANE_TAB,
  GL_COMPRENDRE_SUB_TABS,
  GL_MONDE_TAB,
} from '../constants/app-runtime.js';
import { isModuleEnabled } from '../constants/modules.js';
import { isGlGuest } from './glGuestMode.js';

/** Décode un payload base64url (retour OAuth dans le hash d'URL) en objet JSON, `null` si invalide. */
export function decodeBase64UrlJson(value) {
  try {
    const normalized = String(value || '')
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch (_) {
    return null;
  }
}

/**
 * Regroupements de la navigation : un onglet principal et ses sous-onglets. « Comprendre le jeu »
 * (`monde-gl`) en est un, hors de la barre d'un élève : le bouton du dock y mène.
 */
const GL_HUBS = Object.freeze([
  Object.freeze({ tab: GL_CARNET_TAB, subTabs: GL_CARNET_SUB_TABS }),
  Object.freeze({ tab: GL_NATURE_TAB, subTabs: GL_NATURE_SUB_TABS }),
  Object.freeze({ tab: GL_CARAVANE_TAB, subTabs: GL_CARAVANE_SUB_TABS }),
  Object.freeze({ tab: GL_MONDE_TAB, subTabs: GL_COMPRENDRE_SUB_TABS }),
]);

/**
 * **Table de correspondance des anciens identifiants d'onglet** (liens profonds, onglet mémorisé
 * dans `localStorage`, pistes) — valable pour tout le monde. Un identifiant de regroupement se
 * replie ensuite sur son premier sous-onglet visible.
 */
export const GL_LEGACY_TAB_ALIASES = Object.freeze({
  biotope: 'ecosystemes',
  biocenose: 'biodiversite',
  adventure: GL_CARNET_TAB.id,
  joueurs: GL_CARAVANE_TAB.id,
});

/**
 * Vues retirées de la barre d'un élève (lot ecrans-8), que le prof garde en onglet : où mène
 * leur identifiant pour un élève.
 * - `spells` : les sortilèges du chapitre sont dans « Mon sac » ;
 * - `journal` : le journal de la partie reste à la console, il nourrit « Ce qui change » dans
 *   « Mon sac » ;
 * - `stats` : « Ma bourse et mes progrès » s'ouvre par la bourse de la barre (`AppGL` l'ouvre en
 *   arrivant) ;
 * - `tutorials` : « Comprendre le jeu », les règles.
 */
export const GL_PLAYER_TAB_ALIASES = Object.freeze({
  spells: GL_SEUIL_TAB.id,
  journal: GL_SEUIL_TAB.id,
  stats: GL_SEUIL_TAB.id,
  tutorials: 'rules',
});

function hubById(hubId) {
  return GL_HUBS.find((hub) => hub.tab.id === hubId) || null;
}

function hubOfTab(tab) {
  return (
    GL_HUBS.find((hub) => hub.tab.id === tab || hub.subTabs.some((sub) => sub.id === tab)) || null
  );
}

/** Ancien identifiant → identifiant d'aujourd'hui (table commune, sans égard au rôle). */
export function resolveGlLegacyTab(tab) {
  return GL_LEGACY_TAB_ALIASES[tab] || tab;
}

/** Identifiant du regroupement d'un onglet ou d'un sous-onglet, `null` s'il n'en a pas. */
export function glHubIdOfTab(tab) {
  return hubOfTab(resolveGlLegacyTab(tab))?.tab.id || null;
}

/**
 * Sous-onglets visibles d'un regroupement. Un sous-onglet fermé est **absent**, jamais grisé :
 * module éteint, Marché sans vitalité, « Pages de la caravane » sans partie « Tenir à deux » en
 * cours (`options.chasse`), forum sans aucun message pour un élève (`options.forumVide`), page
 * réservée aux comptes pour une session invitée (`options.invite`, sous-onglet `compteRequis`).
 * @param {string} hubId
 * @param {object|null} modules
 * @param {{ vitalityEnabled?: boolean, chasse?: boolean, forumVide?: boolean,
 *   invite?: boolean }} [options]
 */
export function filterGlSubTabs(hubId, modules, options = {}) {
  const hub = hubById(hubId);
  if (!hub) return [];
  return hub.subTabs.filter((subTab) => {
    if (subTab.chasse && !options.chasse) return false;
    // Une page que le serveur refuse à un invité est absente de son écran, jamais en erreur.
    if (subTab.compteRequis && options.invite) return false;
    if (subTab.absentSiVide && options.forumVide) return false;
    if (subTab.requiresVitality && !options.vitalityEnabled) return false;
    if (subTab.module) return isModuleEnabled(modules, subTab.module);
    return true;
  });
}

/** Premier sous-onglet visible d'un regroupement, `null` s'il n'en reste aucun. */
export function defaultGlSubTab(hubId, modules, options = {}) {
  return filterGlSubTabs(hubId, modules, options)[0]?.id || null;
}

/** Sous-onglet actif d'un regroupement : `tab` s'il est visible, sinon le premier visible. */
export function resolveGlSubTab(hubId, tab, modules, options = {}) {
  const visible = filterGlSubTabs(hubId, modules, options);
  const resolved = resolveGlLegacyTab(tab);
  if (visible.some((subTab) => subTab.id === resolved)) return resolved;
  return visible[0]?.id || null;
}

/** Libellé de navigation d'un onglet ou d'un sous-onglet (`''` s'il n'en a pas). */
export function glTabLabel(tab) {
  const id = resolveGlLegacyTab(tab);
  const tabs = [
    ...GL_HUBS.flatMap((hub) => [...hub.subTabs, hub.tab]),
    ...GL_PLAYER_TABS,
    GL_MJ_TAB,
    ...GL_STAFF_VIEW_TABS,
    ...GL_ADMIN_EXTRA_TABS,
    GL_DISCOVERY_TAB,
    GL_PARENTS_TAB,
  ];
  return tabs.find((current) => current.id === id)?.label || '';
}

/** Onglet principal mis en surbrillance dans la barre de navigation. */
export function resolveGlNavActiveTab(tab) {
  return glHubIdOfTab(tab) || tab;
}

/** Onglet mémorisé en localStorage, replié sur `world` si absent ou inconnu. */
export function readStoredGlTab() {
  try {
    const raw = String(localStorage.getItem(GL_TAB_STORAGE_KEY) || '').trim();
    const resolved = resolveGlLegacyTab(raw);
    // Un regroupement mémorisé (ancien identifiant) : son premier sous-onglet ; `AppGL` le
    // replie ensuite sur le premier **visible** pour cette session.
    const hub = hubById(resolved);
    if (hub) return hub.subTabs[0].id;
    if (GL_VALID_TABS.has(resolved)) return resolved;
  } catch (_) {
    // noop
  }
  return 'world';
}

/** Changement d’onglet depuis la barre principale (regroupement → premier sous-onglet visible). */
export function resolveGlMainTabChange(tabId, modules, options = {}) {
  if (hubById(tabId)) return defaultGlSubTab(tabId, modules, options) || tabId;
  return tabId;
}

/**
 * **Où mène un identifiant d'onglet, ancien ou d'aujourd'hui, pour cette session.** Rend
 * l'identifiant d'un écran qui existe, ou `null` (l'appelant prend alors l'onglet d'accueil) :
 * aucun identifiant ne mène à un écran vide.
 * @param {string} tab
 * @param {{ tabs?: Array<{id: string}>, modules?: object|null, options?: object, staff?: boolean }} [ctx]
 *   `tabs` : la barre de la session (`filterGlTabs`) ; `staff` : la barre du prof est affichée.
 */
export function resolveGlTabDestination(
  tab,
  { tabs = [], modules = null, options = {}, staff = false } = {},
) {
  let id = resolveGlLegacyTab(tab);
  if (!staff && GL_PLAYER_TAB_ALIASES[id]) id = GL_PLAYER_TAB_ALIASES[id];
  const inBar = (tabId) => tabs.some((current) => current.id === tabId);
  const hub = hubOfTab(id);
  if (hub) {
    // « Comprendre le jeu » se rejoint par le dock : pas besoin d'entrée dans la barre.
    if (hub.tab.id !== GL_MONDE_TAB.id && !inBar(hub.tab.id)) return null;
    return resolveGlSubTab(hub.tab.id, id, modules, options);
  }
  return inBar(id) ? id : null;
}

export function isGlAdminRole(auth) {
  return auth?.userType === 'gl_admin';
}

/**
 * Onglet d'atterrissage : console MJ pour le staff, découverte pour invité, « Mon sac » pour
 * les élèves (le chemin si le module est éteint). `modules` absent (connexion, avant le premier
 * chargement de la config) = défauts : la garde de visibilité d'AppGL corrige ensuite.
 */
export function defaultTabForGlAuth(auth, modules = null) {
  if (isGlGuest(auth)) return 'discovery';
  if (isGlAdminRole(auth)) return 'mj';
  if (modules && !isModuleEnabled(modules, 'voyageurEnabled')) return 'maps';
  return 'seuil';
}

/** Normalise la réponse `/api/gl/games/:id` en view model stable pour l'UI. */
export function toGameViewModel(raw) {
  if (!raw) return null;
  const game = raw?.game || null;
  const teams = Array.isArray(raw?.teams) ? raw.teams : [];
  const markers = Array.isArray(raw?.markers) ? raw.markers : [];
  const scores = raw?.scores || {};
  const pendingActions = Array.isArray(raw?.pendingActions) ? raw.pendingActions : [];
  const roster = Array.isArray(raw?.roster) ? raw.roster : [];
  const vitality = raw?.vitality && typeof raw.vitality === 'object' ? raw.vitality : null;
  const tenir = raw?.tenir && typeof raw.tenir === 'object' ? raw.tenir : null;
  return {
    game,
    teams,
    markers,
    scores,
    pendingActions,
    events: raw?.events || [],
    roster,
    vitality,
    tenir,
  };
}

/**
 * Interprète le hash OAuth (`#oauth=...` / `#oauth_error=...`) :
 * - `null` si le hash ne concerne pas OAuth ;
 * - `{ kind: 'error', code }` pour un refus serveur ;
 * - `{ kind: 'session', token, auth }` pour un payload staff/joueur valide ;
 * - `{ kind: 'invalid' }` pour un payload illisible ou d'un type inconnu.
 */
export function parseGlOauthHash(hashRaw) {
  if (!hashRaw) return null;
  const hashParams = new URLSearchParams(hashRaw);
  const oauthPayload = hashParams.get('oauth');
  const oauthError = hashParams.get('oauth_error');
  if (!oauthPayload && !oauthError) return null;
  if (oauthError) return { kind: 'error', code: oauthError };
  const payload = decodeBase64UrlJson(oauthPayload);
  const isKnownType = payload?.type === 'gl_staff' || payload?.type === 'gl_player';
  if (isKnownType && payload?.token) {
    return { kind: 'session', token: payload.token, auth: payload.auth || null };
  }
  return { kind: 'invalid' };
}

/**
 * Barre de la session.
 * - **Élève** : les cinq onglets, dans l'ordre du parcours (un regroupement sans sous-onglet
 *   visible est absent ; « Mon sac » suit son module).
 * - **Prof** (`showStaffAdminUi`) : Console MJ d'abord, les cinq onglets dans le même ordre, puis
 *   les vues qu'il garde seul (journal, statistiques, tutoriels, sortilèges), puis
 *   l'administration.
 * - **Session invitée** : sa barre d'avant (Mode Découverte, vitrine des parents).
 */
export function filterGlTabs({
  modules,
  vitalityEnabled,
  chasse = false,
  forumVide = false,
  showStaffAdminUi,
  isGuest = false,
  guestProfile = null,
}) {
  if (isGuest) {
    const guestTabIds = GL_GUEST_PROFILE_TAB_IDS[guestProfile] || GL_GUEST_TAB_IDS;
    return guestTabIds
      .map((id) => {
        if (id === GL_PARENTS_TAB.id) return GL_PARENTS_TAB;
        if (id === GL_DISCOVERY_TAB.id) return GL_DISCOVERY_TAB;
        if (id === GL_MONDE_TAB.id) return GL_MONDE_TAB;
        return GL_PLAYER_TABS.find((tab) => tab.id === id);
      })
      .filter(Boolean);
  }

  const options = { vitalityEnabled: !!vitalityEnabled, chasse: !!chasse, forumVide: !!forumVide };
  const playerTabs = GL_PLAYER_TABS.filter((tab) => {
    if (tab.id === GL_SEUIL_TAB.id) return isModuleEnabled(modules, 'voyageurEnabled');
    if (hubById(tab.id)) return filterGlSubTabs(tab.id, modules, options).length > 0;
    return true;
  });
  if (!showStaffAdminUi) return playerTabs;
  const staffViews = GL_STAFF_VIEW_TABS.filter(
    (tab) => !tab.module || isModuleEnabled(modules, tab.module),
  );
  return [GL_MJ_TAB, ...playerTabs, ...staffViews, ...GL_ADMIN_EXTRA_TABS];
}
