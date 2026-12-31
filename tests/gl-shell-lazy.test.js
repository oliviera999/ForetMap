'use strict';
// Ce qui ne sert pas au premier écran de la tablette d'équipe (le plateau, la carte du moment, la
// bulle d'Olu, le bandeau) reste hors de la fermeture statique du shell connecté de Gnomes &
// Licornes (chantier G&L « projection », lot allege-2, `DEC-155`). Le plafond « shell connecté
// G&L » de `scripts/check-bundle-budget.js` verrait un retour en arrière, mais seulement sur un
// build de production, et sans dire par où le module est revenu. Ce test suit les imports
// **statiques** depuis `GLAppShell.jsx` et nomme le chemin fautif.
//
// Modèle : `tests/gl-login-entry-lazy.test.js` (lot `allege-1`), dont le parcours est repris.
// Le piège est le même : une fonction pure exportée par le fichier d'un composant ramène tout le
// composant (`questionsPoseesEnProjection`, lue par l'écran d'équipe, amenait toute la projection :
// elle vit maintenant dans `src/gl/utils/glProjectionMoments.js`).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const ENTRY = 'src/gl/components/app/GLAppShell.jsx';

/** Paquets npm absents du shell connecté (chargés par `import()` au besoin). */
const FORBIDDEN_PACKAGES = ['marked', 'isomorphic-dompurify', 'dompurify', 'turndown', 'zod'];

/** Modules du dépôt absents du shell connecté. */
const FORBIDDEN_MODULES = [
  // Le Markdown (et DOMPurify).
  'src/shared/platform/markdown.js',
  'src/gl/components/GLGlossaryMarkdown.jsx',
  // Le réseau trophique.
  'src/shared/food-web/FoodWebGraph.jsx',
  'src/gl/components/GLFoodWebPanel.jsx',
  // Les paramètres d'effets des sorts (et l'assistant qui les porte).
  'src/gl/components/spell-cast/GLSpellCastEffectParams.jsx',
  'src/gl/components/GLSpellCastWizard.jsx',
  // Les interactions de mascotte de la Visite (et leurs schémas Zod).
  'src/utils/visitMascotInteractionEvents.js',
  'src/utils/visitMascotDialogEvents.js',
  'src/utils/mascotPack.js',
  // Les zones « feuillet » et leur validateur.
  'src/gl/data/glFeuilletZonesBundle.js',
  // La projection (un autre appareil).
  'src/gl/components/tenir/GLProjectionView.jsx',
  'src/gl/styles/gl-projection-moments.css',
  // Les panneaux qui s'ouvrent par-dessus la table.
  'src/gl/components/GLQcmPopover.jsx',
  'src/gl/components/GLMarkerEffectPopover.jsx',
  'src/gl/components/GLZoneContentPopover.jsx',
  'src/gl/components/GLPageFeuille.jsx',
  // Les listes de pages (chantier « pages », lot carnets-1).
  'src/gl/components/tenir/GLCarnetClasseView.jsx',
  // Le tiroir « L'équipe » (chargé à l'ouverture, préchargé au repos).
  'src/gl/components/tenir/GLTenirTiroir.jsx',
  'src/gl/components/tenir/GLBestiairePanel.jsx',
  'src/gl/components/GLSpeciesDetailModal.jsx',
  'src/gl/components/GLGlossaryPopover.jsx',
  'src/gl/components/GLPageTexte.jsx',
  // Le décor vivant du plateau : le moteur des petits gestes et l'oiseau témoin.
  'src/gl/hooks/useGLMascottesVivantes.js',
  'src/gl/utils/glMascottesVivantes.js',
  'src/gl/components/tenir/GLKraaWitness.jsx',
  // Ce qui s'envole d'une fouille, et le lanceur de dés du plateau.
  'src/gl/components/tenir/GLPageArrachee.jsx',
  'src/gl/components/tenir/GLRouleauTrouve.jsx',
  'src/gl/components/GLVirtualDicePopover.jsx',
  'src/gl/styles/gl-trouvaille.css',
  // Les textes des défis : l'entrée de la veillée n'en lit que les deux titres.
  'src/gl/components/defis/veilleeTextes.js',
  // Le tiroir « L'équipe » a sa feuille.
  'src/gl/styles/gl-tiroir.css',
  // L'invitation à installer le jeu.
  'src/gl/components/GLInstallInvite.jsx',
  'src/shared/pwa/usePwaInstall.js',
  // L'éditeur du plateau et l'éditeur riche.
  'src/gl/components/GLPlateauMapEditor.jsx',
  'src/gl/components/ui/GLRichTextEditor.jsx',
  'src/shared/richtext/RichTextEditor.jsx',
  'src/shared/styles/rich-text-editor.css',
  // Les onglets d'un compte.
  'src/gl/components/GLNatureView.jsx',
  'src/gl/components/GLComprendrePanel.jsx',
  'src/gl/components/GLStatsView.jsx',
  // Les deux écritures de la boîte (`DEC-202`, `DEC-203`) : elles partent avec leurs écrans.
  'src/shared/fonts/glMainSelene.js',
  'src/shared/fonts/glMainCopiste.js',
  'src/gl/styles/gl-mains.css',
];

