'use strict';

/**
 * Cœur commun des imports/exports de questions : `glQcmImport` (QCM biomes G&L),
 * `glQcmLoreImport` (QCM lore G&L) et `fmQuizImport` (quiz ForêtMap).
 *
 * Au-dessus du moteur tableur (`xlsxImportCore.js`, commun à tous les imports), ce module porte
 * ce qui est propre aux classeurs de questions : une feuille de questions, une ou deux feuilles
 * de catalogue (`<préfixe>_slug`, `<préfixe>_nom`, `ordre`).
 *
 * Restent dans chaque import : tables, colonnes, valeurs par défaut, règles métier, ordre des
 * étapes. Une différence entre les trois se passe en paramètre ; ne pas ajouter ici de cas par
 * produit. Les noms de tables et de colonnes sont des constantes de l'appelant, jamais une saisie.
 */

const { buildWorkbookBuffer } = require('../spreadsheet');
const { CHOICE_LETTERS } = require('../qcmChoices');
const { asTrimmedString } = require('./stringHelpers');
const { normalizeOptionalString } = require('./httpHelpers');
const { normalizeQuestionBodyCommon } = require('./questionCrudCore');
const {
  readSheetRows,
  normalizeHttpsUrl,
  parseImportWorkbook,
  collectValidRows,
  rowToExportArrayByHeaders,
} = require('./xlsxImportCore');

const choiceKey = (letter) => `choix_${letter.toLowerCase()}`;
const CHOICE_KEYS = Object.freeze(CHOICE_LETTERS.map(choiceKey));
const FEEDBACK_KEYS = Object.freeze([
  'feedback_correct',
  ...CHOICE_LETTERS.map((letter) => `feedback_${letter.toLowerCase()}`),
]);

// --- Colonnes ---------------------------------------------------------------------------------

/** Colonnes écrites en base : les entêtes du modèle, `question_code` en tête à la place de `id`. */
function questionFieldKeys(headers) {
  return ['question_code', ...headers.filter((h) => h !== 'id' && h !== 'question_code')];
}

/** Entêtes admises sur la feuille des questions (chacune porte le nom de son champ). */
function questionHeaderAliases(headers) {
  return new Map(['question_code', ...headers].map((header) => [header, header]));
}

/** Entêtes admises sur une feuille de catalogue, avec ou sans préfixe. */
function catalogHeaderAliases(prefix, extraKeys) {
  return new Map([
    [`${prefix}_slug`, 'slug'],
    ['slug', 'slug'],
    [`${prefix}_nom`, 'nom'],
    ['nom', 'nom'],
    ['description', 'description'],
    ['ordre', 'order_index'],
    ['order_index', 'order_index'],
    ...extraKeys.map((key) => [key, key]),
  ]);
}

// --- Lecture des lignes -----------------------------------------------------------------------

/** Lit les feuilles demandées : `{ clé du résultat: nom de la feuille }`. */
async function readImportSheets(buffer, options, sheetNames) {
  const wb = await parseImportWorkbook(buffer, options);
  return Object.fromEntries(
    Object.entries(sheetNames).map(([key, name]) => [key, readSheetRows(wb, name)]),
  );
}

/** Champs communs aux catalogues ; chaque import ajoute les siens (emoji, thème, plateau). */
function readCatalogFields(mapped) {
  return {
    slug: asTrimmedString(mapped.slug).toLowerCase(),
    nom: asTrimmedString(mapped.nom),
    description: normalizeOptionalString(mapped.description),
    order_index: Number(mapped.order_index) || 0,
  };
}

/** Champs communs aux questions (ceux du formulaire admin) ; code donné, sinon tiré de `id`. */
function readQuestionFields(mapped, formatCode) {
  const common = normalizeQuestionBodyCommon(mapped);
  return {
    ...common,
    question_code: mapped.question_code ? common.question_code : formatCode(mapped.id),
  };
}

/** Champs d'adresse web : `http://` devient `https://`, vide devient `null`. */
function readHttpsUrlFields(mapped, keys) {
  return Object.fromEntries(
    keys.map((key) => [key, normalizeOptionalString(normalizeHttpsUrl(mapped[key]))]),
  );
}

// --- Contrôles (chaque fonction rend une liste d'erreurs de ligne) ------------------------------

function catalogIdentityErrors(payload, row, prefix) {
  const errors = [];
  if (!payload.slug) errors.push({ row, field: `${prefix}_slug`, error: 'slug requis' });
  if (!payload.nom) errors.push({ row, field: `${prefix}_nom`, error: 'nom requis' });
  return errors;
}

/**
 * Code, rattachements, numéro et énoncé.
 * @param {string} codeError message quand le code manque
 * @param {Record<string, Set<string>>} knownSlugs valeurs connues par champ, dans l'ordre des contrôles
 */
function questionIdentityErrors(payload, row, codeError, knownSlugs) {
  const errors = [];
  if (!payload.question_code) errors.push({ row, field: 'id', error: codeError });
  for (const [field, known] of Object.entries(knownSlugs)) {
    if (!payload[field]) errors.push({ row, field, error: `${field} requis` });
    else if (!known.has(payload[field])) {
      errors.push({ row, field, error: `${field} inconnu: ${payload[field]}` });
    }
  }
  if (!payload.numero_dans_categorie) {
    errors.push({ row, field: 'numero_dans_categorie', error: 'numero_dans_categorie requis' });
  }
  if (!payload.question) errors.push({ row, field: 'question', error: 'question requise' });
  return errors;
}

