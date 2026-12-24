'use strict';

/**
 * Bande blanche des images de juin 2026 (G&L). Module frère de `lib/glMediasScenesSeed.js`,
 * appelé comme lui par `lib/glMediasTableSeed.js`, au démarrage du serveur et à chaque migration.
 *
 * Constat du 24/12/2026 : 113 JPEG de la médiathèque de prod portent, dans le fichier même, une
 * bande blanche à droite et en bas. `data/gl/medias-bandes/bandes-blanches.json` donne, par clé
 * stable, l'empreinte des octets servis, les dimensions, les pixels à ôter et le geste :
 * - `rognage` : les pixels sont coupés ;
 * - `transparence` (les plateaux) : mêmes dimensions, la bande devient transparente. Un plateau ne
 *   se rogne jamais : ses cases, ses zones et le voile sont en pourcentage de l'image.
 *
 * Une image dont l'empreinte ne correspond pas (changée à la main, ou déjà traitée) n'est jamais
 * touchée : c'est aussi ce qui rend le passage idempotent. Le remplacement suit le chemin d'un
 * envoi depuis l'administration (vignette, `_keys.json`, manifestes). L'original est d'abord copié
 * hors du dossier public ; sans copie, pas de remplacement.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');
const { UPLOADS_DIR } = require('./uploads');
const { saveMediaFromBuffer, resolveMediaByStableKey } = require('./mediaLibrary');

const BANDES_FILE = path.join(
  __dirname,
  '..',
  'data',
  'gl',
  'medias-bandes',
  'bandes-blanches.json',
);
const BACKUP_DIR = path.join(__dirname, '..', 'backups', 'gl-medias-bandes');
const WEBP_OPTIONS = { quality: 85 };

/**
 * Lit le relevé. Une ligne mal formée est écartée : mieux vaut laisser une bande que mal couper.
 * @returns {Map<string, { sha256: string, width: number, height: number, right: number, bottom: number, geste: 'rognage'|'transparence' }>}
 */
function loadBandes(file = BANDES_FILE) {
  const byKey = new Map();
  let doc = null;
  try {
    doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err?.code !== 'ENOENT') logger.warn({ err, file }, 'Bandes blanches : relevé illisible');
    return byKey;
  }
  for (const [key, row] of Object.entries(doc?.images || {})) {
    const [hash, width, height, right, bottom, geste] = Array.isArray(row) ? row : [];
    const valide =
      /^[0-9a-f]{64}$/i.test(String(hash)) &&
      [width, height, right, bottom].every((n) => Number.isInteger(n) && n >= 0) &&
      right < width &&
      bottom < height &&
      right + bottom > 0 &&
      (geste === 'rognage' || geste === 'transparence');
    if (valide) {
      byKey.set(key, { sha256: String(hash).toLowerCase(), width, height, right, bottom, geste });
    } else {
      logger.warn({ stableKey: key }, 'Bandes blanches : ligne du relevé écartée');
    }
  }
  return byKey;
}

/** L'image sans sa bande, en WebP. Lève si ses dimensions ne sont pas celles du relevé. */
async function retirerBande(buffer, bande) {
  const sharp = require('sharp');
  const { width, height, right, bottom, geste } = bande;
  const meta = await sharp(buffer).metadata();
  if (meta.width !== width || meta.height !== height) {
    throw new Error(`dimensions ${meta.width} × ${meta.height}, attendues : ${width} × ${height}`);
  }
  if (geste === 'rognage') {
    return sharp(buffer)
      .extract({ left: 0, top: 0, width: width - right, height: height - bottom })
      .webp(WEBP_OPTIONS)
      .toBuffer();
  }
  const { data, info } = await sharp(buffer)
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let y = 0; y < height; y += 1) {
    const debut = y >= height - bottom ? 0 : width - right;
    for (let x = debut; x < width; x += 1) data[(y * width + x) * info.channels + 3] = 0;
  }
  return sharp(data, { raw: { width, height, channels: info.channels } })
    .webp(WEBP_OPTIONS)
    .toBuffer();
}

async function trimOne({ stableKey, bande, backupDir, bilan }) {
  const existing = resolveMediaByStableKey(stableKey);
  if (!existing?.relativePath) {
    bilan.missing.push(stableKey);
    return;
  }
  const current = await fs.promises.readFile(path.join(UPLOADS_DIR, existing.relativePath));
  if (crypto.createHash('sha256').update(current).digest('hex') !== bande.sha256) {
    bilan.kept.push(stableKey);
    return;
  }
  const trimmed = await retirerBande(current, bande);
  await fs.promises.mkdir(backupDir, { recursive: true });
  const extension = path.extname(existing.relativePath) || '.jpg';
  await fs.promises.writeFile(path.join(backupDir, `${stableKey}${extension}`), current);
  // Manifestes resynchronisés une seule fois, par l'appelant.
  await saveMediaFromBuffer(trimmed, null, `${stableKey}.webp`, {
    app: 'gl',
    stableKey,
    skipManifestSync: true,
  });
  bilan.trimmed.push(stableKey);
}

/**
 * @param {{ file?: string, backupDir?: string }} [options]
 * @returns {Promise<{ trimmed: string[], kept: string[], missing: string[], failed: string[] }>}
 */
async function trimGlMediasBandes({ file = BANDES_FILE, backupDir = BACKUP_DIR } = {}) {
  const bilan = { trimmed: [], kept: [], missing: [], failed: [] };
  for (const [stableKey, bande] of loadBandes(file)) {
    try {
      await trimOne({ stableKey, bande, backupDir, bilan });
    } catch (err) {
      bilan.failed.push(stableKey);
      logger.warn({ err, stableKey }, 'Bandes blanches : image laissée telle quelle');
    }
  }
  if (bilan.trimmed.length || bilan.failed.length) {
    logger.info(
      {
        trimmed: bilan.trimmed.length,
        kept: bilan.kept.length,
        missing: bilan.missing.length,
        failed: bilan.failed.length,
        failedKeys: bilan.failed,
      },
      'Bandes blanches des images de la médiathèque',
    );
  }
  return bilan;
}

module.exports = { trimGlMediasBandes, loadBandes, retirerBande, BANDES_FILE, BACKUP_DIR };
