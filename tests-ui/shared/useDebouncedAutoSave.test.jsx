import { describe, test, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebouncedAutoSave } from '../../src/shared/hooks/useDebouncedAutoSave.js';

/**
 * Lot H de l'audit G&L du 01/12 (E27, E23, E25) : la réponse d'un envoi ne fait autorité que
 * sur ce qui a été envoyé, et seulement pour la fiche (clé) d'où il est parti.
 */

/** `onSave` contrôlé : chaque appel est journalisé et reste en vol jusqu'à `release()`. */
function makeControlledSave({ returns = 'nothing' } = {}) {
  const calls = [];
  const pending = [];
  const factory = (label) => () => {
    const entry = { label };
    calls.push(entry);
    return new Promise((resolve) => {
      pending.push(() => resolve(returns === 'value' ? entry.label.value : undefined));
    });
  };
  const releaseNext = async () => {
    const release = pending.shift();
    release?.();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { calls, factory, releaseNext };
}

function renderAutoSave(controlled, initialProps) {
  return renderHook(
    ({ value, resetKey }) =>
      useDebouncedAutoSave({
        value,
        resetKey,
        debounceMs: 60_000,
        onSave: controlled.factory({ key: resetKey, value }),
      }),
    { initialProps },
  );
}

describe('useDebouncedAutoSave — réponse d’un envoi (lot H, E27)', () => {
  test('un `onSave` qui ne rend rien n’efface pas une frappe faite pendant le vol (E27 b′)', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'z1' });

    rerender({ value: 'b', resetKey: 'z1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    expect(controlled.calls.map((c) => c.label.value)).toEqual(['b']);

    // Frappe pendant l'envoi.
    rerender({ value: 'bc', resetKey: 'z1' });
    await act(async () => {
      await controlled.releaseNext();
    });

    // La frappe reste à envoyer : la ligne de base est ce qui est parti (« b »), pas « bc ».
    expect(result.current.isDirty).toBe(true);
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    expect(controlled.calls.map((c) => c.label.value)).toEqual(['b', 'bc']);
    await act(async () => {
      await controlled.releaseNext();
    });
    expect(result.current.isDirty).toBe(false);
  });

  test('une clé changée pendant le vol ne touche pas la nouvelle ligne de base (E27 b)', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'z1' });

    rerender({ value: 'a modifiée', resetKey: 'z1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });

    // On passe à la zone 2, puis on y tape pendant l'envoi de la zone 1.
    rerender({ value: 'B', resetKey: 'z2' });
    rerender({ value: 'B modifiée', resetKey: 'z2' });
    await act(async () => {
      await controlled.releaseNext();
    });

    expect(result.current.isDirty).toBe(true);
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'z1', value: 'a modifiée' },
      { key: 'z2', value: 'B modifiée' },
    ]);
  });

  test('la valeur rendue par un envoi d’une autre clé n’est pas prise pour ligne de base', async () => {
    const controlled = makeControlledSave({ returns: 'value' });
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    rerender({ value: 'X', resetKey: 'k2' });
    await act(async () => {
      await controlled.releaseNext();
    });

    // La fiche k2 est intacte : rien à enregistrer.
    expect(result.current.isDirty).toBe(false);
    expect(result.current.status).toBe('saved');
  });
});

describe('useDebouncedAutoSave — file d’attente d’un flush pendant un envoi (lot H, E25)', () => {
  test('l’instantané mis en file part avec son propre `onSave`, même si la clé a changé', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    // Frappe pendant l'envoi, puis on quitte la fiche : `flush` met l'instantané en file.
    rerender({ value: 'bc', resetKey: 'k1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    rerender({ value: '', resetKey: 'k2' });

    await act(async () => {
      await controlled.releaseNext();
    });

    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k1', value: 'bc' },
    ]);
    await act(async () => {
      await controlled.releaseNext();
    });
    // La nouvelle fiche n'est pas touchée.
    expect(result.current.isDirty).toBe(false);
  });

  test('l’instantané identique au dernier envoi est sauté', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    // On quitte la fiche sans nouvelle frappe : l'instantané (« b ») est celui qui est en vol.
    await act(async () => {
      void result.current.flush();
      await Promise.resolve();
    });
    rerender({ value: '', resetKey: 'k2' });

    await act(async () => {
      await controlled.releaseNext();
    });
    expect(controlled.calls.map((c) => c.label.value)).toEqual(['b']);
  });
});
