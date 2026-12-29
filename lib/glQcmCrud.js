'use strict';

/**
 * CRUD admin des questions QCM biomes GL. Adaptateur du socle commun
 * `lib/shared/questionCrudCore.js` (normalisation du corps, liste, allocation de
 * code, flux d'upsert). Restent propres à ce dataset : le SELECT admin, les champs
 * biome/photos/Wikipédia, `niveau` libre (repli 'base') et la synchro glossaire GL
 * (`gl_resource_question_links`, dataset 'qcm').
 */

const {
  asTrimmedString,
  buildGlossaryLookupMap,
  matchGlossaryTermsForSpecies,
} = require('./glossaryMatch');
const { normalizeOptionalString } = require('./shared/httpHelpers');
const {
  normalizeQuestionBodyCommon,
  normalizeOptionalStringFields,
  loadSlugSet,
  allocateNextQuestionCode,
  createOrderClauseBuilder,
  listAdminQuestionsCore,
  upsertQuestionCore,
} = require('./shared/questionCrudCore');
const {
  QUESTION_UPSERT_SQL_FORM,
  buildQuestionUpsertParams,
  validateQuestionPayload,
  combineKeywords,
  replaceImportedGlossaryLinks,
} = require('./glQcmImport');
const {
  buildGlNotionFilter,
  listGlQuestionNotions,
  normalizeNotionId,
} = require('./gl/notionsProgramme');

const VALID_SORTS = new Set(['biome', 'code', 'code_desc', 'category', 'difficulte']);

const ADMIN_QUESTION_SELECT = `
  SELECT q.question_code, q.biome_slug, q.categorie_slug, q.numero_dans_categorie, q.question,
         q.choix_a, q.choix_b, q.choix_c, q.choix_d, q.choix_e,
         q.reponse_correcte, q.reponse_texte, q.niveau, q.difficulte, q.difficulte_label,
         q.notes_pedagogiques, q.tags, q.mots_cles,
         q.photo_url, q.photo_url_hd, q.photo_description_url, q.photo_filename, q.photo_credit,
         q.photo_licence, q.photo_licence_url, q.photo_legende, q.photo_sujet,
         q.wikipedia_title, q.wikipedia_url, q.photo_method, q.statut, q.usage_tenir,
         q.feedback_correct, q.feedback_a, q.feedback_b, q.feedback_c, q.feedback_d, q.feedback_e,
         q.created_at, q.updated_at,
         c.nom AS categorie_nom
    FROM gl_qcm_questions q
    LEFT JOIN gl_qcm_categories c ON c.slug = q.categorie_slug
`;

/** Champs optionnels propres au QCM biomes (mots-clés, photos, Wikipédia). */
const OPTIONAL_EXTRA_FIELDS = [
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
];

/**
 * E13, photo changée (audit 01/12, § 13.4 point 8) : métadonnées qui décrivent le fichier photo
 * lui-même. Elles ne survivent pas à un changement de `photo_url`. `photo_legende` et Wikipédia
 * décrivent le sujet : ils restent.
 */
const PHOTO_FILE_METADATA_FIELDS = [
  'photo_url_hd',
  'photo_description_url',
  'photo_filename',
  'photo_credit',
  'photo_licence',
  'photo_licence_url',
  'photo_sujet',
  'photo_method',
];

/**
 * « Posée en partie » (`usage_tenir`) : `true` / `false` si le corps le précise, `null` sinon
 * (la colonne n'est alors pas touchée : défaut 1 à la création, valeur gardée à la mise à jour).
 */
function parseUsageTenir(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (raw === true || raw === 1 || raw === '1' || raw === 'true') return true;
  if (raw === false || raw === 0 || raw === '0' || raw === 'false') return false;
  return null;
}

function normalizeQuestionApiBody(body = {}) {
  return {
    ...normalizeQuestionBodyCommon(body),
    biome_slug: asTrimmedString(body.biome_slug).toLowerCase(),
    niveau: normalizeOptionalString(body.niveau) || 'base',
    ...normalizeOptionalStringFields(body, OPTIONAL_EXTRA_FIELDS),
  };
}

async function syncSingleQuestionGlossaryLinks(deps, payload) {
  const { queryAll, execute } = deps;
  const glossaryRows = await queryAll(
    `SELECT glossary_code, terme, variantes, categorie, definition_courte
       FROM gl_glossary_terms WHERE statut = 'actif'`,
  );
  const glossaryByKey = buildGlossaryLookupMap(glossaryRows);
  const matched = matchGlossaryTermsForSpecies(combineKeywords(payload), glossaryByKey);

  // Même règle que l'import en lot : seuls les liens `import` non bloquants qui ne correspondent
  // plus sont retirés. Un lien bloquant a été relu, il ne se retire que dans l'écran des liens.
  await replaceImportedGlossaryLinks(execute, queryAll, {
    dataset: 'qcm',
    resourceType: 'glossary',
    refsByCode: new Map([[payload.question_code, matched.map((term) => term.glossary_code)]]),
  });
  return matched.length;
}

async function loadAdminQuestionDetail(deps, code) {
  const question = await deps.queryOne(
    `${ADMIN_QUESTION_SELECT} WHERE q.question_code = ? LIMIT 1`,
    [code],
  );
  if (!question) return question;
  return { ...question, notions: await listGlQuestionNotions(deps, question.question_code) };
}

async function allocateNextGlQcmQuestionCode(deps) {
  return allocateNextQuestionCode(deps, { table: 'gl_qcm_questions', prefix: 'QCM' });
}

