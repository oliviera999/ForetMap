'use strict';

/**
 * Photos des espèces G&L : la copie locale (`gl_species.photo_locale`, migration 422) écrite par
 * `scripts/gl-rapatrier-photos.js`, et l'adresse de la vignette Wikimedia à rapatrier.
 *
 * `photo_locale` vaut `/uploads/gl_species/SP0001.webp?s=<empreinte de photo_url>`. L'empreinte
 * attache la copie à sa source : si `photo_url` change (fiche corrigée, import), la copie n'est
 * plus servie — le crédit affiché reste toujours celui de l'image montrée — et le script la refait.
 */

const crypto = require('node:crypto');

/** Dossier public sous `uploads/` (contenu pédagogique : aucune photo d'élève). */
const DOSSIER_PHOTOS = 'gl_species';
/** Largeur des copies : une largeur que Wikimedia sert sans rendu à la demande. */
const LARGEUR_PHOTO = 500;

const CODE_ESPECE_RE = /^[A-Za-z0-9_-]{1,32}$/;

function empreinteSource(photoUrl) {
  return crypto
    .createHash('sha256')
    .update(String(photoUrl || '').trim())
    .digest('hex')
    .slice(0, 10);
}

/** Chemin relatif sous `uploads/`, ou `null` si le code ne peut pas nommer un fichier. */
function cheminRelatifPhoto(speciesCode) {
  const code = String(speciesCode || '').trim();
  return CODE_ESPECE_RE.test(code) ? `${DOSSIER_PHOTOS}/${code}.webp` : null;
}

/** Valeur à écrire dans `photo_locale` pour une espèce et sa source. */
function valeurPhotoLocale(speciesCode, photoUrl) {
  const relatif = cheminRelatifPhoto(speciesCode);
  if (!relatif || !String(photoUrl || '').trim()) return null;
  return `/uploads/${relatif}?s=${empreinteSource(photoUrl)}`;
}

/** Copie locale à servir : celle de la source actuelle, sinon `null`. */
function photoLocaleAJour({ photo_locale: locale, photo_url: source } = {}) {
  const texte = String(locale || '').trim();
  if (!texte || !String(source || '').trim()) return null;
  return texte.endsWith(`?s=${empreinteSource(source)}`) ? texte : null;
}

/** Ligne d'espèce prête à servir : `photo_locale` à jour ou `null`. */
function avecPhotoLocale(row) {
  return row ? { ...row, photo_locale: photoLocaleAJour(row) } : row;
}

/** Adresse à afficher là où l'écran ne reçoit qu'une image : la copie, sinon la source. */
function photoAAfficher(row) {
  return photoLocaleAJour(row) || String(row?.photo_url || '').trim() || null;
}

const WIKIMEDIA_RE =
  /^\/wikipedia\/([\w-]+)\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/]+)(?:\/[^/]+)?$/i;

/**
 * Adresses à essayer, dans l'ordre : la vignette Wikimedia à la bonne largeur, puis la source
 * telle qu'enregistrée, puis l'original (un original plus petit que la vignette échoue en 400).
 * Même forme que `wikimediaThumbUrl` (`src/shared/privacy/externalAssets.js`).
 */
function adressesARapatrier(photoUrl, largeur = LARGEUR_PHOTO) {
  const source = String(photoUrl || '').trim();
  let url;
  try {
    url = new URL(source);
  } catch {
    return [];
  }
  if (url.protocol !== 'https:') return [];
  const morceaux =
    url.hostname.toLowerCase() === 'upload.wikimedia.org' ? WIKIMEDIA_RE.exec(url.pathname) : null;
  if (!morceaux) return [source];
  const [, projet, a, ab, fichier] = morceaux;
  const suffixe = /\.svg$/i.test(fichier) ? '.png' : /\.(tiff?|pdf)$/i.test(fichier) ? '.jpg' : '';
  const base = `https://upload.wikimedia.org/wikipedia/${projet}`;
  return [
    ...new Set([
      `${base}/thumb/${a}/${ab}/${fichier}/${largeur}px-${fichier}${suffixe}`,
      source,
      `${base}/${a}/${ab}/${fichier}`,
    ]),
  ];
}

module.exports = {
  DOSSIER_PHOTOS,
  LARGEUR_PHOTO,
  empreinteSource,
  cheminRelatifPhoto,
  valeurPhotoLocale,
  photoLocaleAJour,
  avecPhotoLocale,
  photoAAfficher,
  adressesARapatrier,
};
