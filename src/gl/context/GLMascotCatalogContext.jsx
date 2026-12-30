import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { buildGlMascotExtraCatalogEntries } from '../utils/glMascotCatalogExtras.js';

/** Reprises quand le catalogue n'est pas venu : réseau coupé, serveur occupé. */
const REPRISES_MS = [1500, 4000, 10_000, 30_000];
/** Un refus (401, 403, 404) ne se redemande pas. */
const seRedemande = (err) => !err?.status || err.status >= 500 || err.status === 429;

const GLMascotCatalogContext = createContext({
  mascots: [],
  extraCatalogEntries: [],
  temoin: null,
  temoinCatalogEntries: [],
  // Hors provider, rien ne se charge : on ne fait pas attendre le rendu.
  loaded: true,
  reload: async () => {},
});

/**
 * Catalogue des mascottes G&L. `mascots` et `extraCatalogEntries` : les packs où l'on choisit
 * une mascotte. `temoin` (lot ecrans-10) : le pack de l'oiseau témoin, servi à part par
 * `GET /api/gl/mascots` — jamais dans une liste de choix — et `temoinCatalogEntries`, ses
 * entrées de rendu pour que l'oiseau s'anime. Sans `token` (tablette d'équipe, projection),
 * `temoinToken` lit le catalogue **de rendu** (`GET /api/gl/mascots/affichage`) : les mascottes
 * des équipes s'y animent et l'oiseau témoin aussi ; aucune liste de choix n'y est montée.
 * `affichage` : la vitrine « Découvrir sans compte » (jeton invité, ni tablette ni projection)
 * lit, elle aussi, ce catalogue de rendu : sa figurine s'anime avec un vrai pack.
 * `loaded` : faux jusqu'à la fin du premier chargement (vrai aussi après une erreur), pour que
 * le plateau ne montre pas l'avatar de repli le temps de la requête. Un catalogue qui n'est pas
 * venu se redemande : une coupure à l'ouverture ne laisse pas les dessins de repli toute la séance.
 */
export function GLMascotCatalogProvider({
  token,
  temoinToken = null,
  affichage = false,
  children,
}) {
  const [mascots, setMascots] = useState([]);
  const [temoin, setTemoin] = useState(null);
  const [loaded, setLoaded] = useState(false);

  /** Relit le catalogue ; rend vrai s'il n'est pas venu et qu'il faut le redemander. */
  const reload = useMemo(
    () => async () => {
      if (!token) {
        setMascots([]);
        setTemoin(null);
        // Sans compte ni tablette / projection (ni vitrine) : rien à charger.
        if (!temoinToken && !affichage) {
          setLoaded(true);
          return false;
        }
        // Tablette d'équipe, projection, vitrine : le catalogue de rendu (mascottes + oiseau
        // témoin).
        try {
          const data = await apiGL('/api/gl/mascots/affichage');
          setMascots(Array.isArray(data?.mascots) ? data.mascots : []);
          setTemoin(data?.temoin && data.temoin.id ? data.temoin : null);
        } catch (err) {
          setMascots([]);
          setTemoin(null);
          return seRedemande(err);
        } finally {
          setLoaded(true);
        }
        return false;
      }
      try {
        const data = await apiGL('/api/gl/mascots');
        setMascots(Array.isArray(data?.mascots) ? data.mascots : []);
        setTemoin(data?.temoin && data.temoin.id ? data.temoin : null);
      } catch (err) {
        setMascots([]);
        setTemoin(null);
        return seRedemande(err);
      } finally {
        setLoaded(true);
      }
      return false;
    },
    [token, temoinToken, affichage],
  );

  useEffect(() => {
    let minuterie = null;
    let parti = false;
    const lire = async (essai) => {
      const aRedemander = await reload();
      if (!parti && aRedemander && essai < REPRISES_MS.length) {
        minuterie = setTimeout(() => lire(essai + 1), REPRISES_MS[essai]);
      }
    };
    void lire(0);
    return () => {
      parti = true;
      clearTimeout(minuterie);
    };
  }, [reload]);

  const extraCatalogEntries = useMemo(() => buildGlMascotExtraCatalogEntries(mascots), [mascots]);
  const temoinCatalogEntries = useMemo(
    () => (temoin ? buildGlMascotExtraCatalogEntries([temoin]) : []),
    [temoin],
  );

  const value = useMemo(
    () => ({ mascots, extraCatalogEntries, temoin, temoinCatalogEntries, loaded, reload }),
    [mascots, extraCatalogEntries, temoin, temoinCatalogEntries, loaded, reload],
  );

  return (
    <GLMascotCatalogContext.Provider value={value}>{children}</GLMascotCatalogContext.Provider>
  );
}

export function useGLMascotCatalog() {
  return useContext(GLMascotCatalogContext);
}
