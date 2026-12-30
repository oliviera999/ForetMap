#!/usr/bin/env node
/**
 * Régénère les miroirs CJS `lib/shared/*.js` depuis les noyaux ESM (source de vérité unique ;
 * surtout `src/shared/`, quelques-uns sous `src/gl/` ou `src/utils/`), pour l’API Express sans
 * dossier src/ (déploiement runtime).
 *
 * Même motif que scripts/sync-gl-pack-server-lib.js, scripts/sync-visit-pack-server-lib.js
 * (et de l'ancien scripts/sync-term-autolink-lib.js), généralisé à plusieurs paires :
 *   - `import { a } from './x.js'`  → `const { a } = require('./x')` (imports relatifs entre
 *     noyaux réalignés sur la sortie à plat de lib/shared/) ;
 *   - `export const` / `export function` → déclaration nue, exportée en fin de fichier ;
 *   - `export { … };` → `module.exports = { … };`.
 *
 * Usage :
 *   node scripts/sync-shared-cores.js           # écrit les miroirs
 *   node scripts/sync-shared-cores.js --check   # code 1 si un miroir diverge, sans écrire
 *
 * Le module exporte aussi ses fonctions (`renderMirror`, `checkAll`…) pour le test
 * tests/shared-cores-sync.test.js, qui rejoue la génération en mémoire.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'lib', 'shared');
const TAG = '[sync-shared-cores]';
/** Largeur de ligne du dépôt (`printWidth` de Prettier). */
const PRINT_WIDTH = 100;

