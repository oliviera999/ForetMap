import { describe, test, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGLKingdomZoneEditor } from '../../src/gl/hooks/useGLKingdomZoneEditor.js';

const AUDIO_A = '/uploads/media-library/audio/a.mp3';
const AUDIO_B = '/uploads/media-library/audio/b.mp3';

function makeZone(overrides = {}) {
  return {
    id: 5,
    label: 'Nord',
    color: '#22c55e',
    points: [
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ],
    musicUrls: [],
    ...overrides,
  };
}

describe('useGLKingdomZoneEditor — l’autovalidation ne doit pas écraser le brouillon en cours', () => {
  test('un reload de la même zone (nouvelle référence, même id) ne réinitialise pas draftMusicUrls', () => {
    const zoneV1 = makeZone();
    const { result, rerender } = renderHook(
      ({ zones }) => useGLKingdomZoneEditor({ zones, zoneMusicEnabled: true }),
      { initialProps: { zones: [zoneV1] } },
    );

    act(() => {
      result.current.selectZone(5);
    });
    // L'utilisateur ajoute une piste puis sélectionne une URL via la bibliothèque.
    act(() => {
      result.current.setDraftMusicUrls([AUDIO_A]);
    });
    expect(result.current.draftMusicUrls).toEqual([AUDIO_A]);

    // reload() post-autosave : nouvel objet zone (même id), contenu serveur encore vide.
    rerender({ zones: [makeZone()] });

    // Régression « le menu se replie / la piste ne s'applique pas » : le brouillon survit.
    expect(result.current.draftMusicUrls).toEqual([AUDIO_A]);
  });

  test('changer de zone sélectionnée recharge bien les brouillons depuis la zone', () => {
    const zoneA = makeZone({ id: 1, label: 'A', musicUrls: [AUDIO_A] });
    const zoneB = makeZone({ id: 2, label: 'B', musicUrls: [AUDIO_B] });
    const { result } = renderHook(() =>
      useGLKingdomZoneEditor({ zones: [zoneA, zoneB], zoneMusicEnabled: true }),
    );

    act(() => {
      result.current.selectZone(1);
    });
    expect(result.current.draftMusicUrls).toEqual([AUDIO_A]);
    expect(result.current.draftLabel).toBe('A');

    act(() => {
      result.current.selectZone(2);
    });
    expect(result.current.draftMusicUrls).toEqual([AUDIO_B]);
    expect(result.current.draftLabel).toBe('B');
  });

  test('désélectionner puis re-sélectionner la même zone recharge la valeur serveur', () => {
    const { result, rerender } = renderHook(
      ({ zones }) => useGLKingdomZoneEditor({ zones, zoneMusicEnabled: true }),
      { initialProps: { zones: [makeZone({ musicUrls: [AUDIO_A] })] } },
    );

    act(() => {
      result.current.selectZone(5);
    });
    expect(result.current.draftMusicUrls).toEqual([AUDIO_A]);

    // Désélection : cancelDrawMode réinitialise selectedZoneId à null.
    act(() => {
      result.current.cancelDrawMode();
    });
    expect(result.current.selectedZone).toBeNull();

    rerender({ zones: [makeZone({ musicUrls: [AUDIO_B] })] });
    act(() => {
      result.current.selectZone(5);
    });
    expect(result.current.draftMusicUrls).toEqual([AUDIO_B]);
  });
});

describe('useGLKingdomZoneEditor — changer de zone pendant l’attente de l’autosave (E17)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('les frappes de la zone quittée partent, la zone suivante n’est pas réenregistrée', async () => {
    vi.useFakeTimers();
    const zoneA = makeZone({ id: 1, label: 'A' });
    const zoneB = makeZone({ id: 2, label: 'B' });
    const onUpdateZone = vi.fn(async () => {});
    const { result } = renderHook(() =>
      useGLKingdomZoneEditor({ zones: [zoneA, zoneB], onUpdateZone }),
    );

    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('A modifiée');
    });
    // Moins de 800 ms plus tard, on clique sur une autre zone.
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      result.current.selectZone(2);
    });
    expect(result.current.draftLabel).toBe('B');

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateZone).toHaveBeenCalledTimes(1);
    expect(onUpdateZone).toHaveBeenCalledWith(1, expect.objectContaining({ label: 'A modifiée' }));
    expect(onUpdateZone).not.toHaveBeenCalledWith(2, expect.anything());
  });
});

