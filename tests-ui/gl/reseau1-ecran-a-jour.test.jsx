import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useGlTenirTour } from '../../src/gl/hooks/useGlTenirTour.js';
import { useGlChasse } from '../../src/gl/hooks/useGlChasse.js';
import { estTourPlusFrais } from '../../src/gl/hooks/useGlTenirEquipe.js';
import {
  relireSansTempsReel,
  GL_COUPURE_AVANT_RELECTURE_MS,
  GL_RELECTURE_PERIODE_MS,
} from '../../src/gl/realtime/glRelectureSansTempsReel.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

/** Une promesse que le test résout quand il veut. */
function differe() {
  let resoudre;
  const promesse = new Promise((ok) => {
    resoudre = ok;
  });
  return { promesse, resoudre };
}

/**
 * Chantier G&L « recette », lot reseau-1 (DEC-128) — l'écran d'équipe se met à jour sans
 * attendre le temps réel ni la relecture de la partie (13 s sur le Wi-Fi du lycée le 15/12).
 */
describe('lot reseau-1 : la réponse d’un geste met l’écran à jour', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('tour : le geste n’est plus « occupé » dès le tour relu, sans attendre la partie', async () => {
    const partie = differe();
    apiGlMock.mockImplementation(async (path, method) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 1, phase: 'jeu' } };
      if (method === 'POST') return { ok: true };
      return {};
    });
    const onChanged = vi.fn(() => partie.promesse);
    const { result } = renderHook(() => useGlTenirTour({ gameId: 7, onChanged }));
    await waitFor(() => expect(result.current.tour?.round?.phase).toBe('jeu'));
    const avant = result.current.demandeA;
    expect(avant).toBeGreaterThan(0);
    let geste;
    act(() => {
      geste = result.current.lancer({ mode: 'serveur' });
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    // La relecture de la partie traîne : le geste est déjà rendu.
    expect(result.current.busy).toBe(false);
    expect(result.current.demandeA).toBeGreaterThanOrEqual(avant);
    await act(async () => {
      partie.resoudre();
      await geste;
    });
  });

  test('chasse : le verdict de la fouille s’affiche avant la relecture du carnet et de la partie', async () => {
    const carnet = differe();
    let lectures = 0;
    apiGlMock.mockImplementation(async (path, method) => {
      if (String(path).endsWith('/chasse') && !method) {
        lectures += 1;
        return lectures === 1 ? { pages: [] } : carnet.promesse;
      }
      if (method === 'POST') return { verdict: 'tiede', zoneKey: 'z1' };
      return {};
    });
    const { result } = renderHook(() => useGlChasse({ gameId: 7, onChanged: vi.fn() }));
    await waitFor(() => expect(result.current.carnet).toEqual({ pages: [] }));
    let geste;
    act(() => {
      geste = result.current.fouiller({ x: 0.5, y: 0.5 });
    });
    await waitFor(() => expect(result.current.dernierVerdict?.verdict).toBe('tiede'));
    // Le carnet n'est pas encore relu : le verdict est déjà là.
    expect(lectures).toBe(2);
    await act(async () => {
      carnet.resoudre({ pages: [] });
      await geste;
    });
    expect(result.current.busy).toBe(false);
  });

  test('estTourPlusFrais : le tour relu après l’état de la partie fait foi ; sinon la partie', () => {
    expect(estTourPlusFrais(2000, 1000)).toBe(true);
    expect(estTourPlusFrais(1000, 2000)).toBe(false);
    expect(estTourPlusFrais(1000, 1000)).toBe(false);
    expect(estTourPlusFrais(null, 1000)).toBe(false);
    expect(estTourPlusFrais(2000, undefined)).toBe(false);
  });
});

/** Socket factice : `connected`, et les écouteurs `on` / `off` de Socket.IO. */
function fausseSocket(connected = true) {
  const ecouteurs = new Map();
  return {
    connected,
    on(evt, fn) {
      if (!ecouteurs.has(evt)) ecouteurs.set(evt, new Set());
      ecouteurs.get(evt).add(fn);
    },
    off(evt, fn) {
      ecouteurs.get(evt)?.delete(fn);
    },
    emettre(evt) {
      for (const fn of [...(ecouteurs.get(evt) || [])]) fn();
    },
    nombre() {
      let n = 0;
      for (const set of ecouteurs.values()) n += set.size;
      return n;
    },
  };
}

describe('lot reseau-1 : relecture de secours quand le temps réel est coupé', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('coupure de plus de 10 s : relecture, puis toutes les 5 s, et une dernière au retour', () => {
    const socket = fausseSocket(true);
    const relire = vi.fn();
    const arreter = relireSansTempsReel(socket, relire);
    socket.connected = false;
    socket.emettre('disconnect');
    vi.advanceTimersByTime(GL_COUPURE_AVANT_RELECTURE_MS - 1);
    expect(relire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(relire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(GL_RELECTURE_PERIODE_MS * 2);
    expect(relire).toHaveBeenCalledTimes(3);
    // Les tentatives de reconnexion ratées ne relancent pas le décompte.
    socket.emettre('connect_error');
    vi.advanceTimersByTime(GL_RELECTURE_PERIODE_MS);
    expect(relire).toHaveBeenCalledTimes(4);
    socket.connected = true;
    socket.emettre('connect');
    expect(relire).toHaveBeenCalledTimes(5);
    vi.advanceTimersByTime(GL_RELECTURE_PERIODE_MS * 4);
    expect(relire).toHaveBeenCalledTimes(5);
    arreter();
    expect(socket.nombre()).toBe(0);
  });

  test('coupure courte : rien n’est relu (la reconnexion la rattrape)', () => {
    const socket = fausseSocket(true);
    const relire = vi.fn();
    relireSansTempsReel(socket, relire);
    socket.emettre('disconnect');
    vi.advanceTimersByTime(4_000);
    socket.emettre('connect');
    vi.advanceTimersByTime(GL_COUPURE_AVANT_RELECTURE_MS * 2);
    expect(relire).not.toHaveBeenCalled();
  });

  test('socket qui ne se connecte jamais : même règle ; l’arrêt coupe les minuteurs', () => {
    const socket = fausseSocket(false);
    const relire = vi.fn(() => Promise.reject(new Error('réseau')));
    const arreter = relireSansTempsReel(socket, relire);
    vi.advanceTimersByTime(GL_COUPURE_AVANT_RELECTURE_MS + GL_RELECTURE_PERIODE_MS);
    expect(relire).toHaveBeenCalledTimes(2);
    arreter();
    vi.advanceTimersByTime(GL_RELECTURE_PERIODE_MS * 3);
    expect(relire).toHaveBeenCalledTimes(2);
  });
});
