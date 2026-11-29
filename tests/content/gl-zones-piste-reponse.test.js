'use strict';

/**
 * « Tenir à deux » — la piste offerte après un « pas encore » à une question de zone ne nomme
 * jamais un mot de la bonne réponse (décision 3 du 19/11/2026, lot contenu-2 du chantier G&L
 * « décisions »). Job CI « Contenu pédagogique ».
 *
 * Sur la base, pour chaque zone active (`gl_chasse_zones`) :
 * - le nom que rend `pisteDeReponse` (mot du glossaire ou fiche d'espèce) ne contient aucun mot de
 *   quatre lettres ou plus de la bonne réponse de la question fixe de la zone (minuscules, sans
 *   accents, mots entiers) ;
 * - chaque code de `glossaire` et d'`especes` existe et est actif.
 *
 * Sauté sans corpus, et sauté sur une base qui ne porte pas les réécritures des 23 et 24/11 (le
 * dépôt ne les a pas : les questions de zone ne vivent qu'en base). Témoin : l'énoncé de
 * `QCM0009`, comparé à `tests/fixtures/gl-questions-zones-p2-p4.json`. Un échec sur une base à
 * jour est un écart nouveau : il se rapporte, il ne se corrige pas ici.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');
const { pisteDeReponse, motsDeReponse, texteDeBonneReponse } = require('../../lib/glChasse');

const ROOT = path.join(__dirname, '..', '..');
const QUESTIONS_P2_P4 = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'gl-questions-zones-p2-p4.json'), 'utf8'),
);

const parseCodes = (raw) => {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.map((c) => String(c).trim().toUpperCase()).filter(Boolean) : [];
  } catch (_) {
    return [];
  }
};

test('base : la piste d’une zone ne nomme aucun mot de la bonne réponse ; ses ressources existent', async (t) => {
  await db.initSchema();
  const zones = await db.queryAll(
    `SELECT zone_key, question_code, especes_json, glossaire_json
       FROM gl_chasse_zones WHERE actif = 1 AND question_code IS NOT NULL ORDER BY zone_key ASC`,
  );
  if (zones.length < 30) {
    t.skip(`Catalogue des zones absent (${zones.length} zones actives) : base sans corpus`);
    return;
  }
  const temoin = QUESTIONS_P2_P4.find((q) => q.question_code === 'QCM0009');
  const enBase = await db.queryOne(
    "SELECT question FROM gl_qcm_questions WHERE question_code = 'QCM0009' LIMIT 1",
  );
  if (!enBase) {
    t.skip('Question QCM0009 absente : base sans corpus');
    return;
  }
  if (String(enBase.question || '').trim() !== temoin.question.trim()) {
    t.skip('base sans les réécritures des 23 et 24/11');
    return;
  }

  const failures = [];
  const sautees = [];
  for (const z of zones) {
    const zone = {
      zoneKey: z.zone_key,
      questionCode: z.question_code,
      especes: parseCodes(z.especes_json),
      glossaire: parseCodes(z.glossaire_json),
    };
    for (const code of zone.glossaire) {
      const row = await db.queryOne(
        "SELECT 1 AS ok FROM gl_glossary_terms WHERE glossary_code = ? AND statut = 'actif' LIMIT 1",
        [code],
      );
      if (!row) failures.push(`${z.zone_key} : terme ${code} absent ou inactif`);
    }
    for (const code of zone.especes) {
      const row = await db.queryOne(
        "SELECT 1 AS ok FROM gl_species WHERE species_code = ? AND statut = 'actif' LIMIT 1",
        [code],
      );
      if (!row) failures.push(`${z.zone_key} : fiche ${code} absente ou inactive`);
    }
    const q = await db.queryOne(
      `SELECT reponse_texte, reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
         FROM gl_qcm_questions WHERE question_code = ? LIMIT 1`,
      [z.question_code],
    );
    const reponse = texteDeBonneReponse(q);
    const piste = await pisteDeReponse(db, zone);
    // Sans la garde (pas de question), la piste serait la première ressource active.
    const sansGarde = await pisteDeReponse(db, { ...zone, questionCode: null });
    if (sansGarde && sansGarde.code !== piste?.code) {
      sautees.push(
        `${z.zone_key} : « ${sansGarde.nom} » sautée → ${piste ? `« ${piste.nom} »` : 'aucune piste'}`,
      );
    }
    if (!piste) continue;
    const dansReponse = new Set(motsDeReponse(reponse));
    const communs = motsDeReponse(piste.nom).filter((m) => dansReponse.has(m));
    if (communs.length) {
      failures.push(
        `${z.zone_key} (${z.question_code}) : la piste « ${piste.nom} » contient « ${communs.join(', ')} », mot de la bonne réponse « ${reponse} »`,
      );
    }
  }
  t.diagnostic(
    `${zones.length} zones relues ; ressources sautées par la garde : ${sautees.length}`,
  );
  for (const s of sautees) t.diagnostic(s);
  assert.deepEqual(failures, []);
});
