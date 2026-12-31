import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, renderHook } from '@testing-library/react';
import {
  CARTE_FONDU_MS,
  CARTE_SCENE_MS,
  useCarteEnScene,
} from '../../src/gl/components/tenir/projection/useCarteEnScene.js';
import { PARCHEMIN_FERME_MS } from '../../src/gl/hooks/useGlParchemin.js';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

const monter = (initialProps) => renderHook((p) => useCarteEnScene(p), { initialProps });
const avancer = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('useCarteEnScene — la carte de fin de tour entre et sort en scène', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    glOverlayQueue.reset();
  });
  afterEach(() => {
    glOverlayQueue.reset();
    vi.useRealTimers();
  });

  test('première lecture ou mouvement réduit : la carte est là tout de suite, sans scène', () => {
    const { result, rerender } = monter({ voulue: false, anime: false });
    rerender({ voulue: true, anime: false });
    expect(result.current).toMatchObject({ montree: true, etape: null });
    // La projection a fini sa première lecture : rien ne se rejoue.
    rerender({ voulue: true, anime: true });
    expect(result.current).toMatchObject({ montree: true, etape: null });
  });

  test('le tour se clôt : le plateau s’efface, la carte s’ouvre, la scène finit seule', () => {
    const { result, rerender } = monter({ voulue: false, anime: true });
    rerender({ voulue: true, anime: true, complete: true });
    expect(result.current).toMatchObject({ montree: false, etape: 'vers-carte' });
    avancer(CARTE_FONDU_MS);
    expect(result.current).toMatchObject({ montree: true, etape: 'ouverture', complete: true });
    avancer(CARTE_SCENE_MS);
    expect(result.current).toMatchObject({ montree: true, etape: null });
  });

  test('un toucher montre toute la carte', () => {
    const { result, rerender } = monter({ voulue: false, anime: true });
    rerender({ voulue: true, anime: true, complete: true });
    avancer(CARTE_FONDU_MS);
    fireEvent.pointerDown(document.body);
    expect(result.current).toMatchObject({ montree: true, etape: null });
  });

  test('« Voir le plateau » : elle se renroule d’abord ; un tour qui s’ouvre la retire aussitôt', () => {
    const { result, rerender } = monter({ voulue: true, anime: true });
    rerender({ voulue: false, anime: true, renroule: true });
    expect(result.current).toMatchObject({ montree: true, etape: 'fermeture' });
    avancer(PARCHEMIN_FERME_MS);
    expect(result.current).toMatchObject({ montree: false, etape: 'vers-plateau' });
    avancer(CARTE_FONDU_MS);
    expect(result.current).toMatchObject({ montree: false, etape: null });

    const autre = monter({ voulue: true, anime: true });
    autre.rerender({ voulue: false, anime: true });
    expect(autre.result.current).toMatchObject({ montree: false, etape: 'vers-plateau' });
  });

  test('rendue avant de s’ouvrir, redemandée pendant qu’elle se renroule', () => {
    const { result, rerender } = monter({ voulue: false, anime: true });
    rerender({ voulue: true, anime: true });
    rerender({ voulue: false, anime: true });
    expect(result.current).toMatchObject({ montree: false, etape: null });
    const autre = monter({ voulue: true, anime: true });
    autre.rerender({ voulue: false, anime: true, renroule: true });
    autre.rerender({ voulue: true, anime: true });
    expect(autre.result.current).toMatchObject({ montree: true, etape: null });
    avancer(5000);
    expect(autre.result.current.montree).toBe(true);
  });

  test('le bilan de la Lumière se lit d’abord : la carte attend, roulée, puis s’ouvre', () => {
    const { result, rerender } = monter({ voulue: false, anime: true });
    let id;
    act(() => {
      id = glOverlayQueue.request('moment');
    });
    rerender({ voulue: true, anime: true, complete: true });
    avancer(CARTE_FONDU_MS);
    expect(result.current).toMatchObject({ montree: true, etape: 'ouverture', attente: true });
    avancer(6000);
    expect(result.current.attente).toBe(true);
    act(() => glOverlayQueue.release(id));
    expect(result.current).toMatchObject({ etape: 'ouverture', attente: false });
    avancer(CARTE_SCENE_MS);
    expect(result.current.etape).toBeNull();
  });
});
