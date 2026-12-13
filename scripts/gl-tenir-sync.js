#!/usr/bin/env node
'use strict';

/**
 * Synchronise les catalogues « Tenir à deux » (`data/gl/tenir/*.json`) avec la base, par
 * empreinte (`lib/glTenirSync.js` › `syncTenirCatalogues`, `force: false`).
 *
 *   npm run gl:tenir:sync              # fichiers dont l'empreinte a changé
 *   npm run gl:tenir:sync -- --dry-run # valide sans écrire (aucune empreinte mémorisée)
 *
 * Le cron de déploiement (`scripts/auto-deploy-cron.sh`) le lance après chaque déploiement
 * d'un nouveau commit, après `db:migrate` et avant le redémarrage (chantier G&L « finitions »,
 * DEC-123). Jusque-là, la synchronisation ne tournait que dans `initSchema()`, donc seulement
 * quand une migration attendait.
 *
 * Jamais `forcer` : l'import de `reglages-defaut` n'écrit que les clés absentes de la base et
 * garde toute valeur déjà posée (seul `npm run gl:import:tenir -- --forcer` écrase).
 *
 * Sortie : une ligne par fichier touché (`fichier=… status=… upserted=… desactives=…
 * errorsTotal=…`), ou « Catalogues : rien à synchroniser ». `GL_TENIR_SYNC=0` : rien n'est fait.
 *
 * Codes de sortie : 0 dans tous les cas où la base a répondu, même si un fichier est `erreur`
 * ou `refuse` (la ligne du fichier le dit) ; 1 seulement si la base est injoignable (ou si la
 * synchronisation elle-même n'a pas pu lire ou écrire ses empreintes).
 */

require('dotenv').config({ quiet: true });

const PREFIX = '[gl:tenir:sync]';
const SILENT_STATUSES = new Set(['a_jour', 'absent']);

function parseArgs(argv) {
  return { dryRun: argv.includes('--dry-run') };
}

/** `GL_TENIR_SYNC=0` coupe la synchronisation (même réglage que dans `initSchema()`). */
function isDisabled(env = process.env) {
  return String(env.GL_TENIR_SYNC || '').trim() === '0';
}

/** Une ligne par fichier touché, ou la ligne « rien à synchroniser ». */
function formatSyncLines(result) {
  const files = Array.isArray(result?.files) ? result.files : [];
  const touched = files.filter((f) => !SILENT_STATUSES.has(f.status));
  if (!touched.length) return [`${PREFIX} Catalogues : rien à synchroniser.`];
  return touched.map((f) => {
    let line =
      `${PREFIX} fichier=${f.fichier} status=${f.status}` +
      ` upserted=${Number(f.upserted) || 0} desactives=${Number(f.desactives) || 0}` +
      ` errorsTotal=${Number(f.errorsTotal) || 0}`;
    if ((f.status === 'erreur' || f.status === 'refuse') && f.errors && f.errors.length) {
      line += ` — ${String(f.errors[0]).replace(/\s+/g, ' ')}`;
    }
    return line;
  });
}

/**
 * @param {string[]} argv
 * @param {{ db?: object, dossier?: string, env?: object, say?: Function, warn?: Function }} [deps]
 * @returns {Promise<number>} code de sortie
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const say = deps.say || ((m) => console.log(m));
  const warn = deps.warn || ((m) => console.error(m));
  const env = deps.env || process.env;
  const { dryRun } = parseArgs(argv);
  if (isDisabled(env)) {
    say(`${PREFIX} Synchronisation désactivée (GL_TENIR_SYNC=0).`);
    return 0;
  }
  const db = deps.db || require('../database');
  const { syncTenirCatalogues } = require('../lib/glTenirSync');
  try {
    const opts = { force: false, dryRun };
    if (deps.dossier) opts.dossier = deps.dossier;
    const result = await syncTenirCatalogues(db, opts);
    if (dryRun) say(`${PREFIX} Essai à blanc (--dry-run) : rien n'est écrit.`);
    for (const line of formatSyncLines(result)) say(line);
    return 0;
  } catch (err) {
    const code = err && err.code ? `${err.code} : ` : '';
    warn(`${PREFIX} ÉCHEC : base injoignable ou illisible (${code}${err && err.message}).`);
    return 1;
  } finally {
    if (!deps.db && typeof db.endPool === 'function') await db.endPool().catch(() => {});
  }
}

if (require.main === module) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      console.error(`${PREFIX} ÉCHEC : ${err && err.message}`);
      process.exit(1);
    },
  );
}

module.exports = { main, formatSyncLines, isDisabled, parseArgs };
