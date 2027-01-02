#!/usr/bin/env node
/**
 * Budget du bundle de l'entrée non connectée (audit UI/UX du 19/11/2026, U1).
 *
 * Mesure, dans le manifeste Rollup (`dist/.vite/manifest.json`, `build.manifest: true`), le
 * poids **décodé** de ce que le navigateur charge avant de pouvoir afficher l'écran de
 * connexion : l'entrée HTML et ses imports **statiques**, suivis récursivement (Vite les
 * déclare en `modulepreload`). Les chunks dynamiques (`import()`) n'y entrent pas : ils ne
 * partent qu'à la demande.
 *
 * Cliquet : le plafond ne peut que baisser. Une PR qui alourdit l'écran de connexion échoue ;
 * une PR qui l'allège abaisse `BUNDLE_BUDGETS` dans le même lot. L'objectif fixé par l'audit
 * est `TARGET_JS_KB` (400 Ko de JS décodé). Le shell connecté est chargé à la demande depuis
 * le 20/11/2026 (`src/components/app/authenticatedShellParts.js`), le temps réel, Markdown et
 * l'éditeur riche depuis le 21/11/2026 (lot K, garde-fou `tests/login-entry-lazy.test.js`) ; ce
 * qui reste au-dessus de l'objectif est listé dans `docs/AUDIT_UI_UX_2026-11-19.md`, U1.
 *
 * La mesure n'a de sens que sur un build **de production** : avec `NODE_ENV=test` ou
 * `development`, Vite embarque la version de développement de React (deux fois plus lourde).
 * Le script le détecte et échoue avec une consigne plutôt que de comparer des choux et des
 * carottes.
 *
 * Depuis le 17/12/2026 (chantier G&L « projection », lot allege-2, `DEC-155`), le shell connecté
 * de Gnomes & Licornes (`GL_SHELL_ENTRY`, ce que la tablette d'équipe charge après le lien de
 * classe) a aussi son plafond : une entrée dynamique du manifeste, mesurée de la même façon.
 *
 * Usage : node scripts/check-bundle-budget.js [--report] [--dist <dossier>]
 *   --report : affiche le détail par fichier sans échouer (mesures avant/après d'une PR).
 * Exporte ses fonctions pour `tests/bundle-budget.test.js`.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TAG = '[bundle-budget]';

/** Objectif de l'audit U1 pour le JS décodé de l'écran de connexion (Ko). */
const TARGET_JS_KB = 400;

/**
 * Le shell connecté de Gnomes & Licornes : une entrée dynamique du manifeste (pas une page
 * HTML), mesurée comme les autres — elle et ses imports statiques, récursivement.
 */
const GL_SHELL_ENTRY = 'src/gl/components/app/GLAppShell.jsx';

/**
 * Plafonds par entrée HTML (Ko décodés, 1 Ko = 1 024 octets). Mesures de référence au
 * 20/11/2026 : 1 525,8 Ko de JS en 24 fichiers au lot 2 du chantier UI/UX, puis 770,1 Ko en
 * 17 fichiers et 369,8 Ko de CSS une fois le shell connecté chargé à la demande ; 774,4 Ko
 * avant le lot K, **503,8 Ko en 11 fichiers** après (21/11/2026).
 * Marge de 5 Ko environ : ce n'est pas une enveloppe à remplir.
 */