/** Paires source ESM (relative à la racine) → nom du miroir dans lib/shared/. */
const PAIRS = Object.freeze([
  ['src/shared/emojiMojibakeCore.js', 'emojiMojibakeCore.js'],
  ['src/shared/glBiomesRegistryCore.js', 'glBiomesRegistryCore.js'],
  ['src/shared/glBoardPathCore.js', 'glBoardPathCore.js'],
  ['src/shared/glCaseNumeroCore.js', 'glCaseNumeroCore.js'],
  ['src/shared/glMarkerAppearanceCore.js', 'glMarkerAppearanceCore.js'],
  ['src/shared/glMondeCore.js', 'glMondeCore.js'],
  ['src/shared/glMarkerBackgroundsCore.js', 'glMarkerBackgroundsCore.js'],
  ['src/shared/glMarkerEventConfigCore.js', 'glMarkerEventConfigCore.js'],
  ['src/shared/n3beurRolesCore.js', 'n3beurRolesCore.js'],
  ['src/shared/image-frame/glImageFrameCore.js', 'glImageFrameCore.js'],
  // Référentiel des valeurs énumérées (audit du 25/09/2026, § 3.2.5, étape B1).
  ['src/shared/enums/enumCore.js', 'enumCore.js'],
  ['src/shared/enums/pedagoEnums.js', 'pedagoEnums.js'],
  ['src/shared/enums/taskEnums.js', 'taskEnums.js'],
  ['src/shared/enums/biodivEnums.js', 'biodivEnums.js'],
  ['src/shared/enums/terrainEnums.js', 'terrainEnums.js'],
  ['src/shared/enums/moodleSyncEnums.js', 'moodleSyncEnums.js'],
  ['src/shared/enums/platformEnums.js', 'platformEnums.js'],
  ['src/shared/enums/pedagoStepActions.js', 'pedagoStepActions.js'],
  // Taxonomie des tâches (métier, format, phase, type de projet), migration 329.
  ['src/shared/taskTaxonomyCore.js', 'taskTaxonomyCore.js'],
  ['src/shared/taskCategoryGuessCore.js', 'taskCategoryGuessCore.js'],
  // Noyau des badges, commun ForetMap / Gnomes & Licornes (paliers, clés, libellés).
  ['src/shared/rewards/rewardsCore.js', 'rewardsCore.js'],
  // Cœur des activités « fresque » (cartes + flèches cause → effet + correction), lot 2.
  ['src/shared/fresque/fresqueCore.js', 'fresqueCore.js'],
  // « Tenir à deux » v2 : permissions par surface (serveur = vérité, client = grisage).
  ['src/shared/glTenirPermissionsCore.js', 'glTenirPermissionsCore.js'],
  // « Tenir à deux », ensemble unifié (M8) : l'escalier du chapitre 1 (modules ouverts par séance).
  ['src/shared/glTenirEscalierCore.js', 'glTenirEscalierCore.js'],
  // Récit en planches (chantier G&L « pages », lot recit-1).
  ['src/shared/glRecitCore.js', 'glRecitCore.js'],
  // Chantier « pages » : le prologue, une page la veille de s'en servir.
  ['src/shared/glPrologueCore.js', 'glPrologueCore.js'],
  // Chantier « pages » : les phrases d'une page (« Garde une phrase »).
  ['src/shared/glPagePhrasesCore.js', 'glPagePhrasesCore.js'],
  // Chantier « pages » : le pâlissement d'une page, un seul rendu.
  ['src/shared/glPagePalissementCore.js', 'glPagePalissementCore.js'],
  // « Tenir à deux » : vérité des cases (effet appliqué = texte lu par l'élève).
  ['src/shared/glTenirCaseEffetCore.js', 'glTenirCaseEffetCore.js'],
  // « Tenir à deux » : liste unique des chaînes jamais visibles d'un élève (garde-fous § 1).
  ['src/shared/glGardeFousCore.js', 'glGardeFousCore.js'],
  // Temps de réflexion avant de répondre (G&L : délai de débat ; ForetMap : contrôle).
  ['src/shared/tempsDeReflexionCore.js', 'tempsDeReflexionCore.js'],
  // « Tenir à deux », ensemble unifié (M13) : la main et la version d'état (plusieurs appareils).
  ['src/shared/glMainCore.js', 'glMainCore.js'],
  // « Tenir à deux », lot 2 : sorts rangés par moment du tour, rôles en conseil.
  ['src/shared/glSortMomentsCore.js', 'glSortMomentsCore.js'],
  // « Tenir à deux » : sabliers (durée, pause, temps restant), même calcul serveur et client.
  ['src/shared/glSablierCore.js', 'glSablierCore.js'],
  ['src/shared/glSablierFormatCore.js', 'glSablierFormatCore.js'],
  // « Tenir à deux » : Olu dit la phrase qui correspond à l'évènement (`quand` d'une ligne, lot L1).
  ['src/shared/glOluQuandCore.js', 'glOluQuandCore.js'],
  // « Tenir à deux » : les rôles du jour, distribués par l'app (chantier projection, roles-1).
  ['src/shared/glRolesDuJourCore.js', 'glRolesDuJourCore.js'],
  // Fanions des équipes (`DEC-195`) : six couleurs, dans l'ordre, jamais deux fois la même.
  ['src/shared/glFanionsCore.js', 'glFanionsCore.js'],
  // Cœur des défis de la Trame (lot 3) : noyau du produit G&L, hors de src/shared/.
  ['src/gl/defis/trameCore.js', 'glTrameCore.js'],
  // Clés d'identification : issue d'une proposition (couplet, espèce, groupe, clade), migration 366.
  ['src/shared/idKeyLeadCore.js', 'idKeyLeadCore.js'],
  // Auto-liens de glossaire (ForetMap, G&L SVT et lore, tutoriels) : noyau unique (U7).
  ['src/shared/glossary/termAutolinkCore.js', 'termAutolinkCore.js'],
  // Recherche de glossaire sans accents (ForetMap + G&L) ; `lib/glossarySearch.js` réexporte.
  ['src/shared/glossary/glossarySearchCore.js', 'glossarySearchCore.js'],
  // Barrière de vocabulaire selon le palier de l'élève (ForetMap + G&L).
  ['src/shared/glossary/glossaryDepthCore.js', 'glossaryDepthCore.js'],
  // Table de visibilité pédagogique (profil collège / lycée / université, règles de palier).
  ['src/shared/pedagoVisibilityCore.js', 'pedagoVisibilityCore.js'],
  // Copies front ↔ serveur auparavant tenues à la main (audit du 20/12/2026, § 3.3).
  // G&L : point dans un polygone (le serveur doit conclure comme l'écran du joueur).
  ['src/gl/utils/glPointInPolygon.js', 'glPointInPolygon.js'],
  // G&L : effets d'une case ; `lib/glMarkerEffects.js` réexporte et ajoute la charge d'arrivée.
  ['src/gl/utils/glMarkerEffects.js', 'glMarkerEffectsCore.js'],
  // Accord au pluriel d'un nom compté (noyau de `cooldownDuration` et de `glSortMomentsCore`).
  ['src/shared/utils/pluralFr.js', 'pluralFrCore.js'],
  // Durées du verrou de re-tentative (ForetMap + G&L).
  ['src/shared/utils/cooldownDuration.js', 'cooldownDurationCore.js'],
  // ForetMap : que relire après une erreur au contrôle de compréhension.
  ['src/shared/gatingRelectureCore.js', 'gatingRelectureCore.js'],
  // Règles du pseudo utilisateur (ForetMap + G&L).
  ['src/utils/pseudoValidation.js', 'pseudo.js'],
  // Cellules CSV sûres pour un tableur (neutralisation des formules, règle AP3).
  ['src/shared/utils/csvCell.js', 'csvCell.js'],
  // Échelles de niveau ; `lib/pedagoScales.js` réexporte.
  ['src/utils/pedagoScales.js', 'pedagoScales.js'],
  // Glossaire ForetMap : réglages de l'auto-lien.
  ['src/utils/foretmapGlossaryAutolinkCore.js', 'foretmapGlossaryAutolinkCore.js'],
  // Emojis de réaction ; `lib/shared/reactionEmojiCore.js` ajoute la lecture du réglage en base.
  ['src/shared/reactionEmojiListCore.js', 'reactionEmojiListCore.js'],
  // Liens d'un lieu : plafonds et politique d'URL ; `lib/locationLinks.js` ajoute le SQL.
  ['src/shared/locationLinksCore.js', 'locationLinksCore.js'],
  // Présence : statuts et libellés ; `lib/shared/presenceCore.js` ajoute seuils et droits.
  ['src/shared/presenceLabels.js', 'presenceLabels.js'],
  // Statuts de traitement d'un message de lieu ; `lib/placeMessages.js` ajoute le SQL.
  ['src/shared/place-messages/placeStatus.js', 'placeStatus.js'],
  // Thème de marque ; `lib/glBrand.js` ajoute les emplacements d'image et le thème de chapitre.
  ['src/shared/brand/brandThemeCore.js', 'brandThemeCore.js'],
  // Photo d'une question (QCM G&L, quiz ForêtMap) : adresse admise, crédit d'une photo changée.
  ['src/shared/qcm/questionPhotoCore.js', 'questionPhotoCore.js'],
]);

