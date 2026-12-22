'use strict';

/**
 * Page Histoire des plateaux 1 à 4 (lot contenu-3 du chantier G&L « décisions ») :
 * `data/gl/histoire/histoire-chapitres.json` fait foi pour les quatre récits, les 12 questions
 * du contrôle « Marquer comme lu » et leurs liens ; la migration `*_gl_histoire_chapitres.sql`
 * les pose.
 *
 * Sur le FICHIER : forme des questions (5 choix, une bonne réponse, un retour par mauvais
 * choix), biais de longueur, pistes qui ne nomment pas la réponse (mots entiers), garde-fous du
 * récit et des légendes, scènes citées parmi celles de la médiathèque de prod.
 *
 * Sur la BASE, quand elle répond : les questions de catégorie `histoire` et leurs liens sont
 * ceux du fichier (vrai `t.skip` sinon).
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');
const DATA = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'histoire', 'histoire-chapitres.json'), 'utf8'),
);
const LETTERS = ['a', 'b', 'c', 'd', 'e'];

/** Les 22 scènes connues de la médiathèque de prod (relevé du 23/11/2026). */
const SCENES_PROD = new Set([
  ...[
    'le-carnet-dans-la-savane',
    'le-carnet-et-le-monde',
    'lecture-du-carnet-nuit',
    'page-se-recolore',
    'point-d-eau-tari',
    'savane-emerveillement',
  ],
  ...[
    'campement-abandonne-selene',
    'la-grise-mediterranee',
    'reconnaissance-pays-mediterraneen',
    'traversee-du-sahara',
  ],
  ...['foret-automne-le-silence', 'landes-nommer-ensemble', 'menace-grise-horizon'],
  ...[
    'dernier-campement-carnet',
    'lac-gele-taiga',
    'miroir-du-retour-se-trouble',
    'taiga-marche-neige',
  ],
  ...[
    'abri-de-glace-lecture-carnet',
    'bout-du-monde-etoile-fixe',
    'retour-par-le-miroir',
    'toundra-ete-ouverture',
    'toundra-hiver-aurores',
  ],
]);

function normalizeWords(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Références de scènes citées dans un récit : `![légende](scene:nom)`. */
function sceneRefs(markdown) {
  return [...String(markdown).matchAll(/!\[([^\]]*)\]\(scene:([^)\s]+)\)/g)].map((m) => ({
    legende: m[1],
    nom: m[2],
  }));
}

test('fichier : 4 récits (plateaux 1 à 4) et 12 questions, trois par plateau', () => {
  assert.deepEqual(
    DATA.chapitres.map((c) => c.plateau),
    [1, 2, 3, 4],
  );
  assert.equal(DATA.questions.length, 12);
  const perPlateau = {};
  for (const q of DATA.questions) perPlateau[q.plateau] = (perPlateau[q.plateau] || 0) + 1;
  assert.deepEqual(perPlateau, { 1: 3, 2: 3, 3: 3, 4: 3 });
  assert.deepEqual(
    DATA.questions.map((q) => q.question_code),
    Array.from({ length: 12 }, (_, i) => `LQCM0${358 + i}`),
  );
  for (const q of DATA.questions) assert.equal(q.chapitre_slug, `ch${q.plateau}`);
  assert.equal(DATA.questions_communes.categorie_slug, 'histoire');
  assert.equal(DATA.liens.resource_type, 'chapter_story');
});

test('fichier : 5 choix, une bonne réponse, un retour par mauvais choix, aucun sur la bonne lettre', () => {
  for (const q of DATA.questions) {
    const good = String(q.reponse_correcte).toLowerCase();
    assert.ok(LETTERS.includes(good), `${q.question_code} : bonne lettre`);
    for (const l of LETTERS) {
      assert.ok(String(q[`choix_${l}`] ?? '').trim(), `${q.question_code} : choix ${l}`);
      if (l === good) {
        assert.ok(!q[`feedback_${l}`], `${q.question_code} : pas de retour sur la bonne lettre`);
      } else {
        assert.ok(String(q[`feedback_${l}`] ?? '').trim(), `${q.question_code} : retour ${l}`);
      }
    }
    assert.ok(String(q.feedback_correct ?? '').trim(), `${q.question_code} : feedback_correct`);
  }
});

test('fichier : la bonne réponse n’est jamais la plus longue', () => {
  const failures = [];
  for (const q of DATA.questions) {
    const good = String(q.reponse_correcte).toLowerCase();
    const goodLen = q[`choix_${good}`].length;
    const longest = Math.max(...LETTERS.map((l) => q[`choix_${l}`].length));
    if (goodLen >= longest) failures.push(q.question_code);
  }
  assert.deepEqual(failures, []);
});

