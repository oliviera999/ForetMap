import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/gl/hooks/useGlNarrator.js', () => ({
  useGlNarrator: () => ({ speakerName: 'OLU', frozen: false }),
}));

import {
  useGlTenirOlu,
  resetGlTenirOluCache,
  OLU_PREMIERE_FOIS_MS,
  ligneErreurDuJour,
} from '../../src/gl/hooks/useGlTenirOlu.js';
import { GLOluBulle } from '../../src/gl/components/tenir/GLOluBulle.jsx';

// Olu « première fois » (ensemble unifié, M8) : la ligne désignée par le serveur sur
// l'évènement passe avant toute autre, se dit une fois, et tient la bulle le temps d'être lue.
const LIGNES = [
  { id: 'olu-01', moment: 'fouille', expression: 'curieux', texte: 'On fouille.' },
  {
    id: 'olu-pf-chercher',
    moment: 'premiere_fois',
    expression: 'curieux',
    texte: 'Deux fouilles par tour.',
  },
  {
    id: 'olu-pf-role',
    moment: 'premiere_fois',
    expression: 'neutre',
    texte: 'L’écran appelle un rôle.',
  },
  {
    id: 'olu-pf-sous_le_voile',
    moment: 'premiere_fois',
    expression: 'pensif',
    texte: '{equipe} est sous le voile.',
  },
];
const TEAMS = [{ id: 2, name: 'Licornes A' }];

function Bulle({ events }) {
  const olu = useGlTenirOlu({ gameId: 7, events, teams: TEAMS });
  return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
}
const bulle = () => screen.queryByTestId('gl-olu-bulle');
const evt = (id, eventType, payload = {}, teamId = null) => ({ id, eventType, payload, teamId });

describe('useGlTenirOlu — première fois', () => {
  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES, moments: { fouille: 'fouille' } });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('les lignes désignées se disent une à une, avant la ligne ordinaire, et tiennent la bulle', async () => {
    const depart = [evt(1, 'tour_ouvert')];
    const { rerender } = render(<Bulle events={depart} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    expect(bulle()).toBeNull();
    vi.useFakeTimers();
    // Un lot de deux évènements : le premier porte deux lignes « première fois ».
    const lot = [
      ...depart,
      evt(2, 'tour_phase', {
        phase: 'jeu',
        olu: [{ id: 'olu-pf-chercher' }, { id: 'olu-pf-role' }, { id: 'olu-inconnue' }],
      }),
      evt(3, 'fouille', { verdict: 'froid' }, 2),
    ];
    rerender(<Bulle events={lot} />);
    expect(bulle().textContent).toContain('Deux fouilles par tour.');
    expect(bulle().getAttribute('data-moment')).toBe('premiere_fois');
    // Un évènement ordinaire arrive pendant ce temps : la première fois garde la bulle.
    rerender(<Bulle events={[...lot, evt(4, 'fouille', { verdict: 'chaud' }, 2)]} />);
    expect(bulle().textContent).toContain('Deux fouilles par tour.');
    // Puis la seconde ligne, le temps de la première écoulé.
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS);
    });
    expect(bulle().textContent).toContain('L’écran appelle un rôle.');
    // Une fois lue, la bulle revient aux lignes ordinaires.
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS + 10);
    });
    rerender(
      <Bulle
        events={[
          ...lot,
          evt(4, 'fouille', { verdict: 'chaud' }, 2),
          evt(5, 'fouille', { verdict: 'tiede' }, 2),
        ]}
      />,
    );
    expect(bulle().textContent).toContain('On fouille.');
    expect(bulle().getAttribute('data-moment')).toBe('fouille');
  });

  test('une ligne par équipe porte le nom de l’équipe désignée ; sans nom connu, elle ne se dit pas', async () => {
    const depart = [evt(1, 'tour_ouvert')];
    const { rerender } = render(<Bulle events={depart} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    rerender(
      <Bulle
        events={[
          ...depart,
          evt(2, 'voile_avance', { olu: [{ id: 'olu-pf-sous_le_voile', teamId: 99 }] }),
        ]}
      />,
    );
    expect(bulle()).toBeNull();
    rerender(
      <Bulle
        events={[
          ...depart,
          evt(2, 'voile_avance', { olu: [{ id: 'olu-pf-sous_le_voile', teamId: 99 }] }),
          evt(3, 'voile_avance', { olu: [{ id: 'olu-pf-sous_le_voile', teamId: 2 }] }),
        ]}
      />,
    );
    expect(bulle().textContent).toContain('Licornes A est sous le voile.');
    expect(bulle().textContent).not.toContain('{equipe}');
  });
});

