'use strict';

/**
 * Import/export XLSX des QCM biomes GL. Le moteur tableur vit dans `lib/shared/xlsxImportCore.js`,
 * le cœur commun aux trois imports de questions dans `lib/shared/questionImportCore.js` ; ce
 * module garde ce qui est propre au dataset : colonnes photos/Wikipédia, biome_slug (normalisé
 * via le registre des biomes), validation « 4 choix requis, le cinquième facultatif », tirage
 * « Tenir à deux », glossaire G&L.
 */

const { getGlImportMaxFileBytes } = require('./glImportLimits');
const {
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
  asTrimmedString,
} = require('./glossaryMatch');
const { CHOICE_LETTERS } = require('./qcmChoices');
const { normalizeOptionalString } = require('./shared/httpHelpers');
const { normalizeOptionalStringFields } = require('./shared/questionCrudCore');
const { toFormFeedbackUpsertSql } = require('./shared/feedbackUpsertSql');
const { normalizeLoreBiomeSlug } = require('./glBiomesRegistry');
const { isQuestionTaxonomie } = require('./glUsageTenir');
const {
  replaceImportedGlossaryLinks,
  syncImportedGlossaryLinks,
} = require('./gl/questionGlossaryLinks');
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
  chunkRows,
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

const MAX_IMPORT_FILE_BYTES = getGlImportMaxFileBytes('default');
const MAX_IMPORT_ROWS = 800;
const CATEGORIES_SHEET = 'categories';
const QUESTIONS_SHEET = 'questions';

const CATEGORY_TEMPLATE_HEADERS = [
  'categorie_slug',
  'categorie_nom',
  'emoji',
  'description',
  'ordre',
];

const CATEGORY_TEMPLATE_SAMPLE_ROW = [
  'ecologie',
  'Écologie',
  '🌿',
  'Questions sur les interactions et les écosystèmes.',
  '1',
];

const QUESTION_TEMPLATE_HEADERS = [
  'id',
  'biome_slug',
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
  'mots_cles',
  'photo_url',
  'photo_url_hd',
  'photo_description_url',
  'photo_filename',
  'photo_credit',
  'photo_licence',
  'photo_licence_url',
  'photo_legende',
  'photo_sujet',
  'wikipedia_title',
  'wikipedia_url',
  'photo_method',
  'statut',
  ...FEEDBACK_KEYS,
];

