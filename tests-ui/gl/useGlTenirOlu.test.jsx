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
  premieresFoisUneFois,
} from '../../src/gl/hooks/useGlTenirOlu.js';
import oluLignes from '../../data/gl/tenir/olu-lignes.json';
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

// Lot L1 (audit du 14/12/2026 § 5.5) : Olu dit la phrase qui correspond à ce qui s'est passé.
// La ligne se tirait sur l'identifiant de l'évènement, sans le regarder : une fouille froide
// pouvait dire « Chaud ! », une mauvaise réponse « Juste ! ».
describe('useGlTenirOlu — la phrase qui correspond (quand)', () => {
  const LIGNES_QUAND = [
    {
      id: 'olu-19',
      moment: 'fouille',
      texte: 'Froid. La page n’est pas par ici.',
      quand: { evenement: 'fouille', verdict: 'froid' },
    },
    {
      id: 'olu-22',
      moment: 'fouille',
      texte: 'Chaud ! Une page dort tout près.',
      quand: { evenement: 'fouille', verdict: 'chaud' },
    },
    {
      id: 'olu-23',
      moment: 'fouille',
      texte: 'Brûlant !',
      quand: { evenement: 'fouille', verdict: 'chaud' },
    },
    {
      id: 'olu-14',
      moment: 'question',
      texte: 'Juste !',
      quand: { evenement: 'qcm_answer', correct: true },
    },
    {
      id: 'olu-15',
      moment: 'question',
      texte: 'Pas cette fois.',
      quand: { evenement: 'qcm_answer', correct: false },
    },
    {
      id: 'olu-16',
      moment: 'question',
      texte: 'Pas encore.',
      quand: { evenement: 'qcm_answer', correct: false },
    },
    {
      id: 'olu-33',
      moment: 'voile',
      texte: 'Le dé gris dit {n}. Le voile avance.',
      quand: { evenement: 'voile_avance' },
    },
    {
      id: 'olu-39',
      moment: 'voile',
      texte: 'Le voile dort.',
      quand: { evenement: 'voile_dort' },
    },
    {
      id: 'olu-07',
      moment: 'jet',
      texte: 'Double six !',
      quand: { faces: [6, 6] },
    },
    {
      id: 'olu-09',
      moment: 'jet',
      texte: 'Un {n}. Correct, sans plus.',
      quand: { evenement: 'dice_roll' },
    },
    {
      id: 'olu-96',
      moment: 'arrivee',
      texte: '{equipe} s’arrête sur « {case} ».',
      quand: null,
    },
  ];
  const MOMENTS_QUAND = {
    fouille: 'fouille',
    qcm_answer: 'question',
    voile_avance: 'voile',
    voile_dort: 'voile',
    dice_roll: 'jet',
    avance_libre: 'jet',
    marker_arrival: 'arrivee',
  };

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES_QUAND, moments: MOMENTS_QUAND });
  });

  async function monter() {
    const depart = [evt(0, 'tour_ouvert')];
    const vue = render(<Bulle events={depart} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    return { ...vue, depart };
  }

  test('une fouille froide ne dit jamais une ligne « chaud », quel que soit l’identifiant', async () => {
    const { rerender, depart } = await monter();
    for (const id of [1, 2, 3, 4, 5, 6]) {
      rerender(<Bulle events={[...depart, evt(id, 'fouille', { verdict: 'froid' }, 2)]} />);
      expect(bulle().textContent).toContain('Froid.');
      expect(bulle().textContent).not.toMatch(/Chaud|Brûlant/);
    }
    rerender(<Bulle events={[...depart, evt(7, 'fouille', { verdict: 'chaud' }, 2)]} />);
    expect(bulle().textContent).toMatch(/Chaud|Brûlant/);
  });

  test('une réponse juste ne dit jamais une ligne `correct: false`, et inversement', async () => {
    const { rerender, depart } = await monter();
    for (const id of [11, 12, 13, 14]) {
      rerender(<Bulle events={[...depart, evt(id, 'qcm_answer', { correct: true }, 2)]} />);
      expect(bulle().textContent).toContain('Juste\u00a0!');
    }
    for (const id of [21, 22, 23, 24]) {
      rerender(<Bulle events={[...depart, evt(id, 'qcm_answer', { correct: false }, 2)]} />);
      expect(bulle().textContent).not.toContain('Juste');
    }
  });

  test('un `voile_avance` ne dit jamais « le voile dort »', async () => {
    const { rerender, depart } = await monter();
    for (const id of [31, 32, 33, 34]) {
      rerender(<Bulle events={[...depart, evt(id, 'voile_avance', { total: 3 })]} />);
      expect(bulle().textContent).toContain('Le dé gris dit 3.');
      expect(bulle().textContent).not.toContain('dort');
    }
  });

  test('un double six dit sa ligne ; un autre jet, jamais « Double six »', async () => {
    const { rerender, depart } = await monter();
    for (const id of [41, 42, 43]) {
      rerender(
        <Bulle events={[...depart, evt(id, 'dice_roll', { faces: [6, 6], total: 12 }, 2)]} />,
      );
      expect(bulle().textContent).toContain('Double six\u00a0!');
    }
    for (const id of [44, 45, 46]) {
      rerender(
        <Bulle events={[...depart, evt(id, 'dice_roll', { faces: [2, 3], total: 5 }, 2)]} />,
      );
      expect(bulle().textContent).toContain('Un 5.');
    }
  });

  test('sans ligne qui convienne, la bulle se tait (pas de repli contradictoire)', async () => {
    const { rerender, depart } = await monter();
    rerender(<Bulle events={[...depart, evt(51, 'fouille', { verdict: 'chaud' }, 2)]} />);
    expect(bulle().textContent).toMatch(/Chaud|Brûlant/);
    // Une fouille « tiède » : aucune ligne du catalogue ne la dit, aucun repli non plus.
    rerender(
      <Bulle
        events={[
          ...depart,
          evt(51, 'fouille', { verdict: 'chaud' }, 2),
          evt(52, 'fouille', { verdict: 'tiede' }, 2),
        ]}
      />,
    );
    // DEC-128 : « Chaud » ne reste pas après la fouille tiède de la même équipe qui l'a dépassé.
    expect(bulle()).toBeNull();
    // Un pas libre (aucune ligne `avance_libre`) : la phrase de repli « Les dés ont parlé »
    // n'est plus dite.
    rerender(<Bulle events={[...depart, evt(53, 'avance_libre', { cases: 2 }, 2)]} />);
    expect(bulle()?.textContent || '').not.toContain('Les dés ont parlé');
  });

  test('l’arrivée sur une case la nomme (`{case}`) ; sans nom de case, rien', async () => {
    const { rerender, depart } = await monter();
    rerender(
      <Bulle events={[...depart, evt(61, 'marker_arrival', { markerLabel: 'La clairière' }, 2)]} />,
    );
    expect(bulle().textContent).toContain('Licornes A s’arrête sur «\u00a0La clairière\u00a0».');
    rerender(<Bulle events={[...depart, evt(62, 'marker_arrival', {}, 2)]} />);
    expect(bulle()?.textContent || '').not.toContain('{case}');
  });

  test('lignePleine connaît `{case}`', () => {
    expect(lignePleine('Sur « {case} ».', { case: 'La mare' })).toBe(true);
    expect(lignePleine('Sur « {case} ».', { case: '' })).toBe(false);
  });
});

