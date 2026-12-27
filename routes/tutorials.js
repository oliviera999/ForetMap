const express = require('express');
const fs = require('fs');
const { queryAll, queryOne, execute, withTransaction } = require('../database');
const {
  authenticate,
  requirePermission,
  requireAuth,
  hasPermission,
} = require('../middleware/requireTeacher');
const asyncHandler = require('../lib/asyncHandler');
const { assertGatingSatisfiedForAcknowledge } = require('../lib/learningGatingAcknowledge');
const { loadLearnerLevelForRequest } = require('../lib/pedago/learnerLevel');
const learningLinks = require('../lib/pedago/learningLinks');
const { emitTasksChanged } = require('../lib/realtime');
const { saveBase64ToDisk, deleteFile } = require('../lib/uploads');
const { nowDbTimestamp } = require('../lib/shared/isoTimestamp');
const {
  resolveLocalTutorialFile,
  isAllowedSourceFilePath,
} = require('../lib/inlineLegacyTutorialHtml');
const {
  normalizeString,
  detectImageExtensionFromDataUrl,
  extractUploadsRelativePath,
  validateTutorialCoverImageUrl,
  normalizeIdArray,
  resolveLinkedTaskMapId,
  isValidHttpUrl,
  sanitizeSortOrder,
  slugify,
  htmlToPdfBuffer,
  injectTutorialViewIframeLinkScript,
  injectTutorialViewNoScriptRevealStyle,
  toPublicTutorialRow,
} = require('../lib/tutorialRouteHelpers');
const {
  createGlossaryEntriesByDepth,
  glossaryDepthMaxForLearner,
  glossaryDepthCacheKey,
  autolinkHtmlTextNodes,
  injectGlossaryAutolinkScript,
} = require('../lib/foretmapGlossaryAutolink');
const {
  scanTutosForImport,
  importMissingTutosFromFilesystem,
} = require('../lib/importTutosFromFilesystem');
const { logAudit } = require('../lib/auditLog');
const {
  fingerprintText,
  buildGlossaryIndexVersion,
  buildTutorialViewCacheKey,
  sharedTutorialViewCache,
  clearTutorialViewCache,
} = require('../lib/tutorialViewCache');
const { sanitizeTutorialViewHtml } = require('../lib/tutorialViewSanitize');
const { localizeTutorialExternalAssets } = require('../lib/tutorialViewExternalAssets');
const { getSettingValue } = require('../lib/settings');
const { queueNatureRewards } = require('../lib/rewards/hooks');
const { isModuleEnabled } = require('../lib/shared/moduleGate');
const { withoutReservedPlaces } = require('../lib/placeVisibility');
const { taskMapScopeCondition } = require('../lib/tasks/taskMapScope');

/** Incrémenter quand le pipeline d’enrichissement `/view` change (ex. CSS reveal). */
const TUTORIAL_VIEW_PIPELINE_VERSION = 'reveal-css-1';

let glossaryAutolinkCache = null;
let glossaryAutolinkCacheAt = 0;
let glossaryAutolinkVersion = '';
const GLOSSARY_AUTOLINK_TTL_MS = 5 * 60 * 1000;

/**
 * Index des termes du glossaire (TTL 5 min), accompagné d'une **version de contenu**.
 * La version est dérivée des lignes SQL, pas d'un compteur de rechargement : un
 * rafraîchissement TTL qui retrouve les mêmes termes conserve la même version, donc le
 * cache de sortie du HTML enrichi (`lib/tutorialViewCache.js`) reste valide.
 */
async function loadGlossaryAutolinkEntries() {
  const now = Date.now();
  if (glossaryAutolinkCache && now - glossaryAutolinkCacheAt < GLOSSARY_AUTOLINK_TTL_MS) {
    return { entriesFor: glossaryAutolinkCache, version: glossaryAutolinkVersion };
  }
  // `niveau` : profondeur du terme, pour l'index par palier (chantier collège, flux C2).
  const rows = await queryAll(
    `SELECT glossary_code, terme, variantes, niveau FROM glossary_terms WHERE statut = 'actif'`,
  );
  const version = buildGlossaryIndexVersion(rows);
  if (!glossaryAutolinkCache || version !== glossaryAutolinkVersion) {
    glossaryAutolinkCache = createGlossaryEntriesByDepth(rows);
    glossaryAutolinkVersion = version;
  }
  glossaryAutolinkCacheAt = now;
  return { entriesFor: glossaryAutolinkCache, version: glossaryAutolinkVersion };
}

/**
 * Profondeur maximale de glossaire liée dans le HTML d'un tutoriel (règle
 * `glossary_depth_max`). Seule une requête **authentifiée** est filtrée : l'aperçu en
 * iframe (`preview_url`) part sans jeton, et le rabattre sur le profil collège ferait perdre
 * au lycée ses auto-liens actuels. Sans compte : pas de filtre (comportement antérieur).
 * @param {import('express').Request} req
 * @returns {Promise<string|null>}
 */
async function tutorialGlossaryDepthMax(req) {
  if (!req?.auth?.userId) return null;
  return glossaryDepthMaxForLearner(await loadLearnerLevelForRequest(req));
}

/**
 * Calcul brut (CPU synchrone, ~100 ms sur une fiche de 30 ko) : à n'appeler qu'en cas de
 * miss. L'ASSAINISSEMENT vient d'abord (C5) : le HTML importé perd tout vecteur
 * d'exécution de script AVANT que l'application n'injecte les siens — l'ordre garantit
 * que seuls les scripts de l'application survivent dans la sortie.
 */
function enrichTutorialHtmlWithGlossary(html, entries) {
  const safe = sanitizeTutorialViewHtml(html);
  // Avant auto-liens : forcer la lisibilité des blocs masqués pour animation JS
  // (sandbox aperçu sans scripts — cf. injectTutorialViewNoScriptRevealStyle).
  const readable = injectTutorialViewNoScriptRevealStyle(safe);
  const linked = autolinkHtmlTextNodes(readable, entries);
  return injectGlossaryAutolinkScript(injectTutorialViewIframeLinkScript(linked));
}