const BUNDLE_BUDGETS = Object.freeze({
  'index.vite.html': Object.freeze({
    label: 'ForetMap (écran de connexion)',
    // 1 530 → 1 535 le 21/11/2026 (chantier CPT, provisoire), puis 775 / 372 : le shell connecté
    // est chargé à la demande (UI/UX, U1), le code ajouté par CPT quitte l'écran de connexion.
    // 775 → 509 le 21/11/2026 (lot K) : client Socket.IO, Markdown (`marked`, `dompurify`),
    // éditeur riche (`turndown`), écran Séances et popover du glossaire chargés à la demande.
    // 509 → 507 le 22/11/2026 (niveau de contenu des professeurs) : la modale « Connexion
    // professeur » (`PinModal`, ~4,6 Ko) part à la demande ; le résolveur du niveau de contenu
    // en reprend ~1,4 Ko. Mesure : 508,8 Ko sur `main`, 504,6 Ko après.
    // 507 → 508 le 26/11/2026 (audit lots A–B) : gardes de course session / purge domaine dans
    // `useAppDataSync` + `useForetmapRealtime` (hooks montés dès l'écran de connexion). La
    // pagination `tasksListResponse` reste en `import()` pour ne pas gonfler la fermeture.
    // Mesure : 506,3 Ko sur `main`, 507,1 Ko après (pagination hors bundle statique).
    // 508 → 510 le 26/11/2026 (lot perf 1) : dédup in-flight `GET /api/auth/me`
    // (`authMeRequest.js`, hooks session déjà montés à l'écran de connexion). Mesure :
    // 507,1 Ko sur `main`, 509,1 Ko après.
    // 510 → 511 le 06/12/2026 (audit G&L du 03/12, E41) : la pastille d'état partagée
    // (`AppStatusSticky`, montée dès l'écran de connexion) porte le bouton « Rouvrir » de la
    // fiche quittée dont l'envoi a échoué. Mesure : 509,9 Ko sur `main`, 510,2 Ko après.
    // CSS 372 → 365 le 24/11/2026 : `main` était passé à 372,9 Ko (plafond franchi). Les
    // styles du studio narrateur et de l'administration des comptes quittent `src/index.css`
    // pour des feuilles importées par leurs écrans (chargés à la demande) : 359,8 Ko après.
    // 511 → 512 le 17/12/2026 (chantier G&L « projection », lot allege-2, `DEC-155`) : aucun code
    // ForêtMap ajouté. Le shell connecté de G&L ne charge plus d'emblée la fiche d'espèce ni le
    // bouton d'accusé de lecture : `biodivEnums`/`enumCore` et `learningGatingEvents`, rangés
    // jusque-là avec la visionneuse d'images (morceau commun aux deux produits), sortent en deux
    // petits morceaux que l'écran de connexion importe en plus (+0,4 Ko d'imports). Les y garder
    // coûtait 8,4 Ko à la tablette ; un `manualChunks` les faisait tomber dans l'écran de
    // connexion de G&L. Mesure : 510,9 Ko sur l'intégration, 511,3 Ko après.
    // 512 → 511 le 23/12/2026 (chantier « audit shared — la suite », lot a-cliquet) : la PR #890
    // avait allégé l'écran de connexion sans que le plafond suive. Mesure : 511,3 Ko le
    // 17/12, 510,4 Ko à la fin de la vague A. Plafond = mesure arrondie au Ko supérieur.
    jsKb: 511,
    // CSS 365 → 360 le 24/11/2026 : styles des réglages et de la médiathèque chargés avec leurs
    // vues (`src/components/admin-console.css`). Mesure : 359,8 Ko sur `main`, 355,6 Ko après.
    cssKb: 360,
  }),
  'gl.html': Object.freeze({
    label: 'Gnomes & Licornes (écran de connexion)',
    // Lot `allege-1` du chantier G&L « finitions » (`DEC-125`, 13/12/2026), sur le modèle du
    // lot K : le shell connecté d'`AppGL`, le temps réel, le Markdown, le réseau trophique, le
    // catalogue des sprites, la visite guidée, la visionneuse, l'entrée d'équipe et la notice
    // de confidentialité partent à la demande (garde-fou `tests/gl-login-entry-lazy.test.js`).
    // Mesure : 1 424,4 Ko de JS en 52 fichiers et 309,6 Ko de CSS avant, 357,6 Ko en 13
    // fichiers et 298,6 Ko de CSS après. Plafond = mesure d'arrivée + 5 Ko.
    // Objectif de `DEC-125` : 600 Ko de JS décodé (atteint) — `TARGET_JS_KB` reste celui de
    // ForêtMap ; celui de G&L est `targetJsKb`.
    jsKb: 363,
    // CSS 304 → 228 le 17/12/2026 (chantier G&L « projection », lot css-1, `DEC-146`) :
    // `gl-tenir.css` et `gl-table.css` se chargent avec l'application (`GLAppShell`,
    // `GLClassLinkEntry`), plus à l'écran de connexion ; les règles de la table qu'il lit sont
    // recopiées à la fin de `gl-theme.css`. Mesure : 313 Ko avant, 223,7 Ko après.
    // Plafond = mesure + 5 Ko au plus.
    // CSS 228 → 222 le 23/12/2026 (chantier « audit shared — la suite », lot a-cliquet).
    // Mesure : 223,7 Ko le 17/12, 221,9 Ko à la fin de la vague A. Plafond = mesure arrondie au
    // Ko supérieur : la marge est de 0,1 Ko, mais deux builds de suite pèsent autant l'un que
    // l'autre.
    cssKb: 222,
    targetJsKb: 600,
  }),
  [GL_SHELL_ENTRY]: Object.freeze({
    label: 'Gnomes & Licornes (shell connecté)',
    // Chantier G&L « projection », lot allege-2 (`DEC-155`, 17/12/2026) : ce que la tablette
    // d'équipe charge après le lien de classe, avant d'afficher le plateau — le shell connecté
    // (`GLAppShell`, chargé à la demande par `AppGL`) et sa fermeture statique, écran de
    // connexion compris. Les panneaux par-dessus la table, les onglets d'un compte, la
    // projection, le Markdown, le réseau trophique, les paramètres d'effets des sorts et Zod
    // partent à la demande (`src/gl/components/glMorceauxADemande.js`, garde-fou
    // `tests/gl-shell-lazy.test.js`). Mesure : 1 474,6 Ko de JS en 72 fichiers et 325,4 Ko de
    // CSS avant, 912,7 Ko en 61 fichiers et 321,8 Ko de CSS après ; 912,6 Ko et 329,4 Ko une fois
    // fusionné le lot projection-4 (ses styles vont dans `gl-table.css`, que le shell charge).
    // Plafond = mesure + 4 % environ (5 % au plus, `DEC-155`) : les lots de la vague 2 ajoutent
    // du code et des styles à la tablette.
    // 30/12/2026, audit de l'interface : la mise en page du téléphone tient sous le plafond, les
    // styles du réseau trophique se chargent avec son panneau (`GLFoodWebPanel`).
    // JS 950 → 951, CSS 342 → 343 le 02/01/2027 (fouille sur tablette) : la barre des indices
    // passe à côté de la carte, qui se montre entière pendant la visée (`useGlViseeAuPlateau`).
    // Ces écrans s'ouvrent au toucher d'une élève : les charger à la demande ferait sauter la
    // carte. Mesure : 948,8 / 341,4 Ko avant, 950,4 / 342,6 Ko après. Plafond = Ko supérieur.
    jsKb: 951,
    cssKb: 343,
    // Pas d'objectif chiffré : le plafond seul fait foi (cliquet).
    targetJsKb: null,
  }),
});

