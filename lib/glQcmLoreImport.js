'use strict';

/**
 * Import/export XLSX des QCM lore GL. Le moteur tableur vit dans `lib/shared/xlsxImportCore.js`,
 * le cœur commun aux trois imports de questions dans `lib/shared/questionImportCore.js` ; ce
 * module garde ce qui est propre au dataset : feuille supplémentaire `chapitres` (scopes),
 * colonnes `tier_lore` (cle|recit) et `source_lore`, validation « ≥ 2 choix non vides + réponse
 * parmi les choix », glossaire lore. La feuille `categories` et les mots-clés sont ceux des QCM
 * biomes (`lib/glQcmImport.js`).
 */

const { getGlImportMaxFileBytes } = require('./glImportLimits');
const {
  buildLoreGlossaryLookupMap,
  matchLoreGlossaryTermsForText,
  asTrimmedString,
} = require('./glLoreGlossaryMatch');
const {
  CATEGORY_TEMPLATE_HEADERS,
  buildCategoryPayload,
  validateCategoryPayload,
  combineKeywords,
} = require('./glQcmImport');
const { syncImportedGlossaryLinks } = require('./gl/questionGlossaryLinks');
const { normalizeOptionalStringFields } = require('./shared/questionCrudCore');
const { toFormFeedbackUpsertSql } = require('./shared/feedbackUpsertSql');
const {
  mapRow,
  createQuestionCodeHelpers,
  decodeImportFileBase64,
  buildImportReportBase,
  assertMaxImportRows,
  collectValidRows,
  buildParamsFromFieldKeys,
  loadExistingQuestionCodes,
  countDryRunUpserts,
  executeQuestionUpserts,
  executeCatalogUpserts,
} = require('./shared/xlsxImportCore');
const {
  CHOICE_KEYS,
  FEEDBACK_KEYS,
  CATALOG_ORDER_SQL,
  questionFieldKeys,
  questionHeaderAliases,
  catalogHeaderAliases,
  readImportSheets,
  readCatalogFields,
  readQuestionFields,
  catalogIdentityErrors,
  questionIdentityErrors,
  answerLetterErrors,
  collectCatalog,
  reportValidRows,
  buildUpsertSql,
  buildTemplateWorkbook,
  buildExportWorkbook,
  exportStatutFilter,
  exportSlugFilter,
  buildExportWhere,
  narrowExportCatalog,
  catalogExportRow,
  questionExportRow,
} = require('./shared/questionImportCore');

const MAX_IMPORT_FILE_BYTES = getGlImportMaxFileBytes('default');
const MAX_IMPORT_ROWS = 800;
const CATEGORIES_SHEET = 'categories';
const SCOPES_SHEET = 'chapitres';
const QUESTIONS_SHEET = 'questions';

const LORE_TIER_VALUES = new Set(['cle', 'recit']);

const SCOPE_TEMPLATE_HEADERS = ['chapitre_slug', 'chapitre_nom', 'plateau', 'description'];

const SCOPE_TEMPLATE_SAMPLE_ROW = [
  'tous',
  'Transversal',
  '',
  'Questions valables dans tous les chapitres.',
];

const CATEGORY_TEMPLATE_SAMPLE_ROW = [
  'cosmologie',
  'La Trame & le monde-miroir',
  '🌌',
  "Le tissage du vivant, le miroir, le rôle de l'observateur.",
  '1',
];

const QUESTION_TEMPLATE_HEADERS = [
  'id',
  'chapitre_slug',
  'categorie_slug',
  'numero_dans_categorie',
  'tier_lore',
  'question',
  ...CHOICE_KEYS,
  'reponse_correcte',
  'reponse_texte',
  'niveau',
  'difficulte',
  'difficulte_label',
  'notes_pedagogiques',
  'source_lore',
  'tags',
  'mots_cles',
  'statut',
  ...FEEDBACK_KEYS,
];

