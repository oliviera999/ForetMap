'use strict';

const { asTrimmedString, normalizeImportHeader } = require('./shared/stringHelpers');
const { parseWorkbook, buildWorkbookBuffer } = require('./spreadsheet');
const { getGlImportMaxFileBytes, formatImportMaxFileLabel } = require('./glImportLimits');
const { executeQuestionUpserts, readSheetRows } = require('./shared/xlsxImportCore');
const { resolveWorkbookImportRows } = require('./importRows');
const { createImportReport } = require('./importRows');
const { normalizeTaxonRank } = require('./taxonRank');

/**
 * Import catalogue espèces G&L (XLSX feuilles especes / biomes_stats).
 * Pattern aligné sur lib/glPlayersImport.js — module purement fonctionnel.
 */

const MAX_IMPORT_FILE_BYTES = getGlImportMaxFileBytes('default');
const MAX_IMPORT_ROWS = 500;
const SPECIES_SHEET = 'especes';
const BIOMES_STATS_SHEET = 'biomes_stats';

const SPECIES_TEMPLATE_HEADERS = [
  'id',
  'biome_slug',
  'biome_nom',
  'type',
  'nom_commun',
  'nom_scientifique',
  'groupe',
  'famille',
  'statut_iucn',
  'endemique',
  'role_ecologique',
  'adaptations_cles',
  'taille_adulte',
  'poids_adulte',
  'regime_alimentaire',
  'longevite',
  'reproduction',
  'observation_terrain',
  'description_courte',
  'anecdote',
  'present_dans_qcm',
  'mots_cles',
  'wikipedia_title',
  'wikipedia_url',
  'photo_url',
  'photo_credit',
  'photo_licence',
  'photo_licence_url',
  'statut',
];

const SPECIES_TEMPLATE_SAMPLE_ROW = [
  'SP0001',
  'foret_temperee',
  'Forêt tempérée',
  'faune',
  'Écureuil roux',
  'Sciurus vulgaris',
  'Mammifères',
  'Sciuridés',
  'LC',
  'non',
  'Granivore',
  'Queue touffue, grimpe agile',
  '20–25 cm',
  '250–400 g',
  'Graines, noix, champignons',
  '6–10 ans',
  '2 portées/an',
  'Souvent visible sur les branches',
  'Petit mammifère arboricole commun en forêt.',
  '',
  'non',
  'écureuil, forêt',
  'Écureuil roux',
  'https://fr.wikipedia.org/wiki/Écureuil_roux',
  '',
  '',
  '',
  '',
  'actif',
];

const BIOMES_STATS_TEMPLATE_HEADERS = ['biome_slug', 'biome_nom', 'faune', 'flore', 'total'];

const BIOMES_STATS_TEMPLATE_SAMPLE_ROW = ['foret_temperee', 'Forêt tempérée', '12', '18', '30'];

const SPECIES_FIELD_KEYS = [
  'species_code',
  'biome_slug',
  'type',
  'nom_commun',
  'nom_scientifique',
  'taxon_rank',
  'taxon_source',
  'taxon_source_url',
  'groupe',
  'famille',
  'statut_iucn',
  'endemique',
  'role_ecologique',
  'adaptations_cles',
  'taille_adulte',
  'poids_adulte',
  'regime_alimentaire',
  'longevite',
  'reproduction',
  'observation_terrain',
  'description_courte',
  'anecdote',
  'present_dans_qcm',
  'mots_cles',
  'wikipedia_title',
  'wikipedia_url',
  'photo_url',
  'photo_credit',
  'photo_licence',
  'photo_licence_url',
  'statut',
];

