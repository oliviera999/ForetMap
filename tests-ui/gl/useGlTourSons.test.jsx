import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';

/**
 * S2 de l'audit des sons (28/12/2026) : les sons dus attendent leur tour dans une file, qu'une
 * nouvelle lecture de l'état n'annule pas. Avant, trois sons dus et une relecture 200 ms après
 * n'en laissaient jouer qu'un.
 */
const playTourSoundMock = vi.hoisted(() => vi.fn(() => true));
vi.mock('../../src/gl/utils/glVoyageurSounds.js', async (importOriginal) => ({
  ...(await importOriginal()),
  playTourSound: playTourSoundMock,
}));

import {
  TOUR_SONS_ATTENTE_MAX_MS,
  TOUR_SONS_ECART_MS,
  useGlTourSons,
} from '../../src/gl/hooks/useGlTourSons.js';
import { GL_PROJECTION_SON_KEY } from '../../src/gl/utils/glProjectionSon.js';

const base = [{ id: 1, eventType: 'tour_ouvert' }];
const trois = [
  ...base,
  { id: 2, eventType: 'dice_roll', teamId: 3 },
  { id: 3, eventType: 'qcm_answer', teamId: 3, payload: { correct: true } },
  { id: 4, eventType: 'fouille', teamId: 3 },
];
const joues = () => playTourSoundMock.mock.calls.map(([kind]) => kind);

describe('useGlTourSons — la file', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    playTourSoundMock.mockClear();
    localStorage.clear();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
  });
  afterEach(() => vi.useRealTimers());

  const monter = () =>
    renderHook(({ events }) => useGlTourSons({ surface: 'projection', events }), {
      initialProps: { events: base },
    });

  test('une relecture 200 ms après n’annule rien : les sons se suivent, les nouveaux derrière', () => {
    const { rerender } = monter();
    rerender({ events: trois });
    expect(joues()).toEqual(['des']);
    vi.advanceTimersByTime(200);
    rerender({ events: [...trois, { id: 5, eventType: 'page_tenue' }] });
    expect(joues()).toEqual(['des']);
    vi.advanceTimersByTime(TOUR_SONS_ECART_MS - 200);
    expect(joues()).toEqual(['des', 'bonne-reponse']);
    vi.advanceTimersByTime(TOUR_SONS_ECART_MS);
    expect(joues()).toEqual(['des', 'bonne-reponse', 'fouille']);
    // La fin de la fouille se laisse recouvrir : le suivant n'attend pas deux secondes.
    vi.advanceTimersByTime(900);
    expect(joues()).toEqual(['des', 'bonne-reponse', 'fouille', 'page-tenue']);
  });

  test('des dés montrés à l’écran : ce qui suit le jet, camp compris, attend qu’ils soient posés', () => {
    const { rerender } = renderHook(
      ({ events, auCamp }) =>
        useGlTourSons({ surface: 'projection', desMontres: true, events, auCamp }),
      { initialProps: { events: base, auCamp: false } },
    );
    const jet = { id: 2, eventType: 'dice_roll', teamId: 3, payload: { mode: 'serveur' } };
    const arrivee = { id: 3, eventType: 'arrivee_camp', teamId: 3, payload: { premiere: true } };
    rerender({ events: [...base, jet, arrivee], auCamp: true });
    vi.advanceTimersByTime(1200);
    expect(joues()).toEqual([]);
    vi.advanceTimersByTime(600);
    expect(joues()).toEqual(['camp']);
  });

  test('la note d’une page trouvée n’est pas recouverte par le son suivant', () => {
    const { rerender } = monter();
    rerender({
      events: [
        ...base,
        { id: 2, eventType: 'page_trouvee', teamId: 3, payload: { rang: 2 } },
        { id: 3, eventType: 'page_tenue', teamId: 3 },
      ],
    });
    vi.advanceTimersByTime(TOUR_SONS_ECART_MS + 100);
    expect(joues()).toEqual(['page-trouvee']);
    vi.advanceTimersByTime(500);
    expect(joues()).toEqual(['page-trouvee', 'page-tenue']);
  });

  test('la file ne prend pas de retard : au-delà de l’attente la plus longue, le son est oublié', () => {
    const { rerender } = monter();
    let events = base;
    for (let i = 0; i < 6; i += 1) {
      events = [
        ...events,
        ...[1, 2, 3].map((k) => ({ id: 10 * i + k + 1, eventType: 'page_tenue' })),
      ];
      rerender({ events });
    }
    vi.advanceTimersByTime(20000);
    expect(joues()).toHaveLength(TOUR_SONS_ATTENTE_MAX_MS / TOUR_SONS_ECART_MS + 1);
  });

  test('un son long se laisse finir : le carnet complet n’est pas couvert par le suivant', () => {
    const { rerender } = monter();
    rerender({
      events: [...base, { id: 2, eventType: 'carnet_complet' }, { id: 3, eventType: 'page_tenue' }],
    });
    vi.advanceTimersByTime(1000);
    expect(joues()).toEqual(['carnet-complet']);
    vi.advanceTimersByTime(1000);
    expect(joues()).toEqual(['carnet-complet', 'page-tenue']);
  });

  test('le son coupé pendant l’attente, ou l’écran fermé : plus rien ne sonne', () => {
    const { rerender, unmount } = monter();
    rerender({ events: trois });
    localStorage.setItem(GL_PROJECTION_SON_KEY, '0');
    vi.advanceTimersByTime(TOUR_SONS_ECART_MS);
    expect(joues()).toEqual(['des']);
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    unmount();
    vi.advanceTimersByTime(5000);
    expect(joues()).toEqual(['des']);
  });
});
