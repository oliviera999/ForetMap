'use strict';

// =====================================================================
// Coeur partage du conditionnement « ressource <-> questions » (ForetMap + GL).
// 100 % pur (aucun acces BDD) : normalisation des entrees, resolution de la
// politique effective (ressource -> chapitre -> site -> defauts) et evaluation
// du deblocage a partir des bonnes reponses connues. Les routes produit gerent
// le SQL et passent les lignes deja chargees a ces fonctions.
// Pendant de lib/shared/learningAckCore.js.
// =====================================================================

const GATING_MODES = Object.freeze(['inherit', 'off', 'any', 'all', 'threshold']);
const GATING_GRANULARITIES = Object.freeze(['player', 'team', 'per_resource']);
const LINK_ORIGINS = Object.freeze(['manual', 'auto', 'import', 'generated']);
const LINK_STATUSES = Object.freeze(['suggested', 'approved', 'rejected']);

// Types de ressources connus par produit (liste ouverte : la colonne reste un
// VARCHAR, on valide ici pour guider les saisies sans bloquer une evolution BDD).
const FORETMAP_RESOURCE_TYPES = Object.freeze(['tutorial', 'plant', 'glossary']);
const GL_RESOURCE_TYPES = Object.freeze([
  'species',
  'glossary',
  'lore_glossary',
  'tutorial',
  'feuillet',
  'content_page',
  'ecosystem',
  // Page Histoire d'un chapitre ; référence = numéro du plateau en texte (« 1 » à « 4 »).
  'chapter_story',
]);
const GL_QUESTION_DATASETS = Object.freeze(['qcm', 'qcm_lore']);

const MAX_RESOURCE_REF_LEN = 64;
const MAX_QUESTION_CODE_LEN = 16;
const MAX_REQUIRED_CORRECT = 50;

function lower(value) {
  return String(value == null ? '' : value)
    .trim()
    .toLowerCase();
}

function normalizeMode(value) {
  const v = lower(value);
  return GATING_MODES.includes(v) ? v : null;
}

function normalizeGranularity(value) {
  const v = lower(value);
  return GATING_GRANULARITIES.includes(v) ? v : null;
}

function normalizeOrigin(value, fallback = 'manual') {
  const v = lower(value);
  return LINK_ORIGINS.includes(v) ? v : fallback;
}

function normalizeStatus(value, fallback = 'approved') {
  const v = lower(value);
  return LINK_STATUSES.includes(v) ? v : fallback;
}

/** Type de ressource : valide contre `allowed` si fourni, sinon accepte tout slug non vide. */
function normalizeResourceType(value, allowed = null) {
  const v = lower(value);
  if (!v) return null;
  if (Array.isArray(allowed) && allowed.length) return allowed.includes(v) ? v : null;
  return v;
}

function normalizeQuestionDataset(value) {
  const v = lower(value);
  return GL_QUESTION_DATASETS.includes(v) ? v : null;
}

/** Reference ressource : on conserve la casse (codes parfois sensibles), trim + borne de longueur. */
function normalizeResourceRef(value) {
  const v = String(value == null ? '' : value).trim();
  if (!v || v.length > MAX_RESOURCE_REF_LEN) return null;
  return v;
}

/** Code question : trim + borne de longueur, casse conservee (QF/GQCM/LQCM en majuscules en BDD). */
function normalizeQuestionCode(value) {
  const v = String(value == null ? '' : value).trim();
  if (!v || v.length > MAX_QUESTION_CODE_LEN) return null;
  return v;
}

function asBool(value, fallback = null) {
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return fallback;
}

function clampRequiredCorrect(value, fallback = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(MAX_REQUIRED_CORRECT, Math.floor(n)));
}

/**
 * Valide/normalise une saisie de lien depuis une route.
 * `options.allowedResourceTypes` (obligatoire pour borner le produit) et
 * `options.requireDataset` (true cote GL).
 * @returns {{ ok: true, value: object } | { ok: false, error: string }}
 */
