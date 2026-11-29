import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';

/**
 * « Tenir à deux » — lecture du tour (`GET /api/gl/games/:id/tenir/tour`) et actions du moteur.
 * La vérité est côté serveur : chaque action recharge (`refresh`) puis appelle `onChanged`
 * (reloadGame) — la prod est en long-polling, aucun état dérivé n'est conservé côté client.
 *
 * `teamId` : l'écran agit pour cette équipe depuis le poste du prof (surface « tableau »). Les
 * gestes d'équipe (lancer, garder le jet, présences, péripétie) portent alors son identifiant,
 * que le serveur exige d'un prof ; sans lui (tablette, compte d'un élève), le serveur lit
 * l'équipe dans la session.
 */
export function useGlTenirTour({ gameId, enabled = true, onChanged = null, teamId = null }) {
  const [tour, setTour] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!gameId || !enabled) return null;
    try {
      const data = await apiGL(`/api/gl/games/${gameId}/tenir/tour`);
      setTour(data);
      setError('');
      return data;
    } catch (err) {
      setError(err.message || 'Tour indisponible');
      return null;
    }
  }, [gameId, enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = useCallback(
    async (fn) => {
      setBusy(true);
      setError('');
      try {
        const result = await fn();
        await refresh();
        await onChanged?.();
        return result;
      } catch (err) {
        setError(err.message || 'Action impossible');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, onChanged],
  );

  const post = useCallback(
    (path, body = {}) => run(() => apiGL(`/api/gl/games/${gameId}/tenir${path}`, 'POST', body)),
    [gameId, run],
  );
  const put = useCallback(
    (path, body = {}) => run(() => apiGL(`/api/gl/games/${gameId}/tenir${path}`, 'PUT', body)),
    [gameId, run],
  );
  /** Équipe pour laquelle l'écran agit (`null` : le serveur la lit dans la session). */
  const pourEquipe = teamId != null ? Number(teamId) : null;
  // Une équipe nommée par l'appelant (cartes de la console) prime sur celle du poste.
  const avecEquipe = (body, nommee = null) => {
    const equipe = nommee ?? pourEquipe;
    return equipe != null ? { ...body, teamId: equipe } : body;
  };

  return {
    tour,
    error,
    busy,
    refresh,
    ouvrir: () => post('/tour/ouvrir'),
    phase: (phase, extra = {}) => post('/tour/phase', { phase, ...extra }),
    // `{ passer: true, motif? }` : le prof passe la main avant la fin (trace au journal).
    equipeSuivante: (corps = {}) => post('/tour/equipe-suivante', corps),
    absences: (playerIds) => post('/tour/absences', { playerIds }),
    // Présences (lot 2) : l'équipe dit qui manque ; un retardataire rejoint le tour.
    presences: (absents, equipe = null) => post('/presences', avecEquipe({ absents }, equipe)),
    arrivee: (playerId, equipe = null) =>
      post('/presences/arrivee', avecEquipe({ playerId }, equipe)),
    fouilleFenetre: (teamId, ouverte) => post('/tour/fouille-fenetre', { teamId, ouverte }),
    // Un corps qui nomme déjà son équipe (cartes de la console) la garde.
    lancer: (body) => post('/lancer', body?.teamId != null ? body : avecEquipe(body || {})),
    // Relance : l'équipe garde son jet, la case restée en suspens s'applique.
    garderJet: (equipe = null) => post('/arrivee/garder', avecEquipe({}, equipe)),
    validerSaisie: (saisieId) => post(`/des/${saisieId}/valider`),
    refuserSaisie: (saisieId) => post(`/des/${saisieId}/refuser`),
    teamSpirit: (bilans) => put('/tour/team-spirit', { bilans }),
    oluCorrige: (teamId) => post('/tour/olu-corrige', { teamId }),
    retrait: (playerId, entree, motif) => post('/retrait', { playerId, entree, motif }),
    // M14 : mot de passe provisoire d'un élève en un appui (affiché une fois, jamais gardé).
    motDePasse: (playerId) =>
      apiGL(`/api/gl/games/${gameId}/tenir/players/${playerId}/mot-de-passe`, 'POST', {}),
    peripetiePasser: (id, equipe = null) =>
      post('/peripetie/passer', { id, teamId: equipe ?? pourEquipe }),
    // « Tout au tableau » (lot 2) : le prof reprend tous les gestes, puis rend la main.
    toutAuTableau: (tableau = true) => post('/surface', { tableau }),
    // Sabliers réglables d'un clic (prof) : réglages enregistrés pour la partie, ou action
    // `pause` / `reprise` / `zero` sur le sablier de phase.
    sablier: (body) => put('/sablier', body),
    projectionToken: () => run(() => apiGL(`/api/gl/games/${gameId}/projection-token`, 'POST', {})),
  };
}
