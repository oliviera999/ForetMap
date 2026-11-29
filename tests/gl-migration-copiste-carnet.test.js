'use strict';

/**
 * Migration `gl_copiste_carnet` (lot contenu-4, étiquette mig-copiste-carnet) : les anciennes pages
 * du copiste sont rangées (inactives, jamais effacées), 41 notes et 4 enveloppes entrent en base,
 * `GL2P-04` prend la voix de Sélène, trois pages et le mot de la boîte sont corrigés ; puis les
 * corrections du carnet de Sélène (60 remplacements, accent, 128 incipits, deux pages éteintes) et
 * les questions de lore qui suivent (réécrites ou éteintes).
 *
 * Le test rejoue **le fichier lui-même** sur l'état d'avant : les pages de l'instantané du banc
 * (`data/gl/sim/contenu-prod-2026-11-07.json`), posées dans la base de test le temps du test, puis
 * retirées. L'instantané n'a pas les questions de lore : le test en pose quelques-unes, d'essai.
 * Les tables retrouvent leur contenu d'avant à la fin.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initSchema, queryAll, queryOne, pool, splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const MIGRATION = fs
  .readdirSync(path.join(ROOT, 'migrations'))
  .find((f) => /^\d{3}_gl_copiste_carnet\.sql$/.test(f));
const SNAPSHOT = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');
const NOTES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'copiste', 'notes.json'), 'utf8'),
).notes;
const CODES_NOTES = NOTES.map((n) => n.code);
const CORR = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'data', 'gl', 'carnet', 'corrections-carnet-selene-2026-11-24.json'),
    'utf8',
  ),
);
/**
 * Le mot de la boîte (`message-boite`, seule page de type `message`) : tout ce que la migration
 * y écrit tient dans son bloc `-- message-boite`. Si Oliv fait retirer ce bloc, ce test suit seul :
 * la page ne doit alors plus bouger du tout.
 */
const BLOC_BOITE = /^-- message-boite$/m.test(
  fs.readFileSync(path.join(ROOT, 'migrations', MIGRATION), 'utf8'),
);
/** Types de pages du carnet de Sélène corrigées (les notes du copiste n'en sont pas). */
const TYPES_CARNET = ['feuillet', 'scene', 'reponse', 'vierge', ...(BLOC_BOITE ? ['message'] : [])];
const COLONNES_TEXTE = [
  'titre',
  'incipit',
  'texte',
  'texte_accessible',
  'signature',
  'idee_cle',
  'contexte',
];
/** Pages dont `texte` est réécrit par la première partie de la migration (contrôlées à part). */
const TEXTE_ETAPE_1 = new Set([
  'GL2P-04',
  'ep-echo-02',
  'ep-I-07',
  'sc-landes-course',
  'message-boite',
]);
const MARQUEUR = '[24/11 C1 ter]';
const REECRITE = Object.keys(CORR.questions_lore.reecrire)[0];
const NON_GABARIT = Object.keys(CORR.questions_lore.reecrire)[1];
const COPISTE_CITEE = CORR.questions_lore.inactiver[0].codes[0];
const DEJA_INACTIVE = 'LQCMT4901';
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const TABLES = [
  { table: 'gl_lore_feuillets', cle: 'feuillet_code' },
  { table: 'gl_qcm_lore_questions', cle: 'question_code' },
];
const sauvegarde = new Map();
let avant = null;
let attendu = null;
let remplacementsTrouves = 0;

async function run(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

async function runMigration() {
  const sql = fs.readFileSync(path.join(ROOT, 'migrations', MIGRATION), 'utf8');
  const conn = await pool.getConnection();
  try {
    for (const stmt of splitSqlStatements(sql)) await conn.query(stmt);
  } finally {
    conn.release();
  }
}

async function upsertRows(table, rows) {
  for (const row of rows) {
    const cols = Object.keys(row);
    await run(
      `INSERT INTO ${table} (${cols.map((c) => `\`${c}\``).join(', ')})
       VALUES (${cols.map(() => '?').join(', ')})
       ON DUPLICATE KEY UPDATE ${cols.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
      cols.map((c) => row[c]),
    );
  }
}

