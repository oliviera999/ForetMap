'use strict';
// Ce qui ne sert pas à se connecter reste hors de l'écran de connexion de Gnomes & Licornes
// (lot `allege-1`, `DEC-125`). Le plafond `gl.html` de `scripts/check-bundle-budget.js` verrait
// un retour en arrière, mais seulement sur un build de production, et sans dire par où le
// module est revenu. Ce test suit les imports **statiques** depuis `src/gl/main.jsx` et nomme le
// chemin fautif.
//
// Modèle : `tests/login-entry-lazy.test.js` (ForêtMap, lot K du 21/11/2026), dont le parcours
// est repris tel quel. Le même piège guette ici : une fonction utilitaire exportée par le
// fichier d'un composant et importée par un hook ou un utilitaire ramène tout le composant
// (`setGlSocketIoAllowWebsocket`, importé par l'écran de connexion depuis le client temps réel,
// amenait `socket.io-client` : il vit maintenant dans `src/gl/utils/glSocketIoTransport.js`).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ENTRY = 'src/gl/main.jsx';

/** Paquets npm absents de l'écran de connexion G&L (chargés par `import()` au besoin). */
const FORBIDDEN_PACKAGES = ['socket.io-client', 'marked', 'isomorphic-dompurify', 'dompurify'];