const LIST_CONFIG = {
  adminSelect: ADMIN_QUESTION_SELECT,
  validSorts: VALID_SORTS,
  defaultSort: 'biome',
  buildOrderClause: createOrderClauseBuilder(
    { biome: 'q.biome_slug ASC, q.categorie_slug ASC, q.numero_dans_categorie ASC' },
    'biome',
  ),
  searchExtraFields: ['mots_cles'],
  buildFilters(options) {
    const biomeSlug = normalizeOptionalString(options.biomeSlug)?.toLowerCase();
    const categorieSlug = normalizeOptionalString(options.categorieSlug)?.toLowerCase();
    const niveau = normalizeOptionalString(options.niveau);
    const usageTenir = parseUsageTenir(options.usageTenir);
    const notionId = normalizeNotionId(options.notionId);
    return [
      biomeSlug && { clause: 'q.biome_slug = ?', value: biomeSlug },
      categorieSlug && { clause: 'q.categorie_slug = ?', value: categorieSlug },
      niveau && { clause: 'q.niveau = ?', value: niveau },
      usageTenir != null && { clause: 'q.usage_tenir = ?', value: usageTenir ? 1 : 0 },
      notionId && buildGlNotionFilter(notionId),
    ];
  },
  toSummary(row) {
    return {
      question_code: row.question_code,
      biome_slug: row.biome_slug,
      categorie_slug: row.categorie_slug,
      categorie_nom: row.categorie_nom,
      numero_dans_categorie: row.numero_dans_categorie,
      question: row.question,
      niveau: row.niveau,
      difficulte: row.difficulte,
      difficulte_label: row.difficulte_label,
      reponse_correcte: row.reponse_correcte,
      statut: row.statut,
      usage_tenir: Number(row.usage_tenir) === 1,
    };
  },
};

async function listAdminQuestions(deps, options = {}) {
  return listAdminQuestionsCore(deps, options, LIST_CONFIG);
}

const UPSERT_CONFIG = {
  existsSql: 'SELECT question_code FROM gl_qcm_questions WHERE question_code = ? LIMIT 1',
  // Clé unique d'emplacement : contrôlée avant l'upsert (P2, audit ForetMap du 19/11/2026).
  slot: {
    table: 'gl_qcm_questions',
    columns: ['biome_slug', 'categorie_slug', 'numero_dans_categorie'],
  },
  async validate(deps, payload) {
    const knownBiomes = await loadSlugSet(deps, 'SELECT slug FROM gl_biomes');
    const knownCategories = await loadSlugSet(deps, 'SELECT slug FROM gl_qcm_categories');
    return validateQuestionPayload(payload, 0, knownBiomes, knownCategories);
  },
  upsertSql: QUESTION_UPSERT_SQL_FORM,
  buildUpsertParams: buildQuestionUpsertParams,
  syncGlossaryLinks: syncSingleQuestionGlossaryLinks,
  loadDetail: loadAdminQuestionDetail,
};

/**
 * E13 (audit 30/11) : l'éditeur n'envoie pas toutes les colonnes de `OPTIONAL_EXTRA_FIELDS`
 * (métadonnées photo et Wikipédia venues de l'import). Une clé **absente** du corps reprend la
 * valeur en base quand la question existe ; une clé **présente**, même vide, s'écrit (et efface).
 * Pas de `COALESCE` SQL : l'upsert de l'import reste inchangé.
 *
 * E13, photo changée (audit 01/12) : si le corps porte une `photo_url` différente de celle en
 * base, les métadonnées de l'ancienne photo (`PHOTO_FILE_METADATA_FIELDS`) absentes du corps
 * passent à NULL au lieu d'être reprises ; les présentes s'écrivent telles quelles.
 */
async function keepAbsentExtraFields(deps, body, payload, options) {
  const source = body && typeof body === 'object' ? body : {};
  const absent = OPTIONAL_EXTRA_FIELDS.filter(
    (key) => !Object.prototype.hasOwnProperty.call(source, key),
  );
  if (absent.length === 0) return payload;
  const code = asTrimmedString(options.question_code || payload.question_code).toUpperCase();
  if (!code) return payload;
  const existing = await deps.queryOne(
    `SELECT ${OPTIONAL_EXTRA_FIELDS.join(', ')} FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
    [code],
  );
  if (!existing) return payload;
  const photoChanged =
    Object.prototype.hasOwnProperty.call(source, 'photo_url') &&
    asTrimmedString(payload.photo_url) !== asTrimmedString(existing.photo_url);
  for (const key of absent) {
    payload[key] =
      photoChanged && PHOTO_FILE_METADATA_FIELDS.includes(key) ? null : (existing[key] ?? null);
  }
  return payload;
}

async function upsertGlQcmQuestion(deps, body, options = {}) {
  const payload = await keepAbsentExtraFields(deps, body, normalizeQuestionApiBody(body), options);
  const result = await upsertQuestionCore(deps, payload, options, UPSERT_CONFIG);
  // « Posée en partie » : hors du socle commun d'upsert (colonne propre au QCM biomes G&L).
  const usageTenir = parseUsageTenir(body?.usage_tenir);
  const code = result?.question?.question_code;
  if (usageTenir != null && code) {
    await deps.execute('UPDATE gl_qcm_questions SET usage_tenir = ? WHERE question_code = ?', [
      usageTenir ? 1 : 0,
      code,
    ]);
    result.question = await loadAdminQuestionDetail(deps, code);
  }
  return result;
}

module.exports = {
  VALID_SORTS,
  parseUsageTenir,
  normalizeQuestionApiBody,
  loadAdminQuestionDetail,
  allocateNextGlQcmQuestionCode,
  listAdminQuestions,
  upsertGlQcmQuestion,
};
