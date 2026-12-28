import { useCallback, useEffect, useState } from 'react';

import { withAppBase } from '../../shared/appBase.js';
import { useGlOverlay } from '../utils/glOverlayQueue.js';
import { readProjectionSonActive } from '../utils/glVoyageurSounds.js';

export const GL_INTRO_SEEN_KEY = 'gl_intro_seen';
export const GL_INTRO_DONE_MESSAGE = 'gl-intro-done';

/**
 * Intro cinématique plein écran (iframe statique /gl/intro/). Première de la file des surcouches
 * (`glOverlayQueue`, lot ecrans-8) : elle attend son tour, et se ferme si le jeu passe.
 *
 * Son coupé d'office (♪ l'allume), sauf sur un poste de projection dont le son a été activé : en
 * classe, chaque élève la lance à son rythme. Ouverte seule (`/gl/intro/`), elle garde son son.
 */
export function GLIntroOverlay({ open, onComplete }) {
  const finish = useCallback(() => {
    try {
      localStorage.setItem(GL_INTRO_SEEN_KEY, '1');
    } catch (_) {
      /* noop */
    }
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    if (!open) return undefined;
    function onMessage(event) {
      if (event?.data?.type !== GL_INTRO_DONE_MESSAGE) return;
      finish();
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, finish]);

  // Lu une fois à l'ouverture : changer l'adresse rechargerait l'intro.
  const [sonDuPoste] = useState(readProjectionSonActive);

  // Une seule surcouche à la fois : l'intro attend son tour ; le jeu qui passe la referme.
  const sonTour = useGlOverlay('intro', !!open, { onEvict: onComplete });

  if (!open || !sonTour) return null;

  return (
    <div className="gl-intro-overlay" data-testid="gl-intro-overlay">
      <iframe
        className="gl-intro-overlay__frame"
        title="Introduction du jeu"
        src={withAppBase(`/gl/intro/index.html${sonDuPoste ? '' : '?son=coupe'}`)}
        allow="autoplay"
      />
      <button
        type="button"
        className="gl-intro-overlay__skip"
        data-testid="gl-intro-skip"
        onClick={finish}
      >
        Passer l&apos;intro ›
      </button>
    </div>
  );
}

export function hasSeenGlIntro() {
  try {
    return localStorage.getItem(GL_INTRO_SEEN_KEY) === '1';
  } catch (_) {
    return false;
  }
}
