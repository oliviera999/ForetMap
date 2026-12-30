import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import {
  DES_ATTENTE_MAX_MS,
  DES_RESULTAT_MS,
  DES_ROULEMENT_MS,
  GLProjectionDes,
} from '../../src/gl/components/tenir/projection/GLProjectionDes.jsx';
import { GL_PROJECTION_SON_KEY } from '../../src/gl/utils/glProjectionSon.js';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const playTourSoundMock = vi.hoisted(() => vi.fn(() => true));
vi.mock('../../src/gl/utils/glVoyageurSounds.js', async (importOriginal) => ({
  ...(await importOriginal()),
  playTourSound: playTourSoundMock,
}));

/**
 * Lot L4a — les dés en projection : les cubes roulent (dés tirés par l'application) ou se posent
 * (dés physiques), sans texte à l'écran (un nombre seul quand les faces ne disent pas l'avance ;
 * l'addition reste dite à un lecteur d'écran) ; le dé gris du voile ; rien ne roule en mouvement réduit ;
 * une question ferme les dés d'office.
 */

const JET_SERVEUR = { id: 41, teamId: 7, faces: [5, 3], total: 8, mode: 'serveur', unDe: false };
const JET_PHYSIQUE = { ...JET_SERVEUR, id: 42, mode: 'physique' };

afterEach(() => {
  vi.useRealTimers();
});

/** Le texte complet, pour un lecteur d'écran seulement ; à l'écran, un nombre seul ou rien. */
function attendreLeTexte(texte, nombre = null) {
  const dit = screen.getByTestId('gl-projection-des-texte');
  expect(dit.textContent).toBe(texte);
  expect(dit).toHaveClass('gl-visually-hidden');
  expect(screen.getByTestId('gl-projection-des')).toHaveAttribute('aria-live', 'polite');
  const vu = screen.queryByTestId('gl-projection-des-nombre');
  expect(vu?.textContent ?? null).toBe(nombre);
  if (vu) expect(vu).toHaveAttribute('aria-hidden', 'true');
}

const valeurs = () =>
  screen.getAllByTestId('gl-dice-cube').map((c) => c.getAttribute('data-value'));

