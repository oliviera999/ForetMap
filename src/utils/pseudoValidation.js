/**
 * Règles communes du pseudo utilisateur (ForetMap + G&L).
 * Aligné sur `users.pseudo` VARCHAR(50) et les usernames Moodle / scolaire
 * (points, tirets, underscores, plus, lettres accentuées).
 *
 * Source de vérité : ce module ESM. Miroir CJS `lib/shared/pseudo.js`, généré par
 * `npm run sync:shared-cores` (enchaîné par le build) pour l'API sans dossier `src/`.
 */

export const PSEUDO_MIN_LEN = 3;
export const PSEUDO_MAX_LEN = 50;

/** Lettres (Unicode), chiffres, et . _ - + — pas d’espace ni de @ (confusion e-mail). */
export const PSEUDO_RE = /^[\p{L}\p{N}._+-]{3,50}$/u;

export const PSEUDO_INVALID_MSG =
  'Pseudo invalide (3-50 caractères : lettres — y compris accentuées —, chiffres, . _ - +)';

export function isValidPseudo(value) {
  return typeof value === 'string' && PSEUDO_RE.test(value);
}

/**
 * Dérive un candidat de pseudo depuis un username Moodle ou un libellé libre :
 * conserve `.` `_` `-` `+`, retire le reste (espaces, ponctuation), borne la longueur.
 * (Utilisée par le serveur — import Moodle ; sans usage côté front.)
 */
export function sanitizePseudoBase(value, maxLength = PSEUDO_MAX_LEN) {
  const limit = Number.isFinite(maxLength) && maxLength > 0 ? maxLength : PSEUDO_MAX_LEN;
  const cleaned = String(value || '')
    .normalize('NFC')
    .trim()
    .replace(/[^\p{L}\p{N}._+-]+/gu, '')
    .slice(0, limit);
  return cleaned;
}