describe('useGLKingdomZoneEditor — quitter une zone pendant l’attente ou l’envoi (lot H, E27)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** `onUpdateZone` dont chaque appel reste en vol jusqu'à `release()`. */
  function makeDeferredUpdate() {
    const pending = [];
    const onUpdateZone = vi.fn(
      () =>
        new Promise((resolve) => {
          pending.push(resolve);
        }),
    );
    const release = async () => {
      pending.shift()?.();
      await Promise.resolve();
      await Promise.resolve();
    };
    return { onUpdateZone, release };
  }

  test.each([
    ['toggleDrawMode', (r) => r.current.toggleDrawMode()],
    ['cancelDrawMode', (r) => r.current.cancelDrawMode()],
  ])('(a) %s dans les 800 ms envoie les frappes de la zone quittée', async (_name, gesture) => {
    vi.useFakeTimers();
    const onUpdateZone = vi.fn(async () => {});
    const { result } = renderHook(() =>
      useGLKingdomZoneEditor({ zones: [makeZone({ id: 1, label: 'A' })], onUpdateZone }),
    );
    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('A modifiée');
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      gesture(result);
    });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateZone).toHaveBeenCalledTimes(1);
    expect(onUpdateZone).toHaveBeenCalledWith(1, expect.objectContaining({ label: 'A modifiée' }));
  });

  test('(b) frappe dans la zone cible pendant le PUT de la zone quittée : elle part', async () => {
    vi.useFakeTimers();
    const { onUpdateZone, release } = makeDeferredUpdate();
    const zones = [makeZone({ id: 1, label: 'A' }), makeZone({ id: 2, label: 'B' })];
    const { result } = renderHook(() => useGLKingdomZoneEditor({ zones, onUpdateZone }));

    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('A modifiée');
    });
    await act(async () => {
      result.current.selectZone(2);
    });
    expect(onUpdateZone).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.setDraftLabel('B modifiée');
    });
    await act(async () => {
      await release();
    });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateZone).toHaveBeenCalledTimes(2);
    expect(onUpdateZone).toHaveBeenLastCalledWith(
      2,
      expect.objectContaining({ label: 'B modifiée' }),
    );
    await act(async () => {
      await release();
    });
  });

  test('(c) frappe dans A pendant son PUT, puis zone B : elle part pour A (E31, option gardée)', async () => {
    vi.useFakeTimers();
    const { onUpdateZone, release } = makeDeferredUpdate();
    const zones = [makeZone({ id: 1, label: 'A' }), makeZone({ id: 2, label: 'B' })];
    const { result } = renderHook(() => useGLKingdomZoneEditor({ zones, onUpdateZone }));

    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('A modifiée');
    });
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(onUpdateZone).toHaveBeenCalledTimes(1);

    // Frappe pendant le PUT de A, puis on passe à B : la frappe part pour A (`saveZoneMeta`
    // est une fermeture pure, le hook la garde d'une zone à l'autre).
    act(() => {
      result.current.setDraftLabel('A modifiée encore');
    });
    await act(async () => {
      result.current.selectZone(2);
    });
    await act(async () => {
      await release();
    });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateZone).toHaveBeenCalledTimes(2);
    expect(onUpdateZone).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ label: 'A modifiée encore' }),
    );
    expect(onUpdateZone).not.toHaveBeenCalledWith(2, expect.anything());
    expect(result.current.draftLabel).toBe('B');
    await act(async () => {
      await release();
    });
  });

  test('(b′) même zone, frappe pendant le PUT : elle part au tour suivant', async () => {
    vi.useFakeTimers();
    const { onUpdateZone, release } = makeDeferredUpdate();
    const { result } = renderHook(() =>
      useGLKingdomZoneEditor({ zones: [makeZone({ id: 1, label: 'A' })], onUpdateZone }),
    );

    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('A modifiée');
    });
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(onUpdateZone).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.setDraftLabel('A modifiée encore');
    });
    await act(async () => {
      await release();
    });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateZone).toHaveBeenCalledTimes(2);
    expect(onUpdateZone).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ label: 'A modifiée encore' }),
    );
    await act(async () => {
      await release();
    });
  });
});

/**
 * Audit G&L du 03/12, E41 (choix du prof du 02/12, point 3) : l'échec de l'envoi d'une zone
 * quittée nomme la zone et propose « Rouvrir » ; il n'est jamais l'erreur de la zone ouverte.
 */
describe('useGLKingdomZoneEditor — échec de l’envoi d’une zone quittée (E41)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('message nommé, sans erreur sur la zone ouverte ; « Rouvrir » revient à la zone', async () => {
    vi.useFakeTimers();
    const pending = [];
    const onUpdateZone = vi.fn(
      () =>
        new Promise((_resolve, reject) => {
          pending.push(() => reject(new Error('Refusé')));
        }),
    );
    const zones = [makeZone({ id: 1, label: 'Clairière' }), makeZone({ id: 2, label: 'Marais' })];
    const { result } = renderHook(() => useGLKingdomZoneEditor({ zones, onUpdateZone }));

    act(() => {
      result.current.selectZone(1);
    });
    act(() => {
      result.current.setDraftLabel('Clairière du nord');
    });
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(onUpdateZone).toHaveBeenCalledTimes(1);
    await act(async () => {
      result.current.selectZone(2);
    });
    await act(async () => {
      pending.shift()();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.zoneSaveError).toBe('');
    expect(result.current.zoneSaveLeftError).toMatchObject({ label: 'Clairière du nord' });

    await act(async () => {
      result.current.zoneSaveLeftError.reopen();
    });
    expect(result.current.selectedZoneId).toBe(1);
    expect(result.current.draftLabel).toBe('Clairière');
    expect(result.current.zoneSaveLeftError).toBeNull();
  });
});
