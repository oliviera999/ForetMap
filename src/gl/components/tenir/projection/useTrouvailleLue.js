import { useEffect, useMemo, useState } from 'react';
import { TROUVAILLE_MS, trouvailleALire } from '../../../utils/glTrouvaille.js';

/**
 * Projection en lecture seule : une équipe trouve une page depuis sa tablette. L'oiseau joue sa
 * trouvaille sur le plateau net ; la carte neutre et le flou attendent qu'il ait fini
 * (`TROUVAILLE_MS`). Lue pendant le rendu : la carte ne paraît pas une image trop tôt.
 *
 * @param {object} p
 * @param {Array<object>} [p.events]
 * @param {number|null} p.base plus grand évènement de la première lecture : déjà vu
 * @param {boolean} p.active
 * @returns {{ cle: string, teamId: number, x: number, y: number }|null}
 */
export function useTrouvailleLue({ events = [], base = null, active = false }) {
  const [jouee, setJouee] = useState(0);
  const lue =
    active && base != null ? trouvailleALire(events, { depuisId: Math.max(base, jouee) }) : null;
  const id = lue?.id ?? 0;
  useEffect(() => {
    if (!id) return undefined;
    const timer = setTimeout(() => setJouee((v) => Math.max(v, id)), TROUVAILLE_MS);
    return () => clearTimeout(timer);
  }, [id]);
  const { teamId, x, y } = lue || {};
  return useMemo(() => (id ? { cle: `fouille-${id}`, teamId, x, y } : null), [id, teamId, x, y]);
}