// Décision 15 : l'erreur du jour d'Olu se lit dans la bulle de la tablette d'équipe. Seul
// l'écran d'équipe passe le tour au hook ; la console ne le passe pas.
describe('useGlTenirOlu — erreur du jour', () => {
  const ERREUR = { id: 'olu-55', texte: 'Au pôle Nord, on croise des manchots.' };
  const CORRECTION = 'Les manchots vivent dans l’hémisphère Sud.';
  const LIGNES_ERREUR = [
    ...LIGNES,
    { id: 'olu-55', moment: 'erreur', expression: 'explique', texte: ERREUR.texte },
    {
      id: 'olu-pf-erreur_du_jour',
      moment: 'premiere_fois',
      expression: 'pensif',
      texte: 'Aujourd’hui, je vais dire une bêtise, exprès.',
    },
  ];
  const tour = (over = {}) => ({
    number: 2,
    phase: 'jeu',
    oluErreur: ERREUR,
    oluCorrigeTeamId: null,
    ...over,
  });
  function BulleEquipe({ events, round }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: TEAMS, teamId: 2, round });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES_ERREUR, moments: { fouille: 'fouille' } });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('la phrase du tour passe dans la bulle, sans la correction', async () => {
    render(<BulleEquipe events={[evt(1, 'tour_ouvert')]} round={tour()} />);
    await waitFor(() => expect(bulle()?.textContent).toContain(ERREUR.texte));
    expect(bulle().getAttribute('data-moment')).toBe('erreur');
    expect(bulle().textContent).not.toContain('manchots vivent');
  });

  test('la ligne « première fois » passe d’abord, la phrase suit ; une autre ligne lui rend la bulle', async () => {
    const depart = [evt(1, 'round_start')];
    const { rerender } = render(<BulleEquipe events={depart} round={null} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    vi.useFakeTimers();
    const ouvert = [
      ...depart,
      evt(2, 'olu_erreur', { texte: ERREUR.texte, olu: [{ id: 'olu-pf-erreur_du_jour' }] }),
    ];
    rerender(<BulleEquipe events={ouvert} round={tour({ phase: 'ouverture' })} />);
    expect(bulle().textContent).toContain('je vais dire une bêtise');
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS + 50);
    });
    expect(bulle().textContent).toContain(ERREUR.texte);
    // Une ligne ordinaire passe devant, le temps d'être lue, puis la phrase revient.
    rerender(<BulleEquipe events={[...ouvert, evt(3, 'fouille', {}, 2)]} round={tour()} />);
    expect(bulle().textContent).toContain('On fouille.');
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS + 50);
    });
    expect(bulle().textContent).toContain(ERREUR.texte);
  });

  test('une fois trouvée : « {équipe} a trouvé : {correction} » ; rien au souffle', async () => {
    const events = [evt(1, 'tour_ouvert')];
    const { rerender } = render(<BulleEquipe events={events} round={tour()} />);
    await waitFor(() => expect(bulle()?.textContent).toContain(ERREUR.texte));
    const trouvee = { oluCorrigeTeamId: 2, oluErreur: { ...ERREUR, correction: CORRECTION } };
    rerender(<BulleEquipe events={events} round={tour(trouvee)} />);
    expect(bulle().textContent).toContain(`Licornes A a trouvé : ${CORRECTION}`);
    expect(bulle().textContent).not.toContain(ERREUR.texte);
    rerender(<BulleEquipe events={events} round={tour({ ...trouvee, phase: 'souffle' })} />);
    expect(bulle()).toBeNull();
  });

  test('sans erreur servie (réglage coupé, marche 2 pas montée) : rien', async () => {
    render(<BulleEquipe events={[evt(1, 'tour_ouvert')]} round={tour({ oluErreur: null })} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    expect(bulle()).toBeNull();
  });

  test('sans le tour (console) : le comportement d’avant, le moment erreur reste muet', async () => {
    const events = [evt(1, 'tour_ouvert'), evt(2, 'olu_erreur', { texte: ERREUR.texte })];
    render(<Bulle events={events} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    expect(bulle()).toBeNull();
  });

  test('ligneErreurDuJour : jamais de correction avant que le prof ait désigné une équipe', () => {
    const noms = new Map([[2, 'Licornes A']]);
    expect(ligneErreurDuJour(tour(), noms).texte).toBe(ERREUR.texte);
    // Même servie, la correction ne passe pas sans équipe désignée.
    const servie = tour({ oluErreur: { ...ERREUR, correction: CORRECTION } });
    expect(ligneErreurDuJour(servie, noms).texte).toBe(ERREUR.texte);
    expect(ligneErreurDuJour(tour({ phase: 'clos' }), noms)).toBeNull();
    expect(ligneErreurDuJour(tour({ phase: 'souffle' }), noms)).toBeNull();
    expect(ligneErreurDuJour(null, noms)).toBeNull();
  });
});

