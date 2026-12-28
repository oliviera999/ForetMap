import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clearGlSession, getGlSession, saveGlSession } from '../services/apiGL.js';
import { GL_SESSION_CHANGED_EVENT } from '../services/glSessionEvents.js';
import { isGlGuest, isGlProjection } from '../utils/glGuestMode.js';
import { isGlTeamSession } from '../utils/glTeamSession.js';
import {
  purgeCachedAuthenticatedApi,
  purgeCachedUserMedia,
} from '../../shared/pwa/swCachePurge.js';

/** Même contenu → même objet : un évènement sans changement ne relance aucun effet. */
function memeSession(a, b) {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (_) {
    return false;
  }
}

/** Session d'un visiteur sans compte, pas d'un vidéoprojecteur ni d'une tablette d'équipe. */
const estUneVisite = (session) =>
  isGlGuest(session?.auth) && !isGlProjection(session?.auth) && !isGlTeamSession(session?.auth);

export function useGLSession() {
  const [session, setSession] = useState(() => getGlSession());
  /** La visite sans compte s'est arrêtée seule (jeton expiré, découverte coupée), sans « Quitter ». */
  const [visiteFinie, setVisiteFinie] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  /** Relit le stockage (session d'onglet d'abord, compte ensuite) et aligne l'état React. */
  const relire = useCallback(() => {
    const next = getGlSession();
    if (!next?.token && estUneVisite(sessionRef.current)) setVisiteFinie(true);
    setSession((prev) => (memeSession(prev, next) ? prev : next));
  }, []);

  // La session change aussi hors de ce hook : `apiGL` la vide sur un 401 (session expirée,
  // tablette déconnectée par le prof), un autre onglet se connecte ou se déconnecte (`storage`).
  // Sans cette écoute l'état gardait un jeton mort et l'écran restait dans l'application, vide.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onStorage = (evt) => {
      // `key` nul : stockage vidé en bloc. Les autres clés ne concernent pas la session.
      if (evt?.key != null && !String(evt.key).startsWith('gl_')) return;
      relire();
    };
    window.addEventListener(GL_SESSION_CHANGED_EVENT, relire);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(GL_SESSION_CHANGED_EVENT, relire);
      window.removeEventListener('storage', onStorage);
    };
  }, [relire]);

  const updateSession = useCallback((next) => {
    saveGlSession(next);
    setVisiteFinie(false);
    setSession(getGlSession());
  }, []);

  const logout = useCallback(() => {
    clearGlSession();
    // Sortie voulue : l'évènement de `clearGlSession` vient de passer par `relire`.
    setVisiteFinie(false);
    // Tablette partagée : les copies gardées par le service worker sous le jeton qui sort
    // (`__fm_sw_user`) et les photos déposées (`/uploads/`, carnet du joueur) quittent
    // l'appareil avec la session, comme à la déconnexion de ForêtMap. Meilleur effort.
    void purgeCachedAuthenticatedApi();
    void purgeCachedUserMedia();
    // Quitter une session d'onglet (équipe, projection) rend la main au compte éventuellement
    // ouvert.
    setSession(getGlSession());
  }, []);

  const auth = useMemo(() => session?.auth || null, [session]);
  const token = useMemo(() => session?.token || null, [session]);

  return {
    session,
    auth,
    token,
    visiteFinie,
    updateSession,
    logout,
  };
}
