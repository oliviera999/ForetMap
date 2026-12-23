import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';

import {
  GL_OVERLAY_ORDER,
  createGlOverlayQueue,
  glOverlayQueue,
  useGlOverlay,
} from '../../src/gl/utils/glOverlayQueue.js';
import { GLVoyageurGainToast } from '../../src/gl/components/GLVoyageurGainToast.jsx';
import { GLIntroOverlay } from '../../src/gl/components/GLIntroOverlay.jsx';
import { GLPeripetieOverlay } from '../../src/gl/components/tenir/GLPeripetieOverlay.jsx';
import { GL_VOYAGEUR_GAIN_EVENT } from '../../src/gl/services/glVoyageurEvents.js';

/**
 * Lot ecrans-8, étape 3 — les surcouches : une seule à la fois, dans un ordre fixe ; le jeu
 * passe toujours (la file a une sortie) ; aucun toast de gain sur l'écran d'équipe pendant un
 * tour ouvert.
 */

function gagner(detail) {
  act(() => {
    window.dispatchEvent(new CustomEvent(GL_VOYAGEUR_GAIN_EVENT, { detail }));
  });
}

/** Une surcouche d'essai : montée seulement quand c'est son tour. */
function Surcouche({ kind, nom, ouverte = true, onEvict }) {
  const sonTour = useGlOverlay(kind, ouverte, { onEvict });
  return sonTour ? <div data-testid={`surcouche-${nom}`} /> : null;
}

beforeEach(() => {
  glOverlayQueue.reset();
});

describe('glOverlayQueue — la file', () => {
  test('l’ordre fixe : intro, visite d’Olu, récit, péripétie, question, retour, verdict, dés, carte de la case, moment fort, gain ou badge, notification', () => {
    expect(GL_OVERLAY_ORDER).toEqual([
      'intro',
      'visite',
      'recit',
      'peripetie',
      'question',
      'retour',
      'verdict',
      'des',
      'case',
      'moment',
      'gain',
      'notification',
    ]);
  });

  test('deux demandes en même temps : une seule est servie, la seconde à la fermeture', () => {
    const file = createGlOverlayQueue();
    const gain = file.request('gain');
    const visite = file.request('visite');
    // La première ouverte reste : la suivante attend qu'elle se ferme.
    expect(file.isActive(gain)).toBe(true);
    expect(file.isActive(visite)).toBe(false);
    expect(file.activeKind()).toBe('gain');
    file.release(gain);
    expect(file.isActive(visite)).toBe(true);
    file.release(visite);
    expect(file.activeKind()).toBeNull();
  });

  test('entre plusieurs qui attendent, l’ordre fixe décide', () => {
    const file = createGlOverlayQueue();
    const intro = file.request('intro');
    const notification = file.request('notification');
    const gain = file.request('gain');
    const visite = file.request('visite');
    expect(file.pendingKinds()).toEqual(['visite', 'gain', 'notification']);
    file.release(intro);
    expect(file.isActive(visite)).toBe(true);
    file.release(visite);
    expect(file.isActive(gain)).toBe(true);
    file.release(gain);
    expect(file.isActive(notification)).toBe(true);
  });

  test('le jeu passe : une question ferme la visite restée ouverte, et ne l’attend jamais', () => {
    const file = createGlOverlayQueue();
    const onEvict = vi.fn();
    const visite = file.request('visite', { onEvict });
    const question = file.request('question');
    expect(file.isActive(question)).toBe(true);
    expect(file.isActive(visite)).toBe(false);
    expect(onEvict).toHaveBeenCalledTimes(1);
    // La visite a quitté la file : rien ne reparaît derrière la question.
    file.release(question);
    expect(file.activeKind()).toBeNull();
  });

  test('une annonce cède à la question sans rien perdre : elle paraît ensuite', () => {
    const file = createGlOverlayQueue();
    const gain = file.request('gain');
    const question = file.request('question');
    expect(file.isActive(question)).toBe(true);
    expect(file.isActive(gain)).toBe(false);
    const retour = file.request('retour');
    file.release(question);
    // Le retour passe avant le gain.
    expect(file.isActive(retour)).toBe(true);
    file.release(retour);
    expect(file.isActive(gain)).toBe(true);
  });

  test('rendre deux fois sa place, ou une place inconnue, ne casse rien', () => {
    const file = createGlOverlayQueue();
    const gain = file.request('gain');
    file.release(gain);
    file.release(gain);
    file.release(999);
    expect(file.activeKind()).toBeNull();
    expect(() => file.request('inconnue')).toThrow(/inconnue/);
  });
});