/** Ce que le premier écran de la tablette d'équipe garde (garde contre un parcours vide). */
const PREMIER_ECRAN = [
  'src/gl/components/tenir/GLTeamSessionView.jsx',
  'src/gl/components/tenir/GLTenirEcranEquipe.jsx',
  'src/gl/components/tenir/GLTenirMoment.jsx',
  'src/gl/components/tenir/GLTenirBandeau.jsx',
  'src/gl/components/tenir/GLOluBulle.jsx',
  'src/gl/components/GLMapView.jsx',
  'src/gl/components/GLGameBoard.jsx',
  'src/gl/components/glMorceauxADemande.js',
];

/** Spécificateurs des imports et réexports statiques d'un fichier (pas les `import()`). */
function staticImportSources(source) {
  const sources = [];
  const re =
    /^[ \t]*(?:import|export)\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|^[ \t]*export\s*\{[^}]*\}\s*from\s*['"]([^'"]+)['"]/gm;
  let m;
  while ((m = re.exec(source))) sources.push(m[1] || m[2]);
  return sources;
}

const EXTENSIONS = ['', '.js', '.jsx', '/index.js', '/index.jsx'];

/** Chemin relatif au dépôt d'un import relatif, ou `null` (paquet npm, ressource). */
function resolveRelative(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.join(path.dirname(fromFile), spec);
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (
      fs.existsSync(path.join(ROOT, candidate)) &&
      fs.statSync(path.join(ROOT, candidate)).isFile()
    ) {
      return candidate.split(path.sep).join('/');
    }
  }
  return null;
}

/** Parcours en largeur des imports statiques depuis l'entrée. */
function walkStaticImports(entry) {
  const parents = new Map([[entry, null]]);
  const packages = new Map();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift();
    if (!/\.jsx?$/.test(file)) continue;
    for (const spec of staticImportSources(fs.readFileSync(path.join(ROOT, file), 'utf8'))) {
      const resolved = resolveRelative(file, spec);
      if (resolved) {
        if (!parents.has(resolved)) {
          parents.set(resolved, file);
          queue.push(resolved);
        }
      } else if (!spec.startsWith('.') && !packages.has(spec)) {
        packages.set(spec, file);
      }
    }
  }
  return { parents, packages };
}

function chainTo(parents, file) {
  const chain = [];
  for (let current = file; current; current = parents.get(current)) chain.unshift(current);
  return chain.join(' → ');
}

const graph = walkStaticImports(ENTRY);

test('G&L shell : le parcours atteint bien le premier écran de la tablette', () => {
  for (const file of PREMIER_ECRAN) {
    assert.ok(graph.parents.has(file), `${file} devrait être atteint depuis ${ENTRY}`);
  }
  assert.ok(graph.packages.has('react'), 'react devrait être importé');
});

