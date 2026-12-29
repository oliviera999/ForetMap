import { getGlToken } from './apiGL.js';
import { createAuthedImages } from '../../shared/media/authedImages.jsx';

/**
 * Illustrations de « Mon journal », lues par la route authentifiée avec le jeton G&L. L'ancienne
 * forme `/uploads/gl-player-journal/…` ne reste que dans un texte dont l'image a été supprimée :
 * elle est reconnue pour être retirée de l'affichage.
 */
const PROTECTED_PREFIXES = ['/api/gl/player-journal/assets/', '/uploads/gl-player-journal/'];

export const {
  AuthedImage: GLJournalImage,
  useAuthedHtmlImages: useGlJournalHtmlImages,
  resetForTests: resetGlJournalImagesForTests,
} = createAuthedImages({
  getToken: () => getGlToken(),
  isProtectedSrc: (src) => PROTECTED_PREFIXES.some((prefix) => src.startsWith(prefix)),
});