test('fichier : aucune piste ne reprend un mot de 5 lettres ou plus de la bonne réponse (mots entiers)', () => {
  const failures = [];
  for (const q of DATA.questions) {
    const good = String(q.reponse_correcte).toLowerCase();
    const words = new Set(normalizeWords(q[`choix_${good}`]).filter((w) => w.length >= 5));
    for (const l of LETTERS) {
      if (l === good) continue;
      for (const w of normalizeWords(q[`feedback_${l}`])) {
        if (words.has(w)) failures.push(`${q.question_code}/${l} : « ${w} »`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('fichier : garde-fous sur les questions, les retours et les légendes', () => {
  const failures = [];
  const check = (where, text) => {
    const hit = findForbiddenString(text);
    if (hit) failures.push(`${where} : « ${hit} »`);
    if (/kr[âa]/i.test(String(text))) failures.push(`${where} : nom de l'oiseau`);
    if (/Selene/.test(String(text))) failures.push(`${where} : « Selene » sans accent`);
  };
  for (const q of DATA.questions) {
    check(`${q.question_code}/question`, q.question);
    for (const l of LETTERS) {
      check(`${q.question_code}/choix_${l}`, q[`choix_${l}`]);
      check(`${q.question_code}/feedback_${l}`, q[`feedback_${l}`]);
    }
    check(`${q.question_code}/feedback_correct`, q.feedback_correct);
    if (/tiédeur|grondement/i.test(JSON.stringify(q)))
      failures.push(`${q.question_code} : mot du tiers secret`);
  }
  for (const c of DATA.chapitres) {
    for (const ref of sceneRefs(c.story_markdown))
      check(`plateau ${c.plateau}/légende`, ref.legende);
  }
  assert.deepEqual(failures, []);
});

test('fichier : récits sans renversement, sans amorce de la révélation, sans ligne de tonalité', () => {
  const failures = [];
  const banned = ['sud', 'derrière vous', 'chute', 'liés', 'Tonalité', "s'annonce", 'brisez'];
  // Tiers `secret` du lexique (chantier « pages », mig-recit-tiers-secret).
  banned.push('tiédeur', 'grondement');
  for (const c of DATA.chapitres) {
    const text = c.story_markdown;
    if (/kr[âa]/i.test(text)) failures.push(`plateau ${c.plateau} : nom de l'oiseau`);
    if (/Selene/.test(text)) failures.push(`plateau ${c.plateau} : « Selene » sans accent`);
    if (/^\s*\*Tonalité/m.test(text)) failures.push(`plateau ${c.plateau} : ligne *Tonalité`);
    if (/<img\s+src="scene:/i.test(text)) failures.push(`plateau ${c.plateau} : <img src="scene:`);
    for (const word of banned) {
      const re = new RegExp(`(^|[^\\p{L}])${word.replace(/'/g, "['’]")}($|[^\\p{L}])`, 'iu');
      if (re.test(text)) failures.push(`plateau ${c.plateau} : « ${word} »`);
    }
    if (text.includes(c.garde_ancien_texte))
      failures.push(`plateau ${c.plateau} : garde encore là`);
  }
  assert.deepEqual(failures, []);
});

test('fichier : chaque scène citée existe dans la médiathèque de prod (17 citées)', () => {
  const unknown = [];
  let total = 0;
  for (const c of DATA.chapitres) {
    for (const ref of sceneRefs(c.story_markdown)) {
      total += 1;
      if (!SCENES_PROD.has(ref.nom)) unknown.push(`plateau ${c.plateau} : ${ref.nom}`);
      assert.ok(ref.legende.trim(), `plateau ${c.plateau} : ${ref.nom} a une légende`);
    }
  }
  assert.deepEqual(unknown, []);
  assert.equal(total, 17);
});

test('base : les questions histoire et leurs liens sont ceux du fichier', async (t) => {
  let db;
  try {
    db = require('../../database');
    await db.queryOne('SELECT 1 AS ok');
  } catch (err) {
    return t.skip(`base injoignable : ${err.message}`);
  }
  const rows = await db.queryAll(
    `SELECT question_code, chapitre_slug, question, choix_a, choix_b, choix_c, choix_d, choix_e,
            reponse_correcte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d,
            feedback_e
       FROM gl_qcm_lore_questions WHERE categorie_slug = 'histoire' ORDER BY question_code`,
  );
  if (!rows.length) return t.skip('migration mig-histoire absente de cette base');
  assert.equal(rows.length, 12);
  for (const row of rows) {
    const q = DATA.questions.find((x) => x.question_code === row.question_code);
    assert.ok(q, `${row.question_code} figure dans le fichier`);
    for (const k of ['chapitre_slug', 'question', 'reponse_correcte', 'feedback_correct']) {
      assert.equal(row[k], q[k], `${row.question_code}.${k}`);
    }
    for (const l of LETTERS) {
      assert.equal(row[`choix_${l}`], q[`choix_${l}`], `${row.question_code}.choix_${l}`);
      assert.equal(row[`feedback_${l}`] ?? null, q[`feedback_${l}`] ?? null);
    }
  }
  const links = await db.queryAll(
    `SELECT resource_ref, question_code FROM gl_resource_question_links
      WHERE question_dataset = 'qcm_lore' AND resource_type = 'chapter_story'
      ORDER BY question_code`,
  );
  assert.deepEqual(
    links.map((l) => [l.resource_ref, l.question_code]),
    DATA.questions.map((q) => [String(q.plateau), q.question_code]),
  );
});
