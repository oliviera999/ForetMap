const path = require('path');
const { z } = require('zod');
const { queryOne, execute } = require('../database');
const {
  buildStoredOverride,
  createDefaultsLoader,
  resolveStoredConfig,
} = require('./shared/jsonDefaultsStore');
// Divergence assumée : le « normalizeOptionalString » historique de ce module renvoyait
// toujours une chaîne ('' pour null/undefined/vide), jamais null — soit exactement le contrat
// d'`asTrimmedString` (et PAS celui du `normalizeOptionalString` canonique de
// lib/shared/httpHelpers, qui renvoie null). On aliase donc vers la source partagée
// iso-comportement pour supprimer la copie locale sans changer le rendu.
const { asTrimmedString: normalizeOptionalString } = require('./shared/stringHelpers');
const { getBrand } = require('./brand');

const HELP_REGISTRY_KEY = 'content.help.registry';
const DEFAULT_CONFIG_PATH = path.join(__dirname, '..', 'data', 'help.default.json');

const PANEL_IDS = Object.freeze([
  'map',
  'tasks',
  'plants',
  'visit',
  'profiles',
  'groups',
  'groupFilters',
  'journal',
  'fresque',
]);

const MAP_CANVAS_HINT_KEYS = Object.freeze([
  'drawZoneMin',
  'drawZoneReady',
  'addMarker',
  'editPoints',
  'pageScroll',
  'gesturesActive',
]);

const REALTIME_KEYS = Object.freeze(['live', 'polling', 'connecting', 'offline', 'noClient']);

const roleTextSchema = z.object({
  text: z.string().max(300).optional(),
  textTeacher: z.string().max(300).optional(),
});

const panelItemSchema = z.object({
  text: z.string().max(500).optional(),
  textTeacher: z.string().max(500).optional(),
});

const panelSchema = z.object({
  title: z.string().max(80),
  items: z.array(panelItemSchema).max(20),
});

const helpConfigSchema = z.object({
  tooltips: z.record(z.string(), roleTextSchema),
  panels: z.record(z.string(), panelSchema),
  quickTips: z.object({
    map: z.string().max(180),
    tasks: z.string().max(180),
    visit: z.string().max(180),
  }),
  chrome: z.object({
    hintPrefix: z.string().max(40),
    panelTitlePrefix: z.string().max(8),
    panelCloseCta: z.string().max(40),
    panelDismissCta: z.string().max(70),
  }),
  mapCanvasHints: z.record(z.enum(MAP_CANVAS_HINT_KEYS), z.string().max(200)),
  realtime: z.record(z.enum(REALTIME_KEYS), z.string().max(300)),
});

const loadDefaultHelpFile = createDefaultsLoader(DEFAULT_CONFIG_PATH);

/**
 * Défauts versionnés, jeton `{app}` remplacé par le nom du logiciel (`lib/brand.js`). Les
 * autres jetons (`{count}`) sont ceux du front et restent intacts.
 */
function loadDefaultHelpConfig() {
  const appName = getBrand().appName || 'l’application';
  return JSON.parse(JSON.stringify(loadDefaultHelpFile()), (_key, value) =>
    typeof value === 'string' ? value.replaceAll('{app}', () => appName) : value,
  );
}

function normalizeRoleText(raw, fallback = {}) {
  return {
    text: normalizeOptionalString(raw?.text ?? fallback.text),
    textTeacher: normalizeOptionalString(raw?.textTeacher ?? fallback.textTeacher),
  };
}

function normalizePanelItem(raw, fallback = {}) {
  return normalizeRoleText(raw, fallback);
}

function normalizePanel(raw, fallback = {}) {
  const itemsRaw = Array.isArray(raw?.items) ? raw.items : [];
  const fallbackItems = Array.isArray(fallback.items) ? fallback.items : [];
  const maxLen = Math.max(itemsRaw.length, fallbackItems.length);
  const items = [];
  for (let i = 0; i < maxLen; i += 1) {
    const merged = normalizePanelItem(itemsRaw[i] || {}, fallbackItems[i] || {});
    if (merged.text || merged.textTeacher) items.push(merged);
  }
  return {
    title: normalizeOptionalString(raw?.title ?? fallback.title) || 'Aide',
    items: items.length > 0 ? items : [{ text: '' }],
  };
}

