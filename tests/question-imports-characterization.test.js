'use strict';

/**
 * Caractérisation des trois imports de questions (QCM biomes G&L, QCM lore G&L, quiz ForêtMap),
 * écrite **avant** leur cœur commun `lib/shared/questionImportCore.js` (lot T18 de
 * `docs/AUDIT_TRANSFERTS_FM_GL_2026-12-29.md`).
 *
 * Sans base : des `deps` factices notent chaque requête (texte et paramètres, dans l'ordre).
 * Sont comparés à la référence : lignes lues, messages d'erreur et leur ordre, SQL, paramètres,
 * rapports (essai à blanc et import réel), classeurs modèle et export (ordre des colonnes).
 * Seule normalisation : les espaces du SQL.
 *
 * Régénérer la référence (changement VOULU, à justifier dans la PR) :
 *   QIMPORT_CHAR_RECORD=1 node --test tests/question-imports-characterization.test.js
 *   npx prettier --write tests/fixtures/question-imports-characterization.golden.json
 */

const fs = require('node:fs');
const path = require('node:path');
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');

const biomes = require('../lib/glQcmImport');
const lore = require('../lib/glQcmLoreImport');
const quiz = require('../lib/fmQuizImport');

const GOLDEN_PATH = path.join(
  __dirname,
  'fixtures',
  'question-imports-characterization.golden.json',
);
const RECORD = process.env.QIMPORT_CHAR_RECORD === '1';
const golden = RECORD ? {} : JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));

after(() => {
  if (RECORD) fs.writeFileSync(GOLDEN_PATH, `${JSON.stringify(golden, null, 2)}\n`);
});

function toJson(value) {
  return JSON.stringify(value, (_key, v) => (v === undefined ? '__undefined__' : v), 1);
}

/** Une ligne de texte JSON par élément : référence compacte, ordre des clés compris. */
function lines(items) {
  return items.map((item) => JSON.stringify(JSON.parse(toJson(item))));
}

/** Compare à la référence ; `ordered` compare aussi l'ordre des clés (rapports, exports). */
function expectGolden(name, actual, { ordered = false } = {}) {
  const json = toJson(actual);
  if (RECORD) {
    golden[name] = JSON.parse(json);
    return;
  }
  assert.ok(Object.hasOwn(golden, name), `référence absente : ${name}`);
  assert.deepStrictEqual(JSON.parse(json), golden[name], name);
  if (ordered) assert.strictEqual(json, toJson(golden[name]), `${name} (ordre des clés)`);
}

function normalizeSql(sql) {
  return String(sql).replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
}

/** `deps` factices : `answers` = [[motif, lignes]…], premier motif reconnu ; tout est noté. */
function recorder(answers = []) {
  const calls = [];
  return {
    calls,
    queryAll: async (sql, params) => {
      calls.push(...lines([{ op: 'queryAll', sql: normalizeSql(sql), params }]));
      const hit = answers.find(([pattern]) => pattern.test(normalizeSql(sql)));
      return hit ? structuredClone(hit[1]) : [];
    },
    execute: async (sql, params) => {
      calls.push(...lines([{ op: 'execute', sql: normalizeSql(sql), params }]));
      return { insertId: 0, affectedRows: 1 };
    },
  };
}

async function readWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb.worksheets.map((ws) => {
    const rows = [];
    ws.eachRow((row) => rows.push(row.values.slice(1).map((v) => v ?? null)));
    return { sheet: ws.name, rows: lines(rows) };
  });
}

async function errorOf(fn) {
  try {
    await fn();
    return null;
  } catch (err) {
    return { message: err.message, statusCode: err.statusCode ?? null };
  }
}

