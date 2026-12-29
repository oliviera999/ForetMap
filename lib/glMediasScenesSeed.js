'use strict';

/**
 * Scènes des pages de Sélène refaites sans son visage (G&L, chantier « pages », lot `fonds-1`,
 * `DEC-171`). Module frère de `lib/glMediasTableSeed.js`, qui l'appelle au démarrage du serveur
 * et à chaque migration.
 *
 * Constat du 22/12/2026 : cinq images de la médiathèque de prod (juin 2026) montraient le visage
 * de Sélène, ce que les garde-fous interdisent (une sixième, « les deux voleurs », le 25/12/2026). Leurs remplaçantes sont dans
 * `data/gl/medias-scenes/`, sous le même nom de base, donc la même clé stable. Pour chacune :
 * - clé absente → l'image est posée ;
 * - clé présente dont les octets ont une empreinte de `empreintes-remplacees.json` → l'image est
 *   remplacée par le même chemin qu'un envoi depuis l'administration (vignette, `_keys.json`,
 *   manifestes) ; la légende, l'ordre et la couverture de la clé sont gardés ;
 * - toute autre image (remplacée à la main, ou déjà la nôtre) → jamais touchée.
 *
 * L'empreinte des octets suffit : elle a été relevée sur les fichiers servis. L'ancien fichier est
 * **supprimé du disque**, vignette comprise, dès que plus aucune clé ne le désigne : son adresse
 * est publique, la laisser en place laisserait le visage en ligne.
 *
 * Le même module pose les **scènes des mondes** (`data/gl/medias-mondes/`) : des décors refaits
 * parce qu'ils montraient une espèce d'un autre continent ou un lieu qui n'est pas celui du récit.
 * Rien n'y est à cacher : l'ancien fichier reste dans la médiathèque, sans clé
 * (`deleteReplaced: false`).
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');
const { UPLOADS_DIR } = require('./uploads');
const {
  saveMediaFromBuffer,
  deriveMediaStableKey,
  resolveMediaByStableKey,
  loadMediaKeyIndex,
  deleteMediaLibraryItem,
} = require('./mediaLibrary');

const SCENES_DIR = path.join(__dirname, '..', 'data', 'gl', 'medias-scenes');
const MONDES_DIR = path.join(__dirname, '..', 'data', 'gl', 'medias-mondes');
const REPLACED_FINGERPRINTS_FILE = 'empreintes-remplacees.json';
const SCENE_FILE_RE = /\.webp$/i;

/** Empreintes à remplacer, par clé stable. Fichier absent ou illisible : aucun remplacement. */
function loadReplacedFingerprints(dir) {
  const byKey = new Map();
  let doc = null;
  try {
    doc = JSON.parse(fs.readFileSync(path.join(dir, REPLACED_FINGERPRINTS_FILE), 'utf8'));
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      logger.warn({ err, dir }, 'Scènes des pages de Sélène : empreintes illisibles');
    }
    return byKey;
  }
  for (const [key, hashes] of Object.entries(doc?.images || {})) {
    if (!Array.isArray(hashes)) continue;
    byKey.set(key, new Set(hashes.map((hash) => String(hash).toLowerCase())));
  }
  return byKey;
}

/** Supprime l'ancien fichier (et sa vignette) si plus aucune clé ne le désigne. */
function deleteReplacedFile(relativePath, stableKey, bilan) {
  const stillUsed = Object.values(loadMediaKeyIndex()).some(
    (entry) => String(entry?.relativePath || '').replace(/\\/g, '/') === relativePath,
  );
  try {
    if (stillUsed) throw new Error('une autre clé désigne encore ce fichier');
    deleteMediaLibraryItem(relativePath, { skipManifestSync: true });
    bilan.deletedFiles.push(relativePath);
  } catch (err) {
    bilan.undeletedFiles.push(relativePath);
    logger.error(
      { err, stableKey, relativePath },
      'Scènes des pages de Sélène : ancienne image encore en ligne, à supprimer à la main',
    );
  }
}

async function seedScene({ dir, fileName, stableKey, fingerprints, deleteReplaced, bilan }) {
  const existing = resolveMediaByStableKey(stableKey);
  if (existing) {
    const current = await fs.promises.readFile(path.join(UPLOADS_DIR, existing.relativePath));
    const hash = crypto.createHash('sha256').update(current).digest('hex');
    if (!fingerprints.get(stableKey)?.has(hash)) {
      bilan.kept.push(stableKey);
      return;
    }
  }
  const buffer = await fs.promises.readFile(path.join(dir, fileName));
  await saveMediaFromBuffer(buffer, null, fileName, { app: 'gl', skipManifestSync: true });
  if (!existing) {
    bilan.inserted.push(stableKey);
    return;
  }
  bilan.replaced.push(stableKey);
  if (deleteReplaced) deleteReplacedFile(existing.relativePath, stableKey, bilan);
}

/**
 * Pose ou remplace les scènes. Les manifestes sont resynchronisés par l'appelant
 * (`lib/glMediasTableSeed.js`), une seule fois.
 *
 * @param {string} [dir] Dossier source (défaut : `data/gl/medias-scenes/`).
 * @param {{ deleteReplaced?: boolean, message?: string }} [options] `deleteReplaced` : supprimer du
 *   disque l'image remplacée (défaut : oui) ; `message` : ligne du journal.
 * @returns {Promise<{ inserted: string[], replaced: string[], kept: string[], failed: string[], deletedFiles: string[], undeletedFiles: string[] }>}
 */
async function seedGlMediasScenes(
  dir = SCENES_DIR,
  { deleteReplaced = true, message = 'Scènes des pages de Sélène : images sans visage' } = {},
) {
  const bilan = {
    inserted: [],
    replaced: [],
    kept: [],
    failed: [],
    deletedFiles: [],
    undeletedFiles: [],
  };
  let files = [];
  try {
    files = (await fs.promises.readdir(dir)).filter((name) => SCENE_FILE_RE.test(name)).sort();
  } catch (err) {
    // Dossier absent d'un artefact allégé : rien à poser, ce n'est pas une panne.
    if (err?.code !== 'ENOENT') throw err;
    return bilan;
  }
  const fingerprints = loadReplacedFingerprints(dir);
  for (const fileName of files) {
    const stableKey = deriveMediaStableKey(fileName);
    try {
      await seedScene({ dir, fileName, stableKey, fingerprints, deleteReplaced, bilan });
    } catch (err) {
      bilan.failed.push(stableKey);
      logger.warn({ err, fileName, stableKey }, 'Scènes G&L : image ignorée');
    }
  }
  logger.info(
    {
      inserted: bilan.inserted.length,
      replaced: bilan.replaced.length,
      kept: bilan.kept.length,
      failed: bilan.failed.length,
      replacedKeys: bilan.replaced,
      failedKeys: bilan.failed,
      deletedFiles: bilan.deletedFiles.length,
      undeletedFiles: bilan.undeletedFiles,
    },
    message,
  );
  return bilan;
}

/** Scènes des mondes refaites (`data/gl/medias-mondes/`) : l'ancien fichier reste, sans clé. */
function seedGlMediasMondes(dir = MONDES_DIR) {
  return seedGlMediasScenes(dir, {
    deleteReplaced: false,
    message: 'Scènes des mondes : images refaites',
  });
}

module.exports = {
  seedGlMediasMondes,
  seedGlMediasScenes,
  loadReplacedFingerprints,
  SCENES_DIR,
  MONDES_DIR,
  REPLACED_FINGERPRINTS_FILE,
};