// Chantier « recette », lot tablette-5 (DEC-128) : Olu parle à l'équipe, pas d'elle ; il ne parle
// pas après coup.
describe('useGlTenirOlu — DEC-128', () => {
  const LIGNES_128 = [
    { id: 'olu-90', moment: 'main', expression: 'joie', texte: 'À {equipe} de lancer !' },
    {
      id: 'olu-95',
      moment: 'question_posee',
      expression: 'pensif',
      texte: 'Une question pour {equipe}. Prenez le temps d’en parler : se tromper ne coûte rien.',
    },
    {
      id: 'olu-chasse',
      moment: 'fouille',
      texte: 'Une page dort ici. Répondez à ce que vous voyez.',
    },
    {
      id: 'olu-pf-equipe',
      moment: 'premiere_fois',
      expression: 'neutre',
      texte: '{equipe} prend la main.',
    },
  ];
  const MOMENTS_128 = {
    equipe_active: 'main',
    marker_question_presented: 'question_posee',
    fouille: 'fouille',
  };
  const EQUIPES = [
    { id: 2, name: 'Equipe Gnomes 189' },
    { id: 3, name: 'Equipe Licornes 787' },
  ];
  function BulleDe({ events, teamId = null }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: EQUIPES, teamId });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES_128, moments: MOMENTS_128 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function monter(teamId = null) {
    const depart = [evt(0, 'tour_ouvert')];
    const vue = render(<BulleDe events={depart} teamId={teamId} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    return { ...vue, depart };
  }

  test('sur la tablette de l’équipe nommée, « À {equipe} de lancer » et « Une question pour {equipe} » se taisent', async () => {
    const { rerender, depart } = await monter(2);
    rerender(<BulleDe teamId={2} events={[...depart, evt(1, 'equipe_active', { teamId: 2 })]} />);
    expect(bulle()).toBeNull();
    rerender(
      <BulleDe
        teamId={2}
        events={[
          ...depart,
          evt(1, 'equipe_active', { teamId: 2 }),
          evt(2, 'marker_question_presented', {}, 2),
        ]}
      />,
    );
    expect(bulle()).toBeNull();
  });

  test('sur la tablette d’une autre équipe, et en projection, la ligne se dit', async () => {
    const autre = await monter(3);
    autre.rerender(
      <BulleDe teamId={3} events={[...autre.depart, evt(1, 'equipe_active', { teamId: 2 })]} />,
    );
    expect(bulle().textContent).toContain('À Equipe Gnomes 189 de lancer\u00a0!');
    autre.unmount();
    const projection = await monter(null);
    projection.rerender(
      <BulleDe events={[...projection.depart, evt(1, 'marker_question_presented', {}, 2)]} />,
    );
    expect(bulle().textContent).toContain('Une question pour Equipe Gnomes 189.');
  });

  test('une ligne « première fois » qui nomme l’équipe de l’écran ne se dit pas', async () => {
    const { rerender, depart } = await monter(2);
    rerender(
      <BulleDe
        teamId={2}
        events={[...depart, evt(1, 'main_prise', { olu: [{ id: 'olu-pf-equipe' }] }, 2)]}
      />,
    );
    expect(bulle()).toBeNull();
  });

  test('Olu ne parle pas après coup : un évènement plus récent de la même équipe jette la ligne', async () => {
    // Projection : « À … de lancer ! » ne reste pas après le jet de l'équipe.
    const { rerender, depart } = await monter(null);
    const main = evt(1, 'equipe_active', { teamId: 3 });
    rerender(<BulleDe events={[...depart, main]} />);
    expect(bulle().textContent).toContain('À Equipe Licornes 787 de lancer\u00a0!');
    rerender(<BulleDe events={[...depart, main, evt(2, 'dice_roll', { total: 7 }, 3)]} />);
    expect(bulle()).toBeNull();
    // Arrivés ensemble (relecture en retard), la ligne déjà dépassée ne se dit pas du tout.
    rerender(
      <BulleDe
        events={[
          ...depart,
          main,
          evt(2, 'dice_roll', { total: 7 }, 3),
          evt(3, 'equipe_active', { teamId: 2 }),
          evt(4, 'dice_roll', { total: 5 }, 2),
        ]}
      />,
    );
    expect(bulle()).toBeNull();
    // L'évènement d'une autre équipe ne la dépasse pas.
    const suite = [
      ...depart,
      main,
      evt(2, 'dice_roll', { total: 7 }, 3),
      evt(3, 'equipe_active', { teamId: 2 }),
      evt(4, 'dice_roll', { total: 5 }, 2),
      evt(5, 'equipe_active', { teamId: 3 }),
    ];
    rerender(<BulleDe events={suite} />);
    expect(bulle().textContent).toContain('À Equipe Licornes 787 de lancer\u00a0!');
    rerender(<BulleDe events={[...suite, evt(6, 'page_revelee', { zoneKey: 'z' }, 2)]} />);
    expect(bulle().textContent).toContain('À Equipe Licornes 787 de lancer\u00a0!');
  });

  test('tablette : la ligne de la fouille ne reste pas après la réponse de l’équipe', async () => {
    const { rerender, depart } = await monter(2);
    const fouille = evt(1, 'fouille', { verdict: 'zone', zoneKey: 'z' }, 2);
    rerender(<BulleDe teamId={2} events={[...depart, fouille]} />);
    expect(bulle().textContent).toContain('Une page dort ici.');
    rerender(
      <BulleDe
        teamId={2}
        events={[...depart, fouille, evt(2, 'pas_encore', { kind: 'chasse', zoneKey: 'z' }, 2)]}
      />,
    );
    expect(bulle()).toBeNull();
  });
});