const HEADER_ALIASES = new Map([
  ['id', 'species_code'],
  ['species_code', 'species_code'],
  ['biome_slug', 'biome_slug'],
  ['biome_nom', 'biome_nom'],
  ['type', 'type'],
  ['nom_commun', 'nom_commun'],
  ['nom_scientifique', 'nom_scientifique'],
  ['taxon_rank', 'taxon_rank'],
  ['taxon_source', 'taxon_source'],
  ['taxon_source_url', 'taxon_source_url'],
  ['groupe', 'groupe'],
  ['famille', 'famille'],
  ['statut_iucn', 'statut_iucn'],
  ['endemique', 'endemique'],
  ['role_ecologique', 'role_ecologique'],
  ['adaptations_cles', 'adaptations_cles'],
  ['taille_adulte', 'taille_adulte'],
  ['poids_adulte', 'poids_adulte'],
  ['regime_alimentaire', 'regime_alimentaire'],
  ['longevite', 'longevite'],
  ['reproduction', 'reproduction'],
  ['observation_terrain', 'observation_terrain'],
  ['description_courte', 'description_courte'],
  ['anecdote', 'anecdote'],
  ['present_dans_qcm', 'present_dans_qcm'],
  ['mots_cles', 'mots_cles'],
  ['wikipedia_title', 'wikipedia_title'],
  ['wikipedia_url', 'wikipedia_url'],
  ['photo_url', 'photo_url'],
  ['photo_credit', 'photo_credit'],
  ['photo_licence', 'photo_licence'],
  ['photo_licence_url', 'photo_licence_url'],
  ['statut', 'statut'],
]);

function normalizeOptionalString(value) {
  const s = asTrimmedString(value);
  return s.length > 0 ? s : null;
}

function normalizeSpeciesType(value) {
  const s = asTrimmedString(value).toLowerCase();
  if (s === 'faune' || s === 'flore') return s;
  return null;
}