/**
 * HTML enrichi servi par `GET /:id/view`, mémorisé par
 * (id, `updated_at`, version de l'index glossaire, empreinte du HTML source).
 * L'empreinte du HTML couvre les tutoriels à `updated_at` nul et ceux servis depuis
 * `source_file_path`, dont le fichier peut changer sans que la ligne SQL bouge.
 * Les téléchargements (`/download/html`, `/download/pdf`) servent volontairement le HTML
 * **non enrichi** : ils ne passent pas par ici.
 */
async function renderTutorialViewHtml(tutorial, html, depthMax = null) {
  const { entriesFor, version } = await loadGlossaryAutolinkEntries();
  const entries = entriesFor(depthMax);
  const key = buildTutorialViewCacheKey({
    tutorialId: tutorial.id,
    updatedAt: tutorial.updated_at,
    // Le palier entre dans la clé : une sortie lycée ne doit jamais servir un collégien.
    glossaryIndexVersion: `${TUTORIAL_VIEW_PIPELINE_VERSION}:${version}:${glossaryDepthCacheKey(depthMax)}`,
    htmlFingerprint: fingerprintText(html),
  });
  return sharedTutorialViewCache.getOrCompute(key, () =>
    enrichTutorialHtmlWithGlossary(html, entries),
  );
}

const { isPedagoModuleOpenFor, requirePedagoModuleOrManager } = require('../lib/pedagoModuleGate');

const router = express.Router();
const MAX_TUTORIAL_COVER_BYTES = 5 * 1024 * 1024;
const TUTORIAL_MANAGER_ROLES = new Set(['prof', 'admin']);
router.use(authenticate);

function canManageTutorials(req) {
  const perms = Array.isArray(req.auth?.permissions) ? req.auth.permissions : [];
  const roleSlug = String(req.auth?.roleSlug || '').toLowerCase();
  return perms.includes('tutorials.manage') && TUTORIAL_MANAGER_ROLES.has(roleSlug);
}

/** Vrai si chaque identifiant demandé existe dans `table` — une requête `IN (…)` par table. */
async function allIdsExist(table, ids) {
  if (ids.length === 0) return true;
  const placeholders = ids.map(() => '?').join(', ');
  const rows = await queryAll(`SELECT id FROM ${table} WHERE id IN (${placeholders})`, ids);
  const found = new Set(rows.map((r) => String(r.id)));
  return ids.every((id) => found.has(String(id)));
}

async function validateTutorialLocations(zoneIds, markerIds) {
  const z = normalizeIdArray(zoneIds);
  const m = normalizeIdArray(markerIds);
  // Deux requêtes groupées au lieu d'une par lieu (audit 2026-09-13 §2.3).
  if (!(await allIdsExist('zones', z))) return { error: 'Zone introuvable' };
  if (!(await allIdsExist('map_markers', m))) return { error: 'Repère introuvable' };
  return { zoneIds: z, markerIds: m };
}

async function getTutorialZoneIds(tutorialId) {
  const rows = await queryAll(
    'SELECT zone_id FROM tutorial_zones WHERE tutorial_id = ? ORDER BY zone_id',
    [tutorialId],
  );
  return rows.map((r) => String(r.zone_id).trim()).filter(Boolean);
}

async function getTutorialMarkerIds(tutorialId) {
  const rows = await queryAll(
    'SELECT marker_id FROM tutorial_markers WHERE tutorial_id = ? ORDER BY marker_id',
    [tutorialId],
  );
  return rows.map((r) => String(r.marker_id).trim()).filter(Boolean);
}

// `conn` = exécuteur SQL (par défaut le pool via `execute`) : passer `tx` pour rester dans une
// transaction (cf. `lib/speciesJunction.js`). Rétrocompatible : appelé sans `conn`, il utilise le pool.
async function replaceTutorialZonesMarkers(tutorialId, zoneIds, markerIds, conn = { execute }) {
  const tid = Number(tutorialId);
  if (!Number.isFinite(tid) || tid <= 0) return;
  const z = normalizeIdArray(zoneIds);
  const m = normalizeIdArray(markerIds);
  await conn.execute('DELETE FROM tutorial_zones WHERE tutorial_id = ?', [tid]);
  await conn.execute('DELETE FROM tutorial_markers WHERE tutorial_id = ?', [tid]);
  for (const zid of z) {
    await conn.execute('INSERT INTO tutorial_zones (tutorial_id, zone_id) VALUES (?, ?)', [
      tid,
      zid,
    ]);
  }
  for (const mid of m) {
    await conn.execute('INSERT INTO tutorial_markers (tutorial_id, marker_id) VALUES (?, ?)', [
      tid,
      mid,
    ]);
  }
}

async function fetchZonesForTutorials(tutorialIds) {
  const ids = [
    ...new Set(tutorialIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)),
  ];
  if (!ids.length) return new Map();
  const ph = ids.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tz.tutorial_id, z.id AS zone_id, z.name AS zone_name, z.map_id
       FROM tutorial_zones tz
       INNER JOIN zones z ON z.id = tz.zone_id
      WHERE tz.tutorial_id IN (${ph})
      ORDER BY z.name`,
    ids,
  );
  const map = new Map();
  for (const r of rows) {
    const tid = Number(r.tutorial_id);
    if (!map.has(tid)) map.set(tid, []);
    map.get(tid).push({ id: r.zone_id, name: r.zone_name, map_id: r.map_id });
  }
  return map;
}

async function fetchMarkersForTutorials(tutorialIds) {
  const ids = [
    ...new Set(tutorialIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)),
  ];
  if (!ids.length) return new Map();
  const ph = ids.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tm.tutorial_id, m.id AS marker_id, m.label AS marker_label, m.map_id
       FROM tutorial_markers tm
       INNER JOIN map_markers m ON m.id = tm.marker_id
      WHERE tm.tutorial_id IN (${ph})
      ORDER BY m.label`,
    ids,
  );
  const map = new Map();
  for (const r of rows) {
    const tid = Number(r.tutorial_id);
    if (!map.has(tid)) map.set(tid, []);
    map.get(tid).push({ id: r.marker_id, label: r.marker_label, map_id: r.map_id });
  }
  return map;
}