for (const pkg of FORBIDDEN_PACKAGES) {
  test(`G&L shell : le shell connecté n’importe pas statiquement ${pkg}`, () => {
    const hit = [...graph.packages.keys()].find(
      (spec) => spec === pkg || spec.startsWith(`${pkg}/`),
    );
    assert.strictEqual(
      hit,
      undefined,
      hit &&
        `Import statique à charger à la demande : ${chainTo(graph.parents, graph.packages.get(hit))} → ${hit}`,
    );
  });
}

for (const file of FORBIDDEN_MODULES) {
  test(`G&L shell : le shell connecté n’importe pas statiquement ${file}`, () => {
    assert.ok(
      fs.existsSync(path.join(ROOT, file)),
      `${file} a été déplacé : mettre la liste à jour`,
    );
    assert.ok(
      !graph.parents.has(file),
      `Import statique à couper (glMorceauxADemande.js ou module sans composant) : ${chainTo(graph.parents, file)}`,
    );
  });
}

test('G&L shell : glMorceauxADemande.js ne fait que des import()', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'src/gl/components/glMorceauxADemande.js'),
    'utf8',
  );
  assert.deepStrictEqual(staticImportSources(source), ['../utils/lazyAvecReprise.jsx']);
  for (const file of [
    'src/gl/components/GLQcmPopover.jsx',
    'src/gl/components/GLSpellCastWizard.jsx',
    'src/gl/components/tenir/GLProjectionView.jsx',
    'src/gl/components/GLNatureView.jsx',
  ]) {
    const relatif = `./${path.relative('src/gl/components', file).split(path.sep).join('/')}`;
    assert.ok(source.includes(`import('${relatif}')`), `${file} chargé à la demande`);
  }
});

// Côté ForêtMap : les constantes des mascottes de la Visite se lisent sans Zod ; les fichiers
// d'origine les réexportent telles quelles (mêmes objets), et le miroir serveur les copie.
const NOYAUX_SANS_ZOD = [
  ['src/shared/mascot/visitMascotDialogEventsCore.js', 'src/utils/visitMascotDialogEvents.js'],
  [
    'src/shared/mascot/visitMascotInteractionEventIds.js',
    'src/utils/visitMascotInteractionEvents.js',
  ],
];

for (const [noyau, origine] of NOYAUX_SANS_ZOD) {
  test(`ForêtMap : ${noyau} n’importe pas Zod, ${origine} le réexporte`, async () => {
    const sources = staticImportSources(fs.readFileSync(path.join(ROOT, noyau), 'utf8'));
    assert.ok(!sources.includes('zod'), `${noyau} importe zod`);
    const n = await import(pathToFileURL(path.join(ROOT, noyau)).href);
    const o = await import(pathToFileURL(path.join(ROOT, origine)).href);
    for (const [nom, valeur] of Object.entries(n)) {
      assert.strictEqual(o[nom], valeur, `${origine} réexporte ${nom}`);
    }
    const miroir = fs.readFileSync(
      path.join(ROOT, 'scripts/sync-visit-pack-server-lib.js'),
      'utf8',
    );
    assert.ok(miroir.includes(`'${noyau}'`), `${noyau} copié dans lib/visit-pack/`);
    assert.ok(
      fs.existsSync(path.join(ROOT, 'lib/visit-pack', path.basename(noyau))),
      `lib/visit-pack/${path.basename(noyau)} présent`,
    );
  });
}

test('ForêtMap : le plateau et la carte de la Visite lisent les mascottes sans Zod', () => {
  for (const file of [
    'src/shared/mascot/mapViewMascotMotion.js',
    'src/shared/mascot/visitMascotState.js',
    'src/shared/mascot/visitMascotDialogApply.js',
    'src/shared/mascot/visitMascotCustomBehaviors.js',
  ]) {
    const sous = walkStaticImports(file);
    assert.ok(
      !sous.packages.has('zod'),
      `${file} ramène zod : ${chainTo(sous.parents, sous.packages.get('zod'))}`,
    );
  }
});