/** Modules du dépôt absents de l'écran de connexion G&L. */
const FORBIDDEN_MODULES = [
  // Le shell connecté d'`AppGL` (barre, onglets, plateau, écran d'équipe, projection…).
  'src/gl/components/app/GLAppShell.jsx',
  // Le temps réel.
  'src/gl/realtime/glSocketClient.js',
  // Le Markdown et DOMPurify.
  'src/shared/platform/markdown.js',
  // L'éditeur de texte partagé et sa feuille.
  'src/shared/richtext/RichTextEditor.jsx',
  'src/shared/styles/rich-text-editor.css',
  // Le réseau trophique.
  'src/shared/food-web/FoodWebGraph.jsx',
  'src/gl/components/GLFoodWebPanel.jsx',
  // Le catalogue de découpe des sprites (et les packs de mascotte).
  'src/shared/mascot-pack/spriteCutCatalogEntry.js',
  'src/gl/context/GLMascotCatalogContext.jsx',
  // L'entrée d'une tablette d'équipe (choix d'équipe et ses mascottes), deuxième écran.
  'src/gl/components/tenir/GLClassLinkEntry.jsx',
  // La visite guidée.
  'src/shared/hooks/useGuidedTour.js',
  'src/gl/context/GLTourContext.jsx',
  // La visionneuse d'images et les dialogues du jeu connecté.
  'src/shared/components/ImageLightboxProvider.jsx',
  'src/shared/components/AppDialogsProvider.jsx',
  // La synthèse des sons (l'intro ne lit que `glProjectionSon.js`).
  'src/gl/utils/glVoyageurSounds.js',
  // Les musiques et leurs mesures : la projection seule.
  'src/gl/assets/pistes.js',
  'src/gl/utils/glPistesAudio.js',
  // La navigation du jeu : la connexion ne lit que `glAuthReturn.js`.
  'src/gl/utils/glAppShellHelpers.js',
  // L'installation du jeu : l'écran de connexion ne garde que la proposition du navigateur.
  'src/shared/pwa/usePwaInstall.js',
  // La page de confidentialité (`/confidentialite`).
  'src/shared/privacy/PrivacyNoticePage.jsx',
  // Les deux écritures de la boîte (`DEC-202`, `DEC-203`) : elles partent avec leurs écrans.
  'src/shared/fonts/glMainSelene.js',
  'src/shared/fonts/glMainCopiste.js',
  'src/gl/styles/gl-mains.css',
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

/**
 * Parcours en largeur des imports statiques depuis l'entrée.
 * @returns {{ parents: Map<string, string|null>, packages: Map<string, string> }}
 */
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

test('G&L : le parcours atteint bien l’écran de connexion', () => {
  // Garde contre un parcours cassé qui ferait passer tout le reste à vide.
  for (const file of [
    'src/gl/AppGL.jsx',
    'src/gl/components/GLAuthView.jsx',
    'src/gl/components/GLIntroOverlay.jsx',
    'src/gl/hooks/useGLSession.js',
    'src/gl/components/app/GLShellLoadBoundary.jsx',
  ]) {
    assert.ok(graph.parents.has(file), `${file} devrait être atteint depuis ${ENTRY}`);
  }
  assert.ok(graph.packages.has('react-dom/client'), 'react-dom/client devrait être importé');
});

for (const pkg of FORBIDDEN_PACKAGES) {
  test(`G&L : l’écran de connexion n’importe pas statiquement ${pkg}`, () => {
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
  test(`G&L : l’écran de connexion n’importe pas statiquement ${file}`, () => {
    assert.ok(
      fs.existsSync(path.join(ROOT, file)),
      `${file} a été déplacé : mettre la liste à jour`,
    );
    assert.ok(
      !graph.parents.has(file),
      `Import statique à couper (import() ou module sans composant) : ${chainTo(graph.parents, file)}`,
    );
  });
}

test('G&L : AppGL charge le shell connecté et l’entrée d’équipe par import()', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src/gl/AppGL.jsx'), 'utf8');
  assert.match(source, /import\('\.\/components\/app\/GLAppShell\.jsx'\)/);
  assert.match(source, /import\('\.\/components\/tenir\/GLClassLinkEntry\.jsx'\)/);
  // Rechargeables après un échec (`lazyScreen`), jamais `React.lazy` nu : un téléchargement raté
  // resterait sinon cassé jusqu'au rechargement de la page.
  assert.doesNotMatch(source, /\blazy\(/);
  const main = fs.readFileSync(path.join(ROOT, ENTRY), 'utf8');
  assert.match(main, /import\('\.\.\/shared\/privacy\/PrivacyNoticePage\.jsx'\)/);
});

test('G&L : staticImportSources lit imports et réexports, pas les import() dynamiques', () => {
  const src = [
    "import { io } from 'socket.io-client';",
    "import './c.css';",
    'import {',
    '  a,',
    "} from './multi.js';",
    "export { b } from './reexport.js';",
    "const load = () => import('./lazy.js');",
  ].join('\n');
  assert.deepStrictEqual(staticImportSources(src), [
    'socket.io-client',
    './c.css',
    './multi.js',
    './reexport.js',
  ]);
});

// Chantier G&L « projection », lot css-1 (`DEC-146`) : les feuilles du jeu (`gl-tenir.css`,
// `gl-table.css`) se chargent avec l'application, pas à l'écran de connexion.
const FEUILLES_DU_JEU = ['src/gl/styles/gl-tenir.css', 'src/gl/styles/gl-table.css'];

for (const feuille of FEUILLES_DU_JEU) {
  test(`G&L : l’écran de connexion n’importe pas statiquement ${feuille}`, () => {
    assert.ok(fs.existsSync(path.join(ROOT, feuille)), `${feuille} a été déplacée`);
    assert.ok(
      !graph.parents.has(feuille),
      `Feuille du jeu revenue à l'écran de connexion : ${chainTo(graph.parents, feuille)}`,
    );
    const main = fs.readFileSync(path.join(ROOT, ENTRY), 'utf8');
    assert.ok(!main.includes(path.basename(feuille)), `${ENTRY} ne nomme plus ${feuille}`);
  });
}

test('G&L : le shell connecté et l’entrée d’équipe importent les feuilles du jeu, dans l’ordre', () => {
  for (const file of [
    'src/gl/components/app/GLAppShell.jsx',
    'src/gl/components/tenir/GLClassLinkEntry.jsx',
  ]) {
    const sources = staticImportSources(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    const tenir = sources.indexOf('../../styles/gl-tenir.css');
    const table = sources.indexOf('../../styles/gl-table.css');
    assert.ok(tenir >= 0 && table >= 0, `${file} importe gl-tenir.css et gl-table.css`);
    // `gl-table.css` habille `gl-tenir.css` sous `.gl-table` : elle vient après.
    assert.ok(tenir < table, `${file} : gl-tenir.css avant gl-table.css`);
  }
});

/** Blocs de premier niveau (règles et @media) d'un texte CSS, commentaires retirés. */
function blocsCss(css) {
  const texte = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocs = [];
  let profondeur = 0;
  let debut = 0;
  for (let i = 0; i < texte.length; i += 1) {
    if (texte[i] === '{') profondeur += 1;
    if (texte[i] === '}') {
      profondeur -= 1;
      if (profondeur === 0) {
        blocs.push(texte.slice(debut, i + 1).trim());
        debut = i + 1;
      }
    }
  }
  return blocs.filter(Boolean);
}

test('G&L : la copie des règles de la table pour l’écran de connexion suit gl-table.css', () => {
  const theme = fs.readFileSync(path.join(ROOT, 'src/gl/styles/gl-theme.css'), 'utf8');
  const repere = theme.indexOf("La table de jeu à l'écran de connexion (lot css-1");
  assert.ok(repere > 0, 'gl-theme.css porte la copie de l’écran de connexion');
  const copie = blocsCss(theme.slice(theme.indexOf('*/', repere) + 2));
  assert.ok(copie.length >= 5, 'la copie n’est pas vide');
  const source = blocsCss(fs.readFileSync(path.join(ROOT, 'src/gl/styles/gl-table.css'), 'utf8'));
  for (const bloc of copie) {
    assert.ok(
      source.includes(bloc),
      `Règle copiée dans gl-theme.css absente de gl-table.css, ou changée : ${bloc.slice(0, 80)}…`,
    );
  }
});