/** Cartes concernées par le tutoriel (tâches liées + zones/repères directs). Temps réel ciblé. */
async function mapIdsLinkedToTutorial(tutorialId) {
  const tid = Number(tutorialId);
  if (!Number.isFinite(tid)) return [];
  const rows = await queryAll(
    `SELECT DISTINCT x.map_id AS map_id FROM (
       SELECT t.map_id AS map_id FROM task_tutorials tt
       INNER JOIN tasks t ON t.id = tt.task_id
       WHERE tt.tutorial_id = ?
         AND t.map_id IS NOT NULL
         AND TRIM(COALESCE(t.map_id, '')) <> ''
       UNION
       SELECT z.map_id FROM tutorial_zones tzu
       INNER JOIN zones z ON z.id = tzu.zone_id
       WHERE tzu.tutorial_id = ?
         AND z.map_id IS NOT NULL
         AND TRIM(COALESCE(z.map_id, '')) <> ''
       UNION
       SELECT mk.map_id FROM tutorial_markers tzm
       INNER JOIN map_markers mk ON mk.id = tzm.marker_id
       WHERE tzm.tutorial_id = ?
         AND mk.map_id IS NOT NULL
         AND TRIM(COALESCE(mk.map_id, '')) <> ''
     ) x`,
    [tid, tid, tid],
  );
  return [...new Set(rows.map((r) => String(r.map_id).trim()).filter(Boolean))];
}

async function emitTutorialTasksChanged(reason, tutorialId) {
  const mapIds = await mapIdsLinkedToTutorial(tutorialId);
  const base = { reason, tutorialId };
  if (mapIds.length > 0) {
    for (const mapId of mapIds) {
      emitTasksChanged({ ...base, mapId });
    }
  } else {
    emitTasksChanged(base);
  }
}

/** Zones liées (N-N) pour résoudre la carte des tâches — aligné sur `routes/tasks.js`. */
async function fetchZonesForLinkedTasks(taskIds) {
  if (!taskIds.length) return new Map();
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tz.task_id, z.id AS zone_id, z.name AS zone_name, z.map_id
       FROM task_zones tz
       INNER JOIN zones z ON z.id = tz.zone_id
      WHERE tz.task_id IN (${ph})
      ORDER BY z.name`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    m.get(r.task_id).push({ id: r.zone_id, name: r.zone_name, map_id: r.map_id });
  }
  return m;
}

async function fetchMarkersForLinkedTasks(taskIds) {
  if (!taskIds.length) return new Map();
  const ph = taskIds.map(() => '?').join(',');
  const rows = await queryAll(
    `SELECT tm.task_id, m.id AS marker_id, m.label AS marker_label, m.map_id
       FROM task_markers tm
       INNER JOIN map_markers m ON m.id = tm.marker_id
      WHERE tm.task_id IN (${ph})
      ORDER BY m.label`,
    taskIds,
  );
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.task_id)) m.set(r.task_id, []);
    m.get(r.task_id).push({ id: r.marker_id, label: r.marker_label, map_id: r.map_id });
  }
  return m;
}

async function uniqueSlug(baseSlug, excludeId = null) {
  let candidate = baseSlug || 'tuto';
  let i = 2;
  while (true) {
    const row = await queryOne('SELECT id FROM tutorials WHERE slug = ? LIMIT 1', [candidate]);
    if (!row || (excludeId != null && Number(row.id) === Number(excludeId))) return candidate;
    candidate = `${baseSlug}-${i}`;
    i += 1;
  }
}

async function loadTutorialHtml(tutorial) {
  if (tutorial.html_content && String(tutorial.html_content).trim()) {
    const content = String(tutorial.html_content);
    const hasHtmlTag = /<html[\s>]/i.test(content);
    if (hasHtmlTag) return content;
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${tutorial.title}</title></head><body>${content}</body></html>`;
  }
  if (tutorial.source_file_path) {
    const abs = resolveLocalTutorialFile(tutorial.source_file_path);
    if (!abs || !fs.existsSync(abs)) return null;
    return fs.readFileSync(abs, 'utf8');
  }
  return null;
}

/**
 * Colonnes exposées par `toPublicTutorialRow` — **`html_content` en est absent**.
 *
 * La liste et la fiche (hors `include_content=1`) faisaient un `SELECT t.*` : le LONGTEXT
 * de chaque fiche (25 à 32 ko pour les contenus du dépôt) était lu depuis MySQL et alloué
 * côté Node à chaque appel, pour être jeté au moment de la sérialisation. Sur mutualisé,
 * la mémoire est le premier critère d'arrêt forcé du process.
 */
/** Tâches liées à un tutoriel, hors archives : le même compte que la liste publique. */
async function countLinkedTasks(tutorialId) {
  const row = await queryOne(
    `SELECT COUNT(*) AS c FROM task_tutorials tt
      INNER JOIN tasks t ON t.id = tt.task_id AND t.archived_at IS NULL
      WHERE tt.tutorial_id = ?`,
    [tutorialId],
  );
  return Number(row?.c) || 0;
}

const TUTORIAL_PUBLIC_COLUMNS = `t.id, t.title, t.slug, t.type, t.summary, t.cover_image_url,
       t.source_url, t.source_file_path, t.is_active, t.sort_order, t.created_at, t.updated_at`;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const includeInactiveRequested = String(req.query.include_inactive || '') === '1';
    if (includeInactiveRequested && !canManageTutorials(req)) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    // Module éteint : liste vide plutôt que 503. L'application la relit à chaque cycle, et un 5xx
    // y lèverait à tort le bandeau « serveur indisponible ».
    if (!(await isPedagoModuleOpenFor('tutorials', req.auth))) return res.json([]);
    const includeInactive = includeInactiveRequested && canManageTutorials(req);
    const where = includeInactive ? '' : 'WHERE t.is_active = 1';
    const rows = await queryAll(
      `SELECT ${TUTORIAL_PUBLIC_COLUMNS}, COUNT(lt.id) AS linked_tasks_count
       FROM tutorials t
       LEFT JOIN task_tutorials tt ON tt.tutorial_id = t.id
       LEFT JOIN tasks lt ON lt.id = tt.task_id AND lt.archived_at IS NULL
       ${where}
       GROUP BY t.id
       ORDER BY t.sort_order ASC, t.title ASC`,
    );
    const tids = rows.map((r) => Number(r.id)).filter((n) => Number.isFinite(n) && n > 0);
    const zMap = await fetchZonesForTutorials(tids);
    const mMap = await fetchMarkersForTutorials(tids);
    res.json(
      await withoutReservedPlaces(
        req.auth,
        rows.map((r) => {
          const id = Number(r.id);
          return toPublicTutorialRow(r, zMap.get(id) || [], mMap.get(id) || []);
        }),
      ),
    );
  }),
);

