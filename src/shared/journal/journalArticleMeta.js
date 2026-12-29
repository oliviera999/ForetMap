import { formatDateTime } from '../utils/formatDateTime.js';

/** Article gardé sur l'appareil (`journalDraftQueue.js`) : ce que l'élève doit savoir. */
export function draftStatusLine(article) {
  if (!article?.local) return null;
  return article.offlineError
    ? `Pas encore envoyé : ${article.offlineError}`
    : 'Gardé sur l’appareil — partira tout seul au retour du réseau';
}

/** Avis après l'envoi des brouillons, au retour du réseau. */
export const draftsSent = (count) =>
  count > 1
    ? `${count} articles écrits sans réseau sont envoyés ✓`
    : 'Ton article écrit sans réseau est envoyé ✓';

/** Sur le serveur : épinglable. Un brouillon ou un article encore vide ne l'est pas. */
export const isArticleOnServer = (article) => !article.local && !article.unsaved;

/**
 * Ligne de métadonnées allégée pour l’éditeur d’article (élève / joueur).
 * Une date principale ; compteur caractères seulement près de la limite.
 *
 * @param {object} params
 * @param {string|null} [params.updatedAt]
 * @param {string|null} [params.createdAt]
 * @param {number} [params.maxChars=0]
 * @param {number} [params.charCount=0]
 * @param {string|null} [params.placeLabel] lieu de l'article, quand l'élève ne le choisit pas
 * @returns {string[]}
 */
export function buildEditorMetaParts({
  updatedAt = null,
  createdAt = null,
  maxChars = 0,
  charCount = 0,
  placeLabel = null,
}) {
  const parts = [];
  const primary = updatedAt || createdAt;
  if (primary) parts.push(formatDateTime(primary));
  if (placeLabel) parts.push(String(placeLabel));
  if (maxChars > 0) {
    const near = charCount >= Math.floor(maxChars * 0.85);
    if (near || charCount > maxChars) {
      parts.push(`${charCount} / ${maxChars} caractères`);
    }
  }
  return parts;
}
