'use strict';

/**
 * Logique pure de `routes/tasks.js` (O10) : normalisations de payload, validations de
 * champs, transformations lignes SQL → objets publics des tâches, calculs de dates.
 * Aucune I/O directe, aucun accès req/res/DB.
 */

const { asTrimmedString } = require('./shared/stringHelpers');
const { normalizeOptionalString } = require('./shared/httpHelpers');
const { isSafePublicTaskImageRelativePath } = require('./uploadsPublicUrls');
const { signUploadUrl } = require('./uploadsSignedUrls');
const { normalizeTaskStatusForRead } = require('./taskStatusRecalc');

const ALLOWED_TASK_STATUSES = new Set([
  'available',
  'in_progress',
  'done',
  'validated',
  'proposed',
  'on_hold',
]);
const ALLOWED_TASK_DANGER_LEVELS = new Set([
  'safe',
  'potential_danger',
  'dangerous',
  'very_dangerous',
]);
const ALLOWED_TASK_DIFFICULTY_LEVELS = new Set(['easy', 'medium', 'hard', 'very_hard']);
const ALLOWED_TASK_IMPORTANCE_LEVELS = new Set([
  'not_important',
  'low',
  'medium',
  'high',
  'absolute',
]);

function resolveTaskMapId(task) {
  if (!task) return null;
  return (
    task.map_id_resolved ||
    task.map_id ||
    task.zone_map_id ||
    task.marker_map_id ||
    task.project_map_id ||
    null
  );
}

/** Entrée client : absent / vide / null → non renseigné (null SQL) ; valeur invalide → { error }. */
function parseTaskDangerLevelFromClient(value) {
  if (value === undefined || value === null) return { level: null };
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return { level: null };
  if (ALLOWED_TASK_DANGER_LEVELS.has(raw)) return { level: raw };
  return { error: 'Niveau de danger invalide' };
}

function parseTaskDifficultyLevelFromClient(value) {
  if (value === undefined || value === null) return { level: null };
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return { level: null };
  if (ALLOWED_TASK_DIFFICULTY_LEVELS.has(raw)) return { level: raw };
  return { error: 'Niveau de difficulté invalide' };
}

function parseTaskImportanceLevelFromClient(value) {
  if (value === undefined || value === null) return { level: null };
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return { level: null };
  if (ALLOWED_TASK_IMPORTANCE_LEVELS.has(raw)) return { level: raw };
  return { error: "Degré d'importance invalide" };
}

/** Valeur BDD → clé API ou null (jamais de défaut implicite). */
function taskDangerLevelForResponse(value) {
  if (value == null) return null;
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return null;
  return ALLOWED_TASK_DANGER_LEVELS.has(raw) ? raw : null;
}

function taskDifficultyLevelForResponse(value) {
  if (value == null) return null;
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return null;
  return ALLOWED_TASK_DIFFICULTY_LEVELS.has(raw) ? raw : null;
}

function taskImportanceLevelForResponse(value) {
  if (value == null) return null;
  const raw = asTrimmedString(value).toLowerCase();
  if (!raw) return null;
  return ALLOWED_TASK_IMPORTANCE_LEVELS.has(raw) ? raw : null;
}

/**
 * Clause `ORDER BY` de tri des tâches (épinglées par sort_order d'abord, puis
 * par niveau d'importance décroissant, puis échéance). Factorisée pour rester
 * identique entre la liste (`routes/tasks.js`, préfixe `t.`) et la réordonnance
 * de projet (préfixe vide).
 * @param {string} [prefix] préfixe de colonne (ex. `'t.'`), '' par défaut.
 * @returns {string} corps de la clause ORDER BY, sans le mot-clé `ORDER BY`.
 */
function taskImportanceOrderBySql(prefix = '') {
  const c = prefix;
  return `CASE WHEN COALESCE(${c}sort_order, 0) > 0 THEN 0 ELSE 1 END ASC,
    CASE WHEN COALESCE(${c}sort_order, 0) > 0 THEN ${c}sort_order ELSE NULL END ASC,
    CASE WHEN COALESCE(NULLIF(TRIM(${c}importance_level), ''), '') = '' THEN 1 ELSE 0 END ASC,
    CASE LOWER(TRIM(${c}importance_level))
      WHEN 'absolute' THEN 5
      WHEN 'high' THEN 4
      WHEN 'medium' THEN 3
      WHEN 'low' THEN 2
      WHEN 'not_important' THEN 1
      ELSE 0
    END DESC,
    ${c}due_date ASC`;
}