describe('une seule surcouche montée à la fois', () => {
  test('deux surcouches demandées en même temps : une seule montée, la seconde à la fermeture', () => {
    function Scene({ premiere }) {
      return (
        <>
          <Surcouche kind="visite" nom="visite" ouverte={premiere} />
          <Surcouche kind="notification" nom="notification" />
        </>
      );
    }
    const { rerender } = render(<Scene premiere />);
    expect(screen.getByTestId('surcouche-visite')).toBeInTheDocument();
    expect(screen.queryByTestId('surcouche-notification')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-testid^="surcouche-"]')).toHaveLength(1);

    rerender(<Scene premiere={false} />);
    expect(screen.queryByTestId('surcouche-visite')).not.toBeInTheDocument();
    expect(screen.getByTestId('surcouche-notification')).toBeInTheDocument();
  });

  test('l’intro revue et un gain : l’intro d’abord, la pastille à sa fermeture', () => {
    function Scene({ intro }) {
      return (
        <>
          <GLIntroOverlay open={intro} onComplete={() => {}} />
          <GLVoyageurGainToast />
        </>
      );
    }
    const { rerender } = render(<Scene intro />);
    expect(screen.getByTestId('gl-intro-overlay')).toBeInTheDocument();
    gagner({ proche: 1, loin: 0 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<Scene intro={false} />);
    expect(screen.queryByTestId('gl-intro-overlay')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('+1 regard du proche');
  });

  test('une péripétie ferme d’office l’intro revue : le jeu n’attend pas', () => {
    const onComplete = vi.fn();
    function Scene({ peripetie }) {
      return (
        <>
          <GLIntroOverlay open onComplete={onComplete} />
          <GLPeripetieOverlay peripetie={peripetie} onPasser={() => {}} />
        </>
      );
    }
    const { rerender } = render(<Scene peripetie={null} />);
    expect(screen.getByTestId('gl-intro-overlay')).toBeInTheDocument();
    rerender(<Scene peripetie={{ id: 'p1', texte: 'Un pont a cédé.' }} />);
    expect(screen.getByTestId('gl-peripetie-overlay')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-intro-overlay')).not.toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('toast de gain — pendant un tour ouvert sur l’écran d’équipe', () => {
  test('aucune pastille tant que le tour est ouvert ; les gains paraissent au tour terminé', () => {
    const { rerender } = render(<GLVoyageurGainToast retenu />);
    gagner({ proche: 1, loin: 0 });
    gagner({ proche: 1, loin: 2 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(glOverlayQueue.activeKind()).toBeNull();

    // « Tour terminé » : le compte est intact — seul le moment d'affichage a changé.
    rerender(<GLVoyageurGainToast retenu={false} />);
    const statut = screen.getByRole('status');
    expect(statut).toHaveTextContent('+2 regard du proche');
    expect(statut).toHaveTextContent('+2 regard du loin');
  });

  test('hors d’un tour : la pastille paraît tout de suite, puis rend la place', () => {
    vi.useFakeTimers();
    try {
      render(<GLVoyageurGainToast />);
      gagner({ proche: 0, loin: 1 });
      expect(screen.getByRole('status')).toHaveTextContent('+1 regard du loin');
      expect(glOverlayQueue.activeKind()).toBe('gain');
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      expect(glOverlayQueue.activeKind()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('une question ouverte : la pastille attend, puis paraît', () => {
    function Scene({ question }) {
      return (
        <>
          <Surcouche kind="question" nom="question" ouverte={question} />
          <GLVoyageurGainToast />
        </>
      );
    }
    const { rerender } = render(<Scene question />);
    gagner({ proche: 1, loin: 0 });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<Scene question={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('+1 regard du proche');
  });
});
