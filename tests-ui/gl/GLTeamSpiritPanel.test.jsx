import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

import { GLTeamSpiritPanel } from '../../src/gl/components/mj/GLTeamSpiritPanel.jsx';

const teams = [
  { id: 1, name: 'Gnomes A' },
  { id: 2, name: 'Licornes A' },
];

/** Ensemble unifié (M14) : six cartes gardées par défaut, le prof touche celles qu'il a retirées. */
describe('GLTeamSpiritPanel — « 6 par défaut »', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ items: [] });
  });

  test('sans rien toucher : 6 cartes gardées pour chaque équipe', () => {
    const onSave = vi.fn();
    render(<GLTeamSpiritPanel teams={teams} onSave={onSave} />);
    expect(screen.getByTestId('gl-team-spirit-total-1').textContent).toContain('6 / 6');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le bilan' }));
    expect(onSave).toHaveBeenCalledWith([
      { teamId: 1, cartesGardees: 6, cartes: [], note: null },
      { teamId: 2, cartesGardees: 6, cartes: [], note: null },
    ]);
  });

  test('toucher une carte la retire ; la retoucher la rend', () => {
    const onSave = vi.fn();
    render(<GLTeamSpiritPanel teams={teams} onSave={onSave} />);
    const carte2 = screen.getByRole('button', { name: 'Carte 2 retirée — Gnomes A' });
    const carte5 = screen.getByRole('button', { name: 'Carte 5 retirée — Gnomes A' });
    fireEvent.click(carte2);
    fireEvent.click(carte5);
    expect(carte2.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('gl-team-spirit-total-1').textContent).toContain('4 / 6');
    fireEvent.click(carte5);
    expect(screen.getByTestId('gl-team-spirit-total-1').textContent).toContain('5 / 6');
    fireEvent.change(screen.getByLabelText('Note — Licornes A'), {
      target: { value: 'belle entraide' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le bilan' }));
    expect(onSave).toHaveBeenCalledWith([
      { teamId: 1, cartesGardees: 5, cartes: [2], note: null },
      { teamId: 2, cartesGardees: 6, cartes: [], note: 'belle entraide' },
    ]);
  });
});

/** Audit des écrans du 19/11 : rouvert, le panneau relit le bilan enregistré du tour. */
describe('GLTeamSpiritPanel — relit le bilan enregistré', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('deux cartes retirées → rouvert, elles restent retirées ; second enregistrement identique', async () => {
    apiGlMock.mockResolvedValue({
      items: [
        // Un bilan d'un autre tour ne se relit pas.
        { roundNumber: 2, teamId: 2, cartesGardees: 3, cartes: [1, 2, 3], note: null },
        { roundNumber: 3, teamId: 1, cartesGardees: 4, cartes: [2, 5], note: 'à revoir' },
      ],
    });
    const onSave = vi.fn();
    render(<GLTeamSpiritPanel teams={teams} gameId={7} roundNumber={3} onSave={onSave} />);
    await waitFor(() =>
      expect(screen.getByTestId('gl-team-spirit-total-1').textContent).toContain('4 / 6'),
    );
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/team-spirit');
    expect(
      screen
        .getByRole('button', { name: 'Carte 2 retirée — Gnomes A' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen
        .getByRole('button', { name: 'Carte 5 retirée — Gnomes A' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByTestId('gl-team-spirit-total-2').textContent).toContain('6 / 6');
    expect(screen.queryByText('Bilan déjà enregistré : à vérifier')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le bilan' }));
    expect(onSave).toHaveBeenCalledWith([
      { teamId: 1, cartesGardees: 4, cartes: [2, 5], note: 'à revoir' },
      { teamId: 2, cartesGardees: 6, cartes: [], note: null },
    ]);
  });

  test('ancien bilan sans liste : retraits reconstitués dans l’ordre, « à vérifier »', async () => {
    apiGlMock.mockResolvedValue({
      items: [{ roundNumber: 1, teamId: 2, cartesGardees: 4, cartes: null, note: null }],
    });
    const onSave = vi.fn();
    render(<GLTeamSpiritPanel teams={teams} gameId={7} roundNumber={1} onSave={onSave} />);
    await waitFor(() =>
      expect(screen.getByTestId('gl-team-spirit-a-verifier-2').textContent).toContain(
        'Bilan déjà enregistré : à vérifier',
      ),
    );
    expect(screen.getByTestId('gl-team-spirit-total-2').textContent).toContain('4 / 6');
    expect(screen.queryByTestId('gl-team-spirit-a-verifier-1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le bilan' }));
    expect(onSave).toHaveBeenCalledWith([
      { teamId: 1, cartesGardees: 6, cartes: [], note: null },
      { teamId: 2, cartesGardees: 4, cartes: [1, 2], note: null },
    ]);
  });

  test('sans partie ni tour : aucune relecture', () => {
    render(<GLTeamSpiritPanel teams={teams} onSave={vi.fn()} />);
    expect(apiGlMock).not.toHaveBeenCalled();
  });
});
