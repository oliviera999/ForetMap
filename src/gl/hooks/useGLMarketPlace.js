import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';

/**
 * Marché v2 « Tenir à deux » : place publique (annonces), dons, comptoir des parures.
 * Complète `useGLMarketTrade` (échange à deux). Un 403 `MARCHE_RETRAIT` / `MARCHE_FERME`
 * bascule `blocked` : la vue affiche un écran neutre.
 *
 * S24 (garde-fou 6, bourses privées) : le don ne rend aucun chiffre. Quand une partie seulement
 * a pu passer (`partiel`), `notice` porte un avis sans nombre pour le donneur, avec le receveur
 * visé (`receveurId`) ; il s'efface au geste suivant.
 *
 * Marché à deux portes (`DEC-109`) : `annoncesOuvertes` répète ce que dit le serveur
 * (`GET /api/gl/market/annonces`). Faux tant qu'il n'a pas répondu : l'écran ne propose la place
 * et l'échange à deux que si le serveur les ouvre.
 */

export const AVIS_DON_PARTIEL = 'Une partie de ton don n’a pas pu passer : elle te reste.';

export function useGLMarketPlace({ enabled, onChanged }) {
  const [annonces, setAnnonces] = useState([]);
  const [annoncesOuvertes, setAnnoncesOuvertes] = useState(false);
  const [parures, setParures] = useState({ catalogue: [], portees: [] });
  const [blocked, setBlocked] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleError = useCallback((err) => {
    const code = err?.body?.code || err?.code;
    if (err?.status === 403 && (code === 'MARCHE_RETRAIT' || code === 'MARCHE_FERME')) {
      setBlocked(code);
      return;
    }
    setError(err?.message || 'Marché indisponible');
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const [a, p] = await Promise.all([
        apiGL('/api/gl/market/annonces'),
        apiGL('/api/gl/market/parures'),
      ]);
      setAnnonces(Array.isArray(a?.items) ? a.items : []);
      setAnnoncesOuvertes(a?.annoncesOuvertes === true);
      setParures({
        catalogue: Array.isArray(p?.catalogue) ? p.catalogue : [],
        portees: Array.isArray(p?.portees) ? p.portees : [],
      });
      setBlocked(null);
      setError('');
    } catch (err) {
      handleError(err);
    }
  }, [enabled, handleError]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = useCallback(
    async (fn) => {
      setBusy(true);
      setError('');
      setNotice(null);
      try {
        const result = await fn();
        await refresh();
        onChanged?.();
        return result;
      } catch (err) {
        handleError(err);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, onChanged, handleError],
  );

  const createAnnonce = useCallback(
    (payload) => run(() => apiGL('/api/gl/market/annonces', 'POST', payload)),
    [run],
  );
  const deleteAnnonce = useCallback(
    (id) => run(() => apiGL(`/api/gl/market/annonces/${id}`, 'DELETE')),
    [run],
  );
  const repondreAnnonce = useCallback(
    (id) => run(() => apiGL(`/api/gl/market/annonces/${id}/repondre`, 'POST', {})),
    [run],
  );
  const donner = useCallback(
    async (payload) => {
      const result = await run(() => apiGL('/api/gl/market/dons', 'POST', payload));
      if (result?.partiel) {
        setNotice({ receveurId: payload?.receveurId ?? null, text: AVIS_DON_PARTIEL });
      }
      return result;
    },
    [run],
  );
  const acheterParure = useCallback(
    // Ensemble unifié (M1) : une parure se paie en gemmes — plus de ressource à choisir.
    (code) =>
      run(() => apiGL(`/api/gl/market/parures/${encodeURIComponent(code)}/acheter`, 'POST', {})),
    [run],
  );

  return {
    annonces,
    annoncesOuvertes,
    parures,
    blocked,
    error,
    notice,
    busy,
    refresh,
    createAnnonce,
    deleteAnnonce,
    repondreAnnonce,
    donner,
    acheterParure,
  };
}
