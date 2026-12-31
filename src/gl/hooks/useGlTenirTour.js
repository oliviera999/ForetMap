import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';

/**
 * « Tenir à deux » — lecture du tour (`GET /api/gl/games/:id/tenir/tour`) et actions du moteur.
 * La vérité est côté serveur : chaque action recharge (`refresh`) puis appelle `onChanged`
 * (reloadGame) — la prod est en long-polling, aucun état dérivé n'est conservé côté client.
 * Le geste n'est plus « occupé » dès que le tour est relu (lot reseau-1) : `onChanged` se
 * termine ensuite, sans griser la carte du moment.
 *
 * `teamId` : l'écran agit pour cette équipe depuis le poste du prof (surface « tableau »). Les
 * gestes d'équipe (lancer, garder le jet, présences, péripétie) portent alors son identifiant,
 * que le serveur exige d'un prof ; sans lui (tablette, compte d'un élève), le serveur lit
 * l'équipe dans la session.
 *
 * `api` : la fonction d'appel de tous les gestes et lectures (`apiGL` par défaut). La projection
 * pilotée depuis le poste du prof (lot L6 du tableau) passe `apiGLCompte` : le jeton du compte du
 * prof, jamais celui de la projection.
 */
export function useGlTenirTour({
  gameId,
  enabled = true,
  onChanged = null,
  teamId = null,
  api = apiGL,
}) {
  const [tour, setTour] = useState(null);
  // Lot reseau-1 (DEC-128) : instant où la lecture affichée a été demandée. L'écran d'équipe le
  // compare à celui de l'état de la partie pour savoir lequel des deux est le plus frais.
  const [demandeA, setDemandeA] = useState(null);
  // Lectures manquées (la dernière demandée, terminée en erreur) : la commande de la projection
  // s'en sert pour redemander après un échec, jamais pendant une lecture lente encore en cours.
  const [echecs, setEchecs] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // J14 : relectures lancées en parallèle (clé du tour, version d'équipe, geste) — seule la
  // dernière demandée écrit l'instantané ; une réponse plus ancienne arrivée après est ignorée.
  const sequenceRef = useRef(0);
  // J9 : dernière erreur d'un geste, lisible juste après `await` (sans attendre un rendu).
  const derniereErreurRef = useRef('');

  /** `{ garderErreur }` : relecture après un refus — le message du refus reste à l'écran. */
  const refresh = useCallback(
    async (options = {}) => {
      if (!gameId || !enabled) return null;
      const garderErreur = options?.garderErreur === true;
      sequenceRef.current += 1;
      const numero = sequenceRef.current;
      const debut = Date.now();
      try {
        const data = await api(`/api/gl/games/${gameId}/tenir/tour`);
        if (numero !== sequenceRef.current) return data;
        setTour(data);
        setDemandeA(debut);
        if (!garderErreur) setError('');
        return data;
      } catch (err) {
        if (numero === sequenceRef.current) {
          setEchecs((n) => n + 1);
          if (!garderErreur) setError(err.message || 'Tour indisponible');
        }
        return null;
      }
    },
    [gameId, enabled, api],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = useCallback(
    async (fn) => {
      setBusy(true);
      setError('');
      derniereErreurRef.current = '';
      try {
        const result = await fn();
        await refresh();
        // Lot reseau-1 (DEC-128) : le tour relu porte l'état d'après le geste — la carte du
        // moment est à jour, le geste suivant s'ouvre sans attendre la relecture de la partie
        // (jusqu'à 13 s sur le Wi-Fi du lycée le 15/12) ni le temps réel.
        setBusy(false);
        await onChanged?.();
        return result;
      } catch (err) {
        const message = err?.message || 'Action impossible';
        derniereErreurRef.current = message;
        setError(message);
        // J14 : un geste refusé relit le tour (fouille déjà faite, équipe active changée…),
        // sans effacer le message du refus.
        await refresh({ garderErreur: true });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, onChanged],
  );

  const derniereErreur = useCallback(() => derniereErreurRef.current, []);

  const post = useCallback(
    (path, body = {}) => run(() => api(`/api/gl/games/${gameId}/tenir${path}`, 'POST', body)),
    [gameId, run, api],
  );
  const put = useCallback(
    (path, body = {}) => run(() => api(`/api/gl/games/${gameId}/tenir${path}`, 'PUT', body)),
    [gameId, run, api],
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
    demandeA,
    echecs,
    error,
    busy,
    refresh,
    derniereErreur,
    ouvrir: () => post('/tour/ouvrir'),
    phase: (phase, extra = {}) => post('/tour/phase', { phase, ...extra }),
    // `{ passer: true, motif? }` : le prof passe la main avant la fin (trace au journal).
    // `equipeAttendue` (J13) : l'équipe active lue à l'écran ; le serveur la compare (409).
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
      api(`/api/gl/games/${gameId}/tenir/players/${playerId}/mot-de-passe`, 'POST', {}),
    peripetiePasser: (id, equipe = null) =>
      post('/peripetie/passer', { id, teamId: equipe ?? pourEquipe }),
    // « Tout au tableau » (lot 2) : le prof reprend tous les gestes, puis rend la main.
    toutAuTableau: (tableau = true) => post('/surface', { tableau }),
    // Le récit (lot recit-1) : la projection rejoue un moment ouvert.
    montrerRecit: (moment) => post(`/recit/${moment}/montrer`),
    // Sabliers réglables d'un clic (prof) : réglages enregistrés pour la partie, ou action
    // `pause` / `reprise` / `zero` sur le sablier de phase.
    sablier: (body) => put('/sablier', body),
    // J18 : « Clore le chapitre » passe par le geste commun (occupé, erreur dite, relecture).
    clore: () => run(() => api(`/api/gl/games/${gameId}/end`, 'POST')),
    projectionToken: () => run(() => api(`/api/gl/games/${gameId}/projection-token`, 'POST', {})),
  };
}
