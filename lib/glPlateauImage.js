'use strict';

/**
 * Rapport hauteur / largeur de la peinture d'un plateau (chantier « corrections visuelles »,
 * étape 1). Les zones de chasse et les cases sont en coordonnées normalisées (0-1) : sur une
 * peinture plus large que haute, un même écart vertical est plus court à l'œil. Qui compare des
 * distances « sur l'image » multiplie donc `dy` par ce rapport.
 *
 * L'image est celle que le plateau affiche (même ordre que `resolveGlBoardImageUrl`, côté écran) :
 * `gl_chapters.map_image_url`, sinon la peinture de convention de la médiathèque. Seul un fichier
 * de `uploads/` se lit ; tout le reste rend le rapport par défaut des peintures (1376 × 768).
 */

const fs = require('fs');
const path = require('path');
const logger = require('./logger');
const { UPLOADS_DIR } = require('./uploads');
const { loadMediaKeyIndex } = require('./glAssetManifest');
const { createSharpLoader } = require('./lazyModules');

const RAPPORT_DEFAUT = 768 / 1376;

const getSharp = createSharpLoader(
  'Module sharp indisponible : rapport du plateau par défaut (1376 × 768)',
);

/** Clé stable de la peinture d'un plateau (jumeau de `resolvePlateauBoardSlug`, côté écran). */
function clePeinture(plateau, index = {}) {
  const n = Number(plateau);
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  const estImage = (cle) =>
    !String(index[cle]?.relativePath || '')
      .replace(/\\/g, '/')
      .includes('/audio/');
  const cles = Object.keys(index).filter(estImage);
  if (cles.includes(`plateau-${n}_fond`)) return `plateau-${n}_fond`;
  return (
    cles.filter((c) => c.startsWith(`plateau-${n}_`) && !c.includes('_variante')).sort()[0] || null
  );
}

/** Chemin sur disque de la peinture d'un chapitre, ou `null` (jamais hors de `uploads/`). */
function fichierDuPlateau({ mapImageUrl = null, plateau = null } = {}, index = null) {
  const dansUploads = (relatif) => {
    const abs = path.resolve(UPLOADS_DIR, relatif);
    return abs.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(abs) ? abs : null;
  };
  const url = String(mapImageUrl || '').split(/[?#]/)[0];
  if (url.startsWith('/uploads/')) {
    let relatif = url.slice('/uploads/'.length);
    try {
      relatif = decodeURIComponent(relatif);
    } catch (_) {
      /* adresse mal encodée : telle quelle */
    }
    const direct = dansUploads(relatif);
    if (direct) return direct;
  } else if (url) {
    return null;
  }
  const cles = index || loadMediaKeyIndex();
  const cle = clePeinture(plateau, cles);
  const relatif = cle ? String(cles[cle]?.relativePath || '') : '';
  return relatif ? dansUploads(relatif) : null;
}

/** Rapports déjà lus, par fichier et date de modification (une peinture par plateau). */
const memoire = new Map();

/**
 * @param {{ mapImageUrl?: string|null, plateau?: number|null }} chapitre
 * @returns {Promise<number>} hauteur / largeur, `RAPPORT_DEFAUT` si l'image ne se lit pas
 */
async function rapportDuPlateau(chapitre = {}) {
  try {
    const fichier = fichierDuPlateau(chapitre);
    if (!fichier) return RAPPORT_DEFAUT;
    const cle = `${fichier}:${fs.statSync(fichier).mtimeMs}`;
    if (memoire.has(cle)) return memoire.get(cle);
    const sharp = getSharp();
    if (!sharp) return RAPPORT_DEFAUT;
    const { width, height } = await sharp(fichier).metadata();
    const rapport = width > 1 && height > 1 ? height / width : RAPPORT_DEFAUT;
    if (memoire.size > 50) memoire.clear();
    memoire.set(cle, rapport);
    return rapport;
  } catch (err) {
    logger.warn({ err, plateau: chapitre?.plateau }, 'Rapport du plateau illisible');
    return RAPPORT_DEFAUT;
  }
}

module.exports = { RAPPORT_DEFAUT, clePeinture, fichierDuPlateau, rapportDuPlateau };
