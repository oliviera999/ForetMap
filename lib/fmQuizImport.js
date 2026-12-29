'use strict';

/**
 * Import/export XLSX du quiz ForetMap. Le moteur tableur vit dans `lib/shared/xlsxImportCore.js`,
 * le cœur commun aux trois imports de questions dans `lib/shared/questionImportCore.js`. Ce
 * module garde ce qui est propre au dataset : `theme` (sciences|jardinage) sur les catégories,
 * `niveau` borné (college|lycee, repli college), photos réduites à 4 colonnes, validation
 * « choix A–C requis », statut conservé si la cellule est vide, emplacement unique et synchro
 * glossaire ForetMap (table `resource_question_links`, sans `question_dataset`).
 */

const {
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
  asTrimmedString,
} = require('./glossaryMatch');
const { normalizeOptionalString } = require('./shared/httpHelpers');
const {
  QUIZ_THEME_ENUM,
  QUESTION_NIVEAU_ENUM,
  CONTENT_STATUT_ENUM,
  quizDifficulteLabel,
} = require('./shared/pedagoEnums');
const learningLinks = require('./pedago/learningLinks');
const {
  filterImportSlotConflicts,
  normalizeOptionalStringFields,
} = require('./shared/questionCrudCore');
const { toFormFeedbackUpsertSql } = require('./shared/feedbackUpsertSql');
const { ERREUR_ADRESSE_PHOTO, adressePhotoValide } = require('./shared/questionPhotoCore');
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
  readHttpsUrlFields,
  catalogIdentityErrors,
  questionIdentityErrors,
  requiredChoiceErrors,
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

const MAX_IMPORT_ROWS = 800;
const CATEGORIES_SHEET = 'categories';
const QUESTIONS_SHEET = 'questions';
// Valeurs admises : référentiel partagé des ENUM (src/shared/enums/pedagoEnums.js).
const VALID_THEMES = new Set(QUIZ_THEME_ENUM.values);
const VALID_NIVEAUX = new Set(QUESTION_NIVEAU_ENUM.values);

const CATEGORY_TEMPLATE_HEADERS = [
  'categorie_slug',
  'categorie_nom',
  'emoji',
  'theme',
  'description',
  'ordre',
];

const CATEGORY_TEMPLATE_SAMPLE_ROW = [
  'vivant_classification',
  'Le vivant et sa classification',
  '🔬',
  'sciences',
  'Reconnaître et classer les êtres vivants du jardin.',
  '1',
];

const QUESTION_TEMPLATE_HEADERS = [
  'id',
  'question_code',
  'categorie_slug',
  'numero_dans_categorie',
  'question',
  ...CHOICE_KEYS,
  'reponse_correcte',
  'reponse_texte',
  'niveau',
  'difficulte',
  'difficulte_label',
  'notes_pedagogiques',
  'tags',
  'photo_url',
  'photo_credit',
  'photo_licence',
  'photo_legende',
  'statut',
  ...FEEDBACK_KEYS,
];

const QUESTION_TEMPLATE_SAMPLE_ROW = [
  '1',
  '',
  'vivant_classification',
  '1',
  'Combien de pattes possède un insecte adulte ?',
  'Six',
  'Huit',
  'Quatre',
  'Dix',
  '',
  'A',
  'Six',
  'college',
  '1',
  quizDifficulteLabel(1),
  '',
  'insecte, classification',
  '',
  '',
  '',
  '',
  'actif',
  'Exact !',
  '',
  '',
  '',
  '',
  '',
];

