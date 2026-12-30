/**
 * Helpers purs du formulaire biodiversité — extraits de `foretmap-views.jsx` (O6).
 *
 * Choix du nom vernaculaire (heuristique « plutôt français »), clé de pré-saisie photo, et recherche
 * de la première photo « héro » exploitable d'une fiche. Logique sinon noyée dans le JSX, isolée et testée.
 */
import { parseLinkCandidates } from './plantFormValues.js';
import {
  isHttpLink,
  isLocalUploadsPath,
  isLikelyDirectImageUrl,
  commonsFilePageToDisplaySrc,
  parseCommonsCategoryFromUrl,
} from './plantSourceLinks.js';

export { pickPlantnetVernacularName } from '../shared/biodiv/plantnetIdentify.js';

/** Champs candidats pour la vignette « photo principale » sous la description (ordre de priorité). */
export const BIODIV_HERO_PHOTO_KEYS = ['photo', 'photo_species'];

/** Clé stable d'un emplacement de pré-saisie photo : `field:idx`. */
export function prefillPhotoSlotKey(field, idx) {
  return `${String(field).trim()}:${Number(idx)}`;
}

/**
 * Première photo « héro » exploitable d'une fiche (champs `photo`/`photo_species`) :
 * image directe, page fichier Commons (→ src), ou catégorie Commons (→ aperçu). `null` si aucune.
 */
export function findFirstBiodivHeroPhotoCandidate(plant) {
  for (const key of BIODIV_HERO_PHOTO_KEYS) {
    const entries = parseLinkCandidates(plant[key]).filter(
      (e) => isHttpLink(e) || isLocalUploadsPath(e),
    );
    for (const entry of entries) {
      // `entry` / `field` : lien et emplacement d'origine, pour retrouver l'attribution de la
      // photo affichée (migration 303).
      if (isLikelyDirectImageUrl(entry)) return { kind: 'direct', src: entry, entry, field: key };
      const fileSrc = commonsFilePageToDisplaySrc(entry);
      if (fileSrc) return { kind: 'direct', src: fileSrc, entry, field: key };
      if (parseCommonsCategoryFromUrl(entry)) {
        return { kind: 'category', categoryUrl: entry, entry, field: key };
      }
    }
  }
  return null;
}
