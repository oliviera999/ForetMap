/**
 * Réglages publics du shell App (O6) : valeur par défaut affichée avant la
 * réponse de `/api/settings/public`, et fusion de cette réponse dans l'état.
 * Logique pure extraite de `src/App.jsx` — aucun état React ici.
 */

/** Réglages publics par défaut (utilisés tant que `/api/settings/public` n'a pas répondu). */
export const DEFAULT_PUBLIC_SETTINGS = {
  auth: {
    allow_register: true,
    allow_google_student: true,
    allow_google_teacher: true,
    allow_google_auto_register: false,
    allow_guest_visit: true,
    default_mode: 'login',
    welcome_message: '',
  },
  map: {
    default_map_student: 'foret',
    default_map_teacher: 'foret',
    default_map_visit: 'foret',
    emoji_label_center_gap: 14,
    overlay_emoji_size_percent: 100,
    overlay_label_size_percent: 100,
    overlay_zoom_growth_percent: 35,
    zone_label_min_side_factor: 2.5,
    plateau_marker_size_percent: 100,
    show_tutorial_dots: false,
  },
  modules: {
    tutorials_enabled: true,
    visit_enabled: true,
    stats_enabled: true,
    observations_enabled: true,
    help_enabled: true,
    forum_enabled: true,
    context_comments_enabled: true,
    reports_enabled: true,
    presence_enabled: true,
    id_keys_enabled: true,
    individuals_enabled: true,
    pedago_sessions_enabled: true,
    rewards_enabled: true,
    species_observations_enabled: true,
  },
  help: {
    show_context_hints: true,
    pulse_unseen_panels: true,
  },
  biodiv: {
    // Section « Détermination » des fiches espèces : repliée d'office, comme les
    // autres sections de la fiche. Un site peut la rendre permanente (`ui.biodiv`).
    determination_always_open: false,
    pedago_level_default: 'college',
    pedago_pref_can_raise: false,
  },
  runtime: {
    realtime_signals_enabled: true,
    rest_poll_floor_ms: 90000,
    rest_poll_background_floor_ms: 120000,
    sync_state_enabled: true,
    socket_presence_emit_coalesce_ms: 500,
  },
  visit: {
    mascot: {
      // Vides = « pas de restriction » / « mascotte par défaut livrée » : la résolution
      // appartient au catalogue (`src/shared/mascot/visitMascotCatalog.js`), seule source de vérité :
      // aucune copie de la liste des mascottes ici.
      allowed_ids: [],
      default_id: '',
    },
  },
  // Mode parcours (`ui.routes`) : vide = défauts de `shared/map-routes/routeSettings.js`.
  routes: {},
  // Zoom sur le lieu (`ui.place_focus`) : vide = défauts de `shared/pct-map/placeFocusSettings.js`.
  place_focus: {},
  realtime: {
    allow_websocket: false,
  },
  privacy: {
    external_assets_mode: 'local',
    clear_local_data_on_logout: true,
    logout_clear_site_data_scope: 'cache',
    data_contact: '',
  },
};

/** Visite sans compte ouverte : la porte « Découvrir le lieu », et le module Visite. */
export function isGuestVisitOpen(settings) {
  return settings?.auth?.allow_guest_visit !== false && settings?.modules?.visit_enabled !== false;
}

/**
 * Fusionne la réponse de `/api/settings/public` (`d.settings`) dans les réglages courants.
 * Les sections legacy sous `ui.*` (modules/help/map/auth/visit) sont fusionnées champ à
 * champ avec `prev`, et `visit.mascot.dialog` est replié dans `visit.mascot`.
 * Pure : ne mute ni `prev` ni `settings`, retourne un nouvel objet.
 */
export function mergePublicSettings(prev, settings) {
  if (!settings || typeof settings !== 'object') return prev;
  const next = { ...prev, ...settings };
  if (settings.runtime && typeof settings.runtime === 'object') {
    next.runtime = { ...(prev.runtime || {}), ...settings.runtime };
  }
  const ui = settings.ui;
  if (ui && typeof ui === 'object') {
    if (ui.modules && typeof ui.modules === 'object') {
      next.modules = { ...prev.modules, ...ui.modules };
    }
    if (ui.help && typeof ui.help === 'object') {
      next.help = { ...prev.help, ...ui.help };
    }
    if (ui.map && typeof ui.map === 'object') {
      next.map = { ...prev.map, ...ui.map };
    }
    if (ui.auth && typeof ui.auth === 'object') {
      next.auth = { ...prev.auth, ...ui.auth };
    }
    if (ui.visit && typeof ui.visit === 'object') {
      next.visit = { ...prev.visit, ...ui.visit };
    }
    if (ui.routes && typeof ui.routes === 'object') {
      next.routes = { ...(prev.routes || {}), ...ui.routes };
    }
    if (ui.place_focus && typeof ui.place_focus === 'object') {
      next.place_focus = { ...(prev.place_focus || {}), ...ui.place_focus };
    }
    if (ui.biodiv && typeof ui.biodiv === 'object') {
      next.biodiv = { ...(prev.biodiv || {}), ...ui.biodiv };
    }
    // Thème de marque du produit (lot 7) : `ui.foret.brand` → `foret.brand`.
    if (ui.foret && typeof ui.foret === 'object') {
      next.foret = { ...(prev.foret || {}), ...ui.foret };
    }
  }
  if (settings.visit?.mascot?.dialog) {
    next.visit = {
      ...next.visit,
      mascot: {
        ...(next.visit?.mascot || {}),
        ...(settings.visit?.mascot || {}),
        dialog: settings.visit.mascot.dialog,
      },
    };
  }
  // Le registre (corpus d'aide) et le narrateur (OLU) sont deux réglages distincts :
  // l'un peut être servi sans l'autre, on fusionne dès que l'un des deux est présent.
  if (settings.content?.help?.registry || settings.content?.help?.narrator) {
    const help = {
      ...(prev.content?.help || {}),
      ...(settings.content?.help || {}),
    };
    if (settings.content.help.registry) help.registry = settings.content.help.registry;
    if (settings.content.help.narrator) help.narrator = settings.content.help.narrator;
    next.content = {
      ...(prev.content || {}),
      ...(settings.content || {}),
      help,
    };
  }
  if (settings.realtime && typeof settings.realtime === 'object') {
    next.realtime = {
      ...(prev.realtime || {}),
      ...settings.realtime,
    };
  }
  return next;
}
