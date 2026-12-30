import { importerAvecReprise } from './importerAvecReprise.js';

/**
 * QR code d'une adresse, en image à imprimer (`data:`), dessiné sur l'appareil : aucun service
 * extérieur ne voit l'adresse. `qrcode` (MIT, https://github.com/soldair/node-qrcode) est chargé
 * à la demande. Feuille de la classe (Gnomes & Licornes) et feuille d'un groupe (ForetMap).
 * @param {string} url
 * @returns {Promise<string>}
 */
export async function qrCodeDataUrl(url) {
  const { default: QRCode } = await importerAvecReprise(() => import('qrcode'));
  return QRCode.toDataURL(url, { margin: 1, width: 640 });
}