function banner(relSrc) {
  return (
    '/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */\n' +
    `/* Source : ${relSrc} — régénérer avec \`npm run sync:shared-cores\`. */\n` +
    "'use strict';\n\n"
  );
}

/**
 * Réécrit un spécificateur d'import relatif (`./emojiMojibakeCore.js`, `../x.js`) en
 * chemin `require` vers le miroir correspondant, tous les miroirs étant à plat dans
 * lib/shared/. Un import qui ne vise pas une paire connue est une erreur : le miroir
 * serait silencieusement cassé au runtime.
 */
function rewriteImportSpecifier(spec, relSrc) {
  if (!spec.startsWith('.')) {
    throw new Error(`${relSrc} : import non relatif "${spec}" non pris en charge par le miroir.`);
  }
  const absTarget = path.resolve(root, path.dirname(relSrc), spec);
  const relTarget = path.relative(root, absTarget).split(path.sep).join('/');
  const pair = PAIRS.find(([src]) => src === relTarget);
  if (!pair) {
    throw new Error(
      `${relSrc} : import relatif "${spec}" ne vise aucun noyau de la liste PAIRS ` +
        '(ajouter la paire à scripts/sync-shared-cores.js).',
    );
  }
  return './' + pair[1].replace(/\.js$/, '');
}

