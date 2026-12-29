'use strict';

/**
 * Adresses d'une image distante à essayer dans l'ordre, la vignette Wikimedia d'abord.
 * Commun à ForetMap (photo d'une question de quiz) et à G&L (`lib/glSpeciesPhoto.js`).
 */

const WIKIMEDIA_RE =
  /^\/wikipedia\/([\w-]+)\/(?:thumb\/)?([0-9a-f])\/([0-9a-f]{2})\/([^/]+)(?:\/[^/]+)?$/i;

/**
 * La vignette Wikimedia à la bonne largeur, puis la source telle qu'enregistrée, puis
 * l'original (un original plus petit que la vignette échoue en 400). Même forme que
 * `wikimediaThumbUrl` (`src/shared/privacy/externalAssets.js`). Adresse hors `https:` : liste vide.
 */
function adressesImageDistante(photoUrl, largeur) {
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

module.exports = { adressesImageDistante };
