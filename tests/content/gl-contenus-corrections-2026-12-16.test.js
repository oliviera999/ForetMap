'use strict';

/**
 * Chantier G&L « projection », lot `cases-textes`, étapes 4 à 9 — corrections de contenu du
 * 16/12/2026 (`docs/prompts/gl-projection/sources/corrections-contenu.md`). Étape CI « Contenu
 * pédagogique ».
 *
 * - DEC-149 (science) : le termite est un consommateur ; le défi « recycleurs » distingue
 *   détritivores et décomposeurs ; deux indices de Réparer corrigés ; la correction d'Olu sur les
 *   termites (réécriture du rapport `veillee-donnees` du chantier « recette »).
 * - DEC-150 (pistes) : trois pistes réordonnées ; les phrases ajoutées aux ressources figurent dans
 *   la migration `*_gl_contenus_corrections_2026_12_16.sql` (deux écartées, voir `ECARTEES`).
 * - DEC-151 : les six questions réécrites ne disent plus « attaqu… ».
 * - DEC-152 : `questions_spirale` vaut 10 par défaut.
 *
 * Porte sur les catalogues et la migration ; le dernier test relit la base et saute sans corpus.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');
const TENIR = path.join(ROOT, 'data', 'gl', 'tenir');
const lire = (...p) => JSON.parse(fs.readFileSync(path.join(TENIR, ...p), 'utf8'));

test('DEC-149 : le termite n’est plus un décomposeur dans « Retisser » (catalogue et exemple)', () => {
  for (const fichier of [['trame-reseaux.json'], ['exemple', 'trame-reseaux.json']]) {
    const { reseaux } = lire(...fichier);
    const termites = reseaux.flatMap((r) => r.especes.filter((e) => e.code === 'SP0109'));
    assert.ok(termites.length >= 1, `${fichier.join('/')} : le termite est au réseau`);
    for (const t of termites) {
      assert.equal(t.role, 'consommateur', `${fichier.join('/')} : SP0109 ${t.role}`);
    }
  }
});

test('DEC-149 : le défi « recycleurs » distingue détritivores et décomposeurs', () => {
  const defis = lire('defis-cases.json');
  const tous = Object.values(defis.plateaux).flat();
  const d = tous.find((x) => x.code === 'd-p3-recycleurs');
  assert.ok(d, 'd-p3-recycleurs présent');
  assert.equal(
    d.critere,
    'Trois recycleurs justes : des détritivores (ver de terre, cloporte, collembole, larve de lucane) et des décomposeurs (champignons, bactéries).',
  );
  assert.equal(d.notion, 'décomposeurs et détritivores, recyclage de la matière');
});

test('DEC-149 : indices de Réparer de l’addax et du damier', () => {
  const json = lire('trame-reparer.json');
  const indices = new Map();
  const visiter = (v) => {
    if (Array.isArray(v)) v.forEach(visiter);
    else if (v && typeof v === 'object') {
      if (v.code && typeof v.indice === 'string') indices.set(v.code, v.indice);
      Object.values(v).forEach(visiter);
    }
  };
  visiter(json);
  assert.equal(indices.get('SP0003'), "Il en reste moins d'une centaine dans le désert.");
  assert.equal(
    indices.get('SP0240'),
    'Sa chenille vit surtout sur une plante des prés humides : quand on les draine, il recule.',
  );
});

test('DEC-149 : la correction d’Olu ne range plus les termites parmi les décomposeurs', () => {
  const attendu =
    'Ils mangent du bois et des végétaux morts : ce sont des consommateurs, qui aident les décomposeurs.';
  for (const fichier of [['olu-lignes.json'], ['exemple', 'olu-lignes.json']]) {
    const json = lire(...fichier);
    const lignes = Array.isArray(json) ? json : json.lignes;
    const l = lignes.find((x) => x.id === 'olu-64');
    assert.ok(l, `${fichier.join('/')} : olu-64`);
    assert.equal(l.correction, attendu, fichier.join('/'));
    assert.equal(findForbiddenString(l.correction), null);
  }
});

test('DEC-150 : la ressource qui porte la réponse passe en premier (trois pistes)', () => {
  const { zones } = lire('chasse-zones.json');
  const zone = (cle) => zones.find((z) => z.zone_key === cle);
  assert.equal(zone('cz-p2-03').especes[0], 'SP0004', 'cz-p2-03 : l’oryx avant l’addax');
  assert.deepEqual(zone('cz-p2-03').especes, ['SP0004', 'SP0003']);
  assert.deepEqual(zone('cz-p2-08').glossaire, ['GL0082', 'GL0279'], 'cz-p2-08 : « endémique »');
  assert.deepEqual(zone('cz-p4-06').especes, ['SP0052', 'SP0054'], 'cz-p4-06 : le lemming');
});

test('DEC-152 : questions_spirale vaut 10 dans les réglages par défaut (catalogue, exemple, registre)', () => {
  for (const fichier of [['reglages-defaut.json'], ['exemple', 'reglages-defaut.json']]) {
    const json = lire(...fichier);
    const profils = Object.entries(json).filter(
      ([, v]) =>
        v &&
        typeof v === 'object' &&
        'questions_spirale' in v &&
        typeof v.questions_spirale === 'number',
    );
    assert.ok(profils.length >= 1, `${fichier.join('/')} : questions_spirale présent`);
    for (const [cle, v] of profils) {
      assert.equal(v.questions_spirale, 10, `${fichier.join('/')} › ${cle}`);
    }
  }
  const { DEFAULT_GAMEPLAY } = require('../../lib/glSettings');
  assert.equal(DEFAULT_GAMEPLAY.tenirQuestionsSpirale, 10);
});

// --- Migration `*_gl_contenus_corrections_2026_12_16.sql` (étape 8) --------------------------

const MIGRATIONS_DIR = path.join(ROOT, 'migrations');
const MIGRATION_FILE = fs
  .readdirSync(MIGRATIONS_DIR)
  .find((f) => /^\d+_gl_contenus_corrections_2026_12_16\.sql$/.test(f));
const MIGRATION = MIGRATION_FILE
  ? fs.readFileSync(path.join(MIGRATIONS_DIR, MIGRATION_FILE), 'utf8')
  : '';
const sqlLitteral = (s) => `'${String(s).replace(/'/g, "''")}'`;
const SOURCE_MD = fs.readFileSync(
  path.join(ROOT, 'docs', 'prompts', 'gl-projection', 'sources', 'corrections-contenu.md'),
  'utf8',
);

/** Phrases du § 2 de la source, par zone (le tableau « Zone | Ressource | Phrase ajoutée »). */
function phrasesDeLaSource() {
  const out = new Map();
  for (const ligne of SOURCE_MD.split('\n')) {
    const m = /^\|\s*(cz-p\d-\d\d)\s*\|[^|]*\|\s*(.+?)\s*\|\s*$/.exec(ligne);
    if (m) out.set(m[1], m[2]);
  }
  return out;
}

