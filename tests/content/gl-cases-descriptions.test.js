'use strict';

/**
 * Chantier G&L « projection », lot `cases-textes` (DEC-144) — étape CI « Contenu pédagogique ».
 *
 * Les quarante descriptions des cases des plateaux 2 à 4 (`gl_chapter_markers.description`),
 * montrées à toute la classe par la carte de la case (DEC-138), parlent à l'équipe, au « vous ».
 * Source mot pour mot : `docs/prompts/gl-projection/sources/descriptions-cases-p2-p4.json` (lue
 * dans le kit du chantier, pas recopiée dans `data/gl/` : les descriptions vivent en base, la
 * migration `*_gl_cases_descriptions_vous.sql` les y verse).
 *
 * - Fichier : chaque « après » passe le filtre des garde-fous, ne tutoie pas, ne dit pas
 *   « caravane » d'un autre groupe que la classe ; chaque « avant » et chaque « après » figure
 *   dans la migration, gardé par son libellé.
 * - Base (sautée sans corpus) : plus aucune case ne porte un « avant », et aucune description
 *   des plateaux 2 à 4 ne tutoie.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../database');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const ROOT = path.join(__dirname, '..', '..');
const SOURCE = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'docs', 'prompts', 'gl-projection', 'sources', 'descriptions-cases-p2-p4.json'),
    'utf8',
  ),
);
const MIGRATIONS_DIR = path.join(ROOT, 'migrations');
const MIGRATION_FILE = fs
  .readdirSync(MIGRATIONS_DIR)
  .find((f) => /^\d+_gl_cases_descriptions_vous\.sql$/.test(f));
const MIGRATION = MIGRATION_FILE
  ? fs.readFileSync(path.join(MIGRATIONS_DIR, MIGRATION_FILE), 'utf8')
  : '';

/** Deuxième personne du singulier, en mot entier (et « t' » devant une lettre). */
const TUTOIEMENT_RE =
  /(^|[^\p{L}\p{N}_-])(?:(tu|te|ton|ta|tes|toi)(?=[^\p{L}\p{N}_-]|$)|(t['’])(?=\p{L}))/iu;

function tutoiement(texte) {
  const m = TUTOIEMENT_RE.exec(String(texte ?? ''));
  return m ? m[2] || m[3] : null;
}

/** Une chaîne SQL entre apostrophes, comme la migration l'écrit. */
const sqlLitteral = (s) => `'${String(s).replace(/'/g, "''")}'`;

test('la source compte quarante cases des plateaux 2 à 4', () => {
  assert.equal(SOURCE.format, 'gl-cases-descriptions/1');
  assert.equal(SOURCE.cases.length, 40);
  for (const c of SOURCE.cases) {
    assert.ok([2, 3, 4].includes(c.plateau), `${c.libelle} : plateau ${c.plateau}`);
    assert.ok(c.libelle && c.avant && c.apres, `${c.id_prod} : champs remplis`);
    assert.notEqual(c.avant, c.apres, `${c.libelle} : le texte change`);
  }
});

test('la détection du tutoiement', () => {
  assert.equal(tutoiement('Un sentier discret t’ouvre un raccourci.'), 't’');
  assert.equal(tutoiement('Tu atteins une oasis.'), 'Tu');
  assert.equal(tutoiement('Il reste une place pour toi.'), 'toi');
  assert.equal(tutoiement('Vous vous mettez à l’abri, loin des flammes.'), null);
  assert.equal(tutoiement('Le tireur de sève ; la tente ; un tonneau.'), null);
});

test('chaque « après » passe les garde-fous et parle à l’équipe', () => {
  for (const c of SOURCE.cases) {
    assert.equal(findForbiddenString(c.apres), null, `${c.libelle} : « ${c.apres} »`);
    assert.equal(tutoiement(c.apres), null, `${c.libelle} : tutoiement dans « ${c.apres} »`);
    // « La caravane », c'est toute la classe : jamais « une caravane », « des caravanes »…
    for (const m of c.apres.matchAll(/(\S+)\s+caravanes?\b/giu)) {
      assert.equal(m[1].toLowerCase(), 'la', `${c.libelle} : « ${m[0]} »`);
    }
    assert.doesNotMatch(c.apres, /·/, `${c.libelle} : point médian`);
    assert.doesNotMatch(c.apres, /\bSelene\b/, `${c.libelle} : « Sélène » prend son accent`);
  }
});

test('chaque « avant » et « après » figure dans la migration, gardé par son libellé', () => {
  assert.ok(MIGRATION_FILE, 'migration *_gl_cases_descriptions_vous.sql introuvable');
  for (const c of SOURCE.cases) {
    const attendu =
      `UPDATE gl_chapter_markers SET description = ${sqlLitteral(c.apres)}` +
      ` WHERE BINARY label = BINARY ${sqlLitteral(c.libelle)}` +
      ` AND BINARY description = BINARY ${sqlLitteral(c.avant)};`;
    assert.ok(
      MIGRATION.includes(attendu),
      `${c.libelle} (case ${c.id_prod}) : UPDATE gardé absent`,
    );
  }
  assert.doesNotMatch(MIGRATION, /^\s*(DROP|ALTER|DELETE)\b/im, 'aucun DROP, rien que des UPDATE');
  assert.doesNotMatch(MIGRATION, /WHERE\s+id\s*=/i, 'garde par le texte, jamais par l’identifiant');
});

test('base : plus aucune case ne porte un ancien texte, aucune description des plateaux 2 à 4 ne tutoie', async (t) => {
  await db.initSchema();
  const cases = await db.queryAll(
    `SELECT m.id, m.label, m.description
       FROM gl_chapter_markers m INNER JOIN gl_chapters c ON c.id = m.chapter_id
      WHERE c.plateau_number IN (2, 3, 4)`,
  );
  if (cases.length < 30) {
    t.skip(`Cases des plateaux 2 à 4 absentes (${cases.length}) : base sans corpus`);
    return;
  }
  // Témoin : un corpus chargé par un test sans rejouer les migrations de contenu garde l'anecdote
  // du lion d'avant la migration 411 (« la fierté ») ; il ne dit rien de la migration des cases.
  const lion = await db.queryOne("SELECT anecdote FROM gl_species WHERE species_code = 'SP0095'");
  if (lion && /fierté/u.test(String(lion.anecdote ?? ''))) {
    t.skip('corpus chargé sans les migrations de contenu (anecdote d’avant la 411)');
    return;
  }
  const restants = [];
  for (const c of SOURCE.cases) {
    for (const m of cases) {
      if (m.label === c.libelle && m.description === c.avant) restants.push(`${m.id} ${m.label}`);
    }
  }
  assert.deepEqual(restants, []);
  const tutoient = cases
    .filter((m) => tutoiement(m.description))
    .map((m) => `${m.id} ${m.label} : « ${m.description} »`);
  assert.deepEqual(tutoient, []);
});
