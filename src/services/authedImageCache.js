import { getAuthToken } from './api';
import { createAuthedImages } from '../shared/media/authedImages.jsx';

/** Images ForêtMap lues avec le jeton de session : carnet, observations, rapports de tâche. */
const PROTECTED_PREFIXES = [
  '/api/user-journal/assets/',
  '/uploads/user-journal/',
  '/uploads/observations/',
];

export const {
  AuthedImage,
  useAuthedHtmlImages,
  resetForTests: resetAuthedImageCacheForTests,
  sizeForTests: authedImageCacheSizeForTests,
} = createAuthedImages({
  getToken: () => getAuthToken(),
  isProtectedSrc: (src) => PROTECTED_PREFIXES.some((prefix) => src.startsWith(prefix)),
});
