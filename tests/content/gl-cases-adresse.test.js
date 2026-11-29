'use strict';

/**
 * « Tenir à deux » — les cases du plateau parlent à l'équipe, au « vous » (décision du 20/11/2026,
 * écrite en prod le 23/11 pour le plateau 1 ; lot contenu-2 du chantier G&L « décisions »). Job CI
 * « Contenu pédagogique ».
 *
 * Sur la base, cases du chapitre du plateau 1 (`gl_chapter_markers`) : ni la description ni les
 * libellés d'effet (`event_config_json.effects.*.label`) ne tutoient (« tu », « te », « t' »,
 * « ton », « ta », « tes », « toi », impératif « Tire »).
 *
 * - Sauté sans corpus ; sauté aussi sur une base sans les écritures de prod des 23 et 24/11 (les
 *   douze descriptions du plateau 1 au « vous » ne sont pas dans le dépôt). Témoin : l'énoncé de
 *   `QCM0009`, comparé à `tests/fixtures/gl-questions-zones-p2-p4.json`, comme le test des pistes.
 * - Plateaux 2 à 4 : le tutoiement y est **compté** (diagnostic), sans faire échouer le test.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');

const ROOT = path.join(__dirname, '..', '..');
const QUESTIONS_P2_P4 = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'gl-questions-zones-p2-p4.json'), 'utf8'),
);

/** Deuxième personne du singulier, en mot entier (et « t' » devant une lettre). */
const TUTOIEMENT_RE =
  /(^|[^\p{L}\p{N}_-])(?:(tu|te|ton|ta|tes|toi|tire)(?=[^\p{L}\p{N}_-]|$)|(t['’])(?=\p{L}))/iu;

function tutoiement(texte) {
  const m = TUTOIEMENT_RE.exec(String(texte ?? ''));
  return m ? m[2] || m[3] : null;
}

/** Textes visibles d'une case : description, puis libellés de ses effets. */
function textesDeCase(marker) {
  const out = [{ champ: 'description', texte: marker.description }];
  let config = marker.event_config_json;
  if (typeof config === 'string') {
    try {
      config = JSON.parse(config);
    } catch (_) {
      config = null;
    }
  }
  for (const [cle, effet] of Object.entries(config?.effects || {})) {
    if (effet && typeof effet === 'object' && effet.label) {
      out.push({ champ: `effects.${cle}.label`, texte: effet.label });
    }
  }
  return out;
}

async function casesDuPlateau(plateau) {
  return db.queryAll(
    `SELECT m.id, m.description, m.event_config_json
       FROM gl_chapter_markers m INNER JOIN gl_chapters c ON c.id = m.chapter_id
      WHERE c.plateau_number = ? ORDER BY m.order_index ASC, m.id ASC`,
    [plateau],
  );
}

function ecarts(cases) {
  const out = [];
  for (const m of cases) {
    for (const { champ, texte } of textesDeCase(m)) {
      const mot = tutoiement(texte);
      if (mot) out.push(`case ${m.id}, ${champ} : « ${mot} » dans « ${texte} »`);
    }
  }
  return out;
}

test('la détection reconnaît le tutoiement et laisse passer le vouvoiement', () => {
  assert.equal(tutoiement('Tire une carte question du biome.'), 'Tire');
  assert.equal(tutoiement('Un sentier discret t’ouvre un raccourci.'), 't’');
  assert.equal(tutoiement("Une averse violente t'oblige à t'abriter."), "t'");
  assert.equal(tutoiement('Gnome : tes mains le renouent.'), 'tes');
  assert.equal(tutoiement('Un lion vous a repéré. Vous vous plaquez au sol.'), null);
  assert.equal(tutoiement('Le tireur de sève ; la tente ; un tonneau.'), null);
});

test('base : aucune case du plateau 1 ne tutoie (si la base porte les écritures de prod)', async (t) => {
  await db.initSchema();
  const cases = await casesDuPlateau(1);
  if (cases.length < 10) {
    t.skip(`Cases du plateau 1 absentes (${cases.length}) : base sans corpus`);
    return;
  }
  const temoin = QUESTIONS_P2_P4.find((q) => q.question_code === 'QCM0009');
  const enBase = await db.queryOne(
    "SELECT question FROM gl_qcm_questions WHERE question_code = 'QCM0009' LIMIT 1",
  );
  if (!enBase || String(enBase.question || '').trim() !== temoin.question.trim()) {
    t.skip('base sans les écritures de prod des 23 et 24/11');
    return;
  }
  t.diagnostic(`${cases.length} cases relues au plateau 1`);
  assert.deepEqual(ecarts(cases), []);
});

test('base : tutoiement des cases des plateaux 2 à 4, compté sans échouer', async (t) => {
  await db.initSchema();
  let total = 0;
  let relues = 0;
  for (const plateau of [2, 3, 4]) {
    const cases = await casesDuPlateau(plateau);
    relues += cases.length;
    const liste = ecarts(cases);
    total += liste.length;
    t.diagnostic(`plateau ${plateau} : ${cases.length} cases, ${liste.length} textes au « tu »`);
    for (const e of liste) t.diagnostic(`  ${e}`);
  }
  if (!relues) {
    t.skip('Cases des plateaux 2 à 4 absentes : base sans corpus');
    return;
  }
  t.diagnostic(`plateaux 2 à 4 : ${total} textes au « tu »`);
});