describe('useGlTenirOlu — la révélation des Licornes (olu-25)', () => {
  const OLU_25 = oluLignes.lignes.find((l) => l.id === 'olu-25');
  const EQUIPES = [{ id: 2, name: 'Licornes A' }];
  function BulleDe({ events, teamId = null }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: EQUIPES, teamId });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }
  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({
      lignes: [OLU_25],
      moments: { fouille: 'fouille', page_revelee: 'fouille' },
    });
  });
  const lot = (via) => [
    evt(0, 'tour_ouvert'),
    evt(1, 'fouille', { verdict: 'zone', zoneKey: 'z' }, 2),
    evt(2, 'pas_encore', { kind: 'chasse', zoneKey: 'z' }, 2),
    evt(3, 'page_revelee', { zoneKey: 'z', via }, 2),
  ];
  async function monter(teamId) {
    const vue = render(<BulleDe events={lot('fouille').slice(0, 1)} teamId={teamId} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    return vue;
  }

  test.each([
    ['tablette', 2],
    ['projection', null],
  ])('%s : « pas encore » puis « page révélée » fait dire la ligne', async (_nom, teamId) => {
    const { rerender } = await monter(teamId);
    rerender(<BulleDe events={lot('fouille')} teamId={teamId} />);
    expect(bulle().textContent).toContain('vos yeux de Licornes ont montré l');
  });

  test('la tablette d’une autre équipe ne s’entend pas dire « vos yeux de Licornes »', async () => {
    const { rerender } = await monter(1);
    rerender(<BulleDe events={lot('fouille')} teamId={1} />);
    expect(bulle()).toBeNull();
  });

  test('la page révélée par la Lanterne ne la dit pas', async () => {
    const { rerender } = await monter(2);
    rerender(<BulleDe events={lot('lanterne')} teamId={2} />);
    expect(bulle()).toBeNull();
  });
});

