#!/usr/bin/env node
'use strict';

/**
 * Génère `migrations/404_gl_zones_reecritures_prod.sql` (audit du 01/12/2026, C21) : report
 * dans le dépôt des questions de zone réécrites en production les 23 et 24/11/2026.
 *
 *   node scripts/generate-gl-migration-404-zones.js [--check]
 *
 * Sources (jamais de SQL écrit à la main, à cause des apostrophes typographiques) :
 * - nouveau contenu : les extraits de prod `tests/fixtures/gl-questions-zones-p2-p4.json`
 *   (plateaux 2 à 4) et `tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json`
 *   (plateau 1 et `GQCM0766`) ;
 * - garde de chaque `UPDATE` : l'énoncé exact d'une base construite depuis le dépôt, c'est-à-dire
 *   l'instantané du banc (`data/gl/sim/contenu-prod-2026-11-07.json`, migration 343) suivi des
 *   migrations postérieures qui touchent ces questions (344 pour `GQCM0766`, 365 pour
 *   `GQCM9301` à `GQCM9305`). Le script refuse d'écrire s'il croise une instruction qu'il ne sait
 *   pas rejouer.
 *
 * En prod, l'énoncé a déjà changé : la migration n'y fait rien. `--check` compare le fichier
 * généré au fichier versionné (code de sortie 1 s'ils diffèrent).
 *
 * Migration 405 (audit du 02/12/2026, C25) : les extraits portent aussi les retours et énoncés
 * corrigés en prod le 01/12/2026, que la 405 applique après la 404. La 404, déjà appliquée en
 * prod, ne doit pas changer : avant de générer, le script annule dans les extraits les
 * remplacements de texte de la 405, lus dans son fichier (nouveau texte → ancien texte). Il
 * refuse d'écrire si une instruction de la 405 ne trouve pas son nouveau texte dans les extraits.
 */

const fs = require('node:fs');
const path = require('node:path');
const { splitSqlStatements } = require('../database');

const ROOT = path.join(__dirname, '..');
const MIGRATIONS = path.join(ROOT, 'migrations');
const NUMERO = 404;
const SORTIE = path.join(MIGRATIONS, `${NUMERO}_gl_zones_reecritures_prod.sql`);
const SNAPSHOT = path.join(ROOT, 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json');
const FIXTURE_P1 = path.join(
  ROOT,
  'tests',
  'fixtures',
  'gl-questions-reecrites-prod-p1-2026-12-01.json',
);
const FIXTURE_P2_P4 = path.join(ROOT, 'tests', 'fixtures', 'gl-questions-zones-p2-p4.json');
const MIGRATION_405 = '405_gl_zones_retours_corriges_prod.sql';

const CHAMPS = [
  'question',
  'choix_a',
  'choix_b',
  'choix_c',
  'choix_d',
  'choix_e',
  'reponse_correcte',
  'reponse_texte',
  'feedback_correct',
  'feedback_a',
  'feedback_b',
  'feedback_c',
  'feedback_d',
  'feedback_e',
];

const lireJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** Littéral SQL : `NULL` ou chaîne entre apostrophes droites (apostrophe doublée). */
function litteral(v) {
  if (v == null) return 'NULL';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

/** Littéraux de chaîne d'une instruction, dans l'ordre (`''` → `'`). */
function litteraux(stmt) {
  return [...stmt.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
}

/**
 * Remplacements de texte de la migration 405 : `{ code, champ, nouveau, ancien }`. Seules les
 * instructions d'une colonne de `CHAMPS` gardées par `BINARY` sur l'ancien texte sont retenues
 * (la photo de QCM0037 n'est pas dans les extraits).
 */
function remplacements405() {
  const fichier = path.join(MIGRATIONS, MIGRATION_405);
  if (!fs.existsSync(fichier)) return [];
  const re =
    /^UPDATE gl_qcm_questions SET (\w+) = '((?:[^']|'')*)' WHERE question_code = '([^']+)' AND BINARY (\w+) = BINARY '((?:[^']|'')*)'$/;
  const out = [];
  for (const stmt of splitSqlStatements(fs.readFileSync(fichier, 'utf8'))) {
    const m = re.exec(stmt.trim());
    if (!m || !CHAMPS.includes(m[1])) continue;
    if (m[4] !== m[1]) throw new Error(`${MIGRATION_405} : garde sur une autre colonne (${m[3]})`);
    out.push({
      code: m[3],
      champ: m[1],
      nouveau: m[2].replace(/''/g, "'"),
      ancien: m[5].replace(/''/g, "'"),
    });
  }
  return out;
}

/** Questions réécrites en prod (avant la 405), dans l'ordre des extraits (plateau 1, puis 2 à 4). */
function questionsProd() {
  const p1 = lireJson(FIXTURE_P1).questions;
  const p2p4 = lireJson(FIXTURE_P2_P4);
  const toutes = [...p1, ...p2p4];
  const codes = toutes.map((q) => q.question_code);
  if (new Set(codes).size !== codes.length) throw new Error('code en double dans les extraits');
  for (const r of remplacements405()) {
    const q = toutes.find((x) => x.question_code === r.code);
    if (!q || q[r.champ] !== r.nouveau) {
      throw new Error(`${r.code} : ${r.champ} de la migration 405 absent des extraits`);
    }
    q[r.champ] = r.ancien;
  }
  for (const q of toutes) {
    for (const c of CHAMPS) {
      if (!(c in q)) throw new Error(`${q.question_code} : champ ${c} absent de l'extrait`);
    }
  }
  return toutes;
}

