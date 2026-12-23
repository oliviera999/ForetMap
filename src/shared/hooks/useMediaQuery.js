import { useEffect, useState } from 'react';

/**
 * Suit une media query CSS (partagé ForetMap + GL).
 *
 * Juste dès le premier rendu : un téléphone n'affiche pas un instant la mise en page
 * d'ordinateur (repris de `useGlCompactNav`, audit shared du 20/12/2026). Un environnement
 * sans `matchMedia` (tests, rendu hors navigateur) rend `false` plutôt que de lever.
 *
 * @param {string} query media query (ex. `(max-width: 480px)`)
 * @returns {boolean}
 */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query)?.matches),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia(query);
    const apply = () => setMatches(Boolean(mq.matches));
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [query]);

  return matches;
}