/** Marqueurs de la version de développement de React (absents du build de production). */
const DEV_BUILD_MARKERS = Object.freeze(['In HTML, %s cannot be a child', 'react-dom.development']);

/**
 * Fichiers chargés avant l'exécution de l'entrée : l'entrée et ses imports statiques,
 * récursivement, avec leurs feuilles de style.
 * @param {Record<string, { file: string, css?: string[], imports?: string[] }>} manifest
 * @param {string} entryKey
 * @returns {{ js: string[], css: string[] }} chemins relatifs à `dist/`, sans doublon
 */
function collectStaticClosure(manifest, entryKey) {
  const entries = manifest && typeof manifest === 'object' ? manifest : {};
  if (!entries[entryKey]) throw new Error(`Entrée absente du manifeste Vite : ${entryKey}`);
  const js = [];
  const css = new Set();
  const visited = new Set();
  const visit = (key) => {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = entries[key];
    if (!chunk) return;
    if (chunk.file && !js.includes(chunk.file)) js.push(chunk.file);
    for (const sheet of chunk.css || []) css.add(sheet);
    for (const imported of chunk.imports || []) visit(imported);
  };
  visit(entryKey);
  return { js, css: [...css] };
}

/**
 * Poids de chaque fichier de la fermeture statique.
 * @param {{ js: string[], css: string[] }} closure
 * @param {(relativePath: string) => number} sizeOf taille en octets d'un fichier de `dist/`
 */