const SHEETS = [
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

const CATEGORY_FIELD_KEYS = ['slug', 'nom', 'emoji', 'theme', 'description', 'order_index'];
const QUESTION_FIELD_KEYS = questionFieldKeys(QUESTION_TEMPLATE_HEADERS);
const CATEGORY_HEADER_ALIASES = catalogHeaderAliases('categorie', ['emoji', 'theme']);
const QUESTION_HEADER_ALIASES = questionHeaderAliases(QUESTION_TEMPLATE_HEADERS);

const { formatQuestionCode, parseQuestionIdFromCode } = createQuestionCodeHelpers('QF');

function buildCategoryPayload(row = {}) {
  const mapped = mapRow(row, CATEGORY_HEADER_ALIASES);
  return {
    ...readCatalogFields(mapped),
    emoji: normalizeOptionalString(mapped.emoji),
    theme: asTrimmedString(mapped.theme).toLowerCase(),
  };
}

function validateCategoryPayload(payload, rowNumber) {
  const errors = catalogIdentityErrors(payload, rowNumber, 'categorie');
  if (!payload.theme || !VALID_THEMES.has(payload.theme)) {
    errors.push({
      row: rowNumber,
      field: 'theme',
      error: 'theme requis (sciences ou jardinage)',
    });
  }
  return errors;
}

function buildQuestionPayload(row = {}) {
  const mapped = mapRow(row, QUESTION_HEADER_ALIASES);
  const common = readQuestionFields(mapped, formatQuestionCode);
  const niveauRaw = asTrimmedString(mapped.niveau).toLowerCase();

  return {
    ...common,
    niveau: VALID_NIVEAUX.has(niveauRaw) ? niveauRaw : 'college',
    // Libellé **dérivé** de la difficulté par le référentiel (audit du 25/09/2026, § 3.5,
    // retrait en trois temps de `difficulte_label`) : la colonne du fichier est ignorée.
    difficulte_label: quizDifficulteLabel(common.difficulte),
    ...readHttpsUrlFields(mapped, ['photo_url']),
    ...normalizeOptionalStringFields(mapped, ['photo_credit', 'photo_licence', 'photo_legende']),
    // Cellule vide : `null`, résolu à l'application de l'import (une question existante garde
    // son statut, une nouvelle est `actif`). Un fichier sans colonne statut ne réactive donc
    // plus les questions désactivées (lot B, audit du 25/09/2026, § 1.5).
    statut: normalizeOptionalString(mapped.statut)?.toLowerCase() ?? null,
  };
}

/** Statuts admis : une valeur libre (« Actif », « brouillon ») activait ou masquait au hasard. */
const QUESTION_STATUTS = new Set(CONTENT_STATUT_ENUM.values);

function validateQuestionPayload(payload, rowNumber, knownCategories) {
  const errors = [
    ...questionIdentityErrors(payload, rowNumber, 'Code question requis (id ou question_code)', {
      categorie_slug: knownCategories,
    }),
    ...requiredChoiceErrors(payload, rowNumber, ['A', 'B', 'C']),
  ];
  if (payload.statut != null && !QUESTION_STATUTS.has(payload.statut)) {
    errors.push({
      row: rowNumber,
      field: 'statut',
      error: `statut invalide : ${payload.statut} (attendu : actif ou inactif)`,
    });
  }
  errors.push(...answerLetterErrors(payload, rowNumber));
  const answer = payload.reponse_correcte;
  if (answer && !payload[`choix_${answer.toLowerCase()}`]) {
    errors.push({
      row: rowNumber,
      field: 'reponse_correcte',
      error: `choix ${answer} manquant pour la bonne réponse`,
    });
  }
  return errors;
}

async function parseFmQuizWorkbook(buffer, options = {}) {
  return readImportSheets(buffer, options, {
    categoryRows: CATEGORIES_SHEET,
    questionRows: QUESTIONS_SHEET,
  });
}

// `quiz_categories` n'a pas de colonne `updated_at`.
const CATEGORY_UPSERT_SQL = buildUpsertSql('quiz_categories', CATEGORY_FIELD_KEYS, {
  updatedAt: false,
});
// `difficulte_label` reçoit toujours le libellé dérivé de la difficulté (buildQuestionPayload) :
// la colonne reste cohérente pour les lecteurs pas encore basculés (routes/quiz.js), jusqu’à
// son retrait (audit du 25/09/2026, § 3.5, deuxième temps).
const QUESTION_UPSERT_SQL = buildUpsertSql('quiz_questions', QUESTION_FIELD_KEYS);
// Variante « fiche éditeur » (PUT/POST formulaire admin) : un feedback vidé est persisté (NULL),
// contrairement à l'upsert d'import qui préserve l'existant sur valeur vide (import XLSX partiel).
const QUESTION_UPSERT_SQL_FORM = toFormFeedbackUpsertSql(QUESTION_UPSERT_SQL);

const EXISTING_CODES_SQL = 'SELECT question_code FROM quiz_questions';
/** Clé unique `uq_quiz_cat_num` (migration 128) : emplacement d'une question. */
const QUESTION_SLOT = Object.freeze({
  table: 'quiz_questions',
  columns: Object.freeze(['categorie_slug', 'numero_dans_categorie']),
});

function buildQuestionUpsertParams(payload) {
  return buildParamsFromFieldKeys(payload, QUESTION_FIELD_KEYS);
}

async function resolveImportRows(body = {}) {
  return parseFmQuizWorkbook(decodeImportFileBase64(body));
}

function combineKeywords(payload) {
  return payload.tags || '';
}

async function syncGlossaryLinks(validRows, deps, dryRun) {
  const glossaryRows = await deps.queryAll(
    `SELECT glossary_code, terme, variantes, categorie, definition_courte
       FROM glossary_terms WHERE statut = 'actif'`,
  );
  const glossaryByKey = buildGlossaryLookupMap(glossaryRows);
  const links = [];
  for (const { payload } of validRows) {
    const matched = matchGlossaryTermsForSpecies(combineKeywords(payload), glossaryByKey);
    for (const term of matched) {
      links.push({ glossaryCode: term.glossary_code, questionCode: payload.question_code });
    }
  }

  // Service unique des liens (`lib/pedago/learningLinks.js`) : le rapprochement par
  // mots-clés ne purge **que ses propres liens** (origin='keyword', lot P0) ; la curation
  // relue (migration 227, stockée sous origin='import' et bloquante), les saisies, les
  // reprises éditoriales (migration 300) et les liens des scripts survivent à un import
  // (audit du 25/09/2026, § 1.3.3). Purge limitée aux questions du fichier (P4, audit du
  // 19/11/2026) : un import partiel ne touche pas aux liens des autres questions. Même
  // transaction que l'upsert des questions (route d'import).
  if (!dryRun) {
    await learningLinks.replaceKeywordGlossaryLinks(deps, {
      questionCodes: validRows.map(({ payload }) => payload.question_code),
      links,
    });
  }
  return links.length;
}

/**
 * Statut des lignes dont la cellule est vide : celui de la question existante, sinon `actif`.
 * Muté sur place (les payloads sont propres à cet import).
 */
async function resolveMissingStatuts(deps, validRows) {
  const missing = validRows.filter(({ payload }) => payload.statut == null);
  if (missing.length === 0) return;
  const rows = await deps.queryAll('SELECT question_code, statut FROM quiz_questions');
  const current = new Map(
    (Array.isArray(rows) ? rows : []).map((r) => [String(r.question_code), r.statut]),
  );
  for (const { payload } of missing) {
    payload.statut = current.get(String(payload.question_code)) || 'actif';
  }
}

/**
 * E36 (quiz) — l'adresse de photo d'une question peut-elle s'écrire ? Même règle que le
 * formulaire (`https://` ou `/uploads/`) ; une adresse hors règle **déjà enregistrée** pour cette
 * question est tolérée tant qu'elle ne change pas, pour que la question reste modifiable.
 */
async function isQuestionPhotoUrlAccepted(deps, questionCode, photoUrl) {
  if (adressePhotoValide(photoUrl)) return true;
  const [existing] = await deps.queryAll(
    'SELECT photo_url FROM quiz_questions WHERE question_code = ? LIMIT 1',
    [questionCode],
  );
  return Boolean(existing) && asTrimmedString(existing.photo_url) === asTrimmedString(photoUrl);
}

/** Écarte, avec une erreur de ligne, les questions du fichier dont l'adresse de photo est refusée. */
async function filterImportPhotoUrls(deps, rows) {
  const kept = [];
  const errors = [];
  for (const entry of rows) {
    const { payload, rowNumber } = entry;
    if (await isQuestionPhotoUrlAccepted(deps, payload.question_code, payload.photo_url)) {
      kept.push(entry);
    } else {
      errors.push({ row: rowNumber, field: 'photo_url', error: ERREUR_ADRESSE_PHOTO });
    }
  }
  return { rows: kept, errors };
}

async function applyFmQuizImport(deps, categoryRows, questionRows, options = {}) {
  const dryRun = !!options.dryRun;
  const report = buildImportReportBase(dryRun, questionRows.length, {
    categories_synced: 0,
    glossary_links_synced: 0,
  });

  assertMaxImportRows(questionRows.length, MAX_IMPORT_ROWS);

  const categories = collectCatalog(
    categoryRows,
    buildCategoryPayload,
    validateCategoryPayload,
    report,
  );

  const parsedRows = collectValidRows(
    questionRows,
    buildQuestionPayload,
    (payload, rowNumber) => validateQuestionPayload(payload, rowNumber, categories.slugs),
    report,
    { countInvalid: true },
  );
  const photoCheck = await filterImportPhotoUrls(deps, parsedRows);
  report.errors.push(...photoCheck.errors);
  report.totals.skipped_invalid += photoCheck.errors.length;
  // P2 (audit du 19/11/2026) : une ligne dont l'emplacement (catégorie, numéro) est déjà pris
  // par une autre question est écartée avec une erreur de ligne, au lieu d'écraser celle-ci.
  const slotCheck = await filterImportSlotConflicts(deps, photoCheck.rows, QUESTION_SLOT);
  report.errors.push(...slotCheck.errors);
  report.totals.skipped_invalid += slotCheck.errors.length;
  const validRows = slotCheck.rows;

  reportValidRows(report, validRows, ['question_code', 'categorie_slug']);

  if (dryRun) {
    const existingCodes = await loadExistingQuestionCodes(deps, EXISTING_CODES_SQL);
    countDryRunUpserts(validRows, existingCodes, report.totals);
    report.totals.categories_synced = categories.payloads.length;
    report.totals.glossary_links_synced = await syncGlossaryLinks(validRows, deps, true);
    return report;
  }

  report.totals.categories_synced = await executeCatalogUpserts(
    deps,
    categories.payloads,
    CATEGORY_UPSERT_SQL,
    (payload) => buildParamsFromFieldKeys(payload, CATEGORY_FIELD_KEYS),
  );

  const existingCodes = await loadExistingQuestionCodes(deps, EXISTING_CODES_SQL);
  await resolveMissingStatuts(deps, validRows);
  await executeQuestionUpserts(deps, validRows, {
    sql: QUESTION_UPSERT_SQL,
    buildParams: buildQuestionUpsertParams,
    existingCodes,
    totals: report.totals,
  });

  report.totals.glossary_links_synced = await syncGlossaryLinks(validRows, deps, false);
  return report;
}

async function buildFmQuizTemplateWorkbook() {
  return buildTemplateWorkbook(SHEETS);
}

async function buildFmQuizExportWorkbook(data) {
  return buildExportWorkbook(SHEETS, data);
}

const CATEGORY_SELECT_SQL = `SELECT ${CATEGORY_FIELD_KEYS.join(', ')} FROM quiz_categories`;
/** Colonnes lues à l'export : `difficulte_label` est dérivé, jamais relu (retrait en cours). */
const EXPORT_SELECT_COLUMNS = QUESTION_FIELD_KEYS.filter((key) => key !== 'difficulte_label')
  .map((key) => `q.${key}`)
  .join(', ');
/** Colonnes rendues telles quelles par `loadFmQuizExportRows` (les autres : `NULL` → ''). */
const EXPORT_RAW_KEYS = [
  'question_code',
  'categorie_slug',
  'numero_dans_categorie',
  'question',
  'choix_a',
  'choix_b',
  'choix_c',
  'reponse_correcte',
];

async function loadFmQuizExportRows(deps, options = {}) {
  const { queryAll } = deps;
  const theme = exportSlugFilter(options.theme);
  const categorieSlug = exportSlugFilter(options.categorieSlug);

  const categoryFilter = buildExportWhere([
    ['theme', theme],
    ['slug', categorieSlug],
  ]);
  let categories = await queryAll(
    `${CATEGORY_SELECT_SQL} WHERE ${categoryFilter.where} ${CATALOG_ORDER_SQL}`,
    categoryFilter.params,
  );

  const { where, params } = buildExportWhere([
    ['q.statut', exportStatutFilter(options)],
    ['q.categorie_slug', categorieSlug],
    ['c.theme', theme],
  ]);
  const questions = await queryAll(
    `SELECT ${EXPORT_SELECT_COLUMNS}, c.theme
       FROM quiz_questions q
       JOIN quiz_categories c ON c.slug = q.categorie_slug
      WHERE ${where}
      ORDER BY c.theme ASC, q.categorie_slug ASC, q.numero_dans_categorie ASC`,
    params,
  );

  if (theme || categorieSlug) {
    categories = await narrowExportCatalog(
      queryAll,
      categories,
      CATEGORY_SELECT_SQL,
      questions.map((q) => q.categorie_slug),
    );
  }

  return {
    categories: categories.map((c) =>
      catalogExportRow(c, CATEGORY_TEMPLATE_HEADERS, CATEGORY_HEADER_ALIASES),
    ),
    questions: questions.map((q) => ({
      ...questionExportRow(q, QUESTION_TEMPLATE_HEADERS, EXPORT_RAW_KEYS),
      id: parseQuestionIdFromCode(q.question_code),
      difficulte_label: quizDifficulteLabel(q.difficulte) || '',
      theme: q.theme || '',
    })),
  };
}

module.exports = {
  MAX_IMPORT_ROWS,
  QUESTION_UPSERT_SQL,
  QUESTION_UPSERT_SQL_FORM,
  buildQuestionUpsertParams,
  resolveImportRows,
  applyFmQuizImport,
  isQuestionPhotoUrlAccepted,
  buildFmQuizTemplateWorkbook,
  buildFmQuizExportWorkbook,
  loadFmQuizExportRows,
  buildCategoryPayload,
  buildQuestionPayload,
  validateCategoryPayload,
  validateQuestionPayload,
  parseFmQuizWorkbook,
  combineKeywords,
};