const FULL_ROW = {
  id: '7',
  chapitre_slug: ' Tous ',
  biome_slug: ' Sahara ',
  categorie_slug: ' Faune ',
  numero_dans_categorie: '3',
  tier_lore: ' CLE ',
  question: '  Que mange le fennec ? ',
  choix_a: ' Insectes ',
  choix_b: 'Cactus',
  choix_c: 'Sable',
  choix_d: 'Neige',
  choix_e: 'Algues',
  reponse_correcte: ' a ',
  reponse_texte: ' Insectes ',
  niveau: ' Lycee ',
  difficulte: '2',
  difficulte_label: ' moyen ',
  notes_pedagogiques: ' note ',
  source_lore: ' Codex ',
  tags: ' fennec, sable ',
  mots_cles: ' désert ',
  photo_url: ' http://exemple.test/p.jpg ',
  photo_url_hd: 'HTTP://exemple.test/hd.jpg',
  photo_description_url: 'https://exemple.test/d',
  photo_filename: ' p.jpg ',
  photo_credit: ' Anonyme ',
  photo_licence: ' CC0 ',
  photo_licence_url: 'http://exemple.test/l',
  photo_legende: ' Un fennec ',
  photo_sujet: ' fennec ',
  wikipedia_title: ' Fennec ',
  wikipedia_url: 'http://exemple.test/w',
  photo_method: ' manuel ',
  statut: ' Inactif ',
  feedback_correct: ' Bravo ',
  feedback_a: ' fa ',
  feedback_b: ' fb ',
  feedback_c: ' fc ',
  feedback_d: ' fd ',
  feedback_e: ' fe ',
  colonne_inconnue: 'ignorée',
};

const { id: _id, ...FULL_ROW_NO_ID } = FULL_ROW;
const QUESTION_ROWS = {
  complete: FULL_ROW,
  vide: {},
  'code donné, id présent': { ...FULL_ROW, question_code: ' xyz12 ' },
  'code donné seul, entêtes accentuées': {
    ...FULL_ROW_NO_ID,
    question_code: 'abc',
    'Réponse correcte': 'E',
    'Choix A': 'autre',
  },
  'valeurs hors règle': {
    id: '-3',
    numero_dans_categorie: 'x',
    reponse_correcte: 'F',
    difficulte: 'facile',
    niveau: 'cm2',
    tier_lore: 'secret',
    statut: 'brouillon',
    photo_url: 'ftp://exemple.test/p.jpg',
  },
  nombres: { id: 12.9, numero_dans_categorie: 4, difficulte: 0, question: 5, choix_a: 0 },
};

const CATALOG_ROWS = {
  complete: {
    categorie_slug: ' Faune ',
    categorie_nom: ' La faune ',
    chapitre_slug: ' Ch1 ',
    chapitre_nom: ' Chapitre 1 ',
    plateau: '1.7',
    emoji: ' 🦊 ',
    theme: ' Sciences ',
    description: ' desc ',
    ordre: '4',
    inconnue: 'x',
  },
  'entêtes courtes': { slug: 'S', nom: 'N', order_index: 2, theme: 'cuisine', plateau: 'x' },
  vide: {},
};

const KNOWN = {
  places: new Set(['sahara', 'tous']),
  categories: new Set(['faune']),
};

const PRODUCTS = [
  {
    name: 'biomes',
    mod: biomes,
    catalogs: [['categorie', biomes.buildCategoryPayload, biomes.validateCategoryPayload]],
    validate: (payload, row) =>
      biomes.validateQuestionPayload(payload, row, KNOWN.places, KNOWN.categories),
    parse: biomes.parseQcmWorkbook,
    template: biomes.buildQcmTemplateWorkbook,
    exportWorkbook: biomes.buildQcmExportWorkbook,
    loadExport: biomes.loadQcmExportRows,
    apply: (deps, sheets, options) =>
      biomes.applyQcmImport(deps, sheets.categories, sheets.questions, options),
  },
  {
    name: 'lore',
    mod: lore,
    catalogs: [
      ['chapitre', lore.buildScopePayload, lore.validateScopePayload],
      ['categorie', lore.buildCategoryPayload, lore.validateCategoryPayload],
    ],
    validate: (payload, row) =>
      lore.validateQuestionPayload(payload, row, KNOWN.places, KNOWN.categories),
    parse: lore.parseQcmLoreWorkbook,
    template: lore.buildQcmLoreTemplateWorkbook,
    exportWorkbook: lore.buildQcmLoreExportWorkbook,
    loadExport: lore.loadQcmLoreExportRows,
    apply: (deps, sheets, options) =>
      lore.applyQcmLoreImport(deps, sheets.scopes, sheets.categories, sheets.questions, options),
  },
  {
    name: 'quiz',
    mod: quiz,
    catalogs: [['categorie', quiz.buildCategoryPayload, quiz.validateCategoryPayload]],
    validate: (payload, row) => quiz.validateQuestionPayload(payload, row, KNOWN.categories),
    parse: quiz.parseFmQuizWorkbook,
    template: quiz.buildFmQuizTemplateWorkbook,
    exportWorkbook: quiz.buildFmQuizExportWorkbook,
    loadExport: quiz.loadFmQuizExportRows,
    apply: (deps, sheets, options) =>
      quiz.applyFmQuizImport(deps, sheets.categories, sheets.questions, options),
  },
];