/** Liste de noms d’êtres vivants (catalogue biodiversité), comme zones/repères. */
function normalizeTaskLivingBeingsInput(input, fallback = '') {
  const base = Array.isArray(input)
    ? input
    : typeof input === 'string' && input.trim()
      ? (() => {
          try {
            const parsed = JSON.parse(input);
            if (Array.isArray(parsed)) return parsed;
          } catch (_) {
            /* ignore */
          }
          return input.split(',');
        })()
      : [];
  const cleaned = [...new Set(base.map((v) => String(v || '').trim()).filter(Boolean))];
  if (cleaned.length === 0 && fallback && String(fallback).trim()) return [String(fallback).trim()];
  return cleaned;
}

function serializeTaskLivingBeingsForDb(input) {
  const arr = normalizeTaskLivingBeingsInput(input, '');
  return arr.length ? JSON.stringify(arr) : null;
}

const { attachSpeciesToEntity, livingBeingsListFromSpecies } = require('./speciesJunction');

/**
 * @param {object} task
 * @param {object[]|undefined} speciesRows
 * @param {{ includeSpeciesObjects?: boolean }} [options] — liste polling : omettre `species[]`
 *   (garder `living_beings_list` + `species_ids`).
 */
function attachTaskLivingBeingsApiFields(task, speciesRows, options = {}) {
  if (!task) return;
  const includeSpeciesObjects = options.includeSpeciesObjects !== false;
  if (Array.isArray(speciesRows)) {
    const updated = attachSpeciesToEntity(task, speciesRows, { legacySingleName: '' });
    task.living_beings_list = updated.living_beings_list;
    task.species_ids = updated.species_ids;
    if (includeSpeciesObjects) task.species = updated.species;
    else delete task.species;
    delete task.living_beings;
    return;
  }
  task.living_beings_list = livingBeingsListFromSpecies([], task.living_beings, '');
  delete task.living_beings;
  if (!includeSpeciesObjects) delete task.species;
}

const MAX_TASK_IMAGE_BYTES = 4 * 1024 * 1024;

function taskImageExtensionFromBuffer(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return 'png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')
    return 'webp';
  return null;
}

/** Décode une data URL / base64 image tâche ; vérifie taille et signature (JPEG, PNG, WebP). */
function decodeTaskImageBuffer(imageData) {
  if (imageData == null) return { error: 'Image requise' };
  const str = String(imageData);
  const raw = str.includes(',') ? str.split(',')[1] : str;
  if (!raw || !String(raw).trim()) return { error: 'Image requise' };
  let buf;
  try {
    buf = Buffer.from(raw, 'base64');
  } catch (_) {
    return { error: 'Image invalide' };
  }
  if (!buf.length) return { error: 'Image invalide' };
  if (buf.length > MAX_TASK_IMAGE_BYTES) {
    return { error: 'Image trop volumineuse (max 4 Mo après décodage)' };
  }
  const ext = taskImageExtensionFromBuffer(buf);
  if (!ext) return { error: 'Format image non supporté (JPEG, PNG ou WebP)' };
  return { buffer: buf, ext };
}

function attachTaskImagePublicFields(task) {
  if (!task || task.id == null) return;
  const raw = task.task_cover_image_path ?? task.image_path;
  const rel = raw != null ? String(raw).trim() : '';
  if (rel && isSafePublicTaskImageRelativePath(rel)) {
    // Même origine que les avatars / photos zones : pas de passage par /api/* (rate limit, JSON d’erreur).
    // `tasks/` est une famille privée (constat RG4) : URL signée à durée limitée, émise au
    // lecteur de la tâche ; la vignette `tasks/<id>.thumb.jpg` partage la même signature.
    task.image_url = signUploadUrl(`/uploads/${rel}`);
  } else if (rel) {
    task.image_url = `/api/tasks/${encodeURIComponent(task.id)}/image`;
  } else {
    task.image_url = null;
  }
  delete task.image_path;
  delete task.task_cover_image_path;
}

function countDoneAssignments(assignments = []) {
  if (!Array.isArray(assignments)) return 0;
  return assignments.reduce((count, assignment) => {
    if (assignment?.done_at) return count + 1;
    return count;
  }, 0);
}