/** Identifiants des tutoriels que l’utilisateur connecté a marqués comme lus (engagement). */
router.get(
  '/me/read-ids',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    if (userId == null || userId === '') {
      return res.status(403).json({ error: 'Profil utilisateur invalide' });
    }
    const rows = await queryAll(
      'SELECT tutorial_id FROM user_tutorial_reads WHERE user_id = ? ORDER BY tutorial_id ASC',
      [String(userId)],
    );
    res.json({
      tutorial_ids: rows.map((r) => Number(r.tutorial_id)).filter((n) => Number.isFinite(n)),
    });
  }),
);

// Module éteint : tout ce qui suit (fiche, affichage, téléchargements, accusé de lecture…) n'est
// ouvert qu'à qui gère les tutoriels.
router.use(requirePedagoModuleOrManager('tutorials', 'Tutoriels désactivés'));

/** Scan des fiches HTML du dossier `tutos/` : détecte celles absentes de la BDD. */
router.get(
  '/import/scan',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const report = await scanTutosForImport({ queryAll, queryOne, execute });
    res.json({ report });
  }),
);

/** Importe en BDD les fiches `tutos/*.html` pas encore présentes (`dryRun` optionnel). */
router.post(
  '/import/files',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const dryRun = !!req.body?.dryRun;
    const report = await importMissingTutosFromFilesystem(
      { queryAll, queryOne, execute },
      { dryRun },
    );
    if (!dryRun && report.totals.imported > 0) {
      clearTutorialViewCache();
      for (const item of report.items) {
        if (item.status === 'imported' && item.tutorial_id) {
          await emitTutorialTasksChanged('tutorial_create', Number(item.tutorial_id));
        }
      }
    }
    res.json({ report });
  }),
);

/**
 * Enregistre l’engagement « j’ai lu et compris » pour un tutoriel actif.
 * Corps JSON : { "confirm": true } (obligatoire).
 */
router.post(
  '/:id/acknowledge-read',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!req.body || req.body.confirm !== true) {
      return res.status(400).json({ error: 'Confirmation explicite requise (confirm: true)' });
    }
    const userId = req.auth.userId;
    if (userId == null || userId === '') {
      return res.status(403).json({ error: 'Profil utilisateur invalide' });
    }
    const tid = Number(req.params.id);
    if (!Number.isFinite(tid) || tid <= 0) {
      return res.status(400).json({ error: 'Identifiant de tutoriel invalide' });
    }
    const tutorial = await queryOne('SELECT id FROM tutorials WHERE id = ? AND is_active = 1', [
      tid,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });

    const existingRead = await queryOne(
      'SELECT tutorial_id FROM user_tutorial_reads WHERE user_id = ? AND tutorial_id = ? LIMIT 1',
      [String(userId), tid],
    );
    const gating = await assertGatingSatisfiedForAcknowledge(
      { queryAll, queryOne, execute },
      {
        product: 'fm',
        resourceType: 'tutorial',
        resourceRef: String(tid),
        userId,
        skipGating: !!existingRead,
        learnerLevel: await loadLearnerLevelForRequest(req),
      },
    );
    if (!gating.ok) {
      return res.status(gating.status || 403).json({
        error: gating.error,
        missing_question_codes: gating.missing_question_codes || [],
        cooldown: gating.cooldown,
      });
    }

    const now = nowDbTimestamp();
    await execute(
      `INSERT INTO user_tutorial_reads (user_id, tutorial_id, acknowledged_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE acknowledged_at = VALUES(acknowledged_at)`,
      [String(userId), tid, now],
    );
    queueNatureRewards(String(userId), { type: 'tutorial', ref: String(tid) });
    res.json({ success: true, tutorial_id: tid, acknowledged_at: now });
  }),
);

/**
 * Tâches associées au tutoriel (`task_tutorials`), avec carte et indice de lieu.
 * Query : `include_inactive=1` pour un tutoriel archivé (gestionnaires uniquement).
 */
router.get(
  '/:id/linked-tasks',
  asyncHandler(async (req, res) => {
    const tid = Number(req.params.id);
    if (!Number.isFinite(tid) || tid <= 0) {
      return res.status(400).json({ error: 'Identifiant de tutoriel invalide' });
    }
    const includeInactive =
      String(req.query.include_inactive || '') === '1' && canManageTutorials(req);
    const tutorial = await queryOne(
      includeInactive
        ? 'SELECT id FROM tutorials WHERE id = ?'
        : 'SELECT id FROM tutorials WHERE id = ? AND is_active = 1',
      [tid],
    );
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });

    const mapScope = await taskMapScopeCondition(req.auth);
    const taskRows = await queryAll(
      `SELECT t.id, t.title, t.status, t.map_id
       FROM task_tutorials tt
       INNER JOIN tasks t ON t.id = tt.task_id
      WHERE tt.tutorial_id = ? AND t.archived_at IS NULL${mapScope ? ` AND ${mapScope.sql}` : ''}
      ORDER BY t.title ASC`,
      [tid, ...(mapScope?.params || [])],
    );
    const taskIds = taskRows.map((r) => r.id);
    const [zm, mm] = await Promise.all([
      fetchZonesForLinkedTasks(taskIds),
      fetchMarkersForLinkedTasks(taskIds),
    ]);

    const cited = taskRows.map((t) => {
      const zl = zm.get(t.id) || [];
      const ml = mm.get(t.id) || [];
      const map_id = resolveLinkedTaskMapId(t, zl, ml);
      return { task: t, map_id, zones_linked: zl, markers_linked: ml };
    });
    const items = (await withoutReservedPlaces(req.auth, cited)).map((row) => {
      const { task: t, map_id } = row;
      const zoneFirst = row.zones_linked[0]?.name || null;
      const markerFirst = row.markers_linked[0]?.label || null;
      return {
        id: t.id,
        title: t.title,
        status: t.status,
        map_id,
        location_hint: zoneFirst || markerFirst || null,
      };
    });

    const mapIds = [...new Set(items.map((i) => i.map_id).filter(Boolean))];
    let labelByMap = {};
    if (mapIds.length) {
      const ph = mapIds.map(() => '?').join(',');
      const mrows = await queryAll(`SELECT id, label FROM maps WHERE id IN (${ph})`, mapIds);
      labelByMap = Object.fromEntries(mrows.map((r) => [r.id, r.label]));
    }
    const linkedTasks = items.map((i) => ({
      ...i,
      map_label: i.map_id && labelByMap[i.map_id] ? labelByMap[i.map_id] : null,
    }));
    res.json({ tasks: linkedTasks });
  }),
);

