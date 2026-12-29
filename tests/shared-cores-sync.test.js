'use strict';

// Garde-fou de non-divergence des noyaux partagés ESM ↔ CJS (lot 0, garde-fous).
//
// Plusieurs noyaux vivent en double : la source ESM `src/shared/*Core.js` (front) et son miroir
// CJS `lib/shared/*Core.js` (API Express sans dossier src/). Avant ce lot, les deux copies étaient
// maintenues à la main — aucun script ne les régénérait et rien ne détectait une dérive.
// Ces tests verrouillent la propriété qui rend la duplication sûre : le miroir est exactement
// ce que `scripts/sync-shared-cores.js` produit depuis l'ESM, et les deux copies exposent la
// même API publique.

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const assert = require('node:assert');

const {
  PAIRS,
  outDir,
  renderMirror,
  checkAll,
  esmCoreToCjs,
} = require('../scripts/sync-shared-cores');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'sync-shared-cores.js');

// Inventaire explicite : ajouter un noyau partagé sans passer par `scripts/sync-shared-cores.js`
// (donc sans miroir CJS régénéré) doit échouer ici plutôt qu'au démarrage de l'API.
test('la liste des paires couvre bien les noyaux attendus', () => {
  assert.deepStrictEqual(PAIRS.map(([, outName]) => outName).sort(), [
    'biodivEnums.js',
    'brandThemeCore.js',
    'cooldownDurationCore.js',
    'csvCell.js',
    'emojiMojibakeCore.js',
    'enumCore.js',
    'foretmapGlossaryAutolinkCore.js',
    'fresqueCore.js',
    'gatingRelectureCore.js',
    'glBiomesRegistryCore.js',
    'glBoardPathCore.js',
    'glCaseNumeroCore.js',
    'glFanionsCore.js',
    'glGardeFousCore.js',
    'glImageFrameCore.js',
    'glMainCore.js',
    'glMarkerAppearanceCore.js',
    'glMarkerBackgroundsCore.js',
    'glMarkerEffectsCore.js',
    'glMarkerEventConfigCore.js',
    'glMondeCore.js',
    'glOluQuandCore.js',
    'glPagePalissementCore.js',
    'glPagePhrasesCore.js',
    'glPointInPolygon.js',
    'glPrologueCore.js',
    'glRecitCore.js',
    'glRolesDuJourCore.js',
    'glSablierCore.js',
    'glSortMomentsCore.js',
    'glTenirCaseEffetCore.js',
    'glTenirEscalierCore.js',
    'glTenirPermissionsCore.js',
    'glTrameCore.js',
    'glossarySearchCore.js',
    'idKeyLeadCore.js',
    'locationLinksCore.js',
    'moodleSyncEnums.js',
    'n3beurRolesCore.js',
    'pedagoEnums.js',
    'pedagoScales.js',
    'pedagoStepActions.js',
    'pedagoVisibilityCore.js',
    'placeStatus.js',
    'platformEnums.js',
    'presenceLabels.js',
    'pseudo.js',
    'questionPhotoCore.js',
    'reactionEmojiListCore.js',
    'rewardsCore.js',
    'taskCategoryGuessCore.js',
    'taskEnums.js',
    'taskTaxonomyCore.js',
    'tempsDeReflexionCore.js',
    'termAutolinkCore.js',
    'terrainEnums.js',
  ]);
});

test('aucun miroir lib/shared/ ne diverge de sa source ESM (génération en mémoire)', () => {
  const diverged = checkAll();
  assert.deepStrictEqual(
    diverged,
    [],
    `miroirs divergents : ${diverged.map((d) => d.outName).join(', ')} — ` +
      'régénérer avec `npm run sync:shared-cores`',
  );
});