function normalizeDateOnly(value) {
  const raw = asTrimmedString(value);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Dates de tâche à l’écriture : `AAAA-MM-JJ` strict, ou vide/null.
 * Partagé par `POST/PUT /api/tasks` et `POST /api/tasks/proposals`. Les colonnes sont des
 * `DATE` depuis la migration 254 : sans ce contrôle, l’arbitrage d’une valeur mal formée
 * revient au `sql_mode` de MariaDB, que l’application ne fixe pas (rejet brut ou
 * troncature selon le serveur). Ici, c’est un 400 explicite et identique partout.
 * @returns {{value: string|null}|{error: string}}
 */
function normalizeTaskDateInput(raw, fieldLabel) {
  if (raw === undefined || raw === null || raw === '') return { value: null };
  const s = String(raw).trim();
  if (!s) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { error: `${fieldLabel} invalide (format AAAA-MM-JJ attendu)` };
  }
  return { value: s };
}

/**
 * Cohérence du couple : une tâche ne peut pas être due avant d’avoir commencé (elle
 * s’afficherait « en attente » et « en retard » à la fois, et la récurrence retombe
 * alors sur son ancrage de repli).
 * @returns {{error: string}|null}
 */
function validateTaskDateRange(startDate, dueDate) {
  if (!startDate || !dueDate) return null;
  if (dueDate < startDate) {
    return { error: "La date d'échéance ne peut pas précéder la date de début" };
  }
  return null;
}

/** Date du jour, heure locale du serveur (`AAAA-MM-JJ`). */
function currentLocalDateOnly() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Échéance d'une tâche recopiée, dont le début est aujourd'hui : une échéance déjà passée est
 * retirée, sinon la copie naissait en retard, sa fin avant son début (`validateTaskDateRange`).
 */
function dueDateForCopy(dueDate) {
  const due = normalizeDateOnly(dueDate);
  return due && due >= currentLocalDateOnly() ? due : null;
}

function isTaskBeforeStartDate(task) {
  const status = normalizeTaskStatusForRead(task?.status);
  if (status === 'done' || status === 'validated' || status === 'proposed') return false;
  const startDate = normalizeDateOnly(task?.start_date);
  if (!startDate) return false;
  return startDate > currentLocalDateOnly();
}

function sanitizeRequiredStudents(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function normalizeIdArray(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((x) => (x != null ? String(x).trim() : '')).filter(Boolean))];
}