const QUESTION_TEMPLATE_SAMPLE_ROW = [
  '1',
  'tous',
  'cosmologie',
  '1',
  'cle',
  'Comment appelle-t-on le tissage vivant du monde ?',
  'La Trame',
  'La Grise',
  'Le Souffle',
  'Le miroir',
  '',
  'A',
  'La Trame',
  '6ème',
  '1',
  '⭐ Facile',
  '',
  'Codex, Livre I',
  'Trame, cosmologie',
  'trame, cosmologie',
  'actif',
  "Exactement ! La Trame, c'est le tissu du vivant.",
  '✅ Oui : la Trame.',
  '❌ La Grise est un visage du Souffle.',
  '❌ Le Souffle défait le tissu.',
  '❌ Le miroir est un passage, pas le monde.',
  '',
];

const SHEETS = [
  {
    key: 'scopes',
    name: SCOPES_SHEET,
    headers: SCOPE_TEMPLATE_HEADERS,
    sample: SCOPE_TEMPLATE_SAMPLE_ROW,
  },
  {
    key: 'categories',
    name: CATEGORIES_SHEET,
    headers: CATEGORY_TEMPLATE_HEADERS,
    sample: CATEGORY_TEMPLATE_SAMPLE_ROW,
  },
  {
    key: 'questions',
    name: QUESTIONS_SHEET,
    headers: QUESTION_TEMPLATE_HEADERS,
    sample: QUESTION_TEMPLATE_SAMPLE_ROW,
  },
];

const SCOPE_FIELD_KEYS = ['slug', 'nom', 'plateau', 'description', 'order_index'];
const CATEGORY_FIELD_KEYS = ['slug', 'nom', 'emoji', 'description', 'order_index'];
const QUESTION_FIELD_KEYS = questionFieldKeys(QUESTION_TEMPLATE_HEADERS);
const SCOPE_HEADER_ALIASES = catalogHeaderAliases('chapitre', ['plateau']);
const CATEGORY_HEADER_ALIASES = catalogHeaderAliases('categorie', ['emoji']);
const QUESTION_HEADER_ALIASES = questionHeaderAliases(QUESTION_TEMPLATE_HEADERS);

const {
  formatQuestionCode: formatLoreQuestionCode,
  parseQuestionIdFromCode: parseLoreQuestionIdFromCode,
} = createQuestionCodeHelpers('LQCM');

function buildScopePayload(row = {}) {
  const mapped = mapRow(row, SCOPE_HEADER_ALIASES);
  const plateauRaw = mapped.plateau;
  const plateau = plateauRaw === '' || plateauRaw == null ? null : Number(plateauRaw);
  return {
    ...readCatalogFields(mapped),
    plateau: Number.isFinite(plateau) ? Math.floor(plateau) : null,
  };
}

function validateScopePayload(payload, rowNumber) {
  return catalogIdentityErrors(payload, rowNumber, 'chapitre');
}

function buildQuestionPayload(row = {}) {
  const mapped = mapRow(row, QUESTION_HEADER_ALIASES);
  const tierRaw = asTrimmedString(mapped.tier_lore).toLowerCase();
  return {
    ...readQuestionFields(mapped, formatLoreQuestionCode),
    chapitre_slug: asTrimmedString(mapped.chapitre_slug).toLowerCase(),
    tier_lore: LORE_TIER_VALUES.has(tierRaw) ? tierRaw : 'recit',
    ...normalizeOptionalStringFields(mapped, ['niveau', 'source_lore', 'mots_cles']),
  };
}

function countNonEmptyChoices(payload) {
  return CHOICE_KEYS.filter((key) => asTrimmedString(payload[key]).length > 0).length;
}

function validateQuestionPayload(payload, rowNumber, knownScopes, knownCategories) {
  const errors = questionIdentityErrors(payload, rowNumber, 'Code question requis (id)', {
    chapitre_slug: knownScopes,
    categorie_slug: knownCategories,
  });
  if (countNonEmptyChoices(payload) < 2) {
    errors.push({ row: rowNumber, field: 'choix_a', error: 'Au moins 2 choix non vides requis' });
  }
  errors.push(...answerLetterErrors(payload, rowNumber));
  const answer = payload.reponse_correcte;
  if (answer && !asTrimmedString(payload[`choix_${answer.toLowerCase()}`])) {
    errors.push({
      row: rowNumber,
      field: 'reponse_correcte',
      error: 'reponse_correcte absente des choix non vides',
    });
  }
  if (!LORE_TIER_VALUES.has(payload.tier_lore)) {
    errors.push({ row: rowNumber, field: 'tier_lore', error: 'tier_lore invalide (cle ou recit)' });
  }
  return errors;
}

