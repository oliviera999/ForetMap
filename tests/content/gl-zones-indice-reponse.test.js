'use strict';

/**
 * « Tenir à deux » — une question de zone ne se répond pas par son propre indice (décision 34
 * du chantier G&L « décisions », 24/11/2026). Job CI « Contenu pédagogique ».
 *
 * Règle : pour une zone active de `data/gl/tenir/chasse-zones.json` qui a un `question_code`,
 * aucun mot de six lettres ou plus du texte de la bonne réponse (minuscules, sans accents, mots
 * entiers) ne figure dans l'`indice` de la zone.
 *
 * - Sans base : les 28 zones des plateaux 2 à 4, bonne réponse lue dans
 *   `tests/fixtures/gl-questions-zones-p2-p4.json` (copie des questions réécrites en prod le 24/11).
 * - Sur la base : toutes les zones actives, bonne réponse lue dans `gl_qcm_questions`. Sauté sans
 *   corpus, et sauté sur une base qui ne porte pas les réécritures des 23 et 24/11 (le dépôt ne les
 *   a pas : les questions ne vivent qu'en base).
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');

const ROOT = path.join(__dirname, '..', '..');
const ZONES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'gl', 'tenir', 'chasse-zones.json'), 'utf8'),
).zones.filter((z) => z.actif !== false && z.question_code);
const QUESTIONS_P2_P4 = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'gl-questions-zones-p2-p4.json'), 'utf8'),
);

/** Exceptions admises, une ligne par mot : le mot de l'indice ne donne pas la réponse. */
const LISTE_BLANCHE = new Set([
  'cz-p1-03:feuilles', // « le toit de feuilles » situe la zone ; il ne dit pas la réponse
  'cz-p1-04:petites', // « ses petites bêtes » : adjectif de décor, pas la réponse
  'cz-p4-02:ruisseau', // l'indice : le castor barre le ruisseau ; la réponse : il revient sans lui
]);

const mots = (texte) =>
  String(texte || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Écarts de la règle pour une zone : un message en français par mot trouvé. */
function ecarts(zone, reponseTexte) {
  const dansIndice = new Set(mots(zone.indice));
  const out = [];
  for (const mot of new Set(mots(reponseTexte).filter((m) => m.length >= 6))) {
    if (!dansIndice.has(mot) || LISTE_BLANCHE.has(`${zone.zone_key}:${mot}`)) continue;
    out.push(
      `${zone.zone_key} (${zone.question_code}) : l'indice contient « ${mot} », un mot de la bonne réponse — indice : « ${zone.indice} »`,
    );
  }
  return out;
}

test('zones des plateaux 2 à 4 : l’indice ne contient pas la bonne réponse (questions de prod du 24/11)', () => {
  assert.equal(QUESTIONS_P2_P4.length, 28, 'fixture : 28 questions de zone');
  const parZone = new Map(ZONES.map((z) => [z.zone_key, z]));
  const failures = [];
  for (const q of QUESTIONS_P2_P4) {
    const zone = parZone.get(q.zone_key);
    assert.ok(zone, `${q.zone_key} : zone active absente de chasse-zones.json`);
    assert.equal(zone.question_code, q.question_code, `${q.zone_key} : question_code`);
    failures.push(...ecarts(zone, q.reponse_texte));
  }
  assert.deepEqual(failures, []);
});

test('base : aucune zone active ne se répond par son indice (si la base porte les réécritures)', async (t) => {
  await db.initSchema();
  const codes = ZONES.map((z) => z.question_code);
  const rows = await db.queryAll(
    `SELECT question_code, question, reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
       FROM gl_qcm_questions WHERE question_code IN (${codes.map(() => '?').join(', ')})`,
    codes,
  );
  if (!rows.length) {
    t.skip('Aucune question de zone en base (base sans corpus)');
    return;
  }
  const parCode = new Map(rows.map((r) => [r.question_code, r]));
  const temoin = QUESTIONS_P2_P4.find((q) => q.question_code === 'QCM0009');
  if (String(parCode.get('QCM0009')?.question || '').trim() !== temoin.question.trim()) {
    t.skip('base sans les réécritures des 23 et 24/11');
    return;
  }
  const failures = [];
  let relues = 0;
  for (const zone of ZONES) {
    const q = parCode.get(zone.question_code);
    if (!q) continue;
    const lettre = String(q.reponse_correcte || '').toLowerCase();
    relues += 1;
    failures.push(...ecarts(zone, q[`choix_${lettre}`]));
  }
  t.diagnostic(`${relues} zones relues sur la base`);
  assert.deepEqual(failures, []);
});