/**
 * DEC-139 (lot olu-1) — « Olu se tait » : la file se met en pause. La ligne en cours garde son
 * temps restant, la file attend, les nouveaux évènements s'y ajoutent ; à la reprise, le temps
 * restant repart, puis la file. DEC-128 tient : une ligne dépassée pendant la pause tombe.
 */
describe('useGlTenirOlu — la file en pause (DEC-139)', () => {
  const LIGNES_PAUSE = [
    { id: 'olu-pf-un', moment: 'premiere_fois', expression: 'neutre', texte: 'Première ligne.' },
    { id: 'olu-pf-deux', moment: 'premiere_fois', expression: 'neutre', texte: 'Deuxième ligne.' },
    {
      id: 'olu-pf-trois',
      moment: 'premiere_fois',
      expression: 'neutre',
      texte: 'Troisième ligne.',
    },
  ];
  const EQUIPES = [
    { id: 2, name: 'Gnomes A' },
    { id: 3, name: 'Licornes B' },
  ];
  function BullePause({ events, enPause }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: EQUIPES, enPause });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ lignes: LIGNES_PAUSE, moments: {} });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function monter() {
    const depart = [evt(0, 'tour_ouvert')];
    const vue = render(<BullePause events={depart} enPause={false} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    vi.useFakeTimers();
    return { ...vue, depart };
  }

  test('temps gelé, file retenue, nouveaux évènements en file ; à la reprise, le reste puis la file', async () => {
    const { rerender, depart } = await monter();
    const lot = [
      ...depart,
      evt(1, 'tour_phase', { olu: [{ id: 'olu-pf-un' }, { id: 'olu-pf-deux' }] }),
    ];
    rerender(<BullePause events={lot} enPause={false} />);
    expect(bulle().textContent).toContain('Première ligne.');
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    // Olu se tait : rien ne passe, aussi longtemps que dure la pause.
    rerender(<BullePause events={lot} enPause />);
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(bulle().textContent).toContain('Première ligne.');
    // Un évènement arrive pendant la pause : sa ligne rejoint la file.
    const suite = [...lot, evt(2, 'un_de_pose', { olu: [{ id: 'olu-pf-trois' }] })];
    rerender(<BullePause events={suite} enPause />);
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    expect(bulle().textContent).toContain('Première ligne.');
    // Reprise : la première ligne finit son temps (5 s), puis la deuxième, puis la troisième.
    rerender(<BullePause events={suite} enPause={false} />);
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS - 4000 - 50);
    });
    expect(bulle().textContent).toContain('Première ligne.');
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(bulle().textContent).toContain('Deuxième ligne.');
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS);
    });
    expect(bulle().textContent).toContain('Troisième ligne.');
  });

  test('pause sans ligne en cours : les lignes arrivées attendent la reprise, puis passent aussitôt', async () => {
    const { rerender, depart } = await monter();
    rerender(<BullePause events={depart} enPause />);
    const lot = [...depart, evt(1, 'un_de_pose', { olu: [{ id: 'olu-pf-un' }] })];
    rerender(<BullePause events={lot} enPause />);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(bulle()).toBeNull();
    rerender(<BullePause events={lot} enPause={false} />);
    expect(bulle().textContent).toContain('Première ligne.');
  });

  test('DEC-128 à la reprise : une ligne dépassée pendant la pause tombe, celle d’une autre équipe reste', async () => {
    const { rerender, depart } = await monter();
    const lot = [
      ...depart,
      evt(1, 'fouille', { olu: [{ id: 'olu-pf-un' }, { id: 'olu-pf-deux' }] }, 2),
      evt(2, 'fouille', { olu: [{ id: 'olu-pf-trois' }] }, 3),
    ];
    rerender(<BullePause events={lot} enPause={false} />);
    expect(bulle().textContent).toContain('Première ligne.');
    rerender(<BullePause events={lot} enPause />);
    // Les Gnomes A jouent encore pendant la pause : leurs deux lignes sont dépassées.
    const suite = [...lot, evt(3, 'dice_roll', { total: 6 }, 2)];
    rerender(<BullePause events={suite} enPause />);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    rerender(<BullePause events={suite} enPause={false} />);
    expect(bulle().textContent).toContain('Troisième ligne.');
    act(() => {
      vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS * 3);
    });
    expect(bulle().textContent).toContain('Troisième ligne.');
    expect(bulle().textContent).not.toContain('Deuxième ligne.');
  });
});

