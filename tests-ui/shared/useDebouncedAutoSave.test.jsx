import { describe, test, expect, vi } from 'vitest';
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
    return new Promise((resolve, reject) => {
      pending.push((error) =>
        error ? reject(error) : resolve(returns === 'value' ? entry.label.value : undefined),
      );
    });
  };
  const settle = async (error) => {
    const release = pending.shift();
    release?.(error);
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const releaseNext = () => settle(null);
  const failNext = () => settle(new Error('Refusé'));
  return { calls, factory, releaseNext, failNext };
}

function renderAutoSave(controlled, initialProps, options = {}) {
  return renderHook(
    ({ value, resetKey }) =>
      useDebouncedAutoSave({
        value,
        resetKey,
        debounceMs: 60_000,
        onSave: controlled.factory({ key: resetKey, value }),
        ...options,
      }),
    { initialProps },
  );
}

/** Envoie la saisie en attente (`flush`), sans l'attendre. */
async function flushNow(result) {
  await act(async () => {
    void result.current.flush();
    await Promise.resolve();
  });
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
  // Ces deux cas valent pour les écrans qui demandent l'envoi d'une époque à l'autre
  // (`keepQueuedOnReset`, audit G&L du 02/12, E31) ; par défaut, voir plus bas.
  test('l’instantané mis en file part avec son propre `onSave`, même si la clé a changé', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(
      controlled,
      { value: 'a', resetKey: 'k1' },
      { keepQueuedOnReset: true },
    );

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
    const { result, rerender } = renderAutoSave(
      controlled,
      { value: 'a', resetKey: 'k1' },
      { keepQueuedOnReset: true },
    );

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

describe('useDebouncedAutoSave — saisie en file d’une fiche quittée (audit G&L du 02/12, E31, E32)', () => {
  test('par défaut, l’instantané d’une clé quittée ne part pas (E31)', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    // Frappe pendant l'envoi, mise en file, puis on quitte la fiche.
    rerender({ value: 'bc', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'B', resetKey: 'k2' });

    await act(async () => {
      await controlled.releaseNext();
    });
    await act(async () => {
      await controlled.releaseNext();
    });

    // L'`onSave` figé de k1 ne repart pas : il pourrait relire l'état de la fiche k2.
    expect(controlled.calls.map((c) => c.label)).toEqual([{ key: 'k1', value: 'b' }]);
    expect(result.current.isDirty).toBe(false);
  });

  test('par défaut, une frappe de la nouvelle fiche faite pendant le vol part toujours', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'B', resetKey: 'k2' });
    rerender({ value: 'BC', resetKey: 'k2' });
    await flushNow(result);
    await act(async () => {
      await controlled.releaseNext();
    });

    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k2', value: 'BC' },
    ]);
    await act(async () => {
      await controlled.releaseNext();
    });
    expect(result.current.isDirty).toBe(false);
  });

  test('avec `keepQueuedOnReset`, k1 puis k2 partent dans l’ordre (E32)', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(
      controlled,
      { value: 'a', resetKey: 'k1' },
      { keepQueuedOnReset: true },
    );

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'bc', resetKey: 'k1' });
    await flushNow(result);
    // Fiche k2 ouverte et modifiée pendant le même vol : sa frappe ne prend pas la place de k1.
    rerender({ value: 'X', resetKey: 'k2' });
    rerender({ value: 'XY', resetKey: 'k2' });
    await flushNow(result);

    await act(async () => {
      await controlled.releaseNext();
    });
    await act(async () => {
      await controlled.releaseNext();
    });
    await act(async () => {
      await controlled.releaseNext();
    });

    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k1', value: 'bc' },
      { key: 'k2', value: 'XY' },
    ]);
    expect(result.current.isDirty).toBe(false);
  });

  test('avec `keepQueuedOnReset`, un instantané de k1 sans changement ne bloque pas k2', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(
      controlled,
      { value: 'a', resetKey: 'k1' },
      { keepQueuedOnReset: true },
    );

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    // On quitte k1 sans nouvelle frappe : son instantané (« b ») est celui qui est en vol.
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    rerender({ value: 'XY', resetKey: 'k2' });
    await flushNow(result);

    await act(async () => {
      await controlled.releaseNext();
    });
    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k2', value: 'XY' },
    ]);
    await act(async () => {
      await controlled.releaseNext();
    });
    expect(result.current.isDirty).toBe(false);
  });

  test('avec `keepQueuedOnReset`, un échec sur k1 ne perd pas k2 (E32)', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(
      controlled,
      { value: 'a', resetKey: 'k1' },
      { keepQueuedOnReset: true },
    );

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'bc', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    rerender({ value: 'XY', resetKey: 'k2' });
    await flushNow(result);

    // L'envoi de k1 échoue : la frappe en file de k1 n'est pas relancée (pas de boucle sur un
    // 409), celle de k2 part.
    await act(async () => {
      await controlled.failNext();
    });
    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k2', value: 'XY' },
    ]);
    await act(async () => {
      await controlled.releaseNext();
    });
    expect(result.current.isDirty).toBe(false);
  });
});