/** Les pages de l'instantané, telles qu'elles étaient en prod avant le lot. */
async function pagesAvant() {
  const { columns, rows } = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')).tables.gl_lore_feuillets;
  const connues = new Set(
    (await queryAll('SHOW COLUMNS FROM gl_lore_feuillets')).map((c) => c.Field),
  );
  const biomes = new Set((await queryAll('SELECT slug FROM gl_biomes')).map((b) => String(b.slug)));
  return rows.map((ligne) => {
    const page = {};
    columns.forEach((col, i) => {
      if (!connues.has(col)) return;
      let v = ligne[i];
      if (typeof v === 'string' && ISO_RE.test(v)) v = v.replace('T', ' ').replace('Z', '');
      page[col] = v;
    });
    // Clés étrangères : la base de test n'a ni les zones du royaume ni forcément tous les biomes.
    page.kingdom_zone_id = null;
    if (page.biome_slug && !biomes.has(String(page.biome_slug))) page.biome_slug = null;
    return page;
  });
}

/**
 * Rejoue en mémoire, sur les pages d'avant, la seconde partie de la migration (remplacements dans
 * l'ordre du fichier, accent, incipits, pages éteintes) : ce que la base doit contenir ensuite.
 * Compte au passage les remplacements qui trouvent leur ancien texte.
 */
function simuler(pages) {
  const parCode = new Map(pages.map((p) => [String(p.feuillet_code), { ...p }]));
  remplacementsTrouves = 0;
  for (const r of CORR.remplacements) {
    const page = parCode.get(r.code);
    const texte = page ? page[r.champ] : null;
    if (typeof texte !== 'string') continue;
    const occurrences = texte.split(r.ancien).length - 1;
    if (occurrences === 0 || (!r.toutes && occurrences !== 1)) continue;
    page[r.champ] = texte.split(r.ancien).join(r.nouveau);
    remplacementsTrouves += 1;
  }
  for (const page of parCode.values()) {
    if (page.statut !== 'actif' || !TYPES_CARNET.includes(page.type)) continue;
    for (const col of COLONNES_TEXTE) {
      if (typeof page[col] === 'string') {
        page[col] = page[col].split(CORR.accent.de).join(CORR.accent.vers);
      }
    }
  }
  for (const [code, incipit] of Object.entries(CORR.incipits)) {
    if (code === 'message-boite' && !BLOC_BOITE) continue;
    const page = parCode.get(code);
    if (page && page.statut === 'actif') page.incipit = incipit;
  }
  for (const { code } of CORR.feuillets_inactifs) {
    const page = parCode.get(code);
    if (page) Object.assign(page, { statut: 'inactif', offert_cloture: 0 });
  }
  return parCode;
}

/** Questions de lore d'essai : l'instantané du banc ne porte pas cette table. */
async function questionsEssai() {
  const scope = await queryOne('SELECT slug FROM gl_qcm_lore_scopes ORDER BY slug ASC LIMIT 1');
  const categorie = await queryOne(
    'SELECT slug FROM gl_qcm_lore_categories ORDER BY slug ASC LIMIT 1',
  );
  assert.ok(scope && categorie, 'scope et catégorie de lore attendus sur une base à jour');
  const base = (code, numero, champs) => ({
    question_code: code,
    chapitre_slug: scope.slug,
    categorie_slug: categorie.slug,
    numero_dans_categorie: 94000 + numero,
    question: 'Question',
    choix_a: 'Le fil renoué',
    choix_b: 'Pas un chant',
    choix_c: 'Les formes de Selene',
    choix_d: 'Autre page',
    choix_e: '',
    reponse_correcte: 'A',
    reponse_texte: null,
    notes_pedagogiques: null,
    feedback_correct: null,
    feedback_a: null,
    statut: 'actif',
    ...champs,
  });
  return [
    base(REECRITE, 1, {
      question:
        "Quel feuillet du carnet de Selene s'ouvre ainsi : « Je n'irai pas plus loin que cette pa… » ?",
      reponse_texte: 'Une page de Selene',
      feedback_correct: 'Oui : Selene écrit ici.',
      feedback_a: 'SELENE, en capitales, ne bouge pas.',
    }),
    // Une question que quelqu'un a déjà reformulée : hors gabarit, elle n'est pas réécrite.
    base(NON_GABARIT, 2, { question: 'De quelle page de Selene vient cette phrase ?' }),
    base(COPISTE_CITEE, 3, {
      question:
        "Quel feuillet du copiste s'ouvre ainsi : « Bon. Pour l'instant, elle se débrouille… » ?",
    }),
    base('LQCM0239', 4, { notes_pedagogiques: "Note d'auteur." }),
    base('LQCM0117', 5, { notes_pedagogiques: '' }),
    base(DEJA_INACTIVE, 6, { question: 'Que cherche Selene ?', statut: 'inactif' }),
  ];
}