// Audit 30/11/2026, J21 : le catalogue d'Olu se lit par partie, et un échec de lecture ne se met
// pas en cache (Olu restait muet jusqu'au rechargement complet de la page).
describe('useGlTenirOlu — catalogue par partie, échec non retenu', () => {
  function BullePartie({ gameId, events }) {
    const olu = useGlTenirOlu({ gameId, events, teams: TEAMS });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }
  const appelsOlu = (gameId) =>
    apiGlMock.mock.calls.filter((c) => c[0] === `/api/gl/games/${gameId}/tenir/olu`);

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
  });

  test('échec puis nouveau montage : le catalogue est relu, Olu reparle', async () => {
    apiGlMock.mockRejectedValueOnce(new Error('réseau'));
    const premier = render(<BullePartie gameId={7} events={[evt(1, 'tour_ouvert')]} />);
    await waitFor(() => expect(appelsOlu(7)).toHaveLength(1));
    await act(async () => {});
    premier.unmount();

    apiGlMock.mockResolvedValue({ lignes: LIGNES, moments: { fouille: 'fouille' } });
    const { rerender } = render(<BullePartie gameId={7} events={[evt(1, 'tour_ouvert')]} />);
    await waitFor(() => expect(appelsOlu(7)).toHaveLength(2));
    await act(async () => {});
    rerender(
      <BullePartie
        gameId={7}
        events={[evt(1, 'tour_ouvert'), evt(2, 'fouille', { verdict: 'froid' }, 2)]}
      />,
    );
    await waitFor(() => expect(bulle()?.textContent).toContain('On fouille.'));
  });

  test('échec : relu au prochain évènement, sans remonter l’écran', async () => {
    apiGlMock.mockRejectedValueOnce(new Error('réseau'));
    const { rerender } = render(<BullePartie gameId={7} events={[evt(1, 'tour_ouvert')]} />);
    await waitFor(() => expect(appelsOlu(7)).toHaveLength(1));
    await act(async () => {});
    apiGlMock.mockResolvedValue({ lignes: LIGNES, moments: { fouille: 'fouille' } });
    rerender(
      <BullePartie
        gameId={7}
        events={[evt(1, 'tour_ouvert'), evt(2, 'fouille', { verdict: 'froid' }, 2)]}
      />,
    );
    await waitFor(() => expect(appelsOlu(7)).toHaveLength(2));
    await waitFor(() => expect(bulle()?.textContent).toContain('On fouille.'));
  });

  test('la partie 8 lit son propre catalogue, pas celui de la partie 7', async () => {
    apiGlMock.mockResolvedValue({ lignes: LIGNES, moments: { fouille: 'fouille' } });
    const premier = render(<BullePartie gameId={7} events={[evt(1, 'tour_ouvert')]} />);
    await waitFor(() => expect(appelsOlu(7)).toHaveLength(1));
    await act(async () => {});
    premier.unmount();
    render(<BullePartie gameId={8} events={[evt(1, 'tour_ouvert')]} />);
    await waitFor(() => expect(appelsOlu(8)).toHaveLength(1));
    // Le cache de la partie 7 reste servi sans relecture.
    render(<BullePartie gameId={7} events={[evt(1, 'tour_ouvert')]} />);
    await act(async () => {});
    expect(appelsOlu(7)).toHaveLength(1);
  });
});
