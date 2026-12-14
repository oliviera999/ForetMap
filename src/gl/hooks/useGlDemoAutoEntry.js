import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import {
  GL_DEMO_TOUR_SEEN_STORAGE_KEY,
  glDemoLandingTab,
  isGlDemoRequested,
} from '../utils/glDemoMode.js';

/** Drapeau de session du navigateur : la mémoire des visites de la vitrine est déjà remise à zéro. */
const GL_DEMO_TOUR_SESSION_STORAGE_KEY = 'gl_discovery_demo_session_v1';

/** Démo (`?demo=parents`, `?kiosque=1`) quand le mode découverte est coupé (403). */
export const GL_DEMO_FERMEE_MESSAGE =
  'La découverte est fermée pour le moment. Reviens un peu plus tard.';
/** Démo dont l'entrée a échoué pour une autre raison (réseau, serveur). */
export const GL_DEMO_INDISPONIBLE_MESSAGE =
  'La découverte ne s’ouvre pas pour le moment. Réessaie bientôt.';
/** Délai entre deux essais d'une borne fermée ou injoignable. */
export const GL_DEMO_RETRY_MS = 60_000;

/**
 * Entrée automatique en Mode Découverte quand l'URL demande une démo (`?demo=parents`,
 * `?kiosque=1`) et qu'aucune session n'est ouverte.
 *
 * - « Quitter la découverte » (`markGuestQuit`) rend l'écran de connexion : la démo n'insiste pas.
 * - Une session invitée PERDUE sans « Quitter » (jeton expiré, 401, mode coupé puis rouvert) est
 *   rouverte aussitôt : sinon une borne restait sur le formulaire de connexion, sans remise à
 *   zéro (audit « Découvrir sans compte » du 14/12/2026, M3).
 * - Un échec d'entrée laisse une phrase (`demoNotice`) : « fermée » sur un 403, sinon
 *   « ne s'ouvre pas » (M2). Une borne réessaie alors chaque minute, sans geste de personne.
 *
 * @param {object} params
 * @param {object} params.demoMode lu par `readGlDemoModeFromUrl`
 * @param {string|null} params.sessionToken jeton de la session ouverte, s'il y en a une
 * @param {(next: object) => void} params.updateSession
 * @param {(tab: string) => void} params.setTab
 * @param {(message: string) => void} params.setError
 * @returns {{ demoNotice: string, guestQuit: boolean, markGuestQuit: () => void }}
 */
export function useGlDemoAutoEntry({ demoMode, sessionToken, updateSession, setTab, setError }) {
  const enteredRef = useRef(false);
  /** Une session a été ouverte sous la démo (pour savoir si elle a été perdue). */
  const heldRef = useRef(false);
  const [guestQuit, setGuestQuit] = useState(false);
  const [demoNotice, setDemoNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const demoRequested = isGlDemoRequested(demoMode);

  useEffect(() => {
    if (!demoRequested) return undefined;
    if (sessionToken) {
      heldRef.current = true;
      return undefined;
    }
    if (heldRef.current) {
      heldRef.current = false;
      if (!guestQuit) enteredRef.current = false;
    }
    if (guestQuit || enteredRef.current) return undefined;
    enteredRef.current = true;
    let cancelled = false;
    apiGL('/api/gl/auth/guest', 'POST')
      .then((data) => {
        if (cancelled || !data?.authToken || !data?.auth) return;
        // Mémoire des visites de la vitrine : remise à zéro une fois par session du navigateur
        // (décision I5) — un rechargement ne rejoue pas les visites déjà vues, un nouveau
        // visiteur (nouvel onglet privé, navigateur rouvert) les retrouve toutes.
        try {
          if (!sessionStorage.getItem(GL_DEMO_TOUR_SESSION_STORAGE_KEY)) {
            localStorage.removeItem(GL_DEMO_TOUR_SEEN_STORAGE_KEY);
            sessionStorage.setItem(GL_DEMO_TOUR_SESSION_STORAGE_KEY, '1');
          }
        } catch (_) {
          /* stockage indisponible : la visite jouera sans mémoire */
        }
        updateSession({ token: data.authToken, auth: data.auth });
        setTab(glDemoLandingTab(demoMode));
        setError('');
        setDemoNotice('');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Mode découverte indisponible');
        setDemoNotice(err?.status === 403 ? GL_DEMO_FERMEE_MESSAGE : GL_DEMO_INDISPONIBLE_MESSAGE);
      });
    return () => {
      cancelled = true;
    };
  }, [demoRequested, demoMode, sessionToken, updateSession, setTab, setError, guestQuit, retry]);

  // Borne fermée (ou serveur injoignable) : nouvel essai chaque minute.
  useEffect(() => {
    if (!demoMode?.kiosk || sessionToken || guestQuit || !demoNotice) return undefined;
    const timer = setInterval(() => {
      enteredRef.current = false;
      setRetry((n) => n + 1);
    }, GL_DEMO_RETRY_MS);
    return () => clearInterval(timer);
  }, [demoMode?.kiosk, sessionToken, guestQuit, demoNotice]);

  const markGuestQuit = useCallback(() => setGuestQuit(true), []);
  return { demoNotice, guestQuit, markGuestQuit };
}