/** Lignes de questions à erreurs : chacune part d'une ligne valable et la dégrade. */
const VALID_ROW = {
  id: 1,
  chapitre_slug: 'tous',
  biome_slug: 'sahara',
  categorie_slug: 'faune',
  numero_dans_categorie: 1,
  tier_lore: 'cle',
  question: 'Q1 ?',
  choix_a: 'A1',
  choix_b: 'B1',
  choix_c: 'C1',
  choix_d: 'D1',
  reponse_correcte: 'A',
};
const INVALID_VARIANTS = {
  valable: {},
  'réponse E sans choix E': { reponse_correcte: 'E' },
  'réponse C sans choix C': { reponse_correcte: 'C', choix_c: ' ' },
  'un seul choix': { choix_b: '', choix_c: '', choix_d: '' },
  'réponse invalide': { reponse_correcte: 'Z' },
  'catégorie et lieu inconnus': {
    categorie_slug: 'flore',
    chapitre_slug: 'ch9',
    biome_slug: 'lune',
  },
  'sans numéro ni énoncé': { numero_dans_categorie: '', question: '' },
  'statut hors liste': { statut: 'brouillon' },
};

/** Fichier type : création, mise à jour, doublon de code, lignes en erreur, statut vide. */
const SHEETS = {
  scopes: [
    { chapitre_slug: 'tous', chapitre_nom: 'Transversal' },
    { chapitre_slug: '', chapitre_nom: '' },
    { chapitre_slug: 'ch1', chapitre_nom: 'Un', plateau: 1, description: 'd', ordre: 2 },
  ],
  categories: [
    { categorie_slug: 'faune', categorie_nom: 'Faune', emoji: '🦊', theme: 'sciences', ordre: 1 },
    { categorie_slug: 'sansnom', theme: 'sciences' },
    { categorie_slug: 'soin', categorie_nom: 'Soin', theme: 'jardinage', description: 'd' },
  ],
  questions: [
    { ...VALID_ROW, tags: 'photosynthese', feedback_a: 'fa' },
    { ...VALID_ROW, id: 2, numero_dans_categorie: 2, question: 'L'.repeat(100), statut: 'actif' },
    { ...VALID_ROW, id: 3, numero_dans_categorie: 3, reponse_correcte: 'Z', question: '' },
    { ...VALID_ROW, id: 4, numero_dans_categorie: 4, mots_cles: 'photosynthese' },
    { ...VALID_ROW, id: 4, numero_dans_categorie: 4, question: 'Même code' },
    { ...VALID_ROW, id: 5, numero_dans_categorie: 1, question: 'Emplacement déjà pris' },
    { ...VALID_ROW, id: 6, numero_dans_categorie: 6, photo_url: 'ftp://exemple.test/p' },
    { ...VALID_ROW, id: 7, numero_dans_categorie: 7, question: 'Quel est le nom scientifique ?' },
    { ...VALID_ROW, id: 92, numero_dans_categorie: 8, categorie_slug: 'soin' },
  ],
};

const TERMS = [
  {
    glossary_code: 'G1',
    lore_code: 'G1',
    terme: 'Photosynthèse',
    variantes: '',
    categorie: 'flore',
    definition_courte: 'def',
    niveau: 'cle',
  },
];
const IMPORT_ANSWERS = [
  [/FROM gl_biomes/, [{ slug: 'sahara' }]],
  [/glossary_terms/, TERMS],
  [
    /FROM gl_resource_question_links/,
    [
      { id: 11, question_code: 'qcm0001', resource_ref: 'g1' },
      { id: 12, question_code: 'QCM0002', resource_ref: 'G9' },
    ],
  ],
  [/SELECT question_code, statut FROM/, [{ question_code: 'QF0001', statut: 'inactif' }]],
  [/SELECT question_code, categorie_slug/, []],
  [
    /SELECT question_code FROM/,
    ['QCM0001', 'LQCM0001', 'QF0001'].map((question_code) => ({ question_code })),
  ],
];

