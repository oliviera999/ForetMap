'use strict';

/**
 * Contrat de mise en page des cartes (sonde Playwright du 30/11/2026).
 *
 * Deux défauts fermés ici, invisibles au build et aux tests de rendu (jsdom ne calcule pas
 * de mise en page) :
 * - onglet « Carte & Zones » / « Carte » seul : le panneau de `MapTasksArea` n'était pas un
 *   conteneur flex ; la scène tombait sur son plancher de 160 px à toutes les tailles d'écran ;
 * - Visite connectée : plafond du plan en `dvh`, aveugle à l'en-tête et aux onglets du shell —
 *   le plan débordait sous le pli sur un portable (1366×768 : bas du plan à 928 px).
 *
 * Plus la ligne unique « loupe · parcours · puces » de la Visite.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = join(__dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const compact = (s) => s.replace(/\s+/g, ' ');

test('onglet carte seul : le panneau relaie la hauteur de main (flex en colonne)', () => {
  const css = compact(read('src/index.css'));
  assert.match(
    css,
    /\.map-tasks-panel--map:not\(\[hidden\]\) \{ display:flex; flex-direction:column; overflow:hidden; \}/,
  );
  // Le panneau ne reçoit pas le défilement vertical générique des enfants de `main`.
  assert.match(
    css,
    /\.main > \*:not\(\.map-view-root\):not\(\.desktop-split-view\):not\(\.map-tasks-panel--map\) \{/,
  );
  assert.match(
    css,
    /\.teacher-main > \*:not\(\.top-tabs\):not\(\.teacher-nav\):not\(\.map-view-root\):not\(\.desktop-split-view\):not\(\.map-tasks-panel--map\) \{/,
  );
  const jsx = read('src/components/app/MapTasksArea.jsx');
  assert.ok(jsx.includes('className="map-tasks-panel map-tasks-panel--map"'));
});

test('Visite : plafond du plan = hauteur d’écran restante (connectée comme invitée)', () => {
  const css = compact(read('src/index.css'));
  assert.match(
    css,
    /\.visit-view--map-forward \.visit-map-stage:not\(\.visit-map-stage--fullscreen\) \{ --fm-visit-stage-max-h:var\(--fm-map-fit-h, min\(70dvh, 880px\)\);[^}]*max-height:var\(--fm-visit-stage-max-h\);/,
  );
  assert.match(css, /--fm-visit-stage-max-h:var\(--fm-map-fit-h, min\(78dvh, 960px\)\);/);
  const view = read('src/components/visit-views.jsx');
  assert.ok(view.includes('useFitToViewportHeight(visitMapCardRef, visitMapStageHostRef'));
});

test('Visite : recherche et puces sur une seule ligne', () => {
  const css = compact(read('src/index.css'));
  assert.match(
    css,
    /\.visit-map-card__chrome-discover \{ display:flex; flex-direction:row; flex-wrap:nowrap;/,
  );
});

test('computeViewportFitHeight : écran moins haut de carte, suite et réserve basse', async () => {
  const { computeViewportFitHeight } = await import(
    pathToFileURL(join(ROOT, 'src/shared/hooks/useFitToViewportHeight.js')).href
  );
  // Portable 1366×768, plan sous en-tête + onglets + bandeau (336 px), légende 40, main 24, marge 8.
  assert.equal(
    computeViewportFitHeight({ viewportHeight: 768, targetTop: 336, tail: 40, bottomReserve: 32 }),
    360,
  );
  // Barre basse élève comprise dans la réserve.
  assert.equal(
    computeViewportFitHeight({ viewportHeight: 844, targetTop: 300, bottomReserve: 108 }),
    436,
  );
  // Jamais négatif ; valeurs absentes tolérées ; arrondi à l'entier inférieur.
  assert.equal(computeViewportFitHeight({ viewportHeight: 400, targetTop: 600 }), 0);
  assert.equal(computeViewportFitHeight({ viewportHeight: 500.9, targetTop: 100 }), 400);
  assert.equal(computeViewportFitHeight({}), 0);
});
