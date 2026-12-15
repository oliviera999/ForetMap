'use strict';

/**
 * Chantier G&L « recette », lot `pistes-1` (`DEC-128`, M22) — contenu des pistes de zone :
 * - chaque zone de `data/gl/tenir/chasse-zones.json` porte au moins une fiche (`especes`) ou un
 *   mot du glossaire (`glossaire`) : sans eux, un « Pas encore » n'a aucune piste à donner ;
 * - les deux anecdotes à poser en prod (`docs/prompts/gl-recette/sources/textes.md`, section 7 :
 *   `SP0181` arganier, `SP0095` lion d'Afrique) restent courtes et sans chaîne interdite.
 *
 * Porte sur le catalogue et sur des textes figés : aucune base n'est lue.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const RACINE = path.join(__dirname, '..', '..');
const { zones } = JSON.parse(
  fs.readFileSync(path.join(RACINE, 'data', 'gl', 'tenir', 'chasse-zones.json'), 'utf8'),
);

/** Textes de la section 7, mot pour mot (écrits en prod par l'orchestratrice). */
const ANECDOTES = Object.freeze({
  SP0181:
    'Les chèvres grimpent dans ses branches pour manger ses fruits. Plus tard, en ruminant, elles recrachent les noyaux un peu plus loin : sans le savoir, elles sèment de nouveaux arganiers.',
  SP0095:
    'Ce sont surtout les lionnes qui chassent ; les mâles défendent le territoire et la troupe contre les autres lions.',
});
/** Une anecdote se lit d'un coup d'œil sur une fiche : deux phrases courtes au plus. */
const LONGUEUR_MAX = 220;

test('chaque zone de chasse a une fiche ou un mot du glossaire pour sa piste', () => {
  assert.equal(zones.length, 36);
  const sansPiste = zones
    .filter((z) => z.actif !== false)
    .filter((z) => !(z.especes || []).length && !(z.glossaire || []).length)
    .map((z) => z.zone_key);
  assert.deepEqual(sansPiste, []);
});

test('les deux anecdotes de la section 7 : courtes, sans chaîne interdite, sans point médian', () => {
  for (const [code, texte] of Object.entries(ANECDOTES)) {
    assert.ok(texte.length <= LONGUEUR_MAX, `${code} : ${texte.length} caractères`);
    assert.equal(findForbiddenString(texte), null, code);
    assert.ok(!texte.includes('·'), `${code} : point médian`);
    assert.match(texte, /^[A-ZÀ-Ý].*\.$/u, `${code} : une phrase complète`);
  }
  // La troupe, pas la « fierté » (calque de l'anglais *pride*).
  assert.ok(!/fiert/i.test(ANECDOTES.SP0095));
});

test('les anecdotes du test sont celles de sources/textes.md (quand le fichier est là)', (t) => {
  const source = path.join(RACINE, 'docs', 'prompts', 'gl-recette', 'sources', 'textes.md');
  if (!fs.existsSync(source)) return t.skip('kit du chantier absent');
  const md = fs.readFileSync(source, 'utf8');
  for (const [code, texte] of Object.entries(ANECDOTES)) {
    const ligne = md.split('\n').find((l) => l.startsWith(`| ${code} |`));
    assert.ok(ligne, `${code} absent de la section 7`);
    const cellules = ligne.split('|').map((c) => c.trim());
    assert.equal(cellules[4], texte, code);
  }
  return undefined;
});