function normalizeTutorialIdArray(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of value) {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

function normalizeOptionalId(value) {
  if (value == null) return null;
  const v = String(value).trim();
  return v || null;
}

function sameIdSet(a = [], b = []) {
  if (a.length !== b.length) return false;
  const left = new Set(a.map((id) => String(id || '').trim()).filter(Boolean));
  const right = new Set(b.map((id) => String(id || '').trim()).filter(Boolean));
  if (left.size !== right.size) return false;
  for (const id of left) {
    if (!right.has(id)) return false;
  }
  return true;
}

function referentPublicLabel(row) {
  const dn = String(row?.display_name || '').trim();
  if (dn) return dn;
  const fn = String(row?.first_name || '').trim();
  const ln = String(row?.last_name || '').trim();
  const full = `${fn} ${ln}`.trim();
  return full || String(row?.uid || row?.id || '').trim() || 'Utilisateur';
}

function enrichTaskRow(task, zonesLinked, markersLinked, tutorialsLinked, referentsLinked) {
  const zl = zonesLinked || [];
  const ml = markersLinked || [];
  const tl = tutorialsLinked || [];
  const rl = referentsLinked || [];
  task.zone_ids = zl.map((z) => z.id);
  task.marker_ids = ml.map((x) => x.id);
  task.tutorial_ids = tl.map((x) => Number(x.id));
  task.zones_linked = zl.map((z) => ({ id: z.id, name: z.name }));
  task.markers_linked = ml.map((x) => ({ id: x.id, label: x.label }));
  task.tutorials_linked = tl.map((x) => {
    const linked = {
      id: Number(x.id),
      title: x.title,
      slug: x.slug,
      type: x.type,
    };
    // Présents seulement si le loader les a fournis (détail / liste avec sources).
    if (Object.prototype.hasOwnProperty.call(x, 'source_url')) {
      linked.source_url = x.source_url || null;
    }
    if (Object.prototype.hasOwnProperty.call(x, 'source_file_path')) {
      linked.source_file_path = x.source_file_path || null;
    }
    return linked;
  });
  task.referent_user_ids = rl.map((x) => String(x.id));
  task.referents_linked = rl.map((x) => ({
    id: String(x.id),
    user_type: x.user_type,
    label: referentPublicLabel(x),
    role_slug: x.role_slug || null,
    // Origine du lien (élèves référents automatiques) : 'manual' | 'auto'.
    source: x.source === 'auto' ? 'auto' : 'manual',
  }));
  const mapsFromLinks = [
    ...new Set([...zl.map((z) => z.map_id), ...ml.map((x) => x.map_id)].filter(Boolean)),
  ];
  if (mapsFromLinks.length === 1) {
    task.map_id_resolved = mapsFromLinks[0];
  } else if (mapsFromLinks.length === 0) {
    task.map_id_resolved = task.map_id || null;
  } else {
    task.map_id_resolved = mapsFromLinks[0];
  }
  // F5 : les liens N-N (task_zones/task_markers) sont l'unique source de vérité ;
  // les colonnes tasks.zone_id/marker_id ne sont qu'une copie du premier lien
  // (syncLegacyLocationColumns) et ne servent plus de repli en lecture.
  task.zone_map_id = zl[0]?.map_id ?? null;
  task.marker_map_id = ml[0]?.map_id ?? null;
  task.zone_name = zl[0]?.name ?? null;
  task.marker_label = ml[0]?.label ?? null;
}

function trimName(value) {
  return String(value || '').trim();
}

/**
 * Normalise un paramètre de requête d'archivage en portée de liste.
 * - 'active'  : seulement les entités non archivées (`archived_at IS NULL`) — défaut.
 * - 'archived': seulement les entités archivées (`archived_at IS NOT NULL`).
 * - 'all'     : archivées + actives (aucun filtre).
 * Accepte les alias courants (fr/en, 1/0, true/false) pour rester tolérant côté client.
 */
function normalizeArchivedFilter(value) {
  const raw = String(value == null ? '' : value)
    .trim()
    .toLowerCase();
  if (!raw) return 'active';
  if (['all', 'tous', 'toutes', 'include', 'include_archived', 'with_archived'].includes(raw)) {
    return 'all';
  }
  if (
    ['1', 'true', 'yes', 'oui', 'only', 'archived', 'archive', 'archives', 'archivees'].includes(
      raw,
    )
  ) {
    return 'archived';
  }
  return 'active';
}

/** Fragment SQL WHERE pour un filtre d'archivage (retourne '' pour la portée 'all'). */
function archivedFilterSql(scope, columnRef = 'archived_at') {
  if (scope === 'archived') return `${columnRef} IS NOT NULL`;
  if (scope === 'all') return '';
  return `${columnRef} IS NULL`;
}

module.exports = {
  ALLOWED_TASK_STATUSES,
  ALLOWED_TASK_DANGER_LEVELS,
  ALLOWED_TASK_DIFFICULTY_LEVELS,
  ALLOWED_TASK_IMPORTANCE_LEVELS,
  MAX_TASK_IMAGE_BYTES,
  asTrimmedString,
  normalizeOptionalString,
  resolveTaskMapId,
  parseTaskDangerLevelFromClient,
  parseTaskDifficultyLevelFromClient,
  parseTaskImportanceLevelFromClient,
  taskDangerLevelForResponse,
  taskDifficultyLevelForResponse,
  taskImportanceLevelForResponse,
  taskImportanceOrderBySql,
  normalizeTaskLivingBeingsInput,
  serializeTaskLivingBeingsForDb,
  attachTaskLivingBeingsApiFields,
  taskImageExtensionFromBuffer,
  decodeTaskImageBuffer,
  attachTaskImagePublicFields,
  countDoneAssignments,
  normalizeDateOnly,
  normalizeTaskDateInput,
  validateTaskDateRange,
  currentLocalDateOnly,
  dueDateForCopy,
  isTaskBeforeStartDate,
  sanitizeRequiredStudents,
  normalizeIdArray,
  normalizeTutorialIdArray,
  normalizeOptionalId,
  sameIdSet,
  referentPublicLabel,
  enrichTaskRow,
  trimName,
  normalizeArchivedFilter,
  archivedFilterSql,
};
