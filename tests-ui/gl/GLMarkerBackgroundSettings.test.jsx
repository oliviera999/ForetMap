// @vitest-environment jsdom
import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GLMarkerBackgroundSettings } from '../../src/gl/components/settings/GLMarkerBackgroundSettings.jsx';

/**
 * E20 (audit G&L 2026-11-30, lot 12) — glisser le curseur de couleur envoyait un PUT (et un GET)
 * par mouvement, en parallèle et sans ordre garanti. La couleur vit maintenant en état local et
 * ne part qu'après une courte pause (ou en fin de geste) ; le champ reste actif pendant l'envoi.
 */

const SETTINGS = {
  'gameplay.marker_backgrounds': { label: '#112233', emoji: 'transparent', icon: 'transparent' },
};

function colorInput() {
  return screen.getAllByLabelText(/Couleur fond repère/)[0];
}

describe('GLMarkerBackgroundSettings — couleur personnalisée (E20)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('cinq mouvements du curseur → un seul envoi, avec la dernière couleur', () => {
    vi.useFakeTimers();
    const onSave = vi.fn();
    render(<GLMarkerBackgroundSettings settings={SETTINGS} savingKey={null} onSave={onSave} />);

    for (const hex of ['#111111', '#222222', '#333333', '#444444', '#555555']) {
      fireEvent.change(colorInput(), { target: { value: hex } });
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
    expect(onSave).not.toHaveBeenCalled();
    expect(colorInput()).toHaveValue('#555555');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      'gameplay.marker_backgrounds',
      expect.objectContaining({ label: '#555555' }),
    );
  });

  test('fin de geste (sortie du champ) : envoi immédiat, sans doublon ensuite', () => {
    vi.useFakeTimers();
    const onSave = vi.fn();
    render(<GLMarkerBackgroundSettings settings={SETTINGS} savingKey={null} onSave={onSave} />);
    fireEvent.change(colorInput(), { target: { value: '#abcdef' } });
    fireEvent.blur(colorInput());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      'gameplay.marker_backgrounds',
      expect.objectContaining({ label: '#abcdef' }),
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  test('pendant l’envoi, le champ couleur reste actif', () => {
    render(
      <GLMarkerBackgroundSettings
        settings={SETTINGS}
        savingKey="gameplay.marker_backgrounds"
        onSave={vi.fn()}
      />,
    );
    expect(colorInput()).not.toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Enregistrement…');
  });
});

/**
 * E24 (audit G&L 2026-12-01, lot I) — régression de E20 : le champ restant actif pendant l'envoi,
 * un second envoi parti avant la relecture du premier repartait de la valeur du rendu (ancienne)
 * et remettait l'autre ligne en arrière. Les envois sont désormais chaînés et fusionnent sur la
 * dernière valeur envoyée.
 */
function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('GLMarkerBackgroundSettings — envois rapprochés (E24)', () => {
  test('le second envoi attend le premier et garde la couleur des libellés', async () => {
    const first = deferred();
    const second = deferred();
    const onSave = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    // `settings` reste l'ancienne valeur : la relecture du serveur n'est pas encore arrivée.
    render(<GLMarkerBackgroundSettings settings={SETTINGS} savingKey={null} onSave={onSave} />);

    fireEvent.change(colorInput(), { target: { value: '#abcdef' } });
    fireEvent.blur(colorInput());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenLastCalledWith('gameplay.marker_backgrounds', {
      label: '#abcdef',
      emoji: 'transparent',
      icon: 'transparent',
    });

    // Pendant l'envoi : le champ reste actif et affiche la valeur en vol.
    expect(colorInput()).not.toBeDisabled();
    expect(colorInput()).toHaveValue('#abcdef');

    const emojiSelect = screen.getAllByRole('combobox')[1];
    fireEvent.change(emojiSelect, { target: { value: 'classic' } });
    // Chaînés : le second envoi ne part pas avant la fin du premier.
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(emojiSelect).toHaveValue('classic');
    expect(colorInput()).toHaveValue('#abcdef');

    await act(async () => {
      first.resolve();
      await first.promise;
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith('gameplay.marker_backgrounds', {
      label: '#abcdef',
      emoji: 'classic',
      icon: 'transparent',
    });

    await act(async () => {
      second.resolve();
      await second.promise;
    });
    // Chaîne vide : retour à la valeur des réglages reçue en props.
    expect(screen.getAllByRole('combobox')[1]).toHaveValue('transparent');
  });
});