/**
 * Énoncés d'une base construite depuis le dépôt : instantané, puis instructions des migrations
 * postérieures (numéro > migration de l'instantané, < 404) qui citent l'une des questions.
 */
function enoncesDepot(codes) {
  const snap = lireJson(SNAPSHOT);
  const { columns, rows } = snap.tables.gl_qcm_questions;
  const iCode = columns.indexOf('question_code');
  const iQuestion = columns.indexOf('question');
  const enonces = new Map();
  for (const r of rows) if (codes.includes(r[iCode])) enonces.set(r[iCode], r[iQuestion]);

  const depuis = Number(snap.source?.migration);
  if (!Number.isInteger(depuis)) throw new Error('instantané sans numéro de migration');
  const fichiers = fs
    .readdirSync(MIGRATIONS)
    .filter((f) => /^\d{3}_.*\.sql$/.test(f))
    .filter((f) => Number(f.slice(0, 3)) > depuis && Number(f.slice(0, 3)) < NUMERO)
    .sort();
  for (const f of fichiers) {
    const sql = fs.readFileSync(path.join(MIGRATIONS, f), 'utf8');
    for (const stmt of splitSqlStatements(sql)) {
      for (const code of codes) {
        if (!stmt.includes(`'${code}'`)) continue;
        const s = stmt.trim();
        const update = s.match(
          /^UPDATE gl_qcm_questions\s+SET question = '((?:[^']|'')*)'[\s\S]*WHERE question_code = '([^']+)'\s+AND question = '((?:[^']|'')*)'\s*$/,
        );
        if (/^UPDATE gl_qcm_questions\b/.test(s) && !/\bSET question = /.test(s)) {
          if (/\bquestion = /.test(s.replace(/WHERE[\s\S]*$/, ''))) {
            throw new Error(`${f} : instruction non rejouable pour ${code}`);
          }
          continue; // retours seuls : l'énoncé ne bouge pas
        }
        if (update && update[2] === code) {
          const ancien = update[3].replace(/''/g, "'");
          if (enonces.get(code) === ancien) enonces.set(code, update[1].replace(/''/g, "'"));
          continue;
        }
        const insert = /^INSERT INTO gl_qcm_questions\b[\s\S]*\bSELECT '([^']+)'/.exec(s);
        if (insert && insert[1] === code) {
          // INSERT … SELECT code, biome, catégorie, numéro, énoncé, … WHERE NOT EXISTS.
          if (!enonces.has(code)) enonces.set(code, litteraux(s.slice(insert.index))[3]);
          continue;
        }
        throw new Error(`${f} : instruction non rejouable pour ${code}`);
      }
    }
  }
  return enonces;
}

function genererSql() {
  const questions = questionsProd();
  const codes = questions.map((q) => q.question_code);
  const anciens = enoncesDepot(codes);
  const blocs = questions.map((q) => {
    const ancien = anciens.get(q.question_code);
    if (!ancien) throw new Error(`${q.question_code} : énoncé du dépôt introuvable`);
    if (ancien === q.question) throw new Error(`${q.question_code} : énoncé déjà identique`);
    const sets = CHAMPS.map((c) => `       ${c} = ${litteral(q[c])}`).join(',\n');
    return `UPDATE gl_qcm_questions\n   SET ${sets.trimStart()},\n       updated_at = NOW()\n WHERE question_code = ${litteral(q.question_code)}\n   AND question = ${litteral(ancien)};`;
  });
  const entete = `-- =====================================================================
-- ${NUMERO} — G&L : questions de zone réécrites en prod les 23 et 24/11/2026 (audit du 01/12/2026, C21).
--
-- FICHIER GÉNÉRÉ par \`node scripts/generate-gl-migration-404-zones.js\` : ne pas l'éditer à la main.
--
-- ${questions.length} questions de zone de chasse (plateaux 1 à 4, dont GQCM0766) ont été réécrites en
-- production par le connecteur : énoncé, choix, bonne réponse, retours. Ces réécritures n'étaient
-- ni dans une migration ni dans le tableur : une base construite depuis le dépôt gardait les anciens
-- énoncés (et l'import strict de qcm-feedbacks-zones.json refusait sept retours), et un réimport
-- du tableur pouvait les annuler. Contenu recopié de la prod sans changement
-- (tests/fixtures/gl-questions-zones-p2-p4.json, tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json).
--
-- Idempotente et respectueuse des retouches (patron de la migration 344) : chaque UPDATE est
-- gardé par l'ANCIEN énoncé exact d'une base construite depuis le dépôt (instantané du banc du
-- 07/11, puis migrations 344 et 365). En production, l'énoncé a déjà changé : sans effet.
-- Aucune suppression, aucune insertion. Test : tests/gl-migration-zones-reecritures.test.js.
-- =====================================================================
`;
  return `${entete}\n${blocs.join('\n\n')}\n`;
}

function main() {
  const sql = genererSql();
  if (process.argv.includes('--check')) {
    const actuel = fs.existsSync(SORTIE) ? fs.readFileSync(SORTIE, 'utf8') : '';
    if (actuel !== sql) {
      console.error(`${path.relative(ROOT, SORTIE)} n'est pas à jour : relancer le script.`);
      process.exit(1);
    }
    console.log(`${path.relative(ROOT, SORTIE)} à jour.`);
    return;
  }
  fs.writeFileSync(SORTIE, sql);
  console.log(`Écrit : ${path.relative(ROOT, SORTIE)}`);
}

if (require.main === module) main();

module.exports = { genererSql, enoncesDepot, questionsProd, remplacements405 };