function measureClosure(closure, sizeOf) {
  const files = [
    ...closure.js.map((file) => ({ file, kind: 'js', bytes: sizeOf(file) })),
    ...closure.css.map((file) => ({ file, kind: 'css', bytes: sizeOf(file) })),
  ];
  const sum = (kind) => files.filter((f) => f.kind === kind).reduce((a, f) => a + f.bytes, 0);
  return { files, jsBytes: sum('js'), cssBytes: sum('css'), jsCount: closure.js.length };
}

const toKb = (bytes) => Math.round((bytes / 1024) * 10) / 10;

/**
 * Compare une mesure au plafond de son entrée.
 * @returns {string[]} dépassements (vide si le budget est tenu)
 */
function checkBudget(measure, budget) {
  const failures = [];
  if (toKb(measure.jsBytes) > budget.jsKb) {
    failures.push(`JS ${toKb(measure.jsBytes)} Ko > plafond ${budget.jsKb} Ko`);
  }
  if (toKb(measure.cssBytes) > budget.cssKb) {
    failures.push(`CSS ${toKb(measure.cssBytes)} Ko > plafond ${budget.cssKb} Ko`);
  }
  return failures;
}

/** Vrai si l'un des fichiers JS porte la version de développement de React. */
function looksLikeDevBuild(closure, readFile) {
  return closure.js.some((file) => {
    const source = readFile(file);
    return DEV_BUILD_MARKERS.some((marker) => source.includes(marker));
  });
}

function parseArgs(argv) {
  const args = { report: false, dist: path.resolve(__dirname, '..', 'dist') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--report') args.report = true;
    else if (argv[i] === '--dist') args.dist = path.resolve(argv[(i += 1)]);
  }
  return args;
}

function main(argv = process.argv.slice(2)) {
  const { report, dist } = parseArgs(argv);
  const manifestPath = path.join(dist, '.vite', 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(
      `${TAG} manifeste introuvable (${manifestPath}) : lancer « npm run build » d'abord.`,
    );
    return 1;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const sizeOf = (file) => fs.statSync(path.join(dist, file)).size;
  const readFile = (file) => fs.readFileSync(path.join(dist, file), 'utf8');
  let failed = false;
  for (const [entryKey, budget] of Object.entries(BUNDLE_BUDGETS)) {
    const closure = collectStaticClosure(manifest, entryKey);
    if (looksLikeDevBuild(closure, readFile)) {
      console.error(
        `${TAG} ${entryKey} : build de développement détecté (React non minifié). ` +
          'Relancer « NODE_ENV=production npm run build » avant de mesurer.',
      );
      failed = true;
      continue;
    }
    const measure = measureClosure(closure, sizeOf);
    const objectif =
      budget.targetJsKb === null ? '' : `, objectif ${budget.targetJsKb ?? TARGET_JS_KB}`;
    console.log(
      `${TAG} ${budget.label} : JS ${toKb(measure.jsBytes)} Ko (${measure.jsCount} fichiers, ` +
        `plafond ${budget.jsKb}${objectif}) · CSS ${toKb(measure.cssBytes)} Ko ` +
        `(plafond ${budget.cssKb})`,
    );
    if (report) {
      for (const f of [...measure.files].sort((a, b) => b.bytes - a.bytes)) {
        console.log(`  ${String(toKb(f.bytes)).padStart(8)} Ko  ${f.file}`);
      }
      continue;
    }
    const failures = checkBudget(measure, budget);
    if (failures.length > 0) {
      failed = true;
      console.error(`${TAG} ${entryKey} : budget dépassé — ${failures.join(' ; ')}.`);
      console.error(
        `${TAG} Un module ajouté ${entryKey === GL_SHELL_ENTRY ? 'au premier écran de la tablette' : "à l'écran de connexion"} ? ` +
          'Le charger à la demande (import()), ou justifier la hausse dans la PR. ' +
          'Détail : node scripts/check-bundle-budget.js --report',
      );
    }
  }
  return failed ? 1 : 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  BUNDLE_BUDGETS,
  TARGET_JS_KB,
  GL_SHELL_ENTRY,
  DEV_BUILD_MARKERS,
  collectStaticClosure,
  measureClosure,
  checkBudget,
  looksLikeDevBuild,
  toKb,
  main,
};