/**
 * Lecture inverse du lien clé ↔ tutoriel (`id_key_tutorials`, migration
 * `id_keys_credits_chemins_tutoriels`) : les clés de détermination qui proposent ce tutoriel
 * « avant de commencer », dans l'ordre des titres. Même visibilité que `GET /api/id-keys` :
 * clés publiées seulement ; brouillons compris pour `id_keys.manage`. Module des clés éteint
 * (`ui.modules.id_keys_enabled`) : liste vide, sauf pour le gestionnaire (`lib/pedagoModuleGate.js`).
 */
async function fetchLinkedIdKeys(req, tutorialId) {
  const manager = hasPermission(req.auth, 'id_keys.manage');
  if (!manager && !(await isModuleEnabled('foret', 'id_keys'))) return [];
  const rows = await queryAll(
    `SELECT k.id, k.slug, k.title, k.is_published
       FROM id_key_tutorials kt
       JOIN id_keys k ON k.id = kt.key_id
      WHERE kt.tutorial_id = ?${manager ? '' : ' AND k.is_published = 1'}
      ORDER BY k.title ASC, k.id ASC`,
    [tutorialId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    slug: r.slug,
    title: r.title,
    is_published: Boolean(r.is_published),
  }));
}

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const includeContent = String(req.query.include_content || '') === '1';
    const includeInactiveRequested = String(req.query.include_inactive || '') === '1';
    if (includeInactiveRequested && !canManageTutorials(req)) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const includeInactive = includeInactiveRequested && canManageTutorials(req);
    const row = await queryOne(
      `SELECT ${TUTORIAL_PUBLIC_COLUMNS}${includeContent ? ', t.html_content' : ''},
              COUNT(lt.id) AS linked_tasks_count
       FROM tutorials t
       LEFT JOIN task_tutorials tt ON tt.tutorial_id = t.id
       LEFT JOIN tasks lt ON lt.id = tt.task_id AND lt.archived_at IS NULL
      WHERE t.id = ?
      GROUP BY t.id`,
      [req.params.id],
    );
    if (!row || (!includeInactive && Number(row.is_active) !== 1)) {
      return res.status(404).json({ error: 'Tutoriel introuvable' });
    }
    const tid = Number(row.id);
    const zMap = await fetchZonesForTutorials([tid]);
    const mMap = await fetchMarkersForTutorials([tid]);
    const [out] = await withoutReservedPlaces(req.auth, [
      toPublicTutorialRow(row, zMap.get(tid) || [], mMap.get(tid) || []),
    ]);
    if (includeContent) out.html_content = row.html_content || null;
    out.linked_id_keys = await fetchLinkedIdKeys(req, tid);
    res.json(out);
  }),
);