test('`node scripts/sync-shared-cores.js --check` sort en 0 et n’écrit rien', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, `sortie : ${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, new RegExp(`OK — ${PAIRS.length} miroirs`));
});

test('chaque miroir porte l’en-tête « généré » et le mode strict', () => {
  for (const [relSrc, outName] of PAIRS) {
    const text = renderMirror(relSrc);
    assert.ok(
      text.startsWith('/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */\n'),
      `${outName} : en-tête manquant`,
    );
    assert.ok(text.includes(`/* Source : ${relSrc} —`), `${outName} : source non citée`);
    assert.ok(text.includes("'use strict';\n"), `${outName} : 'use strict' manquant`);
    assert.ok(!/^(import |export )/m.test(text), `${outName} : syntaxe ESM résiduelle`);
  }
});

test('les exports ESM et CJS ont exactement les mêmes clés, pour toutes les paires', async () => {
  for (const [relSrc, outName] of PAIRS) {
    const esm = await import(pathToFileURL(path.join(ROOT, relSrc)).href);
    const cjs = require(path.join(outDir, outName));
    const esmKeys = Object.keys(esm).sort();
    const cjsKeys = Object.keys(cjs).sort();
    assert.ok(esmKeys.length > 0, `${relSrc} : aucun export ESM`);
    assert.deepStrictEqual(cjsKeys, esmKeys, `${outName} : API publique différente de ${relSrc}`);
    for (const key of esmKeys) {
      assert.strictEqual(typeof cjs[key], typeof esm[key], `${outName}.${key} : type différent`);
    }
  }
});

test('la transformation gère les imports relatifs entre noyaux et refuse les inconnus', () => {
  // Import relatif vers un noyau connu → require à plat dans lib/shared/.
  const ok = esmCoreToCjs(
    "import { repairSupplementaryPlaneEmojiMojibake } from './emojiMojibakeCore.js';\n" +
      'export const X = 1;\n',
    'src/shared/glMarkerAppearanceCore.js',
  );
  assert.match(
    ok,
    /const \{ repairSupplementaryPlaneEmojiMojibake \} = require\('\.\/emojiMojibakeCore'\);/,
  );
  assert.match(ok, /module\.exports = \{\n {2}X,\n\};\n$/);

  // Depuis un sous-dossier (image-frame/), le chemin `../` est réaligné sur `./`.
  const sub = esmCoreToCjs(
    "import { GL_TRAME_EMOJI } from '../emojiMojibakeCore.js';\nexport function f() {}\n",
    'src/shared/image-frame/glImageFrameCore.js',
  );
  assert.match(sub, /require\('\.\/emojiMojibakeCore'\)/);

  // Liste en bloc dans l'import, mais assez courte une fois le chemin raccourci : une seule ligne,
  // comme Prettier l'écrit (sinon `format:check` refuserait le miroir).
  const flat = esmCoreToCjs(
    "import {\n  PEDAGO_ETAPE_ENUM,\n  LEARNER_NIVEAU_ENUM,\n} from '../shared/enums/pedagoEnums.js';\n" +
      'export const X = 1;\n',
    'src/utils/pedagoScales.js',
  );
  assert.match(
    flat,
    /^const \{ PEDAGO_ETAPE_ENUM, LEARNER_NIVEAU_ENUM \} = require\('\.\/pedagoEnums'\);$/m,
  );

  // Import hors liste PAIRS ou non relatif → erreur explicite (pas de miroir silencieusement cassé).
  assert.throws(
    () =>
      esmCoreToCjs("import { z } from './inconnu.js';\nexport const X = 1;\n", 'src/shared/a.js'),
    /ne vise aucun noyau/,
  );
  assert.throws(
    () => esmCoreToCjs("import { z } from 'zod';\nexport const X = 1;\n", 'src/shared/a.js'),
    /non relatif/,
  );
  // Fichier sans export → erreur.
  assert.throws(() => esmCoreToCjs('const X = 1;\n', 'src/shared/a.js'), /aucun export/);
});

// Paires ajoutées le 23/12/2026 (audit du 20/12/2026, § 3.3) : le module serveur doit servir la
// fonction du miroir, pas une copie réécrite à la main.
test('les modules serveur réexportent leur noyau partagé, sans copie', () => {
  const REEXPORTS = {
    '../lib/pedagoScales': ['pedagoScales', null],
    '../lib/foretmapGlossaryAutolink': [
      'foretmapGlossaryAutolinkCore',
      [
        'buildGlossaryLinkEntries',
        'autolinkPlainText',
        'autolinkHtmlTextNodes',
        'isGlossaryNiveauWithinDepth',
        'filterGlossaryItemsByDepth',
      ],
    ],
    '../lib/shared/reactionEmojiCore': ['reactionEmojiListCore', ['parseReactionEmojiList']],
    '../lib/locationLinks': [
      'locationLinksCore',
      [
        'LINK_LABEL_MAX_LENGTH',
        'LINK_URL_MAX_LENGTH',
        'LOCATION_LINKS_MAX',
        'classifyLocationLinkUrl',
      ],
    ],
    '../lib/shared/presenceCore': ['presenceLabels', null],
    '../lib/placeMessages': [
      'placeStatus',
      ['PLACE_STATUSES', 'SETTABLE_PLACE_STATUSES', 'isOpenPlaceStatus'],
    ],
  };
  for (const [modulePath, [coreName, names]] of Object.entries(REEXPORTS)) {
    const mod = require(modulePath);
    const core = require(path.join(outDir, coreName));
    for (const name of names || Object.keys(core)) {
      assert.ok(name in core, `${coreName} : ${name} absent du noyau`);
      assert.strictEqual(mod[name], core[name], `${modulePath} : ${name} n'est pas celui du noyau`);
    }
  }
  const brand = require('../lib/glBrand');
  const brandCore = require(path.join(outDir, 'brandThemeCore'));
  assert.strictEqual(brand.GL_BRAND_COLOR_KEYS, brandCore.BRAND_COLOR_KEYS);
  assert.strictEqual(brand.normalizeRelativeAssetUrl, brandCore.normalizeBrandAssetUrl);
});

test('le réglage des emojis de réaction a pour défaut la liste du noyau', () => {
  const { SOCIAL_SETTINGS } = require('../lib/settings/social');
  const { DEFAULT_REACTION_EMOJIS } = require(path.join(outDir, 'reactionEmojiListCore'));
  assert.strictEqual(
    SOCIAL_SETTINGS['ui.reactions.allowed_emojis'].default,
    DEFAULT_REACTION_EMOJIS.join(' '),
  );
});
