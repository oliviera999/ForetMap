'use strict';

/**
 * Garde commune des archives ZIP reçues (audit sécurité du 30/09/2026, AP9 — bombe ZIP).
 *
 * Trois lecteurs l'utilisent : packs mascotte (`mascotPackArchive.js`), bibliothèque de contenus
 * G&L (`contentLibraryBulk.js`) et classeurs (`spreadsheet.js`). Le contrôle était recopié, et la
 * bibliothèque l'avait manqué : une archive de 612 ko prenait 1,2 Go avant d'être refusée
 * (audit du 26/12/2026).
 */

/**
 * Total des tailles décompressées **déclarées** par le répertoire central, sans rien
 * décompresser. `NaN` si une entrée n'en déclare pas une valide.
 *
 * `adm-zip` borne ensuite chaque décompression à la taille déclarée : un en-tête qui ment ne
 * permet pas de dépasser ce total.
 * @param {Array<{ header?: { size?: number } }>} entries
 * @returns {number}
 */
function declaredUncompressedBytes(entries) {
  let total = 0;
  for (const entry of entries) {
    const declared = Number(entry?.header?.size);
    if (!Number.isFinite(declared) || declared < 0) return NaN;
    total += declared;
  }
  return total;
}

/**
 * Contenu d'une entrée, ou `null` si elle est illisible ou ne fait pas la taille déclarée
 * (en-tête falsifié). À n'appeler qu'après le contrôle du total déclaré.
 * @param {{ header: { size: number }, getData: () => Buffer }} entry
 * @returns {Buffer|null}
 */
function readZipEntry(entry) {
  let data;
  try {
    data = entry.getData();
  } catch {
    return null;
  }
  return data.length === Number(entry.header.size) ? data : null;
}

module.exports = { declaredUncompressedBytes, readZipEntry };
