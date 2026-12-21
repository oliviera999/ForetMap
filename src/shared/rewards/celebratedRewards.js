/**
 * Clés de badges déjà célébrées pendant la vie de la page, **tous écrans confondus** — module
 * pur (sans React), pour que les services de session puissent le vider sans charger de hook.
 *
 * L'accueil de l'application et « Mes badges » peuvent recevoir les mêmes badges non vus
 * avant que `seen_at` soit posé ; un badge n'est fêté qu'une fois. Les clés (`tasks.1`…) ne
 * portent pas l'identité du compte : l'ensemble est vidé à chaque déconnexion ou changement de
 * compte (`clearStoredSession`, `saveStoredSession` côté ForetMap ; `clearGlSession`,
 * `saveGlSession` côté Gnomes & Licornes). Sans cela, sur une tablette partagée, l'élève
 * suivant ne voyait jamais la célébration d'un badge déjà fêté pour le précédent — la page
 * n'est pas rechargée à la déconnexion.
 */
const celebratedKeys = new Set();

/** Ce badge a-t-il déjà été fêté dans la page ? */
export function isRewardCelebrated(key) {
  return celebratedKeys.has(key);
}

/**
 * Marque des badges comme déjà fêtés dans la page.
 * @param {string[]} keys
 */
export function markRewardsCelebrated(keys) {
  for (const key of Array.isArray(keys) ? keys : []) {
    if (key) celebratedKeys.add(key);
  }
}

/** Oublie les badges fêtés (déconnexion, changement de compte, tests). */
export function resetCelebratedRewards() {
  celebratedKeys.clear();
}