describe('GLProjectionDes', () => {
  test('les dés sonnent en se posant, une fois ; le dé gris se tait, le son coupé aussi', () => {
    vi.useFakeTimers();
    playTourSoundMock.mockClear();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const queue = createGlOverlayQueue();
    const { rerender } = render(
      <GLProjectionDes jet={JET_SERVEUR} people="unicorn" queue={queue} />,
    );
    expect(playTourSoundMock).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS);
    });
    expect(playTourSoundMock.mock.calls).toEqual([
      ['des', { surface: 'projection', people: 'unicorn' }],
    ]);
    act(() => {
      vi.advanceTimersByTime(DES_RESULTAT_MS);
    });
    rerender(<GLProjectionDes deGris={{ id: 50, face: 4, avance: 4 }} queue={queue} />);
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS + DES_RESULTAT_MS);
    });
    localStorage.setItem(GL_PROJECTION_SON_KEY, '0');
    rerender(<GLProjectionDes jet={JET_PHYSIQUE} queue={queue} />);
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(playTourSoundMock).toHaveBeenCalledTimes(1);
    localStorage.clear();
  });

  test('un jet derrière un autre roule d’abord : il ne sonne qu’une fois, à sa pose', () => {
    vi.useFakeTimers();
    playTourSoundMock.mockClear();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const queue = createGlOverlayQueue();
    const { rerender } = render(<GLProjectionDes jet={JET_SERVEUR} queue={queue} />);
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS + DES_RESULTAT_MS);
    });
    expect(playTourSoundMock).toHaveBeenCalledTimes(1);
    rerender(<GLProjectionDes jet={{ ...JET_SERVEUR, id: 60 }} queue={queue} />);
    expect(screen.getByTestId('gl-projection-des')).toHaveAttribute('data-etape', 'roule');
    expect(playTourSoundMock).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS);
    });
    expect(playTourSoundMock).toHaveBeenCalledTimes(2);
    localStorage.clear();
  });

  test('dés tirés par l’application : roulement, puis les faces sans texte, puis onFini', () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    const onFini = vi.fn();
    render(<GLProjectionDes jet={JET_SERVEUR} onFini={onFini} queue={queue} />);
    const des = screen.getByTestId('gl-projection-des');
    expect(des).toHaveAttribute('data-etape', 'roule');
    expect(des.querySelectorAll('.gl-dice-cube.is-rolling')).toHaveLength(2);
    // Pas d'addition pendant le roulement.
    expect(screen.queryByTestId('gl-projection-des-texte')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS);
    });
    expect(screen.getByTestId('gl-projection-des')).toHaveAttribute('data-etape', 'pose');
    expect(valeurs()).toEqual(['5', '3']);
    attendreLeTexte('5 + 3 = 8');
    expect(onFini).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(DES_RESULTAT_MS);
    });
    expect(onFini).toHaveBeenCalledTimes(1);
    expect(onFini.mock.calls[0][0]).toMatchObject({ type: 'jet', id: 41 });
  });

  test('dés physiques : faces posées sans roulement', () => {
    vi.useFakeTimers();
    render(<GLProjectionDes jet={JET_PHYSIQUE} queue={createGlOverlayQueue()} />);
    const des = screen.getByTestId('gl-projection-des');
    expect(des).toHaveAttribute('data-mode', 'physique');
    expect(des).toHaveAttribute('data-etape', 'pose');
    expect(des.querySelectorAll('.is-rolling')).toHaveLength(0);
    expect(valeurs()).toEqual(['5', '3']);
    attendreLeTexte('5 + 3 = 8');
  });

  test('le total servi dépasse les faces (Cordée), ou aucune face : le nombre seul', () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <GLProjectionDes jet={{ ...JET_PHYSIQUE, total: 9 }} queue={createGlOverlayQueue()} />,
    );
    attendreLeTexte('5 + 3 = 8 → 9', '9');
    unmount();
    render(
      <GLProjectionDes
        jet={{ ...JET_PHYSIQUE, faces: [], total: 6 }}
        queue={createGlOverlayQueue()}
      />,
    );
    expect(screen.queryAllByTestId('gl-dice-cube')).toHaveLength(0);
    attendreLeTexte('6', '6');
  });

  test('mouvement réduit : aucun roulement, l’état final tout de suite', () => {
    vi.useFakeTimers();
    const onFini = vi.fn();
    render(
      <GLProjectionDes
        jet={JET_SERVEUR}
        reducedMotion
        onFini={onFini}
        queue={createGlOverlayQueue()}
      />,
    );
    const des = screen.getByTestId('gl-projection-des');
    expect(des).toHaveAttribute('data-etape', 'pose');
    expect(des).toHaveClass('is-reduit');
    expect(des.querySelectorAll('.is-rolling')).toHaveLength(0);
    expect(valeurs()).toEqual(['5', '3']);
    act(() => {
      vi.advanceTimersByTime(DES_RESULTAT_MS);
    });
    expect(onFini).toHaveBeenCalledTimes(1);
  });

  test('un seul dé : un seul cube, sans texte', () => {
    vi.useFakeTimers();
    const unDe = { id: 43, teamId: 7, faces: [4], total: 4, mode: 'physique', unDe: true };
    render(<GLProjectionDes jet={unDe} queue={createGlOverlayQueue()} />);
    expect(valeurs()).toEqual(['4']);
    attendreLeTexte('4');
  });

  test('le dé gris du voile : le cube montre la face, « +7 » l’avance réelle', () => {
    vi.useFakeTimers();
    // Face 3, bonus du plateau 4 : le voile avance de 7, le cube dit 3 (jamais 7).
    const { unmount } = render(
      <GLProjectionDes
        deGris={{ id: 50, face: 3, avance: 7 }}
        reducedMotion
        queue={createGlOverlayQueue()}
      />,
    );
    const des = screen.getByTestId('gl-projection-des');
    expect(des).toHaveClass('gl-projection-des--gris');
    expect(des).toHaveAttribute('data-type', 'gris');
    expect(valeurs()).toEqual(['3']);
    attendreLeTexte('Le voile avance de 7 cases', '+7');
    unmount();
    // L'avance est celle de la face : le cube suffit.
    render(
      <GLProjectionDes
        deGris={{ id: 52, face: 3, avance: 3 }}
        reducedMotion
        queue={createGlOverlayQueue()}
      />,
    );
    attendreLeTexte('Le voile avance de 3 cases');
  });

  test('le dé gris sans face lisible (évènement ancien) : aucun cube, « +1 » seul', () => {
    vi.useFakeTimers();
    render(
      <GLProjectionDes deGris={{ id: 51, face: null, avance: 1 }} queue={createGlOverlayQueue()} />,
    );
    expect(screen.getByTestId('gl-projection-des')).toHaveAttribute('data-etape', 'pose');
    expect(screen.queryAllByTestId('gl-dice-cube')).toHaveLength(0);
    attendreLeTexte('Le voile avance d’une case', '+1');
  });

  test('aucun mot interdit, aucune bourse', () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <GLProjectionDes jet={JET_PHYSIQUE} queue={createGlOverlayQueue()} />,
    );
    expect(findForbiddenString(screen.getByTestId('gl-projection-des').textContent)).toBeNull();
    expect(screen.getByTestId('gl-projection-des').textContent).not.toMatch(/gemme|bourse/i);
    unmount();
    render(
      <GLProjectionDes deGris={{ id: 50, face: 2, avance: 6 }} queue={createGlOverlayQueue()} />,
    );
    act(() => {
      vi.advanceTimersByTime(DES_ROULEMENT_MS);
    });
    expect(findForbiddenString(screen.getByTestId('gl-projection-des').textContent)).toBeNull();
  });

  test('jamais par-dessus une question : elle ferme les dés d’office (onFini une fois)', () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    const onFini = vi.fn();
    render(<GLProjectionDes jet={JET_PHYSIQUE} onFini={onFini} queue={queue} />);
    expect(screen.getByTestId('gl-projection-des')).toBeTruthy();
    act(() => {
      queue.request('question');
    });
    expect(screen.queryByTestId('gl-projection-des')).toBeNull();
    expect(onFini).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(DES_ATTENTE_MAX_MS + DES_RESULTAT_MS);
    });
    expect(onFini).toHaveBeenCalledTimes(1);
  });

  test('une question déjà posée : les dés attendent, puis sont oubliés (aucune attente sans sortie)', () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    queue.request('question');
    const onFini = vi.fn();
    render(<GLProjectionDes jet={JET_SERVEUR} onFini={onFini} queue={queue} />);
    expect(screen.queryByTestId('gl-projection-des')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(DES_ATTENTE_MAX_MS);
    });
    expect(onFini).toHaveBeenCalledTimes(1);
  });

  test('sans jet ni dé gris : rien', () => {
    const { container } = render(<GLProjectionDes queue={createGlOverlayQueue()} />);
    expect(container.innerHTML).toBe('');
  });
});
