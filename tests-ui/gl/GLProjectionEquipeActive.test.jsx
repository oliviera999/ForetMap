import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLProjectionEquipeActive } from '../../src/gl/components/tenir/projection/GLProjectionEquipeActive.jsx';
import { tenirCaseEffetSummary } from '../../src/shared/glTenirCaseEffetCore.js';

/**
 * Lot L4b, recalé au lot projection-4 (`DEC-137`) — dans le bandeau d'une ligne : quoi faire et
 * son sablier (au tableau seulement). « Puis : … » et la phrase d'arrivée n'y sont plus (l'équipe
 * suivante porte « ensuite » dans la colonne ; la carte de la case remplacera la phrase).
 */
const SOUFFLE = { id: 41, label: 'Brume du col', event_type: 'souffle', order_index: 1 };
const TEAMS = [
  { id: 3, name: 'Licornes A', type: 'unicorn', hasRolledDiceThisRound: false, desProchainJet: 2 },
  { id: 5, name: 'Gnomes B', type: 'gnome', hasRolledDiceThisRound: false },
];
const ROUND = { number: 2, phase: 'jeu', equipeActiveId: 3, ordre: [3, 5] };
const iso = (ms) => new Date(ms).toISOString();

function evenementsDeJeu(maintenant) {
  return [
    {
      id: 1,
      eventType: 'tour_phase',
      payload: { roundNumber: 2, phase: 'jeu' },
      createdAt: iso(maintenant - 30000),
    },
  ];
}

afterEach(() => {
  vi.useRealTimers();
});

describe('GLProjectionEquipeActive', () => {
  test('au tableau : l’action et le sablier de l’équipe en lecture seule, sans « Puis : … »', () => {
    render(
      <GLProjectionEquipeActive
        round={ROUND}
        teams={TEAMS}
        events={evenementsDeJeu(Date.now())}
        sablier={{ actif: true, equipeSecondes: 180 }}
        surface="tableau"
      />,
    );
    expect(screen.getByTestId('gl-projection-action').textContent).toBe(
      'Licornes A : lancez les dés',
    );
    expect(screen.queryByTestId('gl-projection-ordre')).toBeNull();
    expect(document.body.textContent).not.toContain('Puis :');
    const sablier = screen.getByTestId('gl-projection-sablier-equipe');
    expect(sablier.textContent).toMatch(/2:(29|30)/);
    // Lecture seule : aucun bouton de réglage.
    expect(sablier.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('hors du tableau ou sablier éteint : pas de sablier d’équipe', () => {
    const { rerender } = render(
      <GLProjectionEquipeActive
        round={ROUND}
        teams={TEAMS}
        events={evenementsDeJeu(Date.now())}
        sablier={{ actif: true, equipeSecondes: 180 }}
        surface="tablette"
      />,
    );
    expect(screen.queryByTestId('gl-projection-sablier-equipe')).toBeNull();
    rerender(
      <GLProjectionEquipeActive
        round={ROUND}
        teams={TEAMS}
        events={evenementsDeJeu(Date.now())}
        sablier={{ actif: false, equipeSecondes: 180 }}
        surface="tableau"
      />,
    );
    expect(screen.queryByTestId('gl-projection-sablier-equipe')).toBeNull();
  });

  test('question posée : « répondez à la question »', () => {
    render(<GLProjectionEquipeActive round={ROUND} teams={TEAMS} questionPosee />);
    expect(screen.getByTestId('gl-projection-action').textContent).toBe(
      'Licornes A : répondez à la question',
    );
  });

  test('après le jet : plus de phrase d’arrivée (projection-4) ; l’action reste', () => {
    const t0 = Date.now();
    const events = [
      ...evenementsDeJeu(t0),
      {
        id: 10,
        teamId: 3,
        eventType: 'dice_roll',
        payload: { total: 5, faces: [2, 3], beneficiaryTeamId: 3, roundNumber: 2 },
        createdAt: iso(t0),
      },
      {
        id: 11,
        teamId: 3,
        eventType: 'move',
        payload: { markerId: 41, markerLabel: 'Brume du col', index: 1 },
        createdAt: iso(t0),
      },
      {
        id: 12,
        teamId: 3,
        eventType: 'marker_effect',
        payload: { markerId: 41, effectSummary: tenirCaseEffetSummary(SOUFFLE, 'unicorn') },
        createdAt: iso(t0),
      },
    ];
    const lance = TEAMS.map((t) => (t.id === 3 ? { ...t, hasRolledDiceThisRound: true } : t));
    render(
      <GLProjectionEquipeActive round={ROUND} teams={lance} events={events} surface="tableau" />,
    );
    expect(screen.queryByTestId('gl-projection-arrivee')).toBeNull();
    expect(document.body.textContent).not.toContain('avance de 5 cases');
    expect(screen.getByTestId('gl-projection-action').textContent).toBe(
      'Licornes A a joué ses dés et ses fouilles.',
    );
  });

  test('hors jeu ou sans équipe active : rien', () => {
    const { container, rerender } = render(
      <GLProjectionEquipeActive round={{ ...ROUND, phase: 'souffle' }} teams={TEAMS} />,
    );
    expect(container.innerHTML).toBe('');
    rerender(<GLProjectionEquipeActive round={{ ...ROUND, equipeActiveId: null }} teams={TEAMS} />);
    expect(container.innerHTML).toBe('');
  });
});