const QUESTION_TEMPLATE_SAMPLE_ROW = [
  '1',
  'foret_temperee',
  'ecologie',
  '1',
  'Qu’est-ce qu’un biome ?',
  'Une grande région écologique homogène',
  'Un animal de la forêt',
  'Une plante comestible',
  'Un type de sol uniquement',
  'Une zone urbaine',
  'A',
  '',
  'base',
  '1',
  'facile',
  '',
  'biome, écologie',
  'biome',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  'actif',
  'Exact ! Les grandes oreilles du fennec dissipent la chaleur.',
  '',
  'Non. Aucune couleur de fourrure ne repousse le soleil.',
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

const CATEGORY_FIELD_KEYS = ['slug', 'nom', 'emoji', 'description', 'order_index'];
const QUESTION_FIELD_KEYS = questionFieldKeys(QUESTION_TEMPLATE_HEADERS);
const CATEGORY_HEADER_ALIASES = catalogHeaderAliases('categorie', ['emoji']);
const QUESTION_HEADER_ALIASES = questionHeaderAliases(QUESTION_TEMPLATE_HEADERS);

const { formatQuestionCode, parseQuestionIdFromCode } = createQuestionCodeHelpers('QCM');

function buildCategoryPayload(row = {}) {
  const mapped = mapRow(row, CATEGORY_HEADER_ALIASES);
  return { ...readCatalogFields(mapped), emoji: normalizeOptionalString(mapped.emoji) };
}

function validateCategoryPayload(payload, rowNumber) {
  return catalogIdentityErrors(payload, rowNumber, 'categorie');
}

function buildQuestionPayload(row = {}) {
  const mapped = mapRow(row, QUESTION_HEADER_ALIASES);
  return {
    ...readQuestionFields(mapped, formatQuestionCode),
    biome_slug:
      normalizeLoreBiomeSlug(mapped.biome_slug) || asTrimmedString(mapped.biome_slug).toLowerCase(),
    ...normalizeOptionalStringFields(mapped, [
      'niveau',
      'mots_cles',
      'photo_filename',
      'photo_credit',
      'photo_licence',
      'photo_legende',
      'photo_sujet',
      'wikipedia_title',
      'photo_method',
    ]),
    ...readHttpsUrlFields(mapped, [
      'photo_url',
      'photo_url_hd',
      'photo_description_url',
      'photo_licence_url',
      'wikipedia_url',
    ]),
  };
}

function validateQuestionPayload(payload, rowNumber, knownBiomes, knownCategories) {
  // Le cinquième choix est facultatif (questions vives à 4 choix, `VQCM…`), sauf s'il est
  // donné pour la bonne réponse. La présentation ignore un choix vide.
  const requiredLetters = CHOICE_LETTERS.filter(
    (letter) => letter !== 'E' || payload.reponse_correcte === 'E',
  );
  return [
    ...questionIdentityErrors(payload, rowNumber, 'Code question requis (id)', {
      biome_slug: knownBiomes,
      categorie_slug: knownCategories,
    }),
    ...requiredChoiceErrors(payload, rowNumber, requiredLetters),
    ...answerLetterErrors(payload, rowNumber),
  ];
}

async function parseQcmWorkbook(buffer, options = {}) {
  return readImportSheets(buffer, options, {
    categoryRows: CATEGORIES_SHEET,
    questionRows: QUESTIONS_SHEET,
  });
}

const CATEGORY_UPSERT_SQL = buildUpsertSql('gl_qcm_categories', CATEGORY_FIELD_KEYS);
const QUESTION_UPSERT_SQL = buildUpsertSql('gl_qcm_questions', QUESTION_FIELD_KEYS);
// Variante « fiche éditeur » (PUT/POST formulaire admin) : un feedback vidé est persisté (NULL),
// contrairement à l'upsert d'import qui préserve l'existant sur valeur vide (import XLSX partiel).
const QUESTION_UPSERT_SQL_FORM = toFormFeedbackUpsertSql(QUESTION_UPSERT_SQL);

const EXISTING_CODES_SQL = 'SELECT question_code FROM gl_qcm_questions';

/**
 * Questions qui restent hors du tirage « Tenir à deux » même sur une installation neuve (décision
 * 14 du 19/11) : un import du corpus fait APRÈS les migrations les recréerait sinon avec
 * `usage_tenir = 1`. Comme pour la taxonomie, seules les questions CRÉÉES par l'import sont
 * concernées ; une question existante garde le réglage « Posée en partie » choisi par le prof.
 */
const QUESTIONS_REMPLACEES_PAR_ZONES = Object.freeze([
  // migration 365, ensemble unifié : questions remplacées par les zones
  'QCM0213',
  'QCM0612',
  'QCM0618',
  'QCM0605',
  'QCM0451',
  // décision 34, 24/11 : questions de case qui se lisent sur le plateau
  'QCM0092',
  'QCM0278',
  'QCM0272',
  'QCM0663',
  'QCM0431',
  'QCM0439',
  'QCM0192',
  'QCM0611',
  'QCM0619',
  'QCM0135',
]);
const QUESTIONS_REMPLACEES_SET = new Set(QUESTIONS_REMPLACEES_PAR_ZONES);

function buildQuestionUpsertParams(payload) {
  return buildParamsFromFieldKeys(payload, QUESTION_FIELD_KEYS);
}

async function resolveImportRows(body = {}) {
  return parseQcmWorkbook(decodeImportFileBase64(body));
}

function combineKeywords(payload) {
  return [payload.tags, payload.mots_cles].filter(Boolean).join(', ');
}

async function syncGlossaryLinks(validRows, deps, dryRun) {
  const glossaryRows = await deps.queryAll(
    `SELECT glossary_code, terme, variantes, categorie, definition_courte
       FROM gl_glossary_terms WHERE statut = 'actif'`,
  );
  const glossaryByKey = buildGlossaryLookupMap(glossaryRows);
  return syncImportedGlossaryLinks(deps, validRows, dryRun, {
    dataset: 'qcm',
    resourceType: 'glossary',
    matchCodes: (payload) =>
      matchGlossaryTermsForSpecies(combineKeywords(payload), glossaryByKey).map(
        (term) => term.glossary_code,
      ),
  });
}

async function applyQcmImport(deps, categoryRows, questionRows, options = {}) {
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
  const knownBiomes = new Set(
    (await deps.queryAll('SELECT slug FROM gl_biomes')).map((r) => String(r.slug)),
  );

  const validRows = collectValidRows(
    questionRows,
    buildQuestionPayload,
    (payload, rowNumber) =>
      validateQuestionPayload(payload, rowNumber, knownBiomes, categories.slugs),
    report,
    { countInvalid: true },
  );

  reportValidRows(report, validRows, ['question_code', 'biome_slug', 'categorie_slug']);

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
  // Questions de taxonomie CRÉÉES par cet import : à relever avant les upserts, qui ajoutent
  // les codes créés à `existingCodes`.
  const taxonomieCreees = validRows
    .map(({ payload }) => payload)
    .filter((p) => !existingCodes.has(p.question_code) && isQuestionTaxonomie(p.question))
    .map((p) => p.question_code);
  const remplaceesCreees = validRows
    .map(({ payload }) => payload.question_code)
    .filter((code) => !existingCodes.has(code) && QUESTIONS_REMPLACEES_SET.has(code));
  await executeQuestionUpserts(deps, validRows, {
    sql: QUESTION_UPSERT_SQL,
    buildParams: buildQuestionUpsertParams,
    existingCodes,
    totals: report.totals,
  });
  // Migration 345 : une question de taxonomie ne sort pas du tirage « Tenir à deux ». Seules les
  // questions créées sont concernées ; une question existante garde le réglage « Posée en
  // partie » choisi par le prof (l'upsert ne touche pas `usage_tenir`).
  // Même règle pour `QUESTIONS_REMPLACEES_PAR_ZONES` (décisions 14 et 34) : un seul UPDATE groupé.
  const horsTirage = [...new Set([...taxonomieCreees, ...remplaceesCreees])];
  for (const chunk of chunkRows(horsTirage)) {
    await deps.execute(
      `UPDATE gl_qcm_questions SET usage_tenir = 0 WHERE question_code IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
  }
  report.totals.usage_tenir_retirees = taxonomieCreees.length;
  report.totals.usage_tenir_remplacees = remplaceesCreees.length;

  report.totals.glossary_links_synced = await syncGlossaryLinks(validRows, deps, false);
  return report;
}

async function buildQcmTemplateWorkbook() {
  return buildTemplateWorkbook(SHEETS);
}

async function buildQcmExportWorkbook(data) {
  return buildExportWorkbook(SHEETS, data);
}

const CATEGORY_SELECT_SQL = `SELECT ${CATEGORY_FIELD_KEYS.join(', ')} FROM gl_qcm_categories`;
/** Colonnes rendues telles quelles par `loadQcmExportRows` (les autres : `NULL` → ''). */
const EXPORT_RAW_KEYS = [
  'biome_slug',
  'categorie_slug',
  'numero_dans_categorie',
  'question',
  ...CHOICE_KEYS,
  'reponse_correcte',
];

async function loadQcmExportRows(deps, options = {}) {
  const { queryAll } = deps;
  const biomeSlug = exportSlugFilter(options.biomeSlug);
  const categorieSlug = exportSlugFilter(options.categorieSlug);

  let categories = await queryAll(`${CATEGORY_SELECT_SQL} ${CATALOG_ORDER_SQL}`);

  const { where, params } = buildExportWhere([
    ['statut', exportStatutFilter(options)],
    ['biome_slug', biomeSlug],
    ['categorie_slug', categorieSlug],
  ]);
  const questions = await queryAll(
    `SELECT ${QUESTION_FIELD_KEYS.join(', ')}
       FROM gl_qcm_questions
      WHERE ${where}
      ORDER BY biome_slug ASC, categorie_slug ASC, numero_dans_categorie ASC`,
    params,
  );

  if (biomeSlug || categorieSlug) {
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
      statut: q.statut || 'actif',
    })),
  };
}

module.exports = {
  replaceImportedGlossaryLinks,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  CATEGORIES_SHEET,
  QUESTIONS_SHEET,
  CATEGORY_TEMPLATE_HEADERS,
  QUESTION_TEMPLATE_HEADERS,
  QUESTION_FIELD_KEYS,
  buildCategoryPayload,
  buildQuestionPayload,
  validateQuestionPayload,
  validateCategoryPayload,
  parseQcmWorkbook,
  QUESTION_UPSERT_SQL,
  QUESTION_UPSERT_SQL_FORM,
  buildQuestionUpsertParams,
  resolveImportRows,
  applyQcmImport,
  QUESTIONS_REMPLACEES_PAR_ZONES,
  formatQuestionCode,
  parseQuestionIdFromCode,
  combineKeywords,
  buildQcmTemplateWorkbook,
  buildQcmExportWorkbook,
  loadQcmExportRows,
};
