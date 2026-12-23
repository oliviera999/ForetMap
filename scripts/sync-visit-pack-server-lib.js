#!/usr/bin/env node
/**
 * Copie les modules ESM de validation pack mascotte vers lib/visit-pack/
 * pour que l’API Express (`routes/visit.js`) fonctionne sans le dossier `src/`
 * (déploiement runtime / prod sans sources frontend).
 *
 * Les sources viennent de plusieurs dossiers, le miroir est à plat : chaque import relatif est
 * réaligné sur l'emplacement du module dans le miroir. Un import relatif vers un module absent de
 * `files` arrête la génération : le miroir serait incomplet, et l'API ne le dirait qu'en prod.
 *
 * Le module exporte `files` et `renderMirror` pour `tests/visit-pack-lib-mirror.test.js`.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'lib', 'visit-pack');
const VISIT_PACK_PACKAGE_JSON = JSON.stringify({ type: 'module' }, null, 2) + '\n';
/** Paires source ESM (relative à la racine) → nom du miroir dans lib/visit-pack/. */
const files = [
  ['src/utils/mascotPack.js', 'mascotPack.js'],
  ['src/shared/mascot/visitMascotState.js', 'visitMascotState.js'],
  ['src/utils/visitMascotInteractionEvents.js', 'visitMascotInteractionEvents.js'],
  ['src/shared/mascot/visitMascotInteractionEventIds.js', 'visitMascotInteractionEventIds.js'],
  ['src/utils/visitMascotDialogEvents.js', 'visitMascotDialogEvents.js'],
  ['src/shared/mascot/visitMascotDialogEventsCore.js', 'visitMascotDialogEventsCore.js'],
  ['src/shared/mascot/visitMascotDialogApply.js', 'visitMascotDialogApply.js'],
  ['src/shared/platform/browserStorage.js', 'browserStorage.js'],
  ['src/shared/mascot/visitMascotCatalog.js', 'visitMascotCatalog.js'],
  ['src/shared/mascot/renard2-cut-manifest.js', 'data/renard2-cut-manifest.js'],
  ['src/shared/mascot/gnome1-cut-manifest.js', 'data/gnome1-cut-manifest.js'],
];
const mirrorNameBySource = new Map(files);

/**
 * Contenu du miroir d'une source : un bandeau qui nomme la source, puis le module, imports
 * relatifs réalignés.
 *
 * Le bandeau n'est pas qu'indicatif : un module déplacé change son miroir. Sans lui, un
 * déplacement pur laisserait le miroir intact, et la garde de `scripts/auto-deploy-cron.sh`
 * (« source modifiée sans son miroir ») bloquerait le déploiement.
 */
function renderMirror(relSrc, text) {
  const name = mirrorNameBySource.get(relSrc);
  const body = text.replace(
    /^((?:import|export)\s(?:[^'"`;]*?\sfrom\s+)?)'(\.[^']+)'/gm,
    (_, before, specifier) => {
      const target = path.posix.join(path.posix.dirname(relSrc), specifier);
      const targetName = mirrorNameBySource.get(target);
      if (!targetName) {
        throw new Error(`${relSrc} importe ${target}, absent du miroir : l'ajouter à \`files\`.`);
      }
      const relative = path.posix.relative(path.posix.dirname(name), targetName);
      return `${before}'${relative.startsWith('.') ? relative : `./${relative}`}'`;
    },
  );
  return (
    '/* Fichier généré par scripts/sync-visit-pack-server-lib.js — ne pas éditer. */\n' +
    `/* Source : ${relSrc} — régénérer avec \`npm run sync:visit-pack-lib\`. */\n` +
    body
  );
}

function main() {
  const hasSrc = files.every(([relSrc]) => fs.existsSync(path.join(root, relSrc)));
  if (!hasSrc) {
    const hasLib = files.every(([, name]) => fs.existsSync(path.join(outDir, name)));
    if (hasLib) {
      console.warn(
        '[sync-visit-pack-server-lib] Sources `src/` absentes — lib/visit-pack/ conservé (bundle runtime).',
      );
      return;
    }
    console.error(
      '[sync-visit-pack-server-lib] Ni sources ni lib/visit-pack/ — impossible de continuer.',
    );
    process.exit(1);
  }
  // Tout est rendu avant la première écriture : un import non couvert laisse le miroir intact.
  const rendered = files.map(([relSrc, name]) => [
    path.join(outDir, name),
    renderMirror(relSrc, fs.readFileSync(path.join(root, relSrc), 'utf8')),
  ]);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'package.json'), VISIT_PACK_PACKAGE_JSON, 'utf8');
  for (const [to, text] of rendered) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text, 'utf8');
  }
  console.log('[sync-visit-pack-server-lib] OK → lib/visit-pack/');
}

if (require.main === module) main();

module.exports = { files, renderMirror };