/**
 * DEC-139 (lot olu-1) — une ligne « première fois » désignée pour plusieurs équipes dans le même
 * lot se dit une fois sur un écran sans équipe : sa variante `-plusieurs` avec `{n}`, sinon la
 * première occurrence. L'écran d'une équipe ne change pas.
 */
describe('useGlTenirOlu — une « première fois » dite une fois (DEC-139)', () => {
  const VOILE = { id: 'olu-pf-voile', moment: 'premiere_fois', texte: 'Voici le dé gris.' };
  const SOUS = {
    id: 'olu-pf-sous_le_voile',
    moment: 'premiere_fois',
    expression: 'pensif',
    texte: '{equipe} est sous le voile.',
  };
  const PLUSIEURS = {
    id: 'olu-pf-sous_le_voile-plusieurs',
    moment: 'premiere_fois',
    expression: 'pensif',
    texte: '{n} équipes sont sous le voile.',
  };
  const EQUIPES = [
    { id: 2, name: 'Gnomes A' },
    { id: 3, name: 'Licornes B' },
    { id: 4, name: 'Gnomes C' },
  ];
  const deGris = evt(1, 'voile_avance', {
    olu: [
      { id: 'olu-pf-voile' },
      { id: 'olu-pf-sous_le_voile', teamId: 2 },
      { id: 'olu-pf-sous_le_voile', teamId: 3 },
      { id: 'olu-pf-sous_le_voile', teamId: 4 },
    ],
  });
  function BulleVoile({ events, teamId = null }) {
    const olu = useGlTenirOlu({ gameId: 7, events, teams: EQUIPES, teamId });
    return <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />;
  }
  const dites = [];
  async function ecouter(teamId = null) {
    dites.length = 0;
    const depart = [evt(0, 'tour_ouvert')];
    const { rerender } = render(<BulleVoile events={depart} teamId={teamId} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    await act(async () => {});
    vi.useFakeTimers();
    rerender(<BulleVoile events={[...depart, deGris]} teamId={teamId} />);
    for (let i = 0; i < 6; i += 1) {
      const texte = bulle()?.textContent || '';
      if (texte && dites[dites.length - 1] !== texte) dites.push(texte);
      act(() => {
        vi.advanceTimersByTime(OLU_PREMIERE_FOIS_MS);
      });
    }
    return dites.map((t) => t.replace(/^Olu\u00a0: /, ''));
  }

  beforeEach(() => {
    resetGlTenirOluCache();
    apiGlMock.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('projection : trois équipes sous le voile → une ligne, « 3 équipes sont sous le voile. »', async () => {
    apiGlMock.mockResolvedValue({ lignes: [VOILE, SOUS, PLUSIEURS], moments: {} });
    expect(await ecouter()).toEqual(['Voici le dé gris.', '3 équipes sont sous le voile.']);
  });

  test('sans variante au catalogue : la première occurrence seulement', async () => {
    apiGlMock.mockResolvedValue({ lignes: [VOILE, SOUS], moments: {} });
    expect(await ecouter()).toEqual(['Voici le dé gris.', 'Gnomes A est sous le voile.']);
  });

  test('écran d’une équipe : inchangé, chacune entend la sienne (sauf la ligne qui la nomme)', async () => {
    apiGlMock.mockResolvedValue({ lignes: [VOILE, SOUS, PLUSIEURS], moments: {} });
    expect(await ecouter(3)).toEqual([
      'Voici le dé gris.',
      'Gnomes A est sous le voile.',
      'Gnomes C est sous le voile.',
    ]);
  });

  test('premieresFoisUneFois (pur) : une seule équipe, la ligne telle quelle ; sans `{equipe}`, la première', () => {
    const e = evt(1, 'voile_avance');
    const une = premieresFoisUneFois([{ ligne: SOUS, e, equipeId: 2 }], [SOUS, PLUSIEURS]);
    expect(une).toEqual([{ ligne: SOUS, e, equipeId: 2 }]);
    const sansEquipe = premieresFoisUneFois(
      [
        { ligne: VOILE, e, equipeId: 2 },
        { ligne: VOILE, e, equipeId: 3 },
      ],
      [VOILE, { id: 'olu-pf-voile-plusieurs', texte: '{n} fois.' }],
    );
    expect(sansEquipe).toEqual([{ ligne: VOILE, e, equipeId: 2 }]);
    // Sans variante, la première occurrence que l'écran sait dire.
    const dicible = premieresFoisUneFois(
      [
        { ligne: SOUS, e, equipeId: 99 },
        { ligne: SOUS, e, equipeId: 3 },
      ],
      [SOUS],
      (d) => d.equipeId !== 99,
    );
    expect(dicible).toEqual([{ ligne: SOUS, e, equipeId: 3 }]);
  });
});