/**
 * Audit G&L du 03/12, E41 : l'échec de l'envoi d'une fiche quittée ne retire que sa propre place
 * dans la file et ne pose pas l'erreur sur la fiche ouverte. Il est signalé à part, avec le nom
 * de la fiche et un moyen d'y revenir (choix du prof du 02/12, point 3).
 */
function renderLabelled(controlled, initialProps, options = {}) {
  const reopens = {};
  const view = renderHook(
    ({ value, resetKey }) => {
      if (!reopens[resetKey]) reopens[resetKey] = vi.fn();
      return useDebouncedAutoSave({
        value,
        resetKey,
        debounceMs: 60_000,
        onSave: controlled.factory({ key: resetKey, value }),
        entryLabel: `Fiche ${resetKey}`,
        onReopen: reopens[resetKey],
        ...options,
      });
    },
    { initialProps },
  );
  return { ...view, reopens };
}

describe('useDebouncedAutoSave — échec de l’envoi d’une fiche quittée (audit G&L du 03/12, E41)', () => {
  for (const keepQueuedOnReset of [false, true]) {
    const mode = keepQueuedOnReset ? 'avec `keepQueuedOnReset`' : 'par défaut';

    test(`${mode} : la frappe de la fiche ouverte part et l’erreur n’est pas posée sur elle`, async () => {
      const controlled = makeControlledSave();
      const { result, rerender } = renderLabelled(
        controlled,
        { value: 'a', resetKey: 'k1' },
        { keepQueuedOnReset },
      );

      rerender({ value: 'b', resetKey: 'k1' });
      await flushNow(result);
      rerender({ value: 'X', resetKey: 'k2' });
      rerender({ value: 'XY', resetKey: 'k2' });
      await flushNow(result);

      await act(async () => {
        await controlled.failNext();
      });
      expect(controlled.calls.map((c) => c.label)).toEqual([
        { key: 'k1', value: 'b' },
        { key: 'k2', value: 'XY' },
      ]);
      expect(result.current.error).toBe('');
      expect(result.current.status).not.toBe('error');
      expect(result.current.leftError).toMatchObject({ label: 'Fiche k1' });
      expect(result.current.leftError.message).toContain('« Fiche k1 »');

      await act(async () => {
        await controlled.releaseNext();
      });
      expect(result.current.isDirty).toBe(false);
      // L'envoi réussi de la fiche ouverte ne masque pas l'échec de la fiche quittée.
      expect(result.current.leftError).toMatchObject({ label: 'Fiche k1' });
    });
  }

  test('par défaut, la saisie de la fiche ouverte n’est plus perdue en passant à une troisième', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderLabelled(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    rerender({ value: 'XY', resetKey: 'k2' });
    await flushNow(result);
    await act(async () => {
      await controlled.failNext();
    });
    // La frappe de k2 est partie à la fin de l'échec : passer à k3 ne la perd pas.
    rerender({ value: 'Z', resetKey: 'k3' });
    await act(async () => {
      await controlled.releaseNext();
    });
    expect(controlled.calls.map((c) => c.label)).toEqual([
      { key: 'k1', value: 'b' },
      { key: 'k2', value: 'XY' },
    ]);
  });

  test('« Rouvrir » appelle le `onReopen` de la fiche quittée et retire le message', async () => {
    const controlled = makeControlledSave();
    const { result, rerender, reopens } = renderLabelled(controlled, {
      value: 'a',
      resetKey: 'k1',
    });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    await act(async () => {
      await controlled.failNext();
    });
    expect(typeof result.current.leftError.reopen).toBe('function');
    act(() => {
      result.current.leftError.reopen();
    });
    expect(reopens.k1).toHaveBeenCalledTimes(1);
    expect(reopens.k2).not.toHaveBeenCalled();
    expect(result.current.leftError).toBeNull();
  });

  test('revenir à la fiche quittée par un autre chemin retire aussi le message', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderLabelled(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    await act(async () => {
      await controlled.failNext();
    });
    expect(result.current.leftError).not.toBeNull();
    rerender({ value: 'a', resetKey: 'k1' });
    expect(result.current.leftError).toBeNull();
  });

  test('sans nom de fiche : message de repli, sans « Rouvrir » si aucun `onReopen`', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderAutoSave(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    rerender({ value: 'X', resetKey: 'k2' });
    await act(async () => {
      await controlled.failNext();
    });
    expect(result.current.error).toBe('');
    expect(result.current.leftError.message).toBe(
      'La fiche précédente n’a pas été enregistrée. Rouvrez-la pour vérifier.',
    );
    expect(result.current.leftError.reopen).toBeUndefined();
  });

  test('un échec sur la fiche ouverte reste son erreur, sans message de fiche quittée', async () => {
    const controlled = makeControlledSave();
    const { result, rerender } = renderLabelled(controlled, { value: 'a', resetKey: 'k1' });

    rerender({ value: 'b', resetKey: 'k1' });
    await flushNow(result);
    await act(async () => {
      await controlled.failNext();
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('Refusé');
    expect(result.current.leftError).toBeNull();
  });
});
