/**
 * Ce que l'appareil retient d'une page (chantier « pages », lot feuille-1) : qu'elle a déjà été
 * dénouée ici, et le choix « Lire en plus simple ». Aucune donnée d'élève : un identifiant de
 * session et le code de la page. Stockage indisponible (navigation privée, quota) : la page se
 * lit pareil, rien n'est retenu.
 */

const CLE_DENOUEES = 'gl_pages_denouees';
const CLE_SIMPLE = 'gl_page_en_plus_simple';
/** Au-delà, les plus anciennes s'oublient (une page oubliée se dénoue une fois de plus). */
const DENOUEES_MAX = 400;

function lire(cle) {
  try {
    return window.localStorage.getItem(cle);
  } catch (_) {
    return null;
  }
}

function ecrire(cle, valeur) {
  try {
    window.localStorage.setItem(cle, valeur);
  } catch (_) {
    /* stockage indisponible */
  }
}

function denouees() {
  try {
    const liste = JSON.parse(lire(CLE_DENOUEES) || '[]');
    return Array.isArray(liste) ? liste : [];
  } catch (_) {
    return [];
  }
}

/** Un compte retient pour l'élève ; une tablette, pour l'équipe qui la tient. */
function cleDe(auth, code) {
  const qui =
    auth?.userType === 'gl_player' ? `eleve-${auth.userId}` : `equipe-${auth?.teamId ?? 'aucune'}`;
  return `${qui}:${code}`;
}

/** Cette session a-t-elle déjà dénoué cette page, sur cet appareil ? */
export function pageDejaDenouee(auth, code) {
  return !!code && denouees().includes(cleDe(auth, code));
}

export function retenirPageDenouee(auth, code) {
  if (!code || pageDejaDenouee(auth, code)) return;
  ecrire(CLE_DENOUEES, JSON.stringify([...denouees(), cleDe(auth, code)].slice(-DENOUEES_MAX)));
}

export const lirePlusSimple = () => lire(CLE_SIMPLE) === '1';
export const retenirPlusSimple = (simple) => ecrire(CLE_SIMPLE, simple ? '1' : '0');