function sanitizeLinkInput(input = {}, options = {}) {
  const allowed = options.allowedResourceTypes || null;
  const resourceType = normalizeResourceType(input.resource_type ?? input.resourceType, allowed);
  if (!resourceType) return { ok: false, error: 'Type de ressource invalide' };

  const resourceRef = normalizeResourceRef(input.resource_ref ?? input.resourceRef);
  if (!resourceRef) return { ok: false, error: 'Reference de ressource invalide' };

  const questionCode = normalizeQuestionCode(input.question_code ?? input.questionCode);
  if (!questionCode) return { ok: false, error: 'Code de question invalide' };

  // Un lien n'est bloquant que si on l'a demandé : une proposition, un import ou une
  // création sans le dire ne conditionne jamais (docs/AUDIT_VALIDATION_QUIZ_2026-09.md, B3).
  const rawGating = input.is_gating ?? input.isGating;
  const rawOrigin = input.origin;
  const value = {
    resource_type: resourceType,
    resource_ref: resourceRef,
    question_code: questionCode,
    is_gating: asBool(rawGating, false) ? 1 : 0,
    weight: Number.isFinite(Number(input.weight))
      ? Math.max(0, Math.floor(Number(input.weight)))
      : 1,
    origin: normalizeOrigin(input.origin),
    status: normalizeStatus(input.status),
    note: input.note == null ? null : String(input.note).trim().slice(0, 255) || null,
  };

  if (options.requireDataset) {
    const dataset = normalizeQuestionDataset(input.question_dataset ?? input.questionDataset);
    if (!dataset) return { ok: false, error: 'Jeu de questions invalide (qcm | qcm_lore)' };
    value.question_dataset = dataset;
  }

  const confidence = input.confidence;
  if (confidence != null && confidence !== '') {
    const c = Number(confidence);
    if (!Number.isFinite(c) || c < 0 || c > 1) {
      return { ok: false, error: 'Confiance attendue entre 0 et 1' };
    }
    value.confidence = c;
  }

  // Ce que l'appelant a EXPLICITEMENT fourni : une mise à jour d'un lien existant ne doit
  // réécrire ni le caractère bloquant ni l'origine quand le corps ne les mentionne pas.
  const provided = {
    is_gating: rawGating != null && rawGating !== '',
    origin: rawOrigin != null && String(rawOrigin).trim() !== '',
  };
  return { ok: true, value, provided };
}

/**
 * Resout la politique effective pour une ressource (delegue au module cascade).
 * @see gatingPolicyLayersCore.resolveEffectiveGatingPolicy
 */
function resolveEffectivePolicy(params = {}) {
  const layers = require('./gatingPolicyLayersCore');
  return layers.resolveEffectiveGatingPolicy({
    ...params,
    resourceType:
      params.resourceType ?? params.perResource?.resource_type ?? params.typePolicy?.resource_type,
  });
}

const MODE_LABELS_FR = Object.freeze({
  off: 'Aucune question exigée',
  any: 'Une bonne réponse suffit',
  all: 'Toutes les questions bloquantes',
  threshold: 'Un nombre minimum de bonnes réponses',
  inherit: 'Réglage du site',
});

/**
 * Phrase lisible pour un professeur : ce que l'élève devra faire avant l'accusé de lecture.
 * @param {object} params
 * @param {string} params.mode mode effectif (off|any|all|threshold|inherit)
 * @param {number} params.requiredCorrect seuil N
 * @param {number} params.gatingCount questions bloquantes approuvées liées
 */
function describeGatingPolicy({ mode = 'any', requiredCorrect = 1, gatingCount = 0 } = {}) {
  const resolved = normalizeMode(mode) || 'any';
  const count = Math.max(0, Number(gatingCount) || 0);

  if (resolved === 'off') {
    return 'Aucune question ne conditionne la validation de cette fiche (dispense locale).';
  }
  if (count === 0) {
    return 'Aucune question bloquante approuvée : la validation reste une simple confirmation.';
  }
  if (resolved === 'any') {
    return `L'élève devra répondre correctement à au moins une question (sur ${count} bloquante${count > 1 ? 's' : ''}).`;
  }
  if (resolved === 'all') {
    return `L'élève devra répondre correctement à toutes les questions bloquantes (${count}).`;
  }
  if (resolved === 'threshold') {
    const n = Math.min(clampRequiredCorrect(requiredCorrect, 1), count);
    return `L'élève devra répondre correctement à ${n} question${n > 1 ? 's' : ''} sur ${count} bloquante${count > 1 ? 's' : ''}.`;
  }
  return MODE_LABELS_FR.inherit;
}

