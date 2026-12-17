import { useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { phraseDuSac } from '../../../shared/glRolesDuJourCore.js';

/**
 * « Aujourd'hui, tu es Secrétaire. » dans « Mon sac », fermé pendant le tour (chantier G&L
 * « projection », lot `roles-1`, `DEC-159`) : le rôle du jour de l'élève connecté, lu par
 * `GET /tenir/roles-du-jour` (ses rôles seulement). Un conseil, jamais un ordre : sans rôle (base
 * en retard, élève absent, lecture refusée), rien. Pendant une question (`cache`), rien non plus :
 * le sac se réduit à la Loupe.
 *
 * @param {{ gameId: number|null, cache?: boolean, api?: Function }} p
 */
export function GLRoleDuJourSac({ gameId = null, cache = false, api = apiGL }) {
  const [roles, setRoles] = useState([]);
  useEffect(() => {
    if (!gameId) return undefined;
    let annule = false;
    // `Promise.resolve` : une lecture qui ne rend pas de promesse (ou qui lève) ne casse pas le sac.
    Promise.resolve()
      .then(() => api(`/api/gl/games/${gameId}/tenir/roles-du-jour`))
      .then((data) => {
        if (!annule) setRoles(Array.isArray(data?.mesRoles) ? data.mesRoles : []);
      })
      .catch(() => {
        if (!annule) setRoles([]);
      });
    return () => {
      annule = true;
    };
  }, [gameId, api]);
  const phrase = phraseDuSac(roles);
  if (cache || !phrase) return null;
  return (
    <p className="gl-seuil-sac__role" data-testid="gl-seuil-role-du-jour">
      {phrase}
    </p>
  );
}
