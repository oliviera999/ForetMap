import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { GLProjectionEquipeActive } from '../../src/gl/components/tenir/projection/GLProjectionEquipeActive.jsx';
import { PHRASE_ARRIVEE_MS } from '../../src/gl/utils/glProjectionColonne.js';
import { tenirCaseEffetSummary } from '../../src/shared/glTenirCaseEffetCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot L4b — le bandeau de l'équipe active en projection : quoi faire, qui suit, son sablier
 * (au tableau seulement), la phrase d'arrivée six secondes.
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
  test('au tableau : l’action, « Puis : … », le sablier de l’équipe en lecture seule', () => {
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
    expect(screen.getByTestId('gl-projection-ordre').textContent).toBe('Puis : Gnomes B');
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

  test('la phrase d’arrivée, avec l’effet écrit par le moteur, se lit six secondes puis s’efface', () => {
    vi.useFakeTimers();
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
      // Le résumé que le moteur écrit à l'arrivée : la seule source de l'effet.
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
      <GLProjectionEquipeActive
        round={ROUND}
        teams={lance}
        events={events}
        markers={[SOUFFLE]}
        surface="tableau"
      />,
    );
    const phrase = screen.getByTestId('gl-projection-arrivee');
    expect(phrase.textContent).toBe(
      `Licornes A avance de 5 cases : Brume du col. ${tenirCaseEffetSummary(SOUFFLE, 'unicorn')}`,
    );
    expect(findForbiddenString(phrase.textContent)).toBe(null);
    act(() => {
      vi.advanceTimersByTime(PHRASE_ARRIVEE_MS + 10);
    });
    expect(screen.queryByTestId('gl-projection-arrivee')).toBeNull();
    // Le bandeau d'action reste.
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
