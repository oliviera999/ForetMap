import { describe, test, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { GLRolesDuJourConsole } from '../../src/gl/components/tenir/GLRolesDuJourConsole.jsx';

const EQUIPES = [
  {
    id: 5,
    name: 'Licornes A',
    rolesDuJour: [
      { playerId: 1, role: 'gestionnaire', prenom: 'Inès' },
      { playerId: 2, role: 'eclaireur', prenom: 'Malo' },
      { playerId: 3, role: 'secretaire', prenom: 'Lou' },
      { playerId: 1, role: 'assistant', prenom: 'Inès' },
    ],
  },
  { id: 6, name: 'Gnomes B' },
];

describe('GLRolesDuJourConsole — les rôles du jour à la console (lot roles-1)', () => {
  test('un seul volet, une colonne par équipe qui a ses rôles ; un élève, ses rôles ensemble', () => {
    render(<GLRolesDuJourConsole gameId={7} equipes={EQUIPES} />);
    const lignes = screen.getAllByTestId('gl-tour-roles-equipe');
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toHaveTextContent('Licornes A');
    const section = screen.getByTestId('gl-tour-roles-du-jour');
    expect(section.querySelectorAll('summary')).toHaveLength(1);
    expect(section.querySelector('summary')).toHaveTextContent('Rôles du jour');
    expect(section).toHaveTextContent('Gestionnaire et Assistante ou Assistant');
    expect(within(section).getAllByTestId('gl-tour-roles-echanger')).toHaveLength(3);
  });

  test('« Échanger » en deux touchers : l’échange part pour l’équipe, puis le tour se relit', async () => {
    const api = vi.fn(async () => ({ ok: true }));
    const onChanged = vi.fn();
    render(<GLRolesDuJourConsole gameId={7} equipes={EQUIPES} api={api} onChanged={onChanged} />);
    const [ines, , lou] = screen.getAllByTestId('gl-tour-roles-echanger');
    fireEvent.click(ines);
    expect(ines).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gl-tour-roles-aide')).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(lou);
    });
    expect(api).toHaveBeenCalledWith('/api/gl/games/7/tenir/tour/roles/echanger', 'POST', {
      teamId: 5,
      playerIds: [1, 3],
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('gl-tour-roles-aide')).toBeNull();
  });

  test('toucher deux fois le même membre annule ; un refus remonte son message', async () => {
    const api = vi.fn(async () => {
      throw new Error('Touchez deux membres de l’équipe qui ont un rôle aujourd’hui');
    });
    const onRefus = vi.fn();
    render(<GLRolesDuJourConsole gameId={7} equipes={EQUIPES} api={api} onRefus={onRefus} />);
    const [ines, malo] = screen.getAllByTestId('gl-tour-roles-echanger');
    fireEvent.click(ines);
    fireEvent.click(ines);
    expect(ines).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(ines);
    await act(async () => {
      fireEvent.click(malo);
    });
    expect(onRefus).toHaveBeenCalledWith(
      'Touchez deux membres de l’équipe qui ont un rôle aujourd’hui',
    );
  });

  test('aucune équipe avec des rôles : rien', () => {
    render(<GLRolesDuJourConsole gameId={7} equipes={[{ id: 6, name: 'Gnomes B' }]} />);
    expect(screen.queryByTestId('gl-tour-roles-du-jour')).toBeNull();
  });
});
