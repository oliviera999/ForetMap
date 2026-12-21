import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { jitteredRefreshDelay } from '../../shared/realtime/realtimeRefreshDelay';
import { apiGL } from '../services/apiGL.js';
import { acquireGlSocket, subscribeGlGame } from '../realtime/glSocketClient.js';

export function useGlGameJournal({
  gameId,
  token,
  teamFilterId = null,
  limit = 200,
  chronological = false,
}) {
  const [events, setEvents] = useState([]);
  const [teams, setTeams] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // « Dernière requête gagne » (audit G&L du 02/12, J29 ; patron de `useGlGameRuntime`) : le prof
  // filtre sur une équipe pendant que la requête « toutes équipes » est en vol, ou change de
  // partie. Chaque appel prend un numéro ; seule la réponse du plus récent s'applique, erreur et
  // fin de chargement comprises.
  const reloadSeqRef = useRef(0);
  const reload = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    if (!gameId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      if (teamFilterId != null && Number.isFinite(Number(teamFilterId))) {
        params.set('teamId', String(teamFilterId));
      }
      const data = await apiGL(`/api/gl/journal/games/${gameId}?${params}`);
      if (seq !== reloadSeqRef.current) return;
      const nextTeams = Array.isArray(data?.teams) ? data.teams : [];
      setTeams(nextTeams);
      setEvents(Array.isArray(data?.events) ? data.events : []);
      setError('');
    } catch (err) {
      if (seq !== reloadSeqRef.current) return;
      setError(err.message || 'Chargement impossible');
    } finally {
      if (seq === reloadSeqRef.current) setLoading(false);
    }
  }, [gameId, teamFilterId, limit]);

  useEffect(() => {
    reload();
  }, [reload]);

  const reloadDebounceRef = useRef(null);
  useEffect(
    () => () => {
      if (reloadDebounceRef.current) clearTimeout(reloadDebounceRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!token || !gameId) return undefined;
    const { socket, release } = acquireGlSocket(token);
    if (!socket) return undefined;
    // A26 : refusée puis rendue par le serveur, la salle ne rejoue pas les évènements manqués.
    const unsubGame = subscribeGlGame(token, gameId, { onRetour: () => reload() });
    const onEvent = (evt) => {
      if (Number(evt?.gameId) !== Number(gameId)) return;
      if (reloadDebounceRef.current) clearTimeout(reloadDebounceRef.current);
      reloadDebounceRef.current = setTimeout(() => {
        reloadDebounceRef.current = null;
        reload();
      }, jitteredRefreshDelay(0));
    };
    socket.on('gl:game:event', onEvent);
    return () => {
      // J29 (b) : un rechargement différé armé avec l'ancien filtre (ou l'ancienne partie) ne
      // part pas ; l'effet de chargement relit déjà avec le nouveau.
      if (reloadDebounceRef.current) clearTimeout(reloadDebounceRef.current);
      reloadDebounceRef.current = null;
      socket.off('gl:game:event', onEvent);
      unsubGame();
      release();
    };
  }, [token, gameId, reload]);

  const displayEvents = useMemo(() => {
    const list = [...events];
    if (chronological) list.reverse();
    return list;
  }, [events, chronological]);

  return {
    events: displayEvents,
    teams,
    error,
    loading,
    reload,
  };
}