const EXPORT_CATALOG = [
  {
    slug: 'faune',
    nom: 'Faune',
    emoji: null,
    theme: 'sciences',
    plateau: 0,
    description: null,
    order_index: null,
  },
  {
    slug: 'soin',
    nom: 'Soin',
    emoji: '🌱',
    theme: null,
    plateau: null,
    description: 'd',
    order_index: 3,
  },
];
const SQL_NULL_ROW = Object.fromEntries(
  Object.keys(FULL_ROW_NO_ID)
    .filter((key) => key !== 'colonne_inconnue')
    .map((key) => [key, null]),
);
const EXPORT_QUESTIONS = ['QCM0007', 'LQCM0007', 'QF0007', 'VQCM01'].flatMap((question_code) => [
  { ...SQL_NULL_ROW, ...FULL_ROW_NO_ID, difficulte: 0, question_code, theme: 'sciences' },
  { ...SQL_NULL_ROW, question_code, categorie_slug: 'soin', chapitre_slug: 'tous', difficulte: 2 },
]);
const EXPORT_OPTIONS = {
  défaut: undefined,
  'tout statut': { statut: 'all' },
  'un statut': { statut: 'inactif' },
  'tous les filtres': {
    statut: 'actif',
    biomeSlug: ' Sahara ',
    chapitreSlug: ' Tous ',
    theme: ' Sciences ',
    categorieSlug: ' Faune ',
  },
  'filtre catégorie seul': { statut: 'all', categorieSlug: 'faune' },
};