async function photo(table, cle) {
  return queryAll(`SELECT * FROM ${table} ORDER BY ${cle} ASC`);
}

before(async () => {
  await initSchema();
  assert.ok(MIGRATION, 'migration gl_copiste_carnet introuvable');
  for (const { table, cle } of TABLES) sauvegarde.set(table, await photo(table, cle));

  // État d'avant : aucune note (la migration vient peut-être de les poser), les pages de l'instantané.
  await run(
    `DELETE FROM gl_lore_feuillets WHERE feuillet_code IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  avant = await pagesAvant();
  await upsertRows('gl_lore_feuillets', avant);
  await upsertRows('gl_qcm_lore_questions', await questionsEssai());
  attendu = simuler(avant);
  await runMigration();
});

after(async () => {
  for (const { table, cle } of TABLES) {
    const lignes = sauvegarde.get(table) || [];
    const garder = lignes.map((l) => String(l[cle]));
    const presentes = (await queryAll(`SELECT ${cle} AS c FROM ${table}`)).map((r) => String(r.c));
    const enTrop = presentes.filter((c) => !garder.includes(c));
    for (let i = 0; i < enTrop.length; i += 100) {
      const lot = enTrop.slice(i, i + 100);
      await run(`DELETE FROM ${table} WHERE ${cle} IN (${lot.map(() => '?').join(', ')})`, lot);
    }
    await upsertRows(table, lignes);
  }
  await pool.end().catch(() => {});
});

test('copiste : 41 notes et 4 enveloppes actives, mot pour mot celles du fichier', async () => {
  const rows = await queryAll(
    `SELECT * FROM gl_lore_feuillets WHERE feuillet_code IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  assert.equal(rows.length, 45);
  const parCode = new Map(rows.map((r) => [String(r.feuillet_code), r]));
  for (const note of NOTES) {
    const r = parCode.get(note.code);
    assert.ok(r, `${note.code} : note absente de la base`);
    assert.equal(r.type, 'copiste', note.code);
    assert.equal(r.statut, 'actif', note.code);
    assert.equal(r.liasse, note.liasse, note.code);
    assert.equal(Number(r.ordre_liasse), note.ordre, note.code);
    assert.equal(r.titre, note.titre, `${note.code} : titre`);
    assert.equal(r.texte, note.texte, `${note.code} : texte`);
    assert.equal(r.incipit, [...note.texte].slice(0, 80).join(''), `${note.code} : incipit`);
    assert.equal(r.mode_apparition, 'marginalia', note.code);
    assert.equal(r.biome_slug, null, `${note.code} : hors de tout biome`);
    assert.equal(r.plateau_number, null, `${note.code} : hors de tout plateau`);
    assert.equal(r.lien_pays, null, `${note.code} : hors de tout pays`);
    assert.equal(Number(r.offert_ouverture), 0, note.code);
    assert.equal(Number(r.offert_cloture), 0, note.code);
    assert.equal(Number(r.ordre_voyage), 0, note.code);
  }
  const parLiasse = {};
  for (const r of rows) parLiasse[r.liasse] = (parLiasse[r.liasse] || 0) + 1;
  assert.deepEqual(parLiasse, {
    'copiste-p1': 7,
    'copiste-p2': 8,
    'copiste-p3': 8,
    'copiste-p4': 10,
    'copiste-juin': 8,
    'copiste-enveloppe': 4,
  });
});

test('copiste : les anciennes pages sont rangées, jamais effacées', async () => {
  const anciennes = avant.filter((p) => p.type === 'copiste').map((p) => String(p.feuillet_code));
  assert.equal(anciennes.length, 40, "l'instantané porte les 40 anciennes pages");
  const rows = await queryAll(
    `SELECT feuillet_code, statut, offert_cloture, texte FROM gl_lore_feuillets
      WHERE type = 'copiste' AND feuillet_code NOT IN (${CODES_NOTES.map(() => '?').join(', ')})`,
    CODES_NOTES,
  );
  const presentes = new Set(rows.map((r) => String(r.feuillet_code)));
  for (const code of anciennes) assert.ok(presentes.has(code), `${code} : page effacée`);
  for (const r of rows) {
    assert.equal(r.statut, 'inactif', `${r.feuillet_code} : encore active`);
    assert.equal(Number(r.offert_cloture), 0, `${r.feuillet_code} : encore dans la liasse de fin`);
  }
  // `cop-preface` commence par « cop-p » : l'archive ne trie pas par préfixe.
  const preface = rows.find((r) => r.feuillet_code === 'cop-preface');
  assert.equal(preface.statut, 'inactif');
  const source = avant.find((p) => p.feuillet_code === 'cop-preface');
  assert.equal(preface.texte, source.texte, 'le texte archivé ne change pas');
});

test('GL2P-04 : la voix de Sélène, signée « — S. »', async () => {
  const r = await queryOne(
    "SELECT texte, signature, incipit, statut FROM gl_lore_feuillets WHERE feuillet_code = 'GL2P-04'",
  );
  assert.equal(
    r.texte,
    "Là-bas, on m'a souvent demandé si j'étais gnome ou licorne. Les deux, l'une après l'autre. Mes plus belles pages sont écrites des deux écritures à la fois : la petite, serrée, pleine de mesures, et la grande, penchée, pleine de vent. Ce sont celles qui n'ont jamais pâli. Faites comme moi : changez de forme sans regret à chaque seuil, et prêtez votre regard à l'autre peuple.",
  );
  assert.equal(r.signature, '— S.');
  assert.equal(
    r.incipit,
    "Là-bas, on m'a souvent demandé si j'étais gnome ou licorne. Les deux, l'une après l'autre…",
  );
  assert.equal(r.statut, 'actif');
});

test('trois pages corrigées et le mot de la boîte (décision 32)', async () => {
  const texte = async (code) =>
    (await queryOne('SELECT texte FROM gl_lore_feuillets WHERE feuillet_code = ?', [code])).texte;

  const echo = await texte('ep-echo-02');
  assert.ok(
    echo.endsWith('Le corbeau a crié tout doucement, ce qui chez lui veut dire : noté.'),
    'ep-echo-02',
  );

  const chant = await texte('ep-I-07');
  assert.ok(
    chant.includes("Le Silence ne fait pas de bruit. Les chants s'en vont un par un. Le brame"),
    'ep-I-07 : la ruse',
  );
  assert.ok(
    chant.endsWith('Il vient de partout à la fois.'),
    'ep-I-07 : dernier paragraphe retiré',
  );
  assert.ok(!/du sud|ruse/.test(chant), 'ep-I-07');

  const course = await texte('sc-landes-course');
  assert.ok(
    course.includes(
      "C'est pour ça que je l'ai vu de loin : les oiseaux se taisaient d'un coup, l'ajonc perdait son odeur, et le silence gagnait la lande comme une marée. Ce jour-là, il gagnait vite.",
    ),
    'sc-landes-course : la marée',
  );
  assert.ok(
    course.includes(
      "On a compris en même temps : à pied, on n'atteindrait pas l'autre rive avant que tout se taise.",
    ),
    'sc-landes-course : la rive',
  );
  assert.ok(
    course.includes("il a lâché un cri bien gras — moqueur, j'en suis sûre."),
    'sc-landes-course : le cri',
  );
  assert.ok(!/krâ/i.test(course), 'sc-landes-course');

  const boite = await texte('message-boite');
  if (BLOC_BOITE) {
    assert.ok(boite.includes("Je m'appelle Sélène."), 'message-boite');
    assert.ok(!boite.includes("Je m'appelle Selene."), 'message-boite');
  } else {
    const source = avant.find((p) => p.feuillet_code === 'message-boite');
    assert.equal(boite, source.texte, 'message-boite : sans son bloc, la page ne bouge pas');
  }
});

test('carnet : les 60 remplacements trouvent leur ancien texte, la base porte le texte attendu', async () => {
  assert.equal(remplacementsTrouves, 60, 'remplacements appliqués sur l’instantané');
  const rows = await queryAll(
    `SELECT feuillet_code, statut, offert_cloture, ${COLONNES_TEXTE.join(', ')} FROM gl_lore_feuillets`,
  );
  const enBase = new Map(rows.map((r) => [String(r.feuillet_code), r]));
  for (const [code, page] of attendu) {
    const r = enBase.get(code);
    assert.ok(r, `${code} : page absente`);
    for (const col of COLONNES_TEXTE) {
      if (col === 'texte' && TEXTE_ETAPE_1.has(code)) continue;
      if (code === 'GL2P-04' && (col === 'signature' || col === 'incipit')) continue;
      assert.equal(r[col], page[col], `${code} : ${col}`);
    }
    if (page.type !== 'copiste') assert.equal(r.statut, page.statut, `${code} : statut`);
  }
});

test('carnet : ni cri, ni « du sud », ni « Selene », ni cœurs dans les pages actives', async () => {
  const rows = await queryAll(
    `SELECT feuillet_code, ${COLONNES_TEXTE.join(', ')} FROM gl_lore_feuillets
      WHERE statut = 'actif' AND type IN (${TYPES_CARNET.map(() => '?').join(', ')})`,
    TYPES_CARNET,
  );
  assert.ok(rows.length > 100, 'les pages du carnet sont là');
  for (const r of rows) {
    for (const col of COLONNES_TEXTE) {
      const texte = r[col] || '';
      // Seule `ep-finale`, le final de juin, garde le cri.
      if (r.feuillet_code !== 'ep-finale') {
        assert.ok(!/kr(?:â|aa)/i.test(texte), `${r.feuillet_code} (${col}) : cri de l’oiseau`);
      }
      assert.ok(!texte.includes('du sud'), `${r.feuillet_code} (${col}) : « du sud »`);
      assert.ok(!texte.includes('Selene'), `${r.feuillet_code} (${col}) : « Selene » sans accent`);
      assert.ok(!texte.includes('cœurs'), `${r.feuillet_code} (${col}) : « cœurs »`);
    }
  }
});

test('carnet : 128 incipits écrits, sans astérisque ni double espace', async () => {
  const codes = Object.keys(CORR.incipits);
  assert.equal(codes.length, 128);
  const rows = await queryAll(
    `SELECT feuillet_code, incipit FROM gl_lore_feuillets
      WHERE feuillet_code IN (${codes.map(() => '?').join(', ')})`,
    codes,
  );
  assert.equal(rows.length, 128, 'les 128 pages sont dans l’instantané');
  for (const r of rows) {
    if (r.feuillet_code === 'message-boite' && !BLOC_BOITE) continue;
    assert.equal(r.incipit, CORR.incipits[r.feuillet_code], `${r.feuillet_code} : incipit`);
  }
  const actifs = await queryAll(
    "SELECT feuillet_code, incipit FROM gl_lore_feuillets WHERE statut = 'actif' AND incipit IS NOT NULL",
  );
  for (const r of actifs) {
    assert.ok(!r.incipit.includes('*'), `${r.feuillet_code} : astérisque dans l’incipit`);
    assert.ok(!/ {2}/.test(r.incipit), `${r.feuillet_code} : deux espaces de suite dans l’incipit`);
  }
});

test('carnet : ep-I-13 et rep-II-05 sont éteintes, jamais effacées', async () => {
  for (const code of ['ep-I-13', 'rep-II-05']) {
    const r = await queryOne(
      'SELECT statut, offert_cloture, texte FROM gl_lore_feuillets WHERE feuillet_code = ?',
      [code],
    );
    assert.ok(r, `${code} : page effacée`);
    assert.equal(r.statut, 'inactif', code);
    assert.equal(Number(r.offert_cloture), 0, code);
    assert.ok(r.texte && r.texte.length > 50, `${code} : le texte reste en base`);
  }
});

test('questions de lore : réécrites sous le gabarit, éteintes par code, accent posé', async () => {
  const q = async (code) =>
    queryOne('SELECT * FROM gl_qcm_lore_questions WHERE question_code = ?', [code]);

  const reecrite = await q(REECRITE);
  assert.equal(reecrite.question, CORR.questions_lore.reecrire[REECRITE]);
  assert.equal(reecrite.statut, 'actif');
  assert.equal(reecrite.choix_a, 'Le fil renoué', 'les choix ne changent pas');
  assert.equal(reecrite.choix_c, 'Les formes de Sélène', 'accent dans un choix');
  assert.equal(reecrite.reponse_texte, 'Une page de Sélène');
  assert.equal(reecrite.feedback_correct, 'Oui : Sélène écrit ici.');
  assert.equal(reecrite.feedback_a, 'SELENE, en capitales, ne bouge pas.');
  assert.equal(reecrite.reponse_correcte, 'A');

  const horsGabarit = await q(NON_GABARIT);
  assert.equal(
    horsGabarit.question,
    'De quelle page de Sélène vient cette phrase ?',
    'hors gabarit : accent posé, question non réécrite',
  );

  const copiste = await q(COPISTE_CITEE);
  assert.equal(copiste.statut, 'inactif');
  assert.ok(copiste.notes_pedagogiques.startsWith(`${MARQUEUR} cite une ancienne page du copiste`));

  const idee = await q('LQCM0239');
  assert.equal(idee.statut, 'inactif');
  assert.ok(
    idee.notes_pedagogiques.startsWith(`Note d'auteur. ${MARQUEUR} idée-clé de rep-II-05`),
    'le motif s’ajoute à la note existante',
  );
  const ancienJeu = await q('LQCM0117');
  assert.equal(ancienJeu.statut, 'inactif');
  assert.ok(ancienJeu.notes_pedagogiques.startsWith(`${MARQUEUR} ancien jeu`));
  for (const r of [copiste, idee, ancienJeu]) {
    assert.equal(r.notes_pedagogiques.split(MARQUEUR).length - 1, 1, 'le marqueur une seule fois');
  }

  const dejaInactive = await q(DEJA_INACTIVE);
  assert.equal(dejaInactive.question, 'Que cherche Selene ?', 'une question inactive ne bouge pas');

  const actives = await queryAll(
    "SELECT question_code, question FROM gl_qcm_lore_questions WHERE statut = 'actif'",
  );
  for (const r of actives) {
    assert.ok(
      !r.question.startsWith('Quel feuillet du copiste'),
      `${r.question_code} : cite encore une ancienne page du copiste`,
    );
  }
});

test('un deuxième passage ne change aucune ligne', async () => {
  const premier = {};
  for (const { table, cle } of TABLES) premier[table] = await photo(table, cle);
  await runMigration();
  for (const { table, cle } of TABLES) {
    assert.deepEqual(
      await photo(table, cle),
      premier[table],
      `${table} a changé au second passage`,
    );
  }
});