async function parseQcmLoreWorkbook(buffer, options = {}) {
  return readImportSheets(buffer, options, {
    scopeRows: SCOPES_SHEET,
    categoryRows: CATEGORIES_SHEET,
    questionRows: QUESTIONS_SHEET,
  });
}

const SCOPE_UPSERT_SQL = buildUpsertSql('gl_qcm_lore_scopes', SCOPE_FIELD_KEYS);
const CATEGORY_UPSERT_SQL = buildUpsertSql('gl_qcm_lore_categories', CATEGORY_FIELD_KEYS);
const QUESTION_UPSERT_SQL = buildUpsertSql('gl_qcm_lore_questions', QUESTION_FIELD_KEYS);
// Variante « fiche éditeur » (PUT/POST formulaire admin) : un feedback vidé est persisté (NULL),
// contrairement à l'upsert d'import qui préserve l'existant sur valeur vide (import XLSX partiel).
const QUESTION_UPSERT_SQL_FORM = toFormFeedbackUpsertSql(QUESTION_UPSERT_SQL);

const EXISTING_CODES_SQL = 'SELECT question_code FROM gl_qcm_lore_questions';

function buildQuestionUpsertParams(payload) {
  return buildParamsFromFieldKeys(payload, QUESTION_FIELD_KEYS);
}

async function resolveImportRows(body = {}) {
  return parseQcmLoreWorkbook(decodeImportFileBase64(body));
}

async function syncGlossaryLinks(validRows, deps, dryRun) {
  const glossaryRows = await deps.queryAll(
    `SELECT lore_code, terme, variantes, categorie, definition_courte, niveau
       FROM gl_lore_glossary_terms WHERE statut = 'actif'`,
  );
  const glossaryByKey = buildLoreGlossaryLookupMap(glossaryRows);
  return syncImportedGlossaryLinks(deps, validRows, dryRun, {
    dataset: 'qcm_lore',
    resourceType: 'lore_glossary',
    matchCodes: (payload) =>
      matchLoreGlossaryTermsForText(combineKeywords(payload), glossaryByKey).map(
        (term) => term.lore_code,
      ),
  });
}

async function applyQcmLoreImport(deps, scopeRows, categoryRows, questionRows, options = {}) {
  const dryRun = !!options.dryRun;
  const report = buildImportReportBase(dryRun, questionRows.length, {
    scopes_synced: 0,
    categories_synced: 0,
    glossary_links_synced: 0,
  });

  assertMaxImportRows(questionRows.length, MAX_IMPORT_ROWS);

  const scopes = collectCatalog(scopeRows, buildScopePayload, validateScopePayload, report);
  const categories = collectCatalog(
    categoryRows,
    buildCategoryPayload,
    validateCategoryPayload,
    report,
  );

  const validRows = collectValidRows(
    questionRows,
    buildQuestionPayload,
    (payload, rowNumber) =>
      validateQuestionPayload(payload, rowNumber, scopes.slugs, categories.slugs),
    report,
    { countInvalid: true },
  );

  reportValidRows(report, validRows, [
    'question_code',
    'chapitre_slug',
    'categorie_slug',
    'tier_lore',
  ]);

  if (dryRun) {
    const existingCodes = await loadExistingQuestionCodes(deps, EXISTING_CODES_SQL);
    countDryRunUpserts(validRows, existingCodes, report.totals);
    report.totals.scopes_synced = scopes.payloads.length;
    report.totals.categories_synced = categories.payloads.length;
    report.totals.glossary_links_synced = await syncGlossaryLinks(validRows, deps, true);
    return report;
  }

  report.totals.scopes_synced = await executeCatalogUpserts(
    deps,
    scopes.payloads,
    SCOPE_UPSERT_SQL,
    (payload) => buildParamsFromFieldKeys(payload, SCOPE_FIELD_KEYS),
  );

  report.totals.categories_synced = await executeCatalogUpserts(
    deps,
    categories.payloads,
    CATEGORY_UPSERT_SQL,
    (payload) => buildParamsFromFieldKeys(payload, CATEGORY_FIELD_KEYS),
  );

  const existingCodes = await loadExistingQuestionCodes(deps, EXISTING_CODES_SQL);
  await executeQuestionUpserts(deps, validRows, {
    sql: QUESTION_UPSERT_SQL,
    buildParams: buildQuestionUpsertParams,
    existingCodes,
    totals: report.totals,
  });

  report.totals.glossary_links_synced = await syncGlossaryLinks(validRows, deps, false);
  return report;
}

