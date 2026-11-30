import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { buildGlMascotExtraCatalogEntries } from '../utils/glMascotCatalogExtras.js';

const GLMascotCatalogContext = createContext({
  mascots: [],
  extraCatalogEntries: [],
  temoin: null,
  temoinCatalogEntries: [],
  reload: async () => {},
});

/**
 * Catalogue des mascottes G&L. `mascots` et `extraCatalogEntries` : les packs où l'on choisit
 * une mascotte. `temoin` (lot ecrans-10) : le pack de l'oiseau témoin, servi à part par
 * `GET /api/gl/mascots` — jamais dans une liste de choix — et `temoinCatalogEntries`, ses
 * entrées de rendu pour que l'oiseau s'anime. Sans `token` (tablette d'équipe, projection),
 * `temoinToken` lit le seul pack du témoin (`GET /api/gl/mascots/temoin`).
 */
export function GLMascotCatalogProvider({ token, temoinToken = null, children }) {
  const [mascots, setMascots] = useState([]);
  const [temoin, setTemoin] = useState(null);

  const reload = useMemo(
    () => async () => {
      if (!token) {
        setMascots([]);
        setTemoin(null);
        // Tablette d'équipe, projection : pas de catalogue de choix, mais l'oiseau témoin.
        if (!temoinToken) return;
        try {
          const data = await apiGL('/api/gl/mascots/temoin');
          setTemoin(data?.temoin && data.temoin.id ? data.temoin : null);
        } catch (_) {
          setTemoin(null);
        }
        return;
      }
      try {
        const data = await apiGL('/api/gl/mascots');
        setMascots(Array.isArray(data?.mascots) ? data.mascots : []);
        setTemoin(data?.temoin && data.temoin.id ? data.temoin : null);
      } catch (_) {
        setMascots([]);
        setTemoin(null);
      }
    },
    [token, temoinToken],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  const extraCatalogEntries = useMemo(() => buildGlMascotExtraCatalogEntries(mascots), [mascots]);
  const temoinCatalogEntries = useMemo(
    () => (temoin ? buildGlMascotExtraCatalogEntries([temoin]) : []),
    [temoin],
  );

  const value = useMemo(
    () => ({ mascots, extraCatalogEntries, temoin, temoinCatalogEntries, reload }),
    [mascots, extraCatalogEntries, temoin, temoinCatalogEntries, reload],
  );

  return (
    <GLMascotCatalogContext.Provider value={value}>{children}</GLMascotCatalogContext.Provider>
  );
}

export function useGLMascotCatalog() {
  return useContext(GLMascotCatalogContext);
}