for (const product of PRODUCTS) {
  const { name, mod } = product;

  test(`${name} — constantes et noms exportés`, () => {
    const constants = Object.fromEntries(
      Object.entries(mod)
        .filter(([, value]) => typeof value !== 'function')
        .map(([key, value]) => {
          if (value instanceof Set) return [key, [...value]];
          return [key, /_SQL/.test(key) ? normalizeSql(value) : value];
        }),
    );
    expectGolden(`${name} / constantes`, constants);
    expectGolden(`${name} / exports`, Object.keys(mod).sort());
  });

  test(`${name} — lecture des lignes de questions`, () => {
    for (const [label, row] of Object.entries(QUESTION_ROWS)) {
      const payload = mod.buildQuestionPayload(row);
      expectGolden(`${name} / question / ${label}`, payload);
      expectGolden(`${name} / erreurs / ${label}`, lines(product.validate(payload, 4)));
      expectGolden(`${name} / mots-clés / ${label}`, mod.combineKeywords(payload));
    }
    assert.deepStrictEqual(mod.buildQuestionPayload(), mod.buildQuestionPayload({}));
    const complete = mod.buildQuestionPayload(QUESTION_ROWS.complete);
    expectGolden(`${name} / paramètres`, lines([mod.buildQuestionUpsertParams(complete)]));
    expectGolden(`${name} / paramètres / objet vide`, lines([mod.buildQuestionUpsertParams({})]));
  });

  test(`${name} — messages d'erreur des questions, dans l'ordre`, () => {
    for (const [label, change] of Object.entries(INVALID_VARIANTS)) {
      const payload = mod.buildQuestionPayload({ ...VALID_ROW, ...change });
      expectGolden(`${name} / contrôle / ${label}`, lines(product.validate(payload, 9)));
    }
    // Formulaire admin : le validateur reçoit un objet construit ailleurs (ligne 0).
    expectGolden(`${name} / contrôle / objet vide`, lines(product.validate({}, 0)));
  });

  test(`${name} — lignes de catalogue`, () => {
    for (const [catalog, build, validate] of product.catalogs) {
      for (const [label, row] of Object.entries(CATALOG_ROWS)) {
        const payload = build(row);
        expectGolden(`${name} / ${catalog} / ${label}`, payload);
        expectGolden(`${name} / ${catalog} / ${label} / erreurs`, lines(validate(payload, 3)));
      }
      assert.deepStrictEqual(build(), build({}));
    }
  });

  test(`${name} — fichier : modèle, relecture et refus`, async () => {
    const template = await product.template();
    expectGolden(`${name} / modèle`, await readWorkbook(template));
    const parsed = await product.parse(template);
    expectGolden(`${name} / modèle relu`, parsed);
    const base64 = Buffer.from(template).toString('base64');
    for (const fileDataBase64 of [base64, `data:application/octet-stream;base64,${base64}`]) {
      assert.deepStrictEqual(await mod.resolveImportRows({ fileDataBase64 }), parsed);
    }
    const other = new ExcelJS.Workbook();
    other.addWorksheet('autre').addRow(['x']);
    expectGolden(
      `${name} / feuilles absentes`,
      await product.parse(Buffer.from(await other.xlsx.writeBuffer())),
    );
    expectGolden(`${name} / refus`, [
      await errorOf(() => mod.resolveImportRows()),
      await errorOf(() => mod.resolveImportRows({ fileDataBase64: ' ' })),
      await errorOf(() => product.parse(Buffer.alloc(0))),
      await errorOf(() => product.parse(template, { maxFileBytes: 1024 })),
      await errorOf(() =>
        product.apply(
          recorder(),
          { scopes: [], categories: [], questions: new Array(801).fill({}) },
          {},
        ),
      ),
    ]);
  });

  for (const dryRun of [true, false]) {
    test(`${name} — ${dryRun ? 'essai à blanc' : 'import réel'} : rapport et requêtes`, async () => {
      const deps = recorder(IMPORT_ANSWERS);
      const report = await product.apply(deps, structuredClone(SHEETS), { dryRun });
      const label = `${name} / ${dryRun ? 'essai' : 'import'}`;
      const { preview, errors, ...rest } = report;
      expectGolden(`${label} / rapport`, rest, { ordered: true });
      expectGolden(`${label} / aperçu et erreurs`, [...lines(preview), ...lines(errors)]);
      expectGolden(`${label} / requêtes`, deps.calls);
      assert.strictEqual(
        deps.calls.some((call) => call.startsWith('{"op":"execute"')),
        !dryRun,
      );
    });
  }

  test(`${name} — import sans ligne`, async () => {
    const deps = recorder(IMPORT_ANSWERS);
    const report = await product.apply(deps, { scopes: [], categories: [], questions: [] });
    expectGolden(`${name} / import vide / rapport`, report, { ordered: true });
    expectGolden(`${name} / import vide / requêtes`, deps.calls);
  });

  test(`${name} — export : requêtes, filtres et colonnes`, async () => {
    const catalog = [/FROM (quiz_categories|gl_qcm_categories|gl_qcm_lore_(scopes|categories))/];
    for (const [label, options] of Object.entries(EXPORT_OPTIONS)) {
      const deps = recorder([
        [/_questions/, EXPORT_QUESTIONS],
        [...catalog, EXPORT_CATALOG],
      ]);
      const data = await product.loadExport(deps, options);
      expectGolden(`${name} / export / ${label} / requêtes`, deps.calls);
      if (label !== 'défaut') continue;
      for (const [sheet, rows] of Object.entries(data)) {
        expectGolden(`${name} / export / lignes ${sheet}`, lines(rows));
      }
      expectGolden(
        `${name} / export / classeur`,
        await readWorkbook(await product.exportWorkbook(data)),
      );
    }
    // Filtre sans aucune question : le catalogue complet reste exporté.
    const deps = recorder([[...catalog, EXPORT_CATALOG]]);
    const data = await product.loadExport(deps, EXPORT_OPTIONS['tous les filtres']);
    expectGolden(`${name} / export / sans question`, [
      ...lines(Object.values(data).flat()),
      ...deps.calls,
    ]);
  });
}

test('biomes — liens de glossaire importés : lots, doublons et casse', async () => {
  const deps = recorder(IMPORT_ANSWERS);
  await biomes.replaceImportedGlossaryLinks(deps.execute, deps.queryAll, {
    dataset: 'qcm',
    resourceType: 'glossary',
    refsByCode: new Map([
      ['QCM0001', ['G1', 'g1', 'G2']],
      ['QCM0002', []],
    ]),
  });
  expectGolden('biomes / remplacement des liens', deps.calls);
});