router.post(
  '/',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const title = normalizeString(req.body.title);
    const type = normalizeString(req.body.type || 'html').toLowerCase();
    const summary = normalizeString(req.body.summary);
    let coverImageUrl = null;
    if (Object.prototype.hasOwnProperty.call(req.body, 'cover_image_url')) {
      coverImageUrl = normalizeString(req.body.cover_image_url) || null;
      const coverErr = validateTutorialCoverImageUrl(coverImageUrl || '');
      if (coverErr) return res.status(400).json({ error: coverErr });
    }
    let htmlContent = req.body.html_content != null ? String(req.body.html_content) : null;
    const sourceUrl = normalizeString(req.body.source_url) || null;
    let sourceFilePath = normalizeString(req.body.source_file_path) || null;
    const sortOrder = sanitizeSortOrder(req.body.sort_order);

    if (!title) return res.status(400).json({ error: 'Titre requis' });
    if (!['html', 'link', 'pdf'].includes(type))
      return res.status(400).json({ error: 'Type invalide' });

    if (type === 'link' && !isValidHttpUrl(sourceUrl)) {
      return res.status(400).json({ error: 'URL du tutoriel invalide' });
    }
    if (type === 'html') {
      const hasHtml = !!(htmlContent && htmlContent.trim());
      const hasFile = !!sourceFilePath;
      if (!hasHtml && !hasFile) {
        return res.status(400).json({ error: 'Un contenu HTML ou un fichier source est requis' });
      }
      if (hasFile && !hasHtml) {
        if (!isAllowedSourceFilePath(sourceFilePath)) {
          return res.status(400).json({ error: 'Chemin de fichier source non autorisé' });
        }
        const abs = resolveLocalTutorialFile(sourceFilePath);
        if (!abs || !fs.existsSync(abs)) {
          return res.status(400).json({ error: 'Fichier source introuvable' });
        }
        try {
          htmlContent = fs.readFileSync(abs, 'utf8');
        } catch (_) {
          return res.status(400).json({ error: 'Lecture du fichier source impossible' });
        }
        sourceFilePath = null;
      }
    }
    if (sourceFilePath && !isAllowedSourceFilePath(sourceFilePath)) {
      return res.status(400).json({ error: 'Chemin de fichier source non autorisé' });
    }

    // Valider les lieux AVANT l'INSERT : sinon une validation en échec répond 400
    // en laissant un tutoriel orphelin actif en base (cf. PUT /:id qui valide avant).
    const hasLocations =
      Object.prototype.hasOwnProperty.call(req.body, 'zone_ids') ||
      Object.prototype.hasOwnProperty.call(req.body, 'marker_ids');
    let loc = null;
    if (hasLocations) {
      const zIds = Object.prototype.hasOwnProperty.call(req.body, 'zone_ids')
        ? normalizeIdArray(req.body.zone_ids)
        : [];
      const mIds = Object.prototype.hasOwnProperty.call(req.body, 'marker_ids')
        ? normalizeIdArray(req.body.marker_ids)
        : [];
      loc = await validateTutorialLocations(zIds, mIds);
      if (loc.error) return res.status(400).json({ error: loc.error });
    }

    const baseSlug = slugify(req.body.slug || title);
    const slug = await uniqueSlug(baseSlug);
    const now = nowDbTimestamp();
    // Atomicité : INSERT tutoriel + liens zones/repères dans une seule transaction (§2.5 audit).
    // Les validations 400/403/404 ci-dessus restent hors transaction, à l'identique.
    const createdId = await withTransaction(async (tx) => {
      const result = await tx.execute(
        `INSERT INTO tutorials
      (title, slug, type, summary, cover_image_url, html_content, source_url, source_file_path, is_active, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          title,
          slug,
          type,
          summary || null,
          coverImageUrl,
          htmlContent,
          sourceUrl,
          sourceFilePath,
          sortOrder,
          now,
          now,
        ],
      );
      const newId = result.insertId;
      if (loc) {
        await replaceTutorialZonesMarkers(newId, loc.zoneIds, loc.markerIds, tx);
      }
      return newId;
    });
    clearTutorialViewCache();
    const created = await queryOne('SELECT * FROM tutorials WHERE id = ?', [createdId]);
    const zMap = await fetchZonesForTutorials([createdId]);
    const mMap = await fetchMarkersForTutorials([createdId]);
    await emitTutorialTasksChanged('tutorial_create', createdId);
    await logAudit('create_tutorial', 'tutorial', createdId, title, {
      req,
      payload: { type, slug },
    });
    res
      .status(201)
      .json(
        toPublicTutorialRow(
          { ...created, linked_tasks_count: 0 },
          zMap.get(createdId) || [],
          mMap.get(createdId) || [],
        ),
      );
  }),
);

router.post(
  '/:id/cover-photo-upload',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const tid = Number(req.params.id);
    if (!Number.isFinite(tid) || tid <= 0) {
      return res.status(400).json({ error: 'Identifiant de tutoriel invalide' });
    }
    const tutorial = await queryOne('SELECT * FROM tutorials WHERE id = ?', [tid]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });

    const imageData = normalizeString(req.body?.imageData);
    if (!imageData) return res.status(400).json({ error: 'Image requise' });

    const ext = detectImageExtensionFromDataUrl(imageData);
    if (!ext) {
      return res.status(400).json({ error: 'Format image invalide (png/jpg/webp/gif/bmp/avif)' });
    }
    const base64Payload = imageData.includes(',') ? imageData.split(',')[1] : imageData;
    const bytes = Buffer.byteLength(base64Payload, 'base64');
    if (bytes > MAX_TUTORIAL_COVER_BYTES) {
      return res.status(400).json({ error: 'Image trop lourde (max 5 Mo)' });
    }

    const relativePath = `tutorials/${tid}/cover-${Date.now()}.${ext}`;
    await saveBase64ToDisk(relativePath, imageData);
    const publicUrl = `/uploads/${relativePath}`;

    const previousRelativePath = extractUploadsRelativePath(tutorial.cover_image_url);
    if (previousRelativePath && previousRelativePath !== relativePath) {
      deleteFile(previousRelativePath);
    }

    const now = nowDbTimestamp();
    await execute('UPDATE tutorials SET cover_image_url = ?, updated_at = ? WHERE id = ?', [
      publicUrl,
      now,
      tid,
    ]);
    clearTutorialViewCache();
    const updated = await queryOne('SELECT * FROM tutorials WHERE id = ?', [tid]);
    const linkedTasksCount = await countLinkedTasks(tid);
    const zMap = await fetchZonesForTutorials([tid]);
    const mMap = await fetchMarkersForTutorials([tid]);
    await emitTutorialTasksChanged('tutorial_update', tid);
    res.json({
      url: publicUrl,
      tutorial: toPublicTutorialRow(
        { ...updated, linked_tasks_count: linkedTasksCount },
        zMap.get(tid) || [],
        mMap.get(tid) || [],
      ),
    });
  }),
);

router.put(
  '/reorder',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const rawIds = Array.isArray(req.body.tutorial_ids) ? req.body.tutorial_ids : [];
    const seen = new Set();
    const normalized = [];
    for (const v of rawIds) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) {
        return res.status(400).json({ error: 'Identifiants de tutoriels invalides' });
      }
      if (seen.has(n)) {
        return res.status(400).json({ error: 'Chaque tutoriel ne doit apparaître qu’une fois' });
      }
      seen.add(n);
      normalized.push(n);
    }

    const allRows = await queryAll('SELECT id FROM tutorials');
    const allIds = new Set(allRows.map((r) => Number(r.id)));
    if (normalized.length !== allIds.size) {
      return res.status(400).json({
        error: 'La liste doit contenir tous les tutoriels exactement une fois',
      });
    }
    for (const id of normalized) {
      if (!allIds.has(id)) {
        return res.status(400).json({ error: 'Tutoriel inconnu' });
      }
    }

    const now = nowDbTimestamp();
    await withTransaction(async (tx) => {
      for (let i = 0; i < normalized.length; i += 1) {
        await tx.execute('UPDATE tutorials SET sort_order = ?, updated_at = ? WHERE id = ?', [
          i,
          now,
          normalized[i],
        ]);
      }
    });
    // `reorder` réécrit `updated_at` de tous les tutoriels : toutes les clés de cache
    // deviennent orphelines, autant les libérer tout de suite.
    clearTutorialViewCache();

    res.json({ success: true });
  }),
);

router.put(
  '/:id',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const existing = await queryOne('SELECT * FROM tutorials WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Tutoriel introuvable' });

    const nextTitle = req.body.title != null ? normalizeString(req.body.title) : existing.title;
    const nextType =
      req.body.type != null ? normalizeString(req.body.type).toLowerCase() : existing.type;
    const nextSummary =
      req.body.summary != null ? normalizeString(req.body.summary) : existing.summary || '';
    let nextCoverImageUrl = existing.cover_image_url || null;
    if (Object.prototype.hasOwnProperty.call(req.body, 'cover_image_url')) {
      nextCoverImageUrl = normalizeString(req.body.cover_image_url) || null;
      const coverErr = validateTutorialCoverImageUrl(nextCoverImageUrl || '');
      if (coverErr) return res.status(400).json({ error: coverErr });
    }
    let nextHtml =
      req.body.html_content !== undefined
        ? req.body.html_content != null
          ? String(req.body.html_content)
          : null
        : existing.html_content;
    const nextSourceUrl =
      req.body.source_url !== undefined
        ? normalizeString(req.body.source_url) || null
        : existing.source_url;
    let nextSourceFilePath =
      req.body.source_file_path !== undefined
        ? normalizeString(req.body.source_file_path) || null
        : existing.source_file_path;
    const nextSortOrder =
      req.body.sort_order !== undefined
        ? sanitizeSortOrder(req.body.sort_order)
        : existing.sort_order;
    const nextIsActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    if (!nextTitle) return res.status(400).json({ error: 'Titre requis' });
    if (!['html', 'link', 'pdf'].includes(nextType))
      return res.status(400).json({ error: 'Type invalide' });
    if (nextType === 'link' && !isValidHttpUrl(nextSourceUrl)) {
      return res.status(400).json({ error: 'URL du tutoriel invalide' });
    }
    if (nextType === 'html') {
      const hasH = !!(nextHtml && String(nextHtml).trim());
      const hasF = !!nextSourceFilePath;
      if (!hasH && !hasF) {
        return res.status(400).json({ error: 'Un contenu HTML ou un fichier source est requis' });
      }
      if (hasF && !hasH) {
        if (!isAllowedSourceFilePath(nextSourceFilePath)) {
          return res.status(400).json({ error: 'Chemin de fichier source non autorisé' });
        }
        const abs = resolveLocalTutorialFile(nextSourceFilePath);
        if (!abs || !fs.existsSync(abs)) {
          return res.status(400).json({ error: 'Fichier source introuvable' });
        }
        try {
          nextHtml = fs.readFileSync(abs, 'utf8');
        } catch (_) {
          return res.status(400).json({ error: 'Lecture du fichier source impossible' });
        }
        nextSourceFilePath = null;
      }
    }
    if (nextSourceFilePath && !isAllowedSourceFilePath(nextSourceFilePath)) {
      return res.status(400).json({ error: 'Chemin de fichier source non autorisé' });
    }

    let nextSlug = existing.slug;
    if (req.body.slug !== undefined || req.body.title !== undefined) {
      nextSlug = await uniqueSlug(slugify(req.body.slug || nextTitle), existing.id);
    }

    const existingId = Number(existing.id);
    let nextZoneIds;
    if (Object.prototype.hasOwnProperty.call(req.body, 'zone_ids')) {
      nextZoneIds = normalizeIdArray(req.body.zone_ids);
    } else {
      nextZoneIds = await getTutorialZoneIds(existingId);
    }
    let nextMarkerIds;
    if (Object.prototype.hasOwnProperty.call(req.body, 'marker_ids')) {
      nextMarkerIds = normalizeIdArray(req.body.marker_ids);
    } else {
      nextMarkerIds = await getTutorialMarkerIds(existingId);
    }
    const loc = await validateTutorialLocations(nextZoneIds, nextMarkerIds);
    if (loc.error) return res.status(400).json({ error: loc.error });

    const prevCoverNorm = normalizeString(existing.cover_image_url);
    const nextCoverNorm = normalizeString(nextCoverImageUrl);
    if (prevCoverNorm && prevCoverNorm !== nextCoverNorm) {
      const rel = extractUploadsRelativePath(existing.cover_image_url);
      if (rel) deleteFile(rel);
    }

    const now = nowDbTimestamp();
    await execute(
      `UPDATE tutorials
        SET title = ?, slug = ?, type = ?, summary = ?, cover_image_url = ?, html_content = ?, source_url = ?, source_file_path = ?,
            is_active = ?, sort_order = ?, updated_at = ?
      WHERE id = ?`,
      [
        nextTitle,
        nextSlug,
        nextType,
        nextSummary || null,
        nextCoverImageUrl,
        nextHtml,
        nextSourceUrl,
        nextSourceFilePath,
        nextIsActive,
        nextSortOrder,
        now,
        req.params.id,
      ],
    );
    await replaceTutorialZonesMarkers(existingId, loc.zoneIds, loc.markerIds);
    clearTutorialViewCache();
    const updated = await queryOne('SELECT * FROM tutorials WHERE id = ?', [req.params.id]);
    const linkedTasksCount = await countLinkedTasks(req.params.id);
    const zMap = await fetchZonesForTutorials([existingId]);
    const mMap = await fetchMarkersForTutorials([existingId]);
    await emitTutorialTasksChanged('tutorial_update', existingId);
    await logAudit('update_tutorial', 'tutorial', existingId, nextTitle, {
      req,
      payload: { type: nextType },
    });
    res.json(
      toPublicTutorialRow(
        { ...updated, linked_tasks_count: linkedTasksCount },
        zMap.get(existingId) || [],
        mMap.get(existingId) || [],
      ),
    );
  }),
);

router.delete(
  '/:id',
  requirePermission('tutorials.manage'),
  asyncHandler(async (req, res) => {
    if (!canManageTutorials(req)) return res.status(403).json({ error: 'Permission insuffisante' });
    const existing = await queryOne('SELECT id FROM tutorials WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Tutoriel introuvable' });
    await execute('UPDATE tutorials SET is_active = 0, updated_at = ? WHERE id = ?', [
      nowDbTimestamp(),
      req.params.id,
    ]);
    clearTutorialViewCache();
    await emitTutorialTasksChanged('tutorial_delete', Number(req.params.id));
    await logAudit(
      'delete_tutorial',
      'tutorial',
      req.params.id,
      `Désactivation tutoriel ${req.params.id}`,
      { req, payload: { soft: true } },
    );
    res.json({ success: true });
  }),
);

/**
 * GET /api/tutorials/:id/reads — qui a marqué le tutoriel « lu et compris »
 * (`user_tutorial_reads`). Ouverte à `tutorials.manage` **ou** `stats.read.all`.
 *
 * Toujours : nombre de lectures, première et dernière date, et la répartition par groupe
 * actif (lecteurs / effectif élève du groupe). La **liste nominative** des lecteurs n'est
 * renvoyée qu'avec `stats.read.all` (lecture des statistiques de tous les élèves) ; sinon,
 * agrégats seuls (`nominative: false`). Les tutoriels archivés restent consultables.
 */
router.get(
  '/:id/reads',
  requireAuth,
  asyncHandler(async (req, res) => {
    const perms = Array.isArray(req.auth?.permissions) ? req.auth.permissions : [];
    const canReadAll = perms.includes('stats.read.all');
    if (!canReadAll && !perms.includes('tutorials.manage')) {
      return res.status(403).json({ error: 'Permission insuffisante' });
    }
    const tid = Number(req.params.id);
    if (!Number.isInteger(tid) || tid <= 0) {
      return res.status(400).json({ error: 'Identifiant de tutoriel invalide' });
    }
    const tutorial = await queryOne('SELECT id, title, is_active FROM tutorials WHERE id = ?', [
      tid,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });

    const totals = await queryOne(
      `SELECT COUNT(*) AS total,
              SUM(u.user_type = 'student') AS students,
              MIN(r.acknowledged_at) AS first_read_at,
              MAX(r.acknowledged_at) AS last_read_at
         FROM user_tutorial_reads r
         INNER JOIN users u ON u.id = r.user_id
        WHERE r.tutorial_id = ?`,
      [tid],
    );
    const byGroup = await queryAll(
      `SELECT g.id AS group_id, g.name AS group_name, g.kind,
              COUNT(DISTINCT gm.user_id) AS members,
              COUNT(DISTINCT r.user_id) AS readers
         FROM \`groups\` g
         INNER JOIN group_members gm ON gm.group_id = g.id AND gm.user_type = 'student'
         LEFT JOIN user_tutorial_reads r ON r.user_id = gm.user_id AND r.tutorial_id = ?
        WHERE g.is_active = 1
        GROUP BY g.id, g.name, g.kind
       HAVING readers > 0
        ORDER BY readers DESC, g.name ASC`,
      [tid],
    );
    const out = {
      tutorial_id: tid,
      title: tutorial.title,
      is_active: Number(tutorial.is_active) === 1,
      total_reads: Number(totals?.total || 0),
      student_reads: Number(totals?.students || 0),
      first_read_at: totals?.first_read_at || null,
      last_read_at: totals?.last_read_at || null,
      by_group: byGroup.map((g) => {
        const members = Number(g.members || 0);
        const readers = Number(g.readers || 0);
        return {
          group_id: g.group_id,
          group_name: g.group_name,
          kind: g.kind,
          members,
          readers,
          read_rate_percent: members ? Math.round((readers * 1000) / members) / 10 : 0,
        };
      }),
      nominative: canReadAll,
    };
    if (canReadAll) {
      const readers = await queryAll(
        `SELECT r.user_id, u.user_type, r.acknowledged_at,
                COALESCE(NULLIF(u.display_name, ''),
                         NULLIF(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')), ''),
                         u.pseudo, u.id) AS display_name
           FROM user_tutorial_reads r
           INNER JOIN users u ON u.id = r.user_id
          WHERE r.tutorial_id = ?
          ORDER BY r.acknowledged_at DESC
          LIMIT 2000`,
        [tid],
      );
      out.readers = readers.map((r) => ({
        user_id: r.user_id,
        user_type: r.user_type,
        display_name: r.display_name,
        acknowledged_at: r.acknowledged_at,
      }));
    }
    res.json(out);
  }),
);