function normalizeHelpConfig(raw) {
  const defaults = loadDefaultHelpConfig();
  const input = raw && typeof raw === 'object' ? raw : {};

  const tooltips = {};
  const defaultTooltips = defaults.tooltips || {};
  const inputTooltips = input.tooltips && typeof input.tooltips === 'object' ? input.tooltips : {};
  const tooltipKeys = new Set([...Object.keys(defaultTooltips), ...Object.keys(inputTooltips)]);
  for (const key of tooltipKeys) {
    tooltips[key] = normalizeRoleText(inputTooltips[key], defaultTooltips[key]);
  }

  const panels = {};
  for (const id of PANEL_IDS) {
    panels[id] = normalizePanel(input.panels?.[id], defaults.panels?.[id]);
  }

  const quickTips = {
    map: normalizeOptionalString(input.quickTips?.map ?? defaults.quickTips?.map),
    tasks: normalizeOptionalString(input.quickTips?.tasks ?? defaults.quickTips?.tasks),
    visit: normalizeOptionalString(input.quickTips?.visit ?? defaults.quickTips?.visit),
  };

  const chrome = {
    hintPrefix: normalizeOptionalString(input.chrome?.hintPrefix ?? defaults.chrome?.hintPrefix),
    panelTitlePrefix: normalizeOptionalString(
      input.chrome?.panelTitlePrefix ?? defaults.chrome?.panelTitlePrefix,
    ),
    panelCloseCta: normalizeOptionalString(
      input.chrome?.panelCloseCta ?? defaults.chrome?.panelCloseCta,
    ),
    panelDismissCta: normalizeOptionalString(
      input.chrome?.panelDismissCta ?? defaults.chrome?.panelDismissCta,
    ),
  };

  const mapCanvasHints = {};
  for (const key of MAP_CANVAS_HINT_KEYS) {
    mapCanvasHints[key] = normalizeOptionalString(
      input.mapCanvasHints?.[key] ?? defaults.mapCanvasHints?.[key],
    );
  }

  const realtime = {};
  for (const key of REALTIME_KEYS) {
    realtime[key] = normalizeOptionalString(input.realtime?.[key] ?? defaults.realtime?.[key]);
  }

  const normalized = { tooltips, panels, quickTips, chrome, mapCanvasHints, realtime };
  const parsed = helpConfigSchema.safeParse(normalized);
  if (!parsed.success) {
    return normalizeHelpConfig({});
  }
  return parsed.data;
}

function buildPublicHelpPayload(config) {
  return normalizeHelpConfig(config);
}

async function getHelpConfigFromDb() {
  const row = await queryOne('SELECT value_json FROM app_settings WHERE `key` = ? LIMIT 1', [
    HELP_REGISTRY_KEY,
  ]);
  return resolveStoredConfig(row?.value_json, {
    loadDefaults: loadDefaultHelpConfig,
    normalize: normalizeHelpConfig,
  });
}

/**
 * Défauts **sous forme normalisée** — la seule référence valable pour calculer
 * une surcharge.
 *
 * `data/help.default.json` n'est pas déjà normalisé : la normalisation rogne les
 * espaces (`'Astuce : '` → `'Astuce :'`), matérialise `text`/`textTeacher` pour
 * chaque infobulle et injecte un item vide dans un panneau qui n'en a pas.
 * Comparer au fichier brut ferait donc apparaître des « écarts » que personne
 * n'a saisis, et la surcharge ne serait jamais vide. C'est cette forme-là que
 * la lecture sert quand aucune ligne n'existe : c'est donc à elle qu'il faut se
 * comparer.
 */
function loadNormalizedDefaults() {
  return normalizeHelpConfig(loadDefaultHelpConfig());
}

/**
 * Surcharge à persister pour une configuration donnée : uniquement ce qui
 * s'écarte des défauts versionnés.
 *
 * Exposé pour le script de compactage (`scripts/compact-help-registry.js`) et
 * pour les tests — la règle de réduction, elle, vit dans le noyau partagé.
 */
function buildHelpOverride(config) {
  return buildStoredOverride(normalizeHelpConfig(config), loadNormalizedDefaults());
}

/**
 * Enregistre le registre d'aide en ne stockant **que la surcharge**.
 *
 * L'API ne change pas : la valeur retournée (et donc la réponse des routes)
 * reste la configuration dense normalisée. Seule la représentation en base
 * change — et avec elle la propriété qui manquait : une amélioration des
 * défauts versionnés reste visible partout où un prof n'a rien réécrit.
 */
async function saveHelpConfigToDb(config, actor = {}) {
  const normalized = normalizeHelpConfig(config);
  const override = buildStoredOverride(normalized, loadNormalizedDefaults());
  await execute(
    `INSERT INTO app_settings
      (\`key\`, scope, value_json, updated_by_user_type, updated_by_user_id, updated_at)
     VALUES (?, 'public', ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
      value_json = VALUES(value_json),
      updated_by_user_type = VALUES(updated_by_user_type),
      updated_by_user_id = VALUES(updated_by_user_id),
      updated_at = NOW()`,
    [HELP_REGISTRY_KEY, JSON.stringify(override), actor.userType || null, actor.userId || null],
  );
  return normalized;
}

module.exports = {
  HELP_REGISTRY_KEY,
  PANEL_IDS,
  MAP_CANVAS_HINT_KEYS,
  REALTIME_KEYS,
  loadDefaultHelpConfig,
  loadNormalizedDefaults,
  normalizeHelpConfig,
  buildHelpOverride,
  buildPublicHelpPayload,
  getHelpConfigFromDb,
  saveHelpConfigToDb,
  helpConfigSchema,
};
