import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * P13 (audits G&L du 30/11/2026, lot 10, et du 01/12/2026, lot N) : le peuple d'une équipe se fixe
 * au démarrage, pour toutes les parties (« Tenir à deux » comme jeu classique). Hors brouillon, le
 * sélecteur « Type » de l'équipe en cours d'édition est désactivé, avec une aide. Le brouillon et
 * la création d'une équipe ne changent pas.
 */

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

import GLGameMasterConsoleTeams from '../../src/gl/components/mj/GLGameMasterConsoleTeams.jsx';

function renderTeams(overrides = {}) {
  const props = {
    game: { id: 9, name: 'Partie test', status: 'draft' },
    teams: [],
    teamForm: { name: 'Eq', type: 'gnome', mascotId: '', color: '#22c55e' },
    setTeamForm: vi.fn(),
    editingTeamId: 5,
    selectableMascots: [],
    defaultMascotByType: () => '',
    addTeam: vi.fn(),
    upsertTeam: (e) => e.preventDefault(),
    resetTeamEditing: vi.fn(),
    teamListRows: [],
    rosterRefreshKey: 0,
    vitalityEnabled: false,
    canImpersonate: false,
    onImpersonationApplied: null,
    onReloadGame: vi.fn(),
    setRosterRefreshKey: vi.fn(),
    onGoToParties: vi.fn(),
    busy: false,
    ...overrides,
  };
  return render(<GLGameMasterConsoleTeams {...props} />);
}

const typeSelect = () => screen.getByTestId('gl-team-type-select');
const HINT = /Partie démarrée : le peuple d’une équipe se fixe au démarrage/i;

describe('GLGameMasterConsoleTeams — peuple verrouillé hors brouillon', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ rate: null, gamesCount: 0 });
  });

  test('« Tenir » en cours : sélecteur désactivé, aide affichée', () => {
    renderTeams({ game: { id: 9, name: 'P', status: 'live', tenir_profil: 'complet' } });
    expect(typeSelect().disabled).toBe(true);
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(typeSelect().getAttribute('aria-describedby')).toBe('gl-team-type-locked-hint');
  });

  test('« Tenir » en pause : sélecteur désactivé', () => {
    renderTeams({ game: { id: 9, name: 'P', status: 'paused', tenir_profil: 'complet' } });
    expect(typeSelect().disabled).toBe(true);
  });

  test('« Tenir » en brouillon : sélecteur actif, pas d’aide', () => {
    renderTeams({ game: { id: 9, name: 'P', status: 'draft', tenir_profil: 'complet' } });
    expect(typeSelect().disabled).toBe(false);
    expect(screen.queryByText(HINT)).toBeNull();
  });

  for (const status of ['live', 'paused', 'ended']) {
    test(`jeu classique ${status} : sélecteur désactivé, aide affichée`, () => {
      renderTeams({ game: { id: 9, name: 'P', status, tenir_profil: null } });
      expect(typeSelect().disabled).toBe(true);
      expect(screen.getByText(HINT)).toBeTruthy();
    });
  }

  test('jeu classique en brouillon : sélecteur actif, pas d’aide', () => {
    renderTeams({ game: { id: 9, name: 'P', status: 'draft', tenir_profil: null } });
    expect(typeSelect().disabled).toBe(false);
    expect(screen.queryByText(HINT)).toBeNull();
  });

  test('« Tenir » en cours, nouvelle équipe (pas d’édition) : sélecteur actif', () => {
    renderTeams({
      game: { id: 9, name: 'P', status: 'live', tenir_profil: 'complet' },
      editingTeamId: null,
    });
    expect(typeSelect().disabled).toBe(false);
  });
});