router.get(
  '/:id/glossary-terms',
  asyncHandler(async (req, res) => {
    const tutorialId = Number(req.params.id);
    if (!Number.isInteger(tutorialId) || tutorialId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide' });
    }
    const tutorial = await queryOne('SELECT id FROM tutorials WHERE id = ? AND is_active = 1', [
      tutorialId,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });
    const terms = await queryAll(
      `SELECT g.glossary_code, g.terme, g.variantes, g.categorie, g.niveau, g.definition_courte
         FROM glossary_term_tutorials gtt
         JOIN glossary_terms g ON g.glossary_code = gtt.glossary_code
        WHERE gtt.tutorial_id = ? AND g.statut = 'actif'
        ORDER BY g.terme ASC`,
      [tutorialId],
    );
    return res.json({ tutorialId, terms });
  }),
);

router.get(
  '/:id/quiz-questions',
  asyncHandler(async (req, res) => {
    const tutorialId = Number(req.params.id);
    if (!Number.isInteger(tutorialId) || tutorialId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide' });
    }
    const tutorial = await queryOne('SELECT id FROM tutorials WHERE id = ? AND is_active = 1', [
      tutorialId,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });
    // Source unique `resource_question_links` (migration 300) : liens approuvés du tutoriel.
    const questions = await learningLinks.listQuestionsForResource(
      { queryAll },
      { resourceType: 'tutorial', resourceRef: tutorialId, audience: 'sheet' },
    );
    return res.json({ tutorialId, questions });
  }),
);