function requiredChoiceErrors(payload, row, letters) {
  return letters
    .map(choiceKey)
    .filter((key) => !payload[key])
    .map((key) => ({ row, field: key, error: `${key} requis` }));
}

function answerLetterErrors(payload, row) {
  if (payload.reponse_correcte) return [];
  return [{ row, field: 'reponse_correcte', error: 'reponse_correcte invalide (A-E)' }];
}

// --- Rapport ----------------------------------------------------------------------------------

/** Lignes valides d'une feuille de catalogue, et l'ensemble de leurs slugs. */
function collectCatalog(rows, buildPayload, validate, report) {
  const payloads = collectValidRows(rows, buildPayload, validate, report).map((r) => r.payload);
  return { payloads, slugs: new Set(payloads.map((payload) => payload.slug)) };
}

/** Nombre de lignes valides et aperçu des cinq premières (`keys`, puis l'énoncé coupé). */
function reportValidRows(report, validRows, keys) {
  report.totals.valid = validRows.length;
  report.preview = validRows.slice(0, 5).map(({ payload }) => ({
    ...Object.fromEntries(keys.map((key) => [key, payload[key]])),
    question: payload.question.slice(0, 80),
  }));
}

// --- Écriture ---------------------------------------------------------------------------------

/**
 * `INSERT … ON DUPLICATE KEY UPDATE` d'une table ; la première colonne est la clé. Un feedback
 * vide n'efface pas celui en base (la fiche admin, elle, l'efface : `toFormFeedbackUpsertSql`).
 */
function buildUpsertSql(table, columns, { updatedAt = true } = {}) {
  for (const name of [table, ...columns]) {
    if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`Identifiant SQL invalide : ${name}`);
  }
  const updates = columns
    .slice(1)
    .map((column) =>
      FEEDBACK_KEYS.includes(column)
        ? `${column} = COALESCE(NULLIF(VALUES(${column}), ''), ${column})`
        : `${column} = VALUES(${column})`,
    );
  const dates = updatedAt ? ['created_at', 'updated_at'] : ['created_at'];
  if (updatedAt) updates.push('updated_at = NOW()');
  return `
  INSERT INTO ${table} (${[...columns, ...dates].join(', ')})
  VALUES (${[...columns.map(() => '?'), ...dates.map(() => 'NOW()')].join(', ')})
  ON DUPLICATE KEY UPDATE
    ${updates.join(',\n    ')}
`;
}

// --- Modèle et export ---------------------------------------------------------------------------

/** Classeur modèle : une ligne d'exemple par feuille (`{ name, headers, sample }`). */
function buildTemplateWorkbook(sheets) {
  return buildWorkbookBuffer(
    sheets.map(({ name, headers, sample }) => ({ name, aoa: [headers, sample] })),
  );
}

/** Classeur d'export : mêmes feuilles que le modèle, remplies avec `data[key]`. */
function buildExportWorkbook(sheets, data) {
  return buildWorkbookBuffer(
    sheets.map(({ key, name, headers }) => ({
      name,
      aoa: [headers, ...data[key].map((row) => rowToExportArrayByHeaders(row, headers))],
    })),
  );
}

/** Statut demandé à l'export : `actif` par défaut, `null` (aucun filtre) pour `all`. */
function exportStatutFilter(options) {
  return options.statut === 'all' ? null : options.statut || 'actif';
}

function exportSlugFilter(value) {
  return asTrimmedString(value).toLowerCase() || null;
}

/** Clause `WHERE` d'un export à partir de paires `[colonne, valeur]` (valeur vide : ignorée). */
function buildExportWhere(filters) {
  const active = filters.filter(([, value]) => value);
  return {
    where: ['1=1', ...active.map(([column]) => `${column} = ?`)].join(' AND '),
    params: active.map(([, value]) => value),
  };
}

const CATALOG_ORDER_SQL = 'ORDER BY order_index ASC, slug ASC';

/** Catalogue réduit aux slugs cités par les questions exportées ; entier si aucun n'est cité. */
async function narrowExportCatalog(queryAll, catalog, selectSql, citedSlugs) {
  const slugs = [...new Set(citedSlugs.map(String).filter(Boolean))];
  if (slugs.length === 0) return catalog;
  return queryAll(
    `${selectSql} WHERE slug IN (${slugs.map(() => '?').join(',')}) ${CATALOG_ORDER_SQL}`,
    slugs,
  );
}

/** Ligne d'export d'un catalogue : chaque entête du modèle reprend sa colonne. */
function catalogExportRow(row, headers, aliases) {
  return Object.fromEntries(
    headers.map((header) => {
      const column = aliases.get(header);
      return [header, row[column] ?? (column === 'order_index' ? 0 : '')];
    }),
  );
}

/** Ligne d'export d'une question ; hors `rawKeys` (rendues telles quelles), `NULL` devient ''. */
function questionExportRow(question, headers, rawKeys) {
  return Object.fromEntries(
    headers.map((header) => [
      header,
      rawKeys.includes(header) ? question[header] : (question[header] ?? ''),
    ]),
  );
}

module.exports = {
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
};
