'use strict';

/**
 * Vignette d'une fiche espèce pour un petit affichage (pastille du réseau trophique) : la photo
 * que montre la tuile du catalogue (`photo`, puis `photo_species`), en petit, avec son crédit.
 *
 * L'image d'origine n'est jamais rendue : une photo dont on ne sait pas déduire la vignette laisse
 * la place à l'emoji. Une photo proposée, pas encore validée, non plus : une pastille ne peut pas
 * dire « à valider » comme le fait le catalogue.
 */

const { publicUploadThumbRelativePath } = require('../imageThumb');
const { adressesWikimedia } = require('../shared/wikimediaThumb');
const { resolvePlantPhotos } = require('./plantPhotos');
const {
  listPhotoRowsForPlants,
  listPhotoColumnsForPlants,
  defaultDb,
} = require('./speciesRepository');

/** Emplacements lus, dans l'ordre (`BIODIV_HERO_PHOTO_KEYS` côté client). */
const THUMB_KINDS = Object.freeze(['photo', 'photo_species']);
/** Largeur demandée à Wikimedia : une largeur standard, nette pour une pastille de 36 px. */
const THUMB_WIDTH = 120;

const COMMONS_FILE_RE = /^\/wiki\/(?:Special:FilePath\/|File:)([^/]+)$/i;
const INATURALIST_RE = /^(\/photos\/\d+\/)[a-z]+(\.\w+)$/i;

/** Adresse de la vignette d'une photo de fiche, ou `null` si aucune ne se déduit. */
function plantPhotoThumbUrl(photoUrl) {
  const source = String(photoUrl || '').trim();
  if (source.startsWith('/uploads/')) {
    const relatif = publicUploadThumbRelativePath(source.slice('/uploads/'.length));
    return relatif ? `/uploads/${relatif}` : null;
  }
  const wikimedia = adressesWikimedia(source, THUMB_WIDTH);
  if (wikimedia) return wikimedia.vignette;
  let url;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const hote = url.hostname.toLowerCase();
  if (hote === 'commons.wikimedia.org') {
    const fichier = COMMONS_FILE_RE.exec(url.pathname)?.[1];
    return fichier
      ? `https://commons.wikimedia.org/wiki/Special:FilePath/${fichier}?width=${THUMB_WIDTH}`
      : null;
  }
  // iNaturalist range ses tailles côte à côte : `small` fait 240 px au plus.
  if (hote === 'inaturalist-open-data.s3.amazonaws.com' || hote === 'static.inaturalist.org') {
    const morceaux = INATURALIST_RE.exec(url.pathname);
    return morceaux ? `https://${hote}${morceaux[1]}small${morceaux[2]}` : null;
  }
  return null;
}

/**
 * Première vignette utilisable d'une fiche.
 * @param {object[]} photos photos résolues (`resolvePlantPhotos`)
 * @returns {{ photo: string, credit: string|null }|null} `credit` : « auteur · licence »
 */
function plantThumb(photos) {
  for (const kind of THUMB_KINDS) {
    for (const p of photos || []) {
      const vignette = p.kind === kind && p.confirmed ? plantPhotoThumbUrl(p.url) : null;
      if (!vignette) continue;
      const credit = [p.credit, p.licence]
        .map((v) => String(v || '').trim())
        .filter(Boolean)
        .join(' · ');
      return { photo: vignette, credit: credit || null };
    }
  }
  return null;
}

/**
 * Vignettes de plusieurs fiches, en deux requêtes quel que soit leur nombre.
 * @param {Array<number|null>} plantIds
 * @returns {Promise<Map<number, { photo: string, credit: string|null }>>}
 */
async function loadPlantThumbs(plantIds, dbx = defaultDb) {
  const ids = [...new Set(plantIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  const [colonnes, lignes] = await Promise.all([
    listPhotoColumnsForPlants(ids, dbx),
    listPhotoRowsForPlants(ids, dbx),
  ]);
  const parFiche = new Map();
  for (const ligne of lignes) {
    const id = Number(ligne.plant_id);
    if (!parFiche.has(id)) parFiche.set(id, []);
    parFiche.get(id).push(ligne);
  }
  const vignettes = new Map();
  for (const fiche of colonnes) {
    const id = Number(fiche.id);
    const vignette = plantThumb(resolvePlantPhotos(fiche, parFiche.get(id)).photos);
    if (vignette) vignettes.set(id, vignette);
  }
  return vignettes;
}

module.exports = { plantPhotoThumbUrl, plantThumb, loadPlantThumbs };
