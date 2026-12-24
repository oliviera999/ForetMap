import { useEffect, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { effectifDuJour, phraseDuSac } from '../../../shared/glRolesDuJourCore.js';

/**
 * « Aujourd'hui, tu es Secrétaire : tu lis les pages et tu les fais tenir. » dans « Mon sac », fermé
 * pendant le tour (`DEC-159`) : le rôle du jour de l'élève connecté et son geste, lus par
 * `GET /tenir/roles-du-jour` (ses rôles seulement). Un conseil, jamais un ordre : sans rôle (base
 * en retard, élève absent, lecture refusée), rien. Pendant une question (`cache`), rien non plus :
 * le sac se réduit à la Loupe.
 *
 * @param {{ gameId: number|null, cache?: boolean, api?: Function }} p
 */
export function GLRoleDuJourSac({ gameId = null, cache = false, api = apiGL }) {
  const [roles, setRoles] = useState({ miens: [], effectif: 0, fermes: [] });
  useEffect(() => {
    if (!gameId) return undefined;
    let annule = false;
    // `Promise.resolve` : une lecture qui ne rend pas de promesse (ou qui lève) ne casse pas le sac.
    Promise.resolve()
      .then(() => api(`/api/gl/games/${gameId}/tenir/roles-du-jour`))
      .then((data) => {
        if (annule) return;
        const miens = Array.isArray(data?.mesRoles) ? data.mesRoles : [];
        const fermes = Array.isArray(data?.modulesFermes) ? data.modulesFermes : [];
        setRoles({ miens, effectif: effectifDuJour(data?.equipes?.[0]?.roles), fermes });
      })
      .catch(() => {
        if (!annule) setRoles({ miens: [], effectif: 0, fermes: [] });
      });
    return () => {
      annule = true;
    };
  }, [gameId, api]);
  const phrase = phraseDuSac(roles.miens, roles.effectif || 5, roles.fermes);
  if (cache || !phrase) return null;
  return (
    <p className="gl-seuil-sac__role" data-testid="gl-seuil-role-du-jour">
      {phrase}
    </p>
  );
}
