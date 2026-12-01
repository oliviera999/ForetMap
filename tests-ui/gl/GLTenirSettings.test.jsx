import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GLTenirSettings } from '../../src/gl/components/settings/GLTenirSettings.jsx';

function renderSettings(props = {}) {
  return render(
    <GLTenirSettings
      settings={{}}
      savingKey=""
      onSaveSetting={vi.fn()}
      onToggle={vi.fn()}
      {...props}
    />,
  );
}

describe('GLTenirSettings', () => {
  test('rend les interrupteurs, la surface et les plafonds', () => {
    renderSettings();
    expect(screen.getByText(/Tenir à deux \(mouture v2\)/)).toBeInTheDocument();
    // « Tenir à deux » est le seul jeu (décision 16) : la mouture ne se coupe plus d'ici.
    expect(screen.queryByText(/Mouture « Tenir à deux » active/)).toBeNull();
    expect(screen.getByText('Surface par défaut d’une nouvelle partie')).toBeInTheDocument();
    // Ensemble unifié (M1) : une seule monnaie — le plafond des cœurs a quitté ces réglages.
    expect(screen.queryByText('Cœurs maximum')).toBeNull();
    expect(screen.getByText('Gemmes maximum')).toBeInTheDocument();
  });

  test('reflète les valeurs courantes (booléen, enum entre guillemets, json)', () => {
    renderSettings({
      settings: {
        'gameplay.tenir_questions_de_case': true,
        'gameplay.tenir_voile': false,
        'gameplay.tenir_surface': '"tablette"',
        'gameplay.tenir_fouilles_par_tour': 2,
        'gameplay.tenir_voile_bonus_par_plateau': '{"1":3,"2":4,"3":5,"4":6}',
      },
    });
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes[0].checked).toBe(true);
    const voile = screen.getByLabelText('Le voile');
    expect(voile.checked).toBe(false);
    expect(screen.getAllByRole('combobox')[0].value).toBe('tablette');
    expect(screen.getByLabelText('Fouilles par équipe et par tour').value).toBe('2');
  });

  // Audit du 01/12, M13 : la bonne réponse ne rend plus le dé.
  test('libellé de la question de case : une case de plus et une sonde', () => {
    renderSettings();
    expect(
      screen.getByText('Question de case : juste → une case de plus et une sonde'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/on relance/)).toBeNull();
  });

  test('appelle onToggle sur un interrupteur et onSaveSetting sur la surface', () => {
    const onToggle = vi.fn();
    const onSaveSetting = vi.fn();
    renderSettings({ onToggle, onSaveSetting });
    fireEvent.click(screen.getByLabelText('Le voile'));
    expect(onToggle).toHaveBeenCalledWith('gameplay.tenir_voile', true);
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'tablette' } });
    expect(onSaveSetting).toHaveBeenCalledWith('gameplay.tenir_surface', 'tablette');
  });

  // Décision 25 (« S2 », 23/11) : deux surfaces proposées, Tablettes et Tableau.
  test('le sélecteur de surface ne propose que tableau et tablette', () => {
    renderSettings();
    const options = [...screen.getAllByRole('combobox')[0].querySelectorAll('option')];
    expect(options.map((o) => o.value).sort()).toEqual(['tableau', 'tablette']);
    expect(screen.getByText('Tablettes (les équipes jouent en même temps)')).toBeInTheDocument();
    expect(
      screen.getByText('Tableau (une équipe à la fois, le prof porte les gestes)'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Hybride/)).toBeNull();
    expect(screen.getByText('Marché pendant le tour (tablettes)')).toBeInTheDocument();
  });

  test('réglage à `hybride` → option désactivée affichée', () => {
    renderSettings({ settings: { 'gameplay.tenir_surface': '"hybride"' } });
    expect(screen.getAllByRole('combobox')[0].value).toBe('hybride');
    const ancienne = screen.getByRole('option', { name: 'Hybride (ancienne valeur)' });
    expect(ancienne.disabled).toBe(true);
  });

  test('un nombre est enregistré au blur avec sa valeur entière', () => {
    const onSaveSetting = vi.fn();
    renderSettings({ onSaveSetting, settings: { 'gameplay.tenir_des_count': 2 } });
    const input = screen.getByLabelText('Dés du geste Lancer');
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.blur(input);
    expect(onSaveSetting).toHaveBeenCalledWith('gameplay.tenir_des_count', 3);
  });

  test('un objet json est enregistré champ par champ', () => {
    const onSaveSetting = vi.fn();
    renderSettings({
      onSaveSetting,
      settings: { 'gameplay.tenir_fouille_seuils': { chaud: 0.06, tiede: 0.15 } },
    });
    const chaud = screen.getByLabelText('Chaud (≤)');
    fireEvent.change(chaud, { target: { value: '0.05' } });
    fireEvent.blur(chaud);
    expect(onSaveSetting).toHaveBeenCalledWith('gameplay.tenir_fouille_seuils', {
      chaud: 0.05,
      tiede: 0.15,
    });
  });

  test("désactive le contrôle en cours d'enregistrement", () => {
    renderSettings({ savingKey: 'gameplay.tenir_voile' });
    expect(screen.getByLabelText('Le voile').disabled).toBe(true);
  });
});