/** Transforme le texte ESM d'un noyau en son miroir CJS. */
function esmCoreToCjs(text, relSrc) {
  let out = text;

  // Imports nommés (mono ou multi-lignes) → require, dans la mise en forme Prettier : sur une
  // ligne si elle tient (le chemin `./x` est plus court que celui de l'import), sinon en bloc.
  out = out.replace(/^import\s+(\{[\s\S]*?\})\s+from\s+'([^']+)';\n/gm, (_m, names, spec) => {
    const call = `require('${rewriteImportSpecifier(spec, relSrc)}');\n`;
    const flat = `const ${names.replace(/\s+/g, ' ').replace(/, }$/, ' }')} = ${call}`;
    // Un commentaire `//` dans la liste interdit de la mettre sur une ligne.
    const fits = flat.length <= PRINT_WIDTH + 1 && !names.includes('//');
    return fits ? flat : `const ${names} = ${call}`;
  });

  // Déclarations exportées inline → déclarations nues ; les noms sont collectés pour
  // composer le bloc module.exports (dans l'ordre du fichier).
  const inlineNames = [];
  out = out.replace(/^export (const|let|function) ([A-Za-z_$][\w$]*)/gm, (_m, kind, name) => {
    inlineNames.push(name);
    return `${kind} ${name}`;
  });

  // Bloc `export { … };` final → `module.exports = { … };`.
  let hasExportBlock = false;
  out = out.replace(/^export \{\n/gm, () => {
    hasExportBlock = true;
    return 'module.exports = {\n';
  });

  if (hasExportBlock && inlineNames.length > 0) {
    throw new Error(
      `${relSrc} : mélange de \`export { … }\` et d'exports inline non pris en charge.`,
    );
  }
  if (!hasExportBlock) {
    if (inlineNames.length === 0) {
      throw new Error(`${relSrc} : aucun export détecté.`);
    }
    if (!out.endsWith('\n')) out += '\n';
    out += '\nmodule.exports = {\n' + inlineNames.map((n) => `  ${n},\n`).join('') + '};\n';
  }

  // Garde-fou (audit §7.5) : la transformation repose sur des regex ciblées ; tout
  // `import`/`export` résiduel signifierait un miroir CJS silencieusement incomplet.
  const residual = out.match(/^(import |export )/m);
  if (residual) {
    throw new Error(
      `${relSrc} : syntaxe ESM résiduelle ("${residual[1].trim()}") après transformation. ` +
        'Adapter esmCoreToCjs() (nouvel import/export non couvert par les regex).',
    );
  }

  return banner(relSrc) + out;
}

/** Rend le miroir CJS d'une paire depuis le disque (sans écrire). */
function renderMirror(relSrc) {
  // Checkout Windows (core.autocrlf) : les regex ancrées sur `\n` exigent des fins de ligne LF.
  const text = fs.readFileSync(path.join(root, relSrc), 'utf8').replace(/\r\n/g, '\n');
  return esmCoreToCjs(text, relSrc);
}

/**
 * Compare chaque miroir au rendu attendu. Retourne la liste des miroirs divergents
 * (`{ relSrc, outName, missing }`), vide si tout est synchronisé.
 */
function checkAll() {
  const diverged = [];
  for (const [relSrc, outName] of PAIRS) {
    const to = path.join(outDir, outName);
    const expected = renderMirror(relSrc);
    if (!fs.existsSync(to)) {
      diverged.push({ relSrc, outName, missing: true });
      continue;
    }
    if (fs.readFileSync(to, 'utf8').replace(/\r\n/g, '\n') !== expected) {
      diverged.push({ relSrc, outName, missing: false });
    }
  }
  return diverged;
}

/** Écrit tous les miroirs de `PAIRS`. Retourne les noms écrits. */
function writeAll() {
  fs.mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const [relSrc, outName] of PAIRS) {
    fs.writeFileSync(path.join(outDir, outName), renderMirror(relSrc), 'utf8');
    written.push(outName);
  }
  return written;
}

function main(argv = process.argv.slice(2)) {
  const checkMode = argv.includes('--check');
  const hasSrc = PAIRS.every(([relSrc]) => fs.existsSync(path.join(root, relSrc)));
  if (!hasSrc) {
    const hasLib = PAIRS.every(([, outName]) => fs.existsSync(path.join(outDir, outName)));
    if (hasLib) {
      console.warn(`${TAG} Sources src/shared/ absentes — lib/shared/ conservé (bundle runtime).`);
      return 0;
    }
    console.error(
      `${TAG} Ni sources src/shared/ ni miroirs lib/shared/ — impossible de continuer.`,
    );
    return 1;
  }

  try {
    if (checkMode) {
      const diverged = checkAll();
      if (diverged.length === 0) {
        console.log(`${TAG} OK — ${PAIRS.length} miroirs lib/shared/ synchronisés.`);
        return 0;
      }
      for (const d of diverged) {
        console.error(
          `${TAG} DIVERGENCE : lib/shared/${d.outName} ${d.missing ? 'absent' : 'diffère'} ` +
            `de ${d.relSrc}.`,
        );
      }
      console.error(`${TAG} Régénérer avec \`npm run sync:shared-cores\`.`);
      return 1;
    }
    const written = writeAll();
    console.log(`${TAG} OK → lib/shared/{${written.join(',')}}`);
    return 0;
  } catch (err) {
    console.error(`${TAG} ÉCHEC : ${err.message}`);
    return 1;
  }
}

module.exports = { PAIRS, outDir, esmCoreToCjs, renderMirror, checkAll, writeAll, main };

if (require.main === module) {
  process.exit(main());
}
