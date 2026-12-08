'use strict';

/**
 * Semis des matières de la table de jeu et des images de « Mon sac » (G&L, `DEC-119`).
 *
 * Constat du 08/12/2026 : la médiathèque G&L de prod ne contenait aucune des images que le
 * front demande pour la table de jeu (`img('GL_table_bois')`, `GL_cadre_gnome`,
 * `GL_symbole_*`, `GL_plume_*`, `GL_icone_*`, `GL_sac_*`…) ; tout tournait sur les replis.
 * Les fichiers, eux, sont dans le dépôt : `data/gl/medias-table/` (voir son `README.md`).
 *
 * Pour chaque `.png` / `.webp` de ce dossier :
 * - la clé stable se calcule comme pour un téléversement (`deriveMediaStableKey(nom)`) ;
 * - si la médiathèque la résout déjà, **on ne touche à rien** : une image remplacée à la main
 *   par l'administration l'emporte toujours ;
 * - sinon le fichier est enregistré dans la médiathèque **G&L**, par le même chemin que
 *   `POST /api/gl/admin/media-library` (retrait des métadonnées, vignette, index des clés,
 *   manifestes), sans passer par une data URL.
 *
 * Non bloquant : un fichier illisible est journalisé et les suivants passent ; une erreur
 * générale est journalisée et le démarrage continue. Désactivable par
 * `GL_MEDIAS_TABLE_SEED=0` ; en `NODE_ENV=test`, il ne tourne que si
 * `GL_MEDIAS_TABLE_SEED=1` (comme la synchronisation des catalogues Tenir : les suites
 * appellent la fonction elles-mêmes, sur un dossier qu'elles choisissent).
 */

const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');
const {
  saveMediaFromBuffer,
  deriveMediaStableKey,
  resolveMediaByStableKey,
  syncAssetManifests,
} = require('./mediaLibrary');

const DEFAULT_DIR = path.join(__dirname, '..', 'data', 'gl', 'medias-table');
const SEEDABLE_FILE_RE = /\.(png|webp)$/i;

function isDisabledByEnv() {
  const flag = String(process.env.GL_MEDIAS_TABLE_SEED || '').trim();
  if (flag === '0') return true;
  if (String(process.env.NODE_ENV || '').toLowerCase() === 'test' && flag !== '1') return true;
  return false;
}

/** Fichiers à semer, triés pour un journal stable. */
function listSeedableFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && SEEDABLE_FILE_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

// Un seul semis à la fois dans un même processus : l'appel de `initSchema()` et celui du
// démarrage du serveur peuvent se suivre de près, et deux passages concurrents écriraient
// deux fois le même fichier (la seconde clé l'emportant, la première devenant orpheline).
let running = null;

/**
 * Sème les matières manquantes dans la médiathèque G&L.
 *
 * @param {object} [options]
 * @param {string} [options.dir] Dossier source (défaut : `data/gl/medias-table/`).
 * @param {boolean} [options.ignoreEnv] Ignore `GL_MEDIAS_TABLE_SEED` et `NODE_ENV` (tests).
 * @returns {Promise<{ disabled: boolean, inserted: string[], skipped: string[], failed: string[], durationMs: number }>}
 */
function seedGlMediasTable(options = {}) {
  if (running) return running;
  running = runSeed(options).finally(() => {
    running = null;
  });
  return running;
}

async function runSeed(options = {}) {
  const bilan = { disabled: false, inserted: [], skipped: [], failed: [], durationMs: 0 };
  if (!options.ignoreEnv && isDisabledByEnv()) {
    bilan.disabled = true;
    return bilan;
  }
  const startedAt = Date.now();
  const dir = options.dir || DEFAULT_DIR;
  try {
    let files = [];
    try {
      files = listSeedableFiles(dir);
    } catch (err) {
      // Dossier absent d'un artefact allégé : rien à semer, ce n'est pas une panne.
      if (err?.code !== 'ENOENT') throw err;
    }
    for (const fileName of files) {
      const stableKey = deriveMediaStableKey(fileName);
      if (!stableKey) continue;
      if (resolveMediaByStableKey(stableKey)) {
        bilan.skipped.push(stableKey);
        continue;
      }
      try {
        const buffer = await fs.promises.readFile(path.join(dir, fileName));
        // Manifestes resynchronisés une seule fois, à la fin.
        await saveMediaFromBuffer(buffer, null, fileName, {
          app: 'gl',
          skipManifestSync: true,
        });
        bilan.inserted.push(stableKey);
      } catch (err) {
        bilan.failed.push(stableKey);
        logger.warn(
          { err, fileName, stableKey },
          'Semis des matières de la table de jeu : fichier ignoré',
        );
      }
    }
    if (bilan.inserted.length) syncAssetManifests();
    bilan.durationMs = Date.now() - startedAt;
    logger.info(
      {
        inserted: bilan.inserted.length,
        skipped: bilan.skipped.length,
        failed: bilan.failed.length,
        failedKeys: bilan.failed,
        durationMs: bilan.durationMs,
      },
      'Semis des matières de la table de jeu',
    );
  } catch (err) {
    bilan.durationMs = Date.now() - startedAt;
    logger.warn(
      { err },
      'Semis des matières de la table de jeu ignoré (le front garde ses replis)',
    );
  }
  return bilan;
}

module.exports = {
  seedGlMediasTable,
  isDisabledByEnv,
  listSeedableFiles,
  DEFAULT_DIR,
};
