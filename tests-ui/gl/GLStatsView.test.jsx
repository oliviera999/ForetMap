import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLStatsView } from '../../src/gl/components/GLStatsView.jsx';

vi.mock('../../src/gl/hooks/useGLPlayerStats.js', () => ({
  useGLPlayerStats: vi.fn(),
}));

import { useGLPlayerStats } from '../../src/gl/hooks/useGLPlayerStats.js';

describe('GLStatsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('affiche le chargement', () => {
    useGLPlayerStats.mockReturnValue({ data: null, loading: true, error: '', reload: vi.fn() });
    render(<GLStatsView mode="self" />);
    expect(screen.getByText(/Chargement…/i)).toBeTruthy();
  });

  it('affiche les stats perso avec vitalité et apprentissages', () => {
    useGLPlayerStats.mockReturnValue({
      data: {
        pseudo: 'JoueurTest',
        vitalityEnabled: true,
        stats: {
          hearts: 5,
          gems: 4,
          hearts_gained: 2,
          hearts_lost: 1,
          gems_gained: 0,
          gems_lost: 2,
          species_learned: 3,
          glossary_learned: 2,
          tutorials_read: 1,
        },
        catalogTotals: { species_total: 10, glossary_total: 20, tutorials_total: 5 },
      },
      loading: false,
      error: '',
      reload: vi.fn(),
    });
    render(<GLStatsView mode="self" />);
    expect(screen.getByText(/Ma bourse et mes progrès/i)).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText(/Espèces étudiées/i)).toBeTruthy();
    expect(screen.getByText(/3 \/ 10/)).toBeTruthy();
  });

  it('affiche une erreur avec bouton réessayer', () => {
    const reload = vi.fn();
    useGLPlayerStats.mockReturnValue({
      data: null,
      loading: false,
      error: 'Erreur réseau',
      reload,
    });
    render(<GLStatsView mode="self" />);
    expect(screen.getByText('Erreur réseau')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Réessayer/i })).toBeTruthy();
  });

  const donneesEleve = (catalogTotals, stats = {}) => ({
    data: {
      pseudo: 'joueur-a',
      vitalityEnabled: false,
      stats: { species_learned: 3, glossary_learned: 2, tutorials_read: 0, ...stats },
      catalogTotals,
    },
    loading: false,
    error: '',
    reload: vi.fn(),
  });

  it('explique que le total suit les mondes visités, et tait les tutoriels absents', () => {
    useGLPlayerStats.mockReturnValue(
      donneesEleve({ species_total: 49, glossary_total: 213, tutorials_total: 0 }),
    );
    render(<GLStatsView mode="self" />);
    expect(screen.getByText('3 / 49')).toBeTruthy();
    expect(screen.getByText(/mondes que tu as visités/i)).toBeTruthy();
    expect(screen.queryByText(/Tutoriels lus/i)).toBeNull();
  });

  it('sans monde visité, montre le nombre seul', () => {
    useGLPlayerStats.mockReturnValue(
      donneesEleve({ species_total: null, glossary_total: null, tutorials_total: 0 }),
    );
    render(<GLStatsView mode="self" />);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.queryByText(/mondes que tu as visités/i)).toBeNull();
  });

  it('vue classe : chaque élève a son propre total', () => {
    const eleve = (id, pseudo, total) => ({
      id,
      pseudo,
      stats: { species_learned: 1, glossary_learned: 0, tutorials_read: 0 },
      catalogTotals: { species_total: total, glossary_total: 200, tutorials_total: 0 },
    });
    const catalog = { species_total: 147, glossary_total: 400, tutorials_total: 0 };
    useGLPlayerStats.mockReturnValue({
      data: {
        classId: 1,
        vitalityEnabled: false,
        players: [eleve(1, 'joueur-a', 98), eleve(2, 'joueur-b', 49)],
        classTotals: {
          active_players: 2,
          species_learned: 2,
          glossary_learned: 0,
          tutorials_read: 0,
          catalog,
        },
        catalogTotals: catalog,
      },
      loading: false,
      error: '',
      reload: vi.fn(),
    });
    render(<GLStatsView mode="class" classes={[{ id: 1, name: 'Classe A', is_active: 1 }]} />);
    expect(screen.getByText(/1 \/ 98/)).toBeTruthy();
    expect(screen.getByText(/1 \/ 49/)).toBeTruthy();
    expect(screen.getByText('2 / 147')).toBeTruthy();
    expect(screen.getByText(/additionné pour la classe/)).toBeTruthy();
  });

  it('affiche le classement classe', () => {
    useGLPlayerStats.mockReturnValue({
      data: {
        classId: 1,
        vitalityEnabled: true,
        players: [
          {
            id: 1,
            pseudo: 'alpha',
            stats: {
              hearts: 3,
              gems: 2,
              hearts_gained: 1,
              hearts_lost: 0,
              gems_gained: 0,
              gems_lost: 0,
              species_learned: 1,
              glossary_learned: 0,
              tutorials_read: 0,
            },
          },
        ],
        classTotals: {
          active_players: 1,
          hearts: 3,
          gems: 2,
          species_learned: 1,
          glossary_learned: 0,
          tutorials_read: 0,
          catalog: { species_total: 5, glossary_total: 5, tutorials_total: 2 },
        },
        catalogTotals: { species_total: 5, glossary_total: 5, tutorials_total: 2 },
      },
      loading: false,
      error: '',
      reload: vi.fn(),
    });
    render(
      <GLStatsView
        mode="class"
        vitalityEnabled
        classes={[{ id: 1, name: 'Classe A', is_active: 1 }]}
      />,
    );
    expect(screen.getByText(/Statistiques des joueurs/i)).toBeTruthy();
    expect(screen.getByText(/alpha/i)).toBeTruthy();
  });

  describe('journaux des joueurs', () => {
    const player = (id, readable) => ({
      id,
      pseudo: `joueur${id}`,
      stats: {},
      journal_readable: readable,
    });
    const renderClass = (players, props = {}) => {
      useGLPlayerStats.mockReturnValue({
        data: { classId: 1, players, classTotals: {}, catalogTotals: {} },
        loading: false,
        error: '',
        reload: vi.fn(),
      });
      return render(
        <GLStatsView
          mode="class"
          classes={[{ id: 1, name: 'Classe A', is_active: 1 }]}
          auth={{ userType: 'gl_admin', permissions: ['gl.players.manage'] }}
          modules={{ playerJournalEnabled: true }}
          {...props}
        />,
      );
    };

    it('bouton « Journal » pour un journal lisible seulement, absent sinon', () => {
      renderClass([player(1, true), player(2, false), player(3, undefined)]);
      const boutons = screen.getAllByRole('button', { name: /Lire le journal de/ });
      expect(boutons).toHaveLength(1);
      expect(boutons[0]).toBeEnabled();
      expect(boutons[0]).toHaveAccessibleName('Lire le journal de joueur1');
      expect(document.body.textContent).not.toMatch(/carnet/i);
    });

    it('vue d’ensemble : au prof seulement, module allumé', () => {
      const titre = /Derniers articles des journaux/;
      const { unmount } = renderClass([player(1, true)]);
      expect(screen.getByText(titre)).toBeInTheDocument();
      unmount();
      const eteint = renderClass([player(1, true)], { modules: { playerJournalEnabled: false } });
      expect(screen.queryByText(titre)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /journal/i })).not.toBeInTheDocument();
      eteint.unmount();
      renderClass([player(1, true)], { auth: { userType: 'gl_player', permissions: ['gl.read'] } });
      expect(screen.queryByText(titre)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /journal/i })).not.toBeInTheDocument();
    });

    it('statistiques d’un élève : ni vue d’ensemble ni bouton', () => {
      renderClass([], { mode: 'self' });
      expect(document.body.textContent).not.toMatch(/journa/i);
    });
  });
});
