'use strict';

/**
 * Chantier « pages », lot partage-1 (DEC-168) : la découpe en phrases sur **toutes** les pages
 * actives, texte et texte simple. Joué sur la base, et sur l'instantané du banc quand il est là
 * (le corpus réel : les migrations n'en sèment qu'une partie).
 */

require('../helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../../database');
const { decouperEnPhrases, PHRASES_MIN } = require('../../lib/shared/glPagePhrasesCore');

const SIM = path.join(__dirname, '..', '..', 'data', 'gl', 'sim');

function controler(pages) {
  let textes = 0;
  for (const page of pages) {
    for (const variante of ['texte', 'texte_accessible']) {
      const texte = page[variante];
      if (!String(texte || '').trim()) continue;
      textes += 1;
      const ou = `${page.feuillet_code} (${variante})`;
      const phrases = decouperEnPhrases(texte);
      assert.ok(phrases.length === 1 || phrases.length >= PHRASES_MIN, ou);
      assert.equal(phrases.map((p) => p.brut).join(''), texte, `${ou} : la somme redonne le texte`);
      phrases.forEach((p, i) => {
        assert.equal(p.index, i, ou);
        assert.match(p.texte, /[\p{L}\p{N}]/u, `${ou} : phrase vide`);
        assert.equal(
          (p.texte.match(/\*/g) || []).length % 2,
          0,
          `${ou} : astérisque orphelin dans « ${p.texte} »`,
        );
      });
    }
  }
  return textes;
}

test('toutes les pages actives de la base se découpent proprement', async () => {
  await db.initSchema();
  const pages = await db.queryAll(
    "SELECT feuillet_code, texte, texte_accessible FROM gl_lore_feuillets WHERE statut = 'actif'",
  );
  assert.ok(controler(pages) > 0, 'aucune page à contrôler');
});

test('toutes les pages actives du corpus du banc aussi', () => {
  const fichier = fs
    .readdirSync(SIM)
    .filter((f) => /^contenu-prod-.*\.json$/.test(f))
    .sort()
    .pop();
  const { columns, rows } = JSON.parse(fs.readFileSync(path.join(SIM, fichier), 'utf8')).tables
    .gl_lore_feuillets;
  const pages = rows
    .map((r) => (Array.isArray(r) ? Object.fromEntries(columns.map((c, i) => [c, r[i]])) : r))
    .filter((p) => p.statut === 'actif');
  assert.ok(controler(pages) > 100, 'corpus du banc illisible');
});
