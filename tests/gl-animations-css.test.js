'use strict';

/**
 * Une animation nommée dans une feuille de Gnomes & Licornes existe bien. Un `@keyframes` absent ne
 * casse rien au build : l'élément reste figé, sans un mot (la barre d'attente de la fiche d'un sort
 * est restée ainsi jusqu'au 31/12/2026).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const feuilles = (dossier) =>
  fs
    .readdirSync(path.join(racine, dossier))
    .filter((f) => f.endsWith('.css'))
    .map((f) => fs.readFileSync(path.join(racine, dossier, f), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/** Ce qui, dans une valeur d'`animation`, n'est pas un nom. */
const MOTS =
  /^(none|inherit|initial|unset|infinite|linear|ease|ease-in|ease-out|ease-in-out|normal|reverse|alternate|alternate-reverse|forwards|backwards|both|running|paused|step-start|step-end|!important|[\d.]+m?s?)$/;

function nomsEmployes(css) {
  const noms = new Set();
  for (const [, valeur] of css.matchAll(/[\s;{]animation(?:-name)?\s*:\s*([^;}]+)/g)) {
    // Deux passes : les fonctions s'imbriquent (`var(--x, cubic-bezier(…))`).
    const nue = valeur.replace(/[\w-]+\([^()]*\)/g, ' ').replace(/[\w-]+\([^()]*\)/g, ' ');
    for (const mot of nue.split(/[\s,]+/)) if (mot && !MOTS.test(mot)) noms.add(mot);
  }
  return noms;
}

test('toute animation employée par G&L a son @keyframes', () => {
  const jeu = feuilles('src/gl/styles');
  const connues = new Set(
    [...(jeu + feuilles('src/shared/styles')).matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]),
  );
  const employees = nomsEmployes(jeu);
  assert.ok(employees.size > 20, 'la lecture des feuilles a trouvé des animations');
  assert.deepEqual(
    [...employees].filter((nom) => !connues.has(nom)),
    [],
  );
});

test('le bouton d’aide ne clignote pas en mouvement réduit', () => {
  const css = fs.readFileSync(path.join(racine, 'src/shared/styles/motion.css'), 'utf8');
  const reduit = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const classe of [
    '.fm-help-btn.is-pulsing',
    '.gl-help-btn.is-pulsing',
    '.gl-help-panel.is-pulse',
  ]) {
    assert.ok(reduit.includes(classe), classe);
  }
});
