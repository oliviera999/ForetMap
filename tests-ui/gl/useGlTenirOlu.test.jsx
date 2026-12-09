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
  ligneDOluPendant,
  OLU_REPLIEE,
  lignePleine,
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

  test('ligne ordinaire : une ligne dont la variable n’a pas de valeur ne se dit pas (lot fin-1)', async () => {
    // Le voile est un évènement de toute la classe : il ne nomme aucune équipe. La ligne
    // « {equipe} est sous le voile » ne doit jamais s'afficher brute (capture 32 du lot fin-1).
    apiGlMock.mockResolvedValue({
      lignes: [
        { id: 'olu-34', moment: 'voile', texte: '{equipe} est sous le voile.' },
        { id: 'olu-33', moment: 'voile', texte: 'Le dé gris dit {n}. Le voile avance.' },
      ],
      moments: { voile_avance: 'voile' },
    });
    const depart = [evt(1, 'tour_ouvert')];
    const { rerender } = render(<Bulle events={depart} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    // Quel que soit l'identifiant (la ligne se tire au sort sur lui), jamais de variable brute.
    for (const id of [2, 3, 4, 5]) {
      rerender(<Bulle events={[...depart, evt(id, 'voile_avance', { total: 3 })]} />);
      expect(bulle().textContent).toContain('Le dé gris dit 3. Le voile avance.');
      expect(bulle().textContent).not.toMatch(/\{(equipe|n|biome)\}/);
    }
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

  test('une fois trouvée : la phrase reste, « {équipe} a trouvé : {correction} » la suit ; rien au souffle', async () => {
    const events = [evt(1, 'tour_ouvert')];
    const { rerender } = render(<BulleEquipe events={events} round={tour()} />);
    await waitFor(() => expect(bulle()?.textContent).toContain(ERREUR.texte));
    // DEC-107 : la bêtise sous son étiquette, dans sa bulle à part.
    expect(screen.getByTestId('gl-olu-betise-titre')).toHaveTextContent('La bêtise du jour');
    expect(screen.queryByTestId('gl-olu-betise-trouvee')).toBeNull();
    const trouvee = { oluCorrigeTeamId: 2, oluErreur: { ...ERREUR, correction: CORRECTION } };
    rerender(<BulleEquipe events={events} round={tour(trouvee)} />);
    expect(screen.getByTestId('gl-olu-betise-texte')).toHaveTextContent(ERREUR.texte);
    expect(screen.getByTestId('gl-olu-betise-trouvee')).toHaveTextContent(
      `Licornes A a trouvé : ${CORRECTION}`,
    );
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
    expect(ligneErreurDuJour(servie, noms).trouvee).toBeNull();
    // Désignée : la phrase reste, la ligne de l'équipe la suit (DEC-107).
    const designee = ligneErreurDuJour({ ...servie, oluCorrigeTeamId: 2 }, noms);
    expect(designee.texte).toBe(ERREUR.texte);
    expect(designee.trouvee).toBe(`Licornes A a trouvé : ${CORRECTION}`);
    expect(ligneErreurDuJour(tour({ phase: 'clos' }), noms)).toBeNull();
    expect(ligneErreurDuJour(tour({ phase: 'souffle' }), noms)).toBeNull();
    expect(ligneErreurDuJour(null, noms)).toBeNull();
  });
});

// DEC-107 (captures 32, 34 de l'audit : « Voici le dé gris… » n'arrivait qu'à « Tour terminé ») :
// au changement de phase, la ligne de la nouvelle phase remplace aussitôt la précédente.
describe('useGlTenirOlu — la ligne d’une phase arrive avec sa phase (DEC-107)', () => {
  const LIGNES_PHASE = [
    ...LIGNES,
    { id: 'olu-pf-voile', moment: 'premiere_fois', texte: 'Voici le dé gris.' },
    { id: 'olu-33', moment: 'voile', texte: 'Le dé gris dit {n}. Le voile avance.' },
  ];
  const MOMENTS = { fouille: 'fouille', voile_avance: 'voile' };
  function BullePhase({ events, phaseDAbord = true }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: TEAMS, teamId: 2, phaseDAbord });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }
  const jeu = [
    evt(1, 'tour_ouvert'),
    evt(2, 'tour_phase', {
      phase: 'jeu',
      olu: [{ id: 'olu-pf-chercher' }, { id: 'olu-pf-role' }],
    }),
  ];

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES_PHASE, moments: MOMENTS });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function monter(phaseDAbord = true) {
    const depart = [evt(0, 'round_start')];
    const vue = render(<BullePhase events={depart} phaseDAbord={phaseDAbord} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    vi.useFakeTimers();
    vue.rerender(<BullePhase events={jeu} phaseDAbord={phaseDAbord} />);
    expect(bulle().textContent).toContain('Deux fouilles par tour.');
    return vue;
  }

  test('« première fois » en cours, file pleine : la ligne du souffle passe dans la seconde', async () => {
    const { rerender } = await monter();
    // Le souffle : le dé gris (avec sa ligne « première fois »), puis le `tour_phase`.
    const souffle = [
      ...jeu,
      evt(3, 'voile_avance', { total: 4, olu: [{ id: 'olu-pf-voile' }] }),
      evt(4, 'tour_phase', { phase: 'souffle' }),
    ];
    rerender(<BullePhase events={souffle} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(bulle().textContent).toContain('Voici le dé gris.');
    // La ligne « première fois » abandonnée ne revient pas : « L’écran appelle un rôle. » est
    // sortie de la file.
    act(() => {
      vi.advanceTimersByTime(3 * OLU_PREMIERE_FOIS_MS);
    });
    expect(bulle().textContent).not.toContain('L’écran appelle un rôle.');
  });

  test('sans ligne « première fois », la ligne ordinaire du dé gris, même après le `tour_phase`', async () => {
    const { rerender } = await monter();
    rerender(
      <BullePhase
        events={[
          ...jeu,
          evt(3, 'voile_avance', { total: 4 }),
          evt(4, 'tour_phase', { phase: 'souffle' }),
        ]}
      />,
    );
    expect(bulle().textContent).toContain('Le dé gris dit 4. Le voile avance.');
    expect(bulle().getAttribute('data-moment')).toBe('voile');
  });

  test('une phase sans ligne efface celle de la phase d’avant', async () => {
    const { rerender } = await monter();
    rerender(<BullePhase events={[...jeu, evt(3, 'tour_clos', { phase: 'clos' })]} />);
    expect(bulle()).toBeNull();
  });

  test('console (sans `phaseDAbord`) : la file de la phase d’avant se dit jusqu’au bout, comme avant', async () => {
    const { rerender } = await monter(false);
    const souffle = [
      ...jeu,
      evt(3, 'voile_avance', { total: 4, olu: [{ id: 'olu-pf-voile' }] }),
      evt(4, 'tour_phase', { phase: 'souffle' }),
    ];
    rerender(<BullePhase events={souffle} phaseDAbord={false} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(bulle().textContent).toContain('Deux fouilles par tour.');
  });
});

// DEC-107 : pendant qu'on réfléchit, la bulle ne dit que la ligne propre à l'état, sinon se tait.
describe('ligneDOluPendant — la bêtise se tait pendant qu’on réfléchit (DEC-107)', () => {
  const erreur = { id: 'erreur-2', texte: 'Les champignons sont des plantes.', moment: 'erreur' };
  const froid = {
    id: 'olu-19',
    texte: 'Froid.',
    moment: 'fouille',
    evenement: 'fouille',
    equipeEvt: 2,
  };

  test('hors réflexion : la ligne du hook telle quelle, la bêtise comprise', () => {
    expect(ligneDOluPendant(null, { line: erreur, ligneDuFil: froid }, 2)).toBe(erreur);
  });

  test('question, fouille, sonde, lecture : jamais la bêtise ; repliée sans ligne propre', () => {
    for (const etat of ['question', 'fouille', 'sonde', 'lecture']) {
      expect(ligneDOluPendant(etat, { line: erreur, ligneDuFil: null }, 2)).toEqual(OLU_REPLIEE);
    }
  });

  test('la ligne propre à l’état, si elle vient de l’équipe', () => {
    const olu = { line: erreur, ligneDuFil: froid };
    expect(ligneDOluPendant('fouille', olu, 2)).toMatchObject({ texte: 'Froid.' });
    expect(ligneDOluPendant('sonde', olu, 2)).toMatchObject({ texte: 'Froid.' });
    // Pas propre à la question, ni venue de cette équipe : repliée.
    expect(ligneDOluPendant('question', olu, 2)).toEqual(OLU_REPLIEE);
    expect(ligneDOluPendant('fouille', olu, 3)).toEqual(OLU_REPLIEE);
    // Une ligne dite pour toute la classe (sans équipe) compte.
    const pasEncore = { ...froid, evenement: 'pas_encore', equipeEvt: null, texte: 'Pas encore.' };
    expect(ligneDOluPendant('question', { line: erreur, ligneDuFil: pasEncore }, 2)).toMatchObject({
      texte: 'Pas encore.',
    });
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

describe('lignePleine — toutes les variables d’une ligne ont une valeur', () => {
  test('vrai sans variable ou quand chacune a une valeur ; faux sinon', () => {
    expect(lignePleine('Le voile avance.')).toBe(true);
    expect(lignePleine('{equipe} avance.', { equipe: 'Les Comètes' })).toBe(true);
    expect(lignePleine('{equipe} avance.', { equipe: '' })).toBe(false);
    expect(lignePleine('Le dé dit {n}.', { n: 0 })).toBe(true);
    expect(lignePleine('{equipe} : {n}.', { equipe: 'A' })).toBe(false);
  });
});
