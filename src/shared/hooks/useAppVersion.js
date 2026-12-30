import { useEffect, useState } from 'react';

/**
 * Version SemVer exposée par `GET /api/version` (package.json), `null` tant qu'elle est inconnue
 * et en cas d'échec. Chaque application passe son client HTTP (`api`, `apiGL`) : shared ne
 * choisit pas la cible, et Gnomes & Licornes ne charge pas celui de ForetMap pour un numéro.
 *
 * @param {(path: string) => Promise<{ version?: string }>} request fonction stable d'un rendu à
 *   l'autre
 * @returns {string|null}
 */
export function useAppVersion(request) {
  const [appVersion, setAppVersion] = useState(null);

  useEffect(() => {
    let cancelled = false;
    request('/api/version')
      .then((data) => {
        if (!cancelled) setAppVersion(data?.version ?? null);
      })
      .catch(() => {
        if (!cancelled) setAppVersion(null);
      });
    return () => {
      cancelled = true;
    };
  }, [request]);

  return appVersion;
}