async function buildQcmLoreTemplateWorkbook() {
  return buildTemplateWorkbook(SHEETS);
}

async function buildQcmLoreExportWorkbook(data) {
  return buildExportWorkbook(SHEETS, data);
}

const SCOPE_SELECT_SQL = `SELECT ${SCOPE_FIELD_KEYS.join(', ')} FROM gl_qcm_lore_scopes`;
const CATEGORY_SELECT_SQL = `SELECT ${CATEGORY_FIELD_KEYS.join(', ')} FROM gl_qcm_lore_categories`;
/** Colonnes rendues telles quelles par `loadQcmLoreExportRows` (les autres : `NULL` → ''). */
const EXPORT_RAW_KEYS = [
  'chapitre_slug',
  'categorie_slug',
  'numero_dans_categorie',
  'tier_lore',
  'question',
  'choix_a',
  'choix_b',
  'choix_c',
  'choix_d',
  'reponse_correcte',
];

async function loadQcmLoreExportRows(deps, options = {}) {
  const { queryAll } = deps;
  const chapitreSlug = exportSlugFilter(options.chapitreSlug);
  const categorieSlug = exportSlugFilter(options.categorieSlug);

  let scopes = await queryAll(`${SCOPE_SELECT_SQL} ${CATALOG_ORDER_SQL}`);
  let categories = await queryAll(`${CATEGORY_SELECT_SQL} ${CATALOG_ORDER_SQL}`);

  const { where, params } = buildExportWhere([
    ['statut', exportStatutFilter(options)],
    ['chapitre_slug', chapitreSlug],
    ['categorie_slug', categorieSlug],
  ]);
  const questions = await queryAll(
    `SELECT ${QUESTION_FIELD_KEYS.join(', ')}
       FROM gl_qcm_lore_questions
      WHERE ${where}
      ORDER BY chapitre_slug ASC, categorie_slug ASC, numero_dans_categorie ASC`,
    params,
  );

  if (chapitreSlug || categorieSlug) {
    categories = await narrowExportCatalog(
      queryAll,
      categories,
      CATEGORY_SELECT_SQL,
      questions.map((q) => q.categorie_slug),
    );
    scopes = await narrowExportCatalog(
      queryAll,
      scopes,
      SCOPE_SELECT_SQL,
      questions.map((q) => q.chapitre_slug),
    );
  }

  return {
    scopes: scopes.map((s) => catalogExportRow(s, SCOPE_TEMPLATE_HEADERS, SCOPE_HEADER_ALIASES)),
    categories: categories.map((c) =>
      catalogExportRow(c, CATEGORY_TEMPLATE_HEADERS, CATEGORY_HEADER_ALIASES),
    ),
    questions: questions.map((q) => ({
      ...questionExportRow(q, QUESTION_TEMPLATE_HEADERS, EXPORT_RAW_KEYS),
      id: parseLoreQuestionIdFromCode(q.question_code),
      statut: q.statut || 'actif',
    })),
  };
}

module.exports = {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  CATEGORIES_SHEET,
  SCOPES_SHEET,
  QUESTIONS_SHEET,
  LORE_TIER_VALUES,
  SCOPE_TEMPLATE_HEADERS,
  CATEGORY_TEMPLATE_HEADERS,
  QUESTION_TEMPLATE_HEADERS,
  QUESTION_FIELD_KEYS,
  buildScopePayload,
  buildCategoryPayload,
  buildQuestionPayload,
  validateQuestionPayload,
  validateCategoryPayload,
  validateScopePayload,
  parseQcmLoreWorkbook,
  QUESTION_UPSERT_SQL,
  QUESTION_UPSERT_SQL_FORM,
  buildQuestionUpsertParams,
  resolveImportRows,
  applyQcmLoreImport,
  formatLoreQuestionCode,
  parseLoreQuestionIdFromCode,
  combineKeywords,
  buildQcmLoreTemplateWorkbook,
  buildQcmLoreExportWorkbook,
  loadQcmLoreExportRows,
};
