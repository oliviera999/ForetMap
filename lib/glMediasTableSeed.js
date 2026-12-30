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
 * Remplacement prudent en WebP (chantier « projection », lot `medias-2`, `DEC-154`) : les PNG du
 * dossier sont devenus des WebP du même nom de base. Une clé déjà présente garde son image, sauf
 * si le fichier qu'elle désigne en médiathèque est **un PNG livré par le dépôt**, reconnu par son
 * empreinte (`empreintes-png.json` du dossier, toutes versions de l'historique git) : il est alors
 * remplacé par le WebP, par le même chemin qu'un envoi depuis l'administration. Le semis
 * ré-encode chaque image à l'enregistrement (retrait des métadonnées) : les octets changent, les
 * pixels non ; l'empreinte se compare donc sur les octets, puis sur les pixels RGBA décodés. Une
 * image retouchée ou téléversée à la main n'a aucune de ces empreintes : elle n'est jamais
 * touchée. L'ancien fichier reste dans la médiathèque, sans clé.
 *
 * Matières retouchées (30/12/2026) : un WebP du dépôt corrigé après coup (détourage, gravure trop
 * pâle, accent manquant) remplace celui de la médiathèque si ses octets ont une empreinte de
 * `empreintes-remplacees.json`, comme pour les scènes des mondes. Toute autre image est gardée.
 *
 * Le même passage pose les scènes des pages de Sélène refaites sans son visage
 * (`lib/glMediasScenesSeed.js`, `data/gl/medias-scenes/`, `DEC-171`) et les
 * scènes des mondes refaites (`data/gl/medias-mondes/`), puis ôte la bande blanche
 * des images de juin 2026 (`lib/glMediasBandesTrim.js`, `data/gl/medias-bandes/`).
 *
 * Non bloquant : un fichier illisible est journalisé et les suivants passent ; une erreur
 * générale est journalisée et le démarrage continue. Désactivable par
 * `GL_MEDIAS_TABLE_SEED=0` ; en `NODE_ENV=test`, il ne tourne que si
 * `GL_MEDIAS_TABLE_SEED=1` (comme la synchronisation des catalogues Tenir : les suites
 * appellent la fonction elles-mêmes, sur un dossier qu'elles choisissent).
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
  syncAssetManifests,
} = require('./mediaLibrary');
const {
  seedGlMediasScenes,
  seedGlMediasMondes,
  loadReplacedFingerprints,
} = require('./glMediasScenesSeed');
const { trimGlMediasBandes } = require('./glMediasBandesTrim');

const DEFAULT_DIR = path.join(__dirname, '..', 'data', 'gl', 'medias-table');
const SEEDABLE_FILE_RE = /\.(png|webp)$/i;
const FINGERPRINTS_FILE = 'empreintes-png.json';

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Empreintes des PNG livrés, par nom de base (`GL_icone_sac` → `{ fichiers, pixels }`).
 * Fichier absent ou illisible : aucune empreinte, donc aucun remplacement.
 */
function loadPngFingerprints(dir) {
  const byName = new Map();
  let doc = null;
  try {
    doc = JSON.parse(fs.readFileSync(path.join(dir, FINGERPRINTS_FILE), 'utf8'));
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      logger.warn({ err, dir }, 'Matières de la table : empreintes des PNG illisibles');
    }
    return byName;
  }
  for (const [name, versions] of Object.entries(doc?.images || {})) {
    if (!Array.isArray(versions)) continue;
    const entry = { fichiers: new Set(), pixels: new Set() };
    for (const v of versions) {
      if (typeof v?.fichier === 'string') entry.fichiers.add(v.fichier.toLowerCase());
      if (typeof v?.pixels === 'string') entry.pixels.add(v.pixels.toLowerCase());
    }
    byName.set(name, entry);
  }
  return byName;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Le fichier en médiathèque est-il un PNG livré (octets, sinon pixels décodés) ? Un fichier qui
 * n'est pas un PNG (le WebP déjà posé, au passage suivant) ne se décode même pas.
 */
async function matchesKnownPng(buffer, fingerprints) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  if (fingerprints.fichiers.has(sha256(buffer))) return true;
  if (!fingerprints.pixels.size) return false;
  const sharp = require('sharp');
  const raw = await sharp(buffer).ensureAlpha().raw().toBuffer();
  return fingerprints.pixels.has(sha256(raw));
}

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
 * @param {string} [options.scenesDir] Scènes des pages (défaut : `data/gl/medias-scenes/` quand
 *   `dir` n'est pas donné, aucune sinon).
 * @param {string} [options.mondesDir] Scènes des mondes (défaut : `data/gl/medias-mondes/` quand
 *   `dir` n'est pas donné, aucune sinon).
 * @param {{ file?: string, backupDir?: string }} [options.bandes] Relevé des bandes blanches
 *   (défaut : `data/gl/medias-bandes/` quand `dir` n'est pas donné, aucun sinon).
 * @param {boolean} [options.ignoreEnv] Ignore `GL_MEDIAS_TABLE_SEED` et `NODE_ENV` (tests).
 * @returns {Promise<{ disabled: boolean, inserted: string[], skipped: string[], failed: string[], replaced: string[], kept: string[], replaceFailed: string[], scenes: object|null, mondes: object|null, bandes: object|null, durationMs: number }>}
 */
function seedGlMediasTable(options = {}) {
  if (running) return running;
  running = runSeed(options).finally(() => {
    running = null;
  });
  return running;
}

async function runSeed(options = {}) {
  const bilan = {
    disabled: false,
    inserted: [],
    skipped: [],
    failed: [],
    replaced: [],
    kept: [],
    replaceFailed: [],
    retouched: [],
    scenes: null,
    mondes: null,
    bandes: null,
    durationMs: 0,
  };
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
    const fingerprints = files.length ? loadPngFingerprints(dir) : new Map();
    const retouches = files.length ? loadReplacedFingerprints(dir) : new Map();
    for (const fileName of files) {
      const stableKey = deriveMediaStableKey(fileName);
      if (!stableKey) continue;
      const existing = resolveMediaByStableKey(stableKey);
      if (existing) {
        if (await replaceIfRetouched({ dir, fileName, stableKey, existing, retouches, bilan })) {
          continue;
        }
        const known = /\.webp$/i.test(fileName)
          ? fingerprints.get(fileName.replace(/\.webp$/i, ''))
          : null;
        if (known && existing.relativePath) {
          await replaceIfKnownPng({ dir, fileName, stableKey, existing, known, bilan });
        } else {
          bilan.skipped.push(stableKey);
        }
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
    if (options.scenesDir || !options.dir) {
      try {
        bilan.scenes = await seedGlMediasScenes(options.scenesDir);
      } catch (err) {
        logger.warn({ err }, 'Scènes des pages de Sélène : semis ignoré');
      }
    }
    if (options.mondesDir || !options.dir) {
      try {
        bilan.mondes = await seedGlMediasMondes(options.mondesDir);
      } catch (err) {
        logger.warn({ err }, 'Scènes des mondes : semis ignoré');
      }
    }
    if (options.bandes || !options.dir) {
      try {
        bilan.bandes = await trimGlMediasBandes(options.bandes);
      } catch (err) {
        logger.warn({ err }, 'Bandes blanches : passage ignoré');
      }
    }
    const changements = [
      bilan.inserted,
      bilan.replaced,
      bilan.retouched,
      bilan.scenes?.inserted,
      bilan.scenes?.replaced,
      bilan.mondes?.inserted,
      bilan.mondes?.replaced,
      bilan.bandes?.trimmed,
    ];
    if (changements.some((cles) => cles?.length)) syncAssetManifests();
    bilan.durationMs = Date.now() - startedAt;
    if (bilan.replaced.length || bilan.kept.length || bilan.replaceFailed.length) {
      logger.info(
        {
          replaced: bilan.replaced.length,
          kept: bilan.kept.length,
          failed: bilan.replaceFailed.length,
          replacedKeys: bilan.replaced,
          failedKeys: bilan.replaceFailed,
        },
        'Matières de la table : remplacées en WebP',
      );
    }
    logger.info(
      {
        inserted: bilan.inserted.length,
        skipped: bilan.skipped.length,
        failed: bilan.failed.length,
        failedKeys: bilan.failed,
        retouchedKeys: bilan.retouched,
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

/**
 * Remplace une matière retouchée dans le dépôt, si la médiathèque sert encore la version d'avant.
 * L'ancien fichier reste, sans clé. Rend `true` quand l'image est remplacée.
 */
async function replaceIfRetouched({ dir, fileName, stableKey, existing, retouches, bilan }) {
  const known = retouches.get(stableKey);
  if (!known || !existing.relativePath) return false;
  try {
    const current = await fs.promises.readFile(path.join(UPLOADS_DIR, existing.relativePath));
    if (!known.has(sha256(current))) return false;
    const buffer = await fs.promises.readFile(path.join(dir, fileName));
    await saveMediaFromBuffer(buffer, null, fileName, { app: 'gl', skipManifestSync: true });
    bilan.retouched.push(stableKey);
    return true;
  } catch (err) {
    logger.warn(
      { err, fileName, stableKey, relativePath: existing.relativePath },
      'Matières de la table : retouche ignorée',
    );
    return false;
  }
}

/**
 * Remplace par le WebP du dépôt une clé dont le fichier en médiathèque est un PNG livré.
 * Toute autre image (retouchée, téléversée à la main) est gardée.
 */
async function replaceIfKnownPng({ dir, fileName, stableKey, existing, known, bilan }) {
  try {
    const current = await fs.promises.readFile(path.join(UPLOADS_DIR, existing.relativePath));
    if (!(await matchesKnownPng(current, known))) {
      bilan.kept.push(stableKey);
      return;
    }
    const buffer = await fs.promises.readFile(path.join(dir, fileName));
    await saveMediaFromBuffer(buffer, null, fileName, { app: 'gl', skipManifestSync: true });
    bilan.replaced.push(stableKey);
  } catch (err) {
    bilan.replaceFailed.push(stableKey);
    logger.warn(
      { err, fileName, stableKey, relativePath: existing.relativePath },
      'Matières de la table : remplacement en WebP ignoré',
    );
  }
}

module.exports = {
  seedGlMediasTable,
  loadPngFingerprints,
  isDisabledByEnv,
  listSeedableFiles,
  DEFAULT_DIR,
  FINGERPRINTS_FILE,
};