/**
 * Phrases de la source que le lot n'écrit pas, ou pas telles quelles (rapport du lot, « À relire
 * par Oliv ») : la règle du § 2 (« une phrase ajoutée ne recopie jamais la réponse de la question
 * de zone mot pour mot ») les arrête, ou la source demande de les écrire.
 */
const ECARTEES = Object.freeze({
  'cz-p3-06': 'recopie la bonne réponse de QCM0636 (« Avec la lumière du soleil. »)',
  'cz-p4-09': 'recopie la bonne réponse de QCM0385 (« Elles s’enfoncent et se fissurent. »)',
});
const ECRITE_PAR_LE_LOT = Object.freeze({
  'cz-p4-07':
    "Au printemps, il perd son épais duvet : pendant le court été de la toundra, il fait assez doux pour qu'il s'en passe.",
});

test('étape 8 : la migration existe, sans DROP ni DELETE', () => {
  assert.ok(MIGRATION_FILE, 'migration *_gl_contenus_corrections_2026_12_16.sql introuvable');
  assert.doesNotMatch(MIGRATION, /^\s*(DROP|ALTER|DELETE|TRUNCATE)\b/im);
});

test('DEC-150 : chaque phrase du § 2 figure dans la migration (sauf les deux écartées)', () => {
  const phrases = phrasesDeLaSource();
  assert.equal(phrases.size, 16, 'seize phrases dans la source');
  for (const [zone, brute] of phrases) {
    if (ECARTEES[zone]) {
      assert.ok(!MIGRATION.includes(sqlLitteral(brute)), `${zone} : écartée (${ECARTEES[zone]})`);
      continue;
    }
    // « À vérifier » : la phrase est écrite, l'annotation de la source ne l'est pas.
    const phrase = ECRITE_PAR_LE_LOT[zone] || brute.replace(/\s*\*\*À vérifier\*\*.*$/u, '');
    assert.ok(MIGRATION.includes(sqlLitteral(phrase)), `${zone} : « ${phrase} » absente`);
    assert.equal(findForbiddenString(phrase), null, `${zone} : chaîne interdite`);
    assert.doesNotMatch(phrase, /\*\*|À écrire|À vérifier/u, `${zone} : annotation recopiée`);
  }
});