function isHttpsUrl(value) {
  const s = asTrimmedString(value);
  if (!s) return true;
  try {
    const url = new URL(s);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeHttpsUrl(value) {
  const s = asTrimmedString(value);
  if (!s) return null;
  if (/^http:\/\//i.test(s)) {
    return s.replace(/^http:\/\//i, 'https://');
  }
  return s;
}

function mapRowToSpeciesShape(row = {}) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    const canonical = HEADER_ALIASES.get(normalizeImportHeader(key));
    if (!canonical) continue;
    out[canonical] = value;
  }
  return out;
}

function buildSpeciesPayload(row = {}) {
  const mapped = mapRowToSpeciesShape(row);
  return {
    species_code: asTrimmedString(mapped.species_code),
    biome_slug: asTrimmedString(mapped.biome_slug),
    biome_nom: normalizeOptionalString(mapped.biome_nom),
    type: normalizeSpeciesType(mapped.type),
    nom_commun: asTrimmedString(mapped.nom_commun),
    nom_scientifique: normalizeOptionalString(mapped.nom_scientifique),
    taxon_rank: normalizeTaxonRank(mapped.taxon_rank),
    taxon_source: normalizeOptionalString(mapped.taxon_source),
    taxon_source_url: normalizeOptionalString(normalizeHttpsUrl(mapped.taxon_source_url)),
    groupe: normalizeOptionalString(mapped.groupe),
    famille: normalizeOptionalString(mapped.famille),
    statut_iucn: normalizeOptionalString(mapped.statut_iucn),
    endemique: normalizeOptionalString(mapped.endemique),
    role_ecologique: normalizeOptionalString(mapped.role_ecologique),
    adaptations_cles: normalizeOptionalString(mapped.adaptations_cles),
    taille_adulte: normalizeOptionalString(mapped.taille_adulte),
    poids_adulte: normalizeOptionalString(mapped.poids_adulte),
    regime_alimentaire: normalizeOptionalString(mapped.regime_alimentaire),
    longevite: normalizeOptionalString(mapped.longevite),
    reproduction: normalizeOptionalString(mapped.reproduction),
    observation_terrain: normalizeOptionalString(mapped.observation_terrain),
    description_courte: normalizeOptionalString(mapped.description_courte),
    anecdote: normalizeOptionalString(mapped.anecdote),
    present_dans_qcm: normalizeOptionalString(mapped.present_dans_qcm),
    mots_cles: normalizeOptionalString(mapped.mots_cles),
    wikipedia_title: normalizeOptionalString(mapped.wikipedia_title),
    wikipedia_url: normalizeOptionalString(normalizeHttpsUrl(mapped.wikipedia_url)),
    photo_url: normalizeOptionalString(normalizeHttpsUrl(mapped.photo_url)),
    photo_credit: normalizeOptionalString(mapped.photo_credit),
    photo_licence: normalizeOptionalString(mapped.photo_licence),
    photo_licence_url: normalizeOptionalString(normalizeHttpsUrl(mapped.photo_licence_url)),
    statut: normalizeOptionalString(mapped.statut) || 'actif',
  };
}

function validateSpeciesPayload(payload, rowNumber) {
  const errors = [];
  if (!payload.species_code) {
    errors.push({ row: rowNumber, field: 'species_code', error: 'Code espèce requis (id)' });
  }
  if (!payload.biome_slug) {
    errors.push({ row: rowNumber, field: 'biome_slug', error: 'biome_slug requis' });
  }
  if (!payload.type) {
    errors.push({ row: rowNumber, field: 'type', error: 'type requis (faune ou flore)' });
  }
  if (!payload.nom_commun) {
    errors.push({ row: rowNumber, field: 'nom_commun', error: 'nom_commun requis' });
  }
  if (payload.wikipedia_url && !isHttpsUrl(payload.wikipedia_url)) {
    errors.push({ row: rowNumber, field: 'wikipedia_url', error: 'URL Wikipedia HTTPS requise' });
  }
  if (payload.photo_url && !isHttpsUrl(payload.photo_url)) {
    errors.push({ row: rowNumber, field: 'photo_url', error: 'URL photo HTTPS requise' });
  }
  if (payload.photo_licence_url && !isHttpsUrl(payload.photo_licence_url)) {
    errors.push({ row: rowNumber, field: 'photo_licence_url', error: 'URL licence HTTPS requise' });
  }
  return errors;
}

function parseBiomeStatsRows(rows = []) {
  const biomes = [];
  let orderIndex = 0;
  for (const row of rows) {
    const slug = asTrimmedString(row.biome_slug);
    const nom = asTrimmedString(row.biome_nom);
    if (!slug || !nom || slug.toUpperCase() === 'TOTAL' || nom.toUpperCase() === 'TOTAL') continue;
    orderIndex += 10;
    biomes.push({ slug, nom, order_index: orderIndex });
  }
  return biomes;
}

/**
 * @param {Buffer} buffer
 * @returns {{ speciesRows: object[], biomeRows: object[] }}
 */
async function parseSpeciesWorkbook(buffer, options = {}) {
  if (!buffer || buffer.length === 0) throw new Error('Fichier import vide');
  const maxBytes = options.maxFileBytes ?? getGlImportMaxFileBytes('default');
  if (buffer.length > maxBytes) {
    throw new Error(`Fichier import trop volumineux (max ${formatImportMaxFileLabel(maxBytes)})`);
  }
  const wb = await parseWorkbook(buffer);
  const speciesRows = readSheetRows(wb, SPECIES_SHEET);
  const biomeRows = parseBiomeStatsRows(readSheetRows(wb, BIOMES_STATS_SHEET));
  return { speciesRows, biomeRows };
}

/** Rapport d'import : forme commune (`lib/importRows.js`), compteurs propres ci-dessous. */
function buildImportReportBase(dryRun, sourceType, rowsCount) {
  return createImportReport({
    dryRun,
    sourceType,
    received: rowsCount,
    extraTotals: { biomes_synced: 0 },
  });
}

function speciesPayloadToDbRow(payload) {
  const row = {};
  for (const key of SPECIES_FIELD_KEYS) {
    row[key] = payload[key] ?? null;
  }
  return row;
}

const SPECIES_UPSERT_SQL = `
  INSERT INTO gl_species (
    species_code, biome_slug, type, nom_commun, nom_scientifique, taxon_rank, taxon_source,
    taxon_source_url, groupe, famille,
    statut_iucn, endemique, role_ecologique, adaptations_cles, taille_adulte, poids_adulte,
    regime_alimentaire, longevite, reproduction, observation_terrain, description_courte,
    anecdote, present_dans_qcm, mots_cles, wikipedia_title, wikipedia_url, photo_url, photo_credit,
    photo_licence, photo_licence_url, statut, created_at, updated_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, NOW(), NOW()
  )
  ON DUPLICATE KEY UPDATE
    biome_slug = VALUES(biome_slug),
    type = VALUES(type),
    nom_commun = VALUES(nom_commun),
    nom_scientifique = VALUES(nom_scientifique),
    taxon_rank = COALESCE(VALUES(taxon_rank), taxon_rank),
    taxon_source = COALESCE(VALUES(taxon_source), taxon_source),
    taxon_source_url = COALESCE(VALUES(taxon_source_url), taxon_source_url),
    groupe = VALUES(groupe),
    famille = VALUES(famille),
    statut_iucn = VALUES(statut_iucn),
    endemique = VALUES(endemique),
    role_ecologique = VALUES(role_ecologique),
    adaptations_cles = VALUES(adaptations_cles),
    taille_adulte = VALUES(taille_adulte),
    poids_adulte = VALUES(poids_adulte),
    regime_alimentaire = VALUES(regime_alimentaire),
    longevite = VALUES(longevite),
    reproduction = VALUES(reproduction),
    observation_terrain = VALUES(observation_terrain),
    description_courte = VALUES(description_courte),
    anecdote = VALUES(anecdote),
    present_dans_qcm = VALUES(present_dans_qcm),
    mots_cles = VALUES(mots_cles),
    wikipedia_title = VALUES(wikipedia_title),
    wikipedia_url = VALUES(wikipedia_url),
    photo_url = VALUES(photo_url),
    photo_credit = VALUES(photo_credit),
    photo_licence = VALUES(photo_licence),
    photo_licence_url = VALUES(photo_licence_url),
    statut = VALUES(statut),
    updated_at = NOW()
`;

function buildSpeciesUpsertParams(payload) {
  const row = speciesPayloadToDbRow(payload);
  return SPECIES_FIELD_KEYS.map((key) => row[key]);
}

async function syncBiomesFromRows(biomeRows, { execute, dryRun }) {
  let synced = 0;
  for (const biome of biomeRows) {
    if (dryRun) {
      synced += 1;
      continue;
    }
    await execute(
      `INSERT INTO gl_biomes (slug, nom, order_index, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), order_index = VALUES(order_index), updated_at = NOW()`,
      [biome.slug, biome.nom, biome.order_index],
    );
    synced += 1;
  }
  return synced;
}

async function ensureBiomeExists(payload, knownBiomes, { execute, dryRun }) {
  if (knownBiomes.has(payload.biome_slug)) return;
  const nom = payload.biome_nom || payload.biome_slug;
  if (!dryRun) {
    await execute(
      `INSERT INTO gl_biomes (slug, nom, order_index, created_at, updated_at)
       VALUES (?, ?, 999, NOW(), NOW())
       ON DUPLICATE KEY UPDATE nom = VALUES(nom), updated_at = NOW()`,
      [payload.biome_slug, nom],
    );
  }
  knownBiomes.add(payload.biome_slug);
}

function validationErrorsToDetails(errors) {
  return (errors || []).map((item) => ({
    field: item.field,
    error: item.error,
  }));
}

async function allocateNextSpeciesCode(queryAll) {
  const rows = await queryAll(
    `SELECT species_code FROM gl_species WHERE species_code REGEXP '^SP[0-9]+$'`,
  );
  let maxNum = 0;
  for (const row of rows) {
    const match = String(row.species_code || '').match(/^SP(\d+)$/i);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return `SP${String(maxNum + 1).padStart(4, '0')}`;
}

/**
 * Groupe de classification demandé par l'éditeur (`clade_id`, table commune `clades`). Hors de
 * `SPECIES_FIELD_KEYS` : un tableur ne le porte pas, et son import ne doit pas vider les groupes.
 * @returns {Promise<string|null|undefined>} `undefined` : pas demandé, le groupe reste ;
 *   `null` : aucun groupe.
 */
async function readCladeId(queryAll, body) {
  if (body?.clade_id === undefined) return undefined;
  const id = normalizeOptionalString(body.clade_id);
  if (!id) return null;
  const [clade] = await queryAll('SELECT id FROM clades WHERE id = ? LIMIT 1', [id]);
  if (clade) return clade.id;
  const err = new Error('Groupe de classification inconnu');
  err.statusCode = 400;
  err.details = [{ field: 'clade_id', error: 'Groupe de classification inconnu' }];
  throw err;
}

/**
 * UPSERT d'une seule espèce catalogue.
 * @returns {{ created: boolean, payload: object }}
 */
async function upsertSpeciesRow(deps, body, options = {}) {
  const { queryAll, execute } = deps;
  const forceCode = options.species_code ? asTrimmedString(options.species_code) : null;
  const payload = buildSpeciesPayload(body);
  if (!payload.species_code && !forceCode) {
    payload.species_code = await allocateNextSpeciesCode(queryAll);
  } else if (forceCode) {
    payload.species_code = forceCode;
  }

  const rowErrors = validateSpeciesPayload(payload, 1);
  if (rowErrors.length) {
    const err = new Error('Données espèce invalides');
    err.statusCode = 400;
    err.details = validationErrorsToDetails(rowErrors);
    throw err;
  }

  const existing = await queryAll(
    'SELECT species_code FROM gl_species WHERE species_code = ? LIMIT 1',
    [payload.species_code],
  );
  const created = existing.length === 0;
  if (created && options.requireExisting) {
    const err = new Error('Espèce introuvable');
    err.statusCode = 404;
    throw err;
  }
  if (!created && options.requireNew) {
    const err = new Error('Ce code espèce existe déjà');
    err.statusCode = 409;
    throw err;
  }

  const cladeId = await readCladeId(queryAll, body);

  const knownBiomes = new Set(
    (await queryAll('SELECT slug FROM gl_biomes')).map((r) => String(r.slug)),
  );
  await ensureBiomeExists(payload, knownBiomes, { execute, dryRun: false });
  await execute(SPECIES_UPSERT_SQL, buildSpeciesUpsertParams(payload));
  if (cladeId !== undefined) {
    await execute('UPDATE gl_species SET clade_id = ? WHERE species_code = ?', [
      cladeId,
      payload.species_code,
    ]);
  }

  return { created, payload };
}

/**
 * Import des espèces (feuille « especes »), à blanc avec `options.dryRun`.
 * @param {object} deps
 * @param {Function} deps.queryAll
 * @param {Function} deps.execute
 * @param {object[]} speciesRows — lignes brutes feuille especes
 * @param {object} [options]
 */
async function applySpeciesImport(deps, speciesRows, options = {}) {
  const { queryAll, execute } = deps;
  const dryRun = !!options.dryRun;
  const syncBiomes = options.syncBiomes !== false;
  const biomeRows = Array.isArray(options.biomeRows) ? options.biomeRows : [];

  const report = buildImportReportBase(dryRun, 'xlsx', speciesRows.length);
  if (speciesRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Trop de lignes (max ${MAX_IMPORT_ROWS})`);
  }

  if (syncBiomes && biomeRows.length > 0) {
    report.totals.biomes_synced = await syncBiomesFromRows(biomeRows, { execute, dryRun });
  }

  const existingRows = await queryAll('SELECT species_code FROM gl_species');
  const existingCodes = new Set(existingRows.map((r) => String(r.species_code)));
  const knownBiomes = new Set([
    ...biomeRows.map((b) => b.slug),
    ...(await queryAll('SELECT slug FROM gl_biomes')).map((r) => String(r.slug)),
  ]);

  const validRows = [];
  for (let i = 0; i < speciesRows.length; i += 1) {
    const rowNumber = i + 2;
    const payload = buildSpeciesPayload(speciesRows[i]);
    const rowErrors = validateSpeciesPayload(payload, rowNumber);
    if (rowErrors.length) {
      report.errors.push(...rowErrors);
      report.totals.skipped_invalid += 1;
      continue;
    }
    validRows.push({ rowNumber, payload });
  }

  report.totals.valid = validRows.length;
  report.preview = validRows.slice(0, 5).map(({ payload }) => ({
    species_code: payload.species_code,
    biome_slug: payload.biome_slug,
    type: payload.type,
    nom_commun: payload.nom_commun,
  }));

  if (dryRun) {
    for (const { payload } of validRows) {
      if (existingCodes.has(payload.species_code)) report.totals.updated += 1;
      else report.totals.created += 1;
    }
    return report;
  }

  // Biomes inconnus créés d'abord (rare : le Set les court-circuite presque toujours),
  // puis upserts espèces par lots de 100 (G4) — comptage par ligne inchangé.
  for (const { payload } of validRows) {
    await ensureBiomeExists(payload, knownBiomes, { execute, dryRun });
  }
  await executeQuestionUpserts({ execute }, validRows, {
    sql: SPECIES_UPSERT_SQL,
    buildParams: buildSpeciesUpsertParams,
    existingCodes,
    totals: report.totals,
    codeOf: (payload) => payload.species_code,
  });

  return report;
}

function speciesRowToExportArray(row) {
  return [
    row.id ?? '',
    row.biome_slug ?? '',
    row.biome_nom ?? '',
    row.type ?? '',
    row.nom_commun ?? '',
    row.nom_scientifique ?? '',
    row.groupe ?? '',
    row.famille ?? '',
    row.statut_iucn ?? '',
    row.endemique ?? '',
    row.role_ecologique ?? '',
    row.adaptations_cles ?? '',
    row.taille_adulte ?? '',
    row.poids_adulte ?? '',
    row.regime_alimentaire ?? '',
    row.longevite ?? '',
    row.reproduction ?? '',
    row.observation_terrain ?? '',
    row.description_courte ?? '',
    row.anecdote ?? '',
    row.present_dans_qcm ?? '',
    row.mots_cles ?? '',
    row.wikipedia_title ?? '',
    row.wikipedia_url ?? '',
    row.photo_url ?? '',
    row.photo_credit ?? '',
    row.photo_licence ?? '',
    row.photo_licence_url ?? '',
    row.statut ?? '',
  ];
}

function biomeStatsRowToExportArray(row) {
  return [
    row.biome_slug ?? '',
    row.biome_nom ?? '',
    row.faune ?? '',
    row.flore ?? '',
    row.total ?? '',
  ];
}

async function buildSpeciesTemplateWorkbook() {
  return buildWorkbookBuffer([
    { name: SPECIES_SHEET, aoa: [SPECIES_TEMPLATE_HEADERS, SPECIES_TEMPLATE_SAMPLE_ROW] },
    {
      name: BIOMES_STATS_SHEET,
      aoa: [BIOMES_STATS_TEMPLATE_HEADERS, BIOMES_STATS_TEMPLATE_SAMPLE_ROW],
    },
  ]);
}

async function buildSpeciesExportWorkbook({ speciesRows, biomeStatsRows }) {
  const speciesData = [SPECIES_TEMPLATE_HEADERS, ...speciesRows.map(speciesRowToExportArray)];
  const biomeData = [
    BIOMES_STATS_TEMPLATE_HEADERS,
    ...biomeStatsRows.map(biomeStatsRowToExportArray),
  ];
  return buildWorkbookBuffer([
    { name: SPECIES_SHEET, aoa: speciesData },
    { name: BIOMES_STATS_SHEET, aoa: biomeData },
  ]);
}

async function loadSpeciesExportRows(deps, options = {}) {
  const { queryAll } = deps;
  const statut = options.statut === 'all' ? null : options.statut || 'actif';
  const biomeSlug = asTrimmedString(options.biomeSlug).toLowerCase() || null;

  const params = [];
  let speciesWhere = '1=1';
  if (statut) {
    speciesWhere += ' AND s.statut = ?';
    params.push(statut);
  }
  if (biomeSlug) {
    speciesWhere += ' AND s.biome_slug = ?';
    params.push(biomeSlug);
  }

  const speciesDb = await queryAll(
    `SELECT s.species_code, s.biome_slug, b.nom AS biome_nom, s.type, s.nom_commun, s.nom_scientifique,
            s.groupe, s.famille, s.statut_iucn, s.endemique, s.role_ecologique, s.adaptations_cles,
            s.taille_adulte, s.poids_adulte, s.regime_alimentaire, s.longevite, s.reproduction,
            s.observation_terrain, s.description_courte, s.anecdote, s.present_dans_qcm, s.mots_cles,
            s.wikipedia_title, s.wikipedia_url, s.photo_url, s.photo_credit, s.photo_licence,
            s.photo_licence_url, s.statut
       FROM gl_species s
  INNER JOIN gl_biomes b ON b.slug = s.biome_slug
      WHERE ${speciesWhere}
      ORDER BY s.biome_slug ASC, s.type ASC, s.nom_commun ASC`,
    params,
  );

  const speciesRows = speciesDb.map((row) => ({
    id: row.species_code,
    biome_slug: row.biome_slug,
    biome_nom: row.biome_nom || '',
    type: row.type,
    nom_commun: row.nom_commun,
    nom_scientifique: row.nom_scientifique || '',
    groupe: row.groupe || '',
    famille: row.famille || '',
    statut_iucn: row.statut_iucn || '',
    endemique: row.endemique || '',
    role_ecologique: row.role_ecologique || '',
    adaptations_cles: row.adaptations_cles || '',
    taille_adulte: row.taille_adulte || '',
    poids_adulte: row.poids_adulte || '',
    regime_alimentaire: row.regime_alimentaire || '',
    longevite: row.longevite || '',
    reproduction: row.reproduction || '',
    observation_terrain: row.observation_terrain || '',
    description_courte: row.description_courte || '',
    anecdote: row.anecdote || '',
    present_dans_qcm: row.present_dans_qcm || '',
    mots_cles: row.mots_cles || '',
    wikipedia_title: row.wikipedia_title || '',
    wikipedia_url: row.wikipedia_url || '',
    photo_url: row.photo_url || '',
    photo_credit: row.photo_credit || '',
    photo_licence: row.photo_licence || '',
    photo_licence_url: row.photo_licence_url || '',
    statut: row.statut || 'actif',
  }));

  const biomeParams = [];
  const joinStatut = statut ? ' AND s.statut = ?' : '';
  if (statut) biomeParams.push(statut);
  const biomeWhere = biomeSlug ? ' WHERE b.slug = ?' : '';
  if (biomeSlug) biomeParams.push(biomeSlug);

  const biomeStatsDb = await queryAll(
    `SELECT b.slug AS biome_slug, b.nom AS biome_nom,
            SUM(CASE WHEN s.type = 'faune' THEN 1 ELSE 0 END) AS faune,
            SUM(CASE WHEN s.type = 'flore' THEN 1 ELSE 0 END) AS flore,
            COUNT(s.id) AS total
       FROM gl_biomes b
  LEFT JOIN gl_species s ON s.biome_slug = b.slug${joinStatut}
      ${biomeWhere}
      GROUP BY b.slug, b.nom, b.order_index
      ORDER BY b.order_index ASC, b.slug ASC`,
    biomeParams,
  );

  const biomeStatsRows = biomeStatsDb.map((row) => ({
    biome_slug: row.biome_slug,
    biome_nom: row.biome_nom,
    faune: Number(row.faune || 0),
    flore: Number(row.flore || 0),
    total: Number(row.total || 0),
  }));

  return { speciesRows, biomeStatsRows };
}

/** Lignes du classeur d'import (décodage base64 commun, parseur métier local). */
const resolveImportRows = (body = {}) => resolveWorkbookImportRows(body, parseSpeciesWorkbook);

module.exports = {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  SPECIES_SHEET,
  BIOMES_STATS_SHEET,
  SPECIES_FIELD_KEYS,
  SPECIES_TEMPLATE_HEADERS,
  SPECIES_UPSERT_SQL,
  asTrimmedString,
  normalizeTaxonRank,
  buildSpeciesPayload,
  validateSpeciesPayload,
  parseSpeciesWorkbook,
  parseBiomeStatsRows,
  buildSpeciesUpsertParams,
  speciesPayloadToDbRow,
  resolveImportRows,
  applySpeciesImport,
  upsertSpeciesRow,
  allocateNextSpeciesCode,
  validationErrorsToDetails,
  buildSpeciesTemplateWorkbook,
  buildSpeciesExportWorkbook,
  loadSpeciesExportRows,
};