/** Empreinte 32 bits d'une chaîne (FNV-1a) : graine stable d'un mélange. */
function hashSeed(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ordre des questions d'une ressource pour UN lecteur (Gnomes & Licornes, décision du
 * 24/11/2026 « la question tourne ») :
 * - un poids plus fort passe devant ; à poids égal, l'ordre de départ est mélangé par une graine
 *   (lecteur + ressource) : le même d'un appel à l'autre, différent d'un élève à l'autre ;
 * - `lastMissedCode` (dernière question manquée par ce lecteur pour cette ressource) : la liste
 *   repart de la question **suivante** dans cet ordre, en boucle. Pas de nouveau mélange après
 *   une erreur (il redonnerait la même question une fois sur trois). Avec au moins deux
 *   questions, celle qui vient d'être manquée n'est donc jamais la première.
 *
 * ForêtMap garde son ordre (`weight DESC, question_code ASC`) : il n'appelle pas cette fonction.
 *
 * @param {Array<{ question_code: string, weight?: number }>} links liens déjà triés par la base
 * @param {{ seed: string, lastMissedCode?: string|null }} options
 */
function orderGatingLinksForReader(links = [], { seed = '', lastMissedCode = null } = {}) {
  const list = Array.isArray(links) ? [...links] : [];
  if (list.length < 2) return list;
  const random = seededRandom(hashSeed(seed));
  const groups = new Map();
  for (const link of list) {
    const w = Number(link?.weight) || 0;
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(link);
  }
  const ordered = [];
  for (const w of [...groups.keys()].sort((a, b) => b - a)) {
    const group = groups
      .get(w)
      .sort((a, b) => String(a.question_code).localeCompare(String(b.question_code)));
    for (let i = group.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    ordered.push(...group);
  }
  const missed = normalizeQuestionCode(lastMissedCode);
  const at = missed
    ? ordered.findIndex((l) => normalizeQuestionCode(l.question_code) === missed)
    : -1;
  if (at < 0) return ordered;
  return [...ordered.slice(at + 1), ...ordered.slice(0, at + 1)];
}

/** Codes des questions « bloquantes » (is_gating) d'un ensemble de liens. */
function gatingQuestionCodes(links = []) {
  const out = [];
  for (const link of Array.isArray(links) ? links : []) {
    if (!link) continue;
    const gating = asBool(link.is_gating, true);
    if (gating === false) continue;
    const code = normalizeQuestionCode(link.question_code ?? link.questionCode);
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

/**
 * Le lecteur a-t-il debloque la ressource ?
 * Non bloquant (true) si mode off/inherit ou si aucun lien bloquant.
 * @param {object} params
 * @param {Array} params.links liens de la ressource
 * @param {Array<string>} params.correctRefs codes des questions repondues juste par le lecteur
 * @param {string} params.mode mode resolu ('off'|'any'|'all'|'threshold')
 * @param {number} params.requiredCorrect seuil pour 'threshold'
 */
function evaluateUnlock({ links = [], correctRefs = [], mode = 'any', requiredCorrect = 1 } = {}) {
  const resolvedMode = normalizeMode(mode) || 'any';
  if (resolvedMode === 'off' || resolvedMode === 'inherit') return true;

  const gatingCodes = gatingQuestionCodes(links);
  if (gatingCodes.length === 0) return true;

  const correct = new Set(
    (Array.isArray(correctRefs) ? correctRefs : [])
      .map((c) => normalizeQuestionCode(c))
      .filter(Boolean),
  );
  const satisfied = gatingCodes.filter((c) => correct.has(c)).length;

  if (resolvedMode === 'all') return satisfied === gatingCodes.length;
  if (resolvedMode === 'threshold') return satisfied >= clampRequiredCorrect(requiredCorrect, 1);
  return satisfied >= 1; // 'any'
}

/** Combien de bonnes réponses la politique exige-t-elle réellement ? */
function requiredCorrectCount(policy, gatingCodesCount) {
  if (gatingCodesCount <= 0) return 0;
  const mode = normalizeMode(policy?.mode) || 'any';
  if (mode === 'all') return gatingCodesCount;
  if (mode === 'threshold') {
    return Math.min(clampRequiredCorrect(policy?.requiredCorrect, 1), gatingCodesCount);
  }
  return 1;
}

/**
 * Construit le filtre SQL de la liste des liens ressource ↔ question.
 *
 * Les deux produits écrivaient la même cascade de `where.push(...) / params.push(...)` — même
 * ordre, mêmes normaliseurs, mêmes messages d'erreur — à un critère près : G&L filtre en plus
 * sur `question_dataset`. C'était la plus grosse fraction des 104 lignes communes mesurées sur
 * la paire (`docs/PARTAGE_FM_GL.md`).
 *
 * Le SQL lui-même reste au routeur : les deux tables diffèrent
 * (`resource_question_links` / `gl_resource_question_links`), et c'est justement la frontière
 * de l'isolement produit. Ce qui est mutualisé, c'est la **traduction requête → critères**.
 *
 * L'ordre des critères est conservé au caractère près : il détermine l'ordre des `?` dans
 * `params`, et un test de non-régression compare la clause produite.
 *
 * @param {object} query — `req.query` brut.
 * @param {{allowedTypes?: any, withDataset?: boolean}} options
 * @returns {{where: string[], params: any[]} | {error: string}} — `error` = message de 400.
 */
function buildLinksFilter(query = {}, { allowedTypes = null, withDataset = false } = {}) {
  const where = [];
  const params = [];

  if (withDataset) {
    const ds = query.questionDataset ? normalizeQuestionDataset(query.questionDataset) : null;
    if (query.questionDataset && !ds) return { error: 'Jeu de questions invalide' };
    if (ds) {
      where.push('question_dataset = ?');
      params.push(ds);
    }
  }

  const rt = normalizeResourceType(query.resourceType, allowedTypes);
  if (query.resourceType && !rt) return { error: 'Type de ressource invalide' };
  if (rt) {
    where.push('resource_type = ?');
    params.push(rt);
    // `resourceRef` n'a de sens que rattaché à un type : filtrer une référence sans son type
    // ferait correspondre des ressources homonymes de familles différentes.
    const ref = normalizeResourceRef(query.resourceRef);
    if (ref) {
      where.push('resource_ref = ?');
      params.push(ref);
    }
  }

  const qc = normalizeQuestionCode(query.questionCode);
  if (qc) {
    where.push('question_code = ?');
    params.push(qc);
  }

  const status = query.status ? normalizeStatus(query.status, null) : null;
  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  return { where, params };
}

/** Clause `WHERE ...` prête à concaténer, ou chaîne vide si aucun critère. */
function linksWhereClause(where = []) {
  return where.length ? `WHERE ${where.join(' AND ')}` : '';
}

module.exports = {
  buildLinksFilter,
  linksWhereClause,
  GATING_MODES,
  GATING_GRANULARITIES,
  LINK_ORIGINS,
  LINK_STATUSES,
  FORETMAP_RESOURCE_TYPES,
  GL_RESOURCE_TYPES,
  GL_QUESTION_DATASETS,
  MAX_RESOURCE_REF_LEN,
  MAX_QUESTION_CODE_LEN,
  MAX_REQUIRED_CORRECT,
  normalizeMode,
  normalizeGranularity,
  normalizeOrigin,
  normalizeStatus,
  normalizeResourceType,
  normalizeQuestionDataset,
  normalizeResourceRef,
  normalizeQuestionCode,
  clampRequiredCorrect,
  sanitizeLinkInput,
  resolveEffectivePolicy,
  describeGatingPolicy,
  requiredCorrectCount,
  MODE_LABELS_FR,
  gatingQuestionCodes,
  orderGatingLinksForReader,
  evaluateUnlock,
};