test('DEC-151 : les six questions réécrites ne contiennent plus « attaqu »', () => {
  const codes = ['QCM0295', 'QCM0275', 'QCM0197', 'QCM0235', 'QCM0415', 'QCM0366'];
  const statements = MIGRATION.split(/;\s*\n/).filter((s) => /UPDATE gl_qcm_questions/.test(s));
  for (const code of codes) {
    const siens = statements.filter((s) => s.includes(`question_code = '${code}'`));
    assert.ok(siens.length >= 1, `${code} : au moins une réécriture`);
    for (const s of siens) {
      const apres = /SET \w+ = '((?:[^']|'')*)'/.exec(s)?.[1]?.replace(/''/g, "'");
      assert.ok(apres, `${code} : nouvelle valeur lisible`);
      assert.doesNotMatch(apres, /attaqu/i, `${code} : « ${apres} »`);
      assert.equal(findForbiddenString(apres), null, `${code} : « ${apres} »`);
      assert.doesNotMatch(
        apres,
        /^\s*non\b/i,
        `${code} : un retour neuf ne commence pas par « Non »`,
      );
    }
  }
});

test('base : corrections appliquées au corpus (sauté sans corpus)', async (t) => {
  const db = require('../../database');
  await db.initSchema();
  const lion = await db.queryOne(
    "SELECT adaptations_cles, description_courte, mots_cles, anecdote FROM gl_species WHERE species_code = 'SP0095'",
  );
  if (!lion) {
    t.skip('fiches absentes : base sans corpus');
    return;
  }
  // Témoin : un corpus chargé par un test sans rejouer les migrations de contenu garde l'anecdote
  // d'avant la migration 411 (« la fierté ») ; il ne dit rien de celle-ci.
  if (/fierté/u.test(String(lion.anecdote ?? ''))) {
    t.skip('corpus chargé sans les migrations de contenu (anecdote d’avant la 411)');
    return;
  }
  delete lion.anecdote;
  for (const [col, v] of Object.entries(lion)) {
    assert.doesNotMatch(String(v ?? ''), /fierté/u, `SP0095.${col}`);
  }
  const bio = await db.queryAll(
    'SELECT id FROM gl_chapters WHERE biocenose_markdown LIKE ? OR biocenose_markdown LIKE ?',
    ['%vautours puis termites%', '%termites le ramènent%'],
  );
  assert.deepEqual(bio, [], 'biocénose : plus de termites décomposeurs');
  const questions = await db.queryAll(
    `SELECT question_code, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte
       FROM gl_qcm_questions
      WHERE question_code IN ('QCM0295','QCM0275','QCM0197','QCM0235','QCM0415','QCM0366')`,
  );
  for (const q of questions) {
    for (const [col, v] of Object.entries(q)) {
      assert.doesNotMatch(String(v ?? ''), /attaqu/i, `${q.question_code}.${col}`);
    }
  }
});
