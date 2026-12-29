'use strict';

/**
 * Vignette d'une image Wikimedia, sans la télécharger : l'adresse se déduit de celle du fichier.
 * Même forme que `wikimediaThumbUrl` (`src/shared/privacy/externalAssets.js`). Largeurs servies
 * sans rendu à la demande : 120, 250, 330, 500, 960, 1280, 1920.
 */

const WIKIMEDIA_RE =
  /^\/wikipedia\/([\w-]+)\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/]+)(?:\/[^/]+)?$/i;

/**
 * @param {string} imageUrl adresse `https://upload.wikimedia.org/…` (fichier ou vignette)
 * @param {number} largeur
 * @returns {{ vignette: string, original: string }|null} `null` pour toute autre adresse
 */
function adressesWikimedia(imageUrl, largeur) {
  let url;
  try {
    url = new URL(String(imageUrl || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'upload.wikimedia.org') {
    return null;
  }
  const morceaux = WIKIMEDIA_RE.exec(url.pathname);
  if (!morceaux) return null;
  const [, projet, a, ab, fichier] = morceaux;
  // Les vignettes d'un SVG, d'un TIFF ou d'un PDF sont rendues en PNG / JPEG.
  const suffixe = /\.svg$/i.test(fichier) ? '.png' : /\.(tiff?|pdf)$/i.test(fichier) ? '.jpg' : '';
  const base = `https://upload.wikimedia.org/wikipedia/${projet}`;
  return {
    vignette: `${base}/thumb/${a}/${ab}/${fichier}/${largeur}px-${fichier}${suffixe}`,
    original: `${base}/${a}/${ab}/${fichier}`,
  };
}

module.exports = { adressesWikimedia };