router.get(
  '/:id/download/html',
  asyncHandler(async (req, res) => {
    const tutorial = await queryOne('SELECT * FROM tutorials WHERE id = ? AND is_active = 1', [
      req.params.id,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });
    const html = await loadTutorialHtml(tutorial);
    if (!html)
      return res
        .status(400)
        .json({ error: 'Ce tutoriel ne possède pas de contenu HTML téléchargeable' });
    const filename = `${tutorial.slug || 'tutoriel'}.html`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(html);
  }),
);

router.get(
  '/:id/view',
  asyncHandler(async (req, res) => {
    const tutorial = await queryOne('SELECT * FROM tutorials WHERE id = ? AND is_active = 1', [
      req.params.id,
    ]);
    if (!tutorial) return res.status(404).send('Tutoriel introuvable');
    const html = await loadTutorialHtml(tutorial);
    if (!html) return res.status(400).send('Aucun contenu HTML');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const externalAssetsMode = await getSettingValue('privacy.external_assets_mode', 'local');
    res.send(
      localizeTutorialExternalAssets(
        await renderTutorialViewHtml(tutorial, html, await tutorialGlossaryDepthMax(req)),
        externalAssetsMode === 'external' ? 'external' : 'local',
      ),
    );
  }),
);

router.get(
  '/:id/download/pdf',
  asyncHandler(async (req, res) => {
    const tutorial = await queryOne('SELECT * FROM tutorials WHERE id = ? AND is_active = 1', [
      req.params.id,
    ]);
    if (!tutorial) return res.status(404).json({ error: 'Tutoriel introuvable' });
    const html = await loadTutorialHtml(tutorial);
    if (!html)
      return res
        .status(400)
        .json({ error: 'Génération PDF disponible uniquement pour les tutoriels HTML' });
    const pdfBuffer = await htmlToPdfBuffer(tutorial.title, html);
    const filename = `${tutorial.slug || 'tutoriel'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  }),
);

module.exports = router;
