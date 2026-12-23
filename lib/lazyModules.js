'use strict';

/**
 * Chargement au premier besoin des dépendances lourdes (audit charge serveur, piste 1) : rien
 * au démarrage. `sharp` seul coûte ~+23 Mo de RSS.
 */

const logger = require('./logger');

/**
 * Fabrique le chargeur de `sharp` d'un module. `sharp` est optionnel : sans binaires (hébergeur),
 * le chargeur rend `null`, écrit **une fois** l'avertissement du module — sa conséquence n'est pas
 * la même partout : vignette absente ici, image refusée là — et ne retente plus.
 *
 * L'état est propre à chaque chargeur : `simulateUnavailable` (tests) n'en touche qu'un.
 *
 * @param {string} unavailableMessage message du `logger.warn` si le chargement échoue
 * @returns {(() => (Function|null)) & { simulateUnavailable: (unavailable: boolean) => void }}
 */
function createSharpLoader(unavailableMessage) {
  let sharpLazy = null;
  let sharpLoadFailed = false;
  function getSharp() {
    if (sharpLazy) return sharpLazy;
    if (sharpLoadFailed) return null;
    try {
      sharpLazy = require('sharp');
    } catch (err) {
      sharpLoadFailed = true;
      logger.warn({ err }, unavailableMessage);
    }
    return sharpLazy;
  }
  /** Tests seulement : simule l'absence de `sharp` (`true`) ou la rétablit (`false`). */
  getSharp.simulateUnavailable = function simulateUnavailable(unavailable) {
    if (unavailable) sharpLazy = null;
    sharpLoadFailed = !!unavailable;
  };
  return getSharp;
}

let AdmZipLazy = null;
/** `adm-zip`, chargé à la première archive lue ou écrite. */
function getAdmZip() {
  if (!AdmZipLazy) AdmZipLazy = require('adm-zip');
  return AdmZipLazy;
}

module.exports = { createSharpLoader, getAdmZip };
