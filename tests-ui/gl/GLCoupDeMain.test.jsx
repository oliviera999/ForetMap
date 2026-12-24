import { describe, test, expect, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: () => Promise.reject(new Error('apiGL ne doit pas servir ici')),
}));

const { GLProjectionCommande, gesteDeLaCommande } =
  await import('../../src/gl/components/tenir/projection/GLProjectionCommande.jsx');
const { phraseDuCoupDeMain } = await import('../../src/gl/components/tenir/GLCoupDeMain.jsx');
const { useGlCoupDeMain } = await import('../../src/gl/hooks/useGlCoupDeMain.js');
const { actionDeLEquipeActive } = await import('../../src/gl/utils/glProjectionColonne.js');
const { gesteQuiAttendLEquipe } = await import('../../src/gl/utils/glCartesEnPapier.js');
const { verdictEnProjection, titreDuVerdict } =
  await import('../../src/gl/utils/glProjectionMoments.js');
const { findForbiddenString } = await import('../../src/shared/glGardeFousCore.js');

const COUP = {
  teamId: 5,
  markerId: 40,
  equipes: [
    { id: 6, name: 'Licornes A', type: 'unicorn' },
    { id: 8, name: 'Licornes B', type: 'unicorn' },
  ],
  aideId: null,
  question: null,
};
const EQUIPE = {
  id: 5,
  name: 'Gnomes A',
  type: 'gnome',
  hasRolledDiceThisRound: true,
  fouilles: { quota: 2, restantes: 2 },
};
const leRound = (coupDeMain = COUP) => ({
  number: 3,
  phase: 'jeu',
  equipeActiveId: 5,
  ordre: [5, 6],
  questionsEnAttente: [{ teamId: 5, markerId: 40 }],
  coupDeMain,
});
const TENTEE = [
  {
    id: 9,
    eventType: 'pas_encore',
    teamId: 5,
    payload: { kind: 'case', markerId: 40, roundNumber: 3 },
  },
];
const PRESENTATION = {
  equipe: { id: 6, name: 'Licornes A' },
  questionCode: 'Q1',
  presentation: {
    presentationToken: 'jeton-aide',
    question: 'Qui mange les feuilles ?',
    choices: [
      { id: 0, text: 'La chenille' },
      { id: 1, text: 'La racine' },
    ],
  },
};

function brancher({ round = leRound(), repondre = null } = {}) {
  const tour = {
    gameId: 7,
    roundNumber: 3,
    surface: 'tableau',
    desMode: 'serveur',
    round,
    teams: [EQUIPE, { id: 6, name: 'Licornes A', type: 'unicorn' }],
  };
  const api = vi.fn(async (path, method = 'GET', body = null) => {
    if (method === 'GET') return tour;
    if (!String(path).endsWith('/tenir/coup-de-main')) return { ok: true };
    if (body.refuser) return { refuse: true, feedback: 'Regardez la feuille.' };
    if (!body.presentationToken) return PRESENTATION;
    if (repondre instanceof Error) throw repondre;
    return { correct: true, feedback: 'Oui, la chenille.', teamId: 5 };
  });
  return { api, tour };
}

const corps = (api) =>
  api.mock.calls.filter(([p, m]) => m === 'POST' && p.endsWith('coup-de-main')).map((c) => c[2]);

describe('le coup de main (DEC-192) — la commande de la projection', () => {
  function monter(options) {
    const { api, tour } = brancher(options);
    const onQuestion = vi.fn();
    render(
      <GLProjectionCommande
        gameId={7}
        tour={tour}
        gameState={{ events: TENTEE, tenir: { settings: { delai_debat_secondes: 0 } } }}
        teamId={5}
        api={api}
        onQuestion={onQuestion}
        pagesALire={2}
        onLirePage={() => {}}
      />,
    );
    return { api, onQuestion };
  }

  test('un bouton par équipe, « Non merci », et aucun autre geste', async () => {
    monter();
    expect(await screen.findByRole('heading', { name: 'Un coup de main ?' })).toBeInTheDocument();
    expect(
      screen.getByText('Une équipe des Licornes peut répondre, une fois.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Licornes A',
      'Licornes B',
      'Non merci',
    ]);
  });

  test('l’équipe choisie retrouve la question ; sa réponse part avec son jeton', async () => {
    const { api, onQuestion } = monter();
    fireEvent.click(await screen.findByRole('button', { name: 'Licornes A' }));
    expect(
      await screen.findByRole('heading', { name: 'Un coup de main · Licornes A' }),
    ).toBeInTheDocument();
    // La projection floute son plateau.
    expect(onQuestion).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('radio', { name: 'La chenille' }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await waitFor(() => expect(corps(api)).toHaveLength(2));
    expect(corps(api)).toEqual([
      { teamId: 6 },
      { teamId: 6, choiceId: 0, presentationToken: 'jeton-aide' },
    ]);
    await waitFor(() => expect(onQuestion).toHaveBeenLastCalledWith(false));
  });

  test('« Non merci » part une fois, avant comme pendant la question', async () => {
    const { api } = monter();
    fireEvent.click(await screen.findByRole('button', { name: 'Licornes B' }));
    await screen.findByRole('radio', { name: 'La racine' });
    const non = screen.getByRole('button', { name: 'Non merci' });
    fireEvent.click(non);
    fireEvent.click(non);
    await waitFor(() => expect(corps(api)).toHaveLength(2));
    expect(corps(api)[1]).toEqual({ refuser: true });
  });

  test('clos ailleurs : le message, et la question se ferme', async () => {
    const refus = Object.assign(new Error('Ce coup de main est déjà joué.'), {
      code: 'COUP_DE_MAIN_CLOS',
    });
    monter({ repondre: refus });
    fireEvent.click(await screen.findByRole('button', { name: 'Licornes A' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'La racine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('déjà joué');
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('le coup de main — fonctions pures', () => {
  test('la commande : le geste passe avant tout, rien ne se finit pendant', () => {
    const base = { teamId: 5, vue: EQUIPE, events: TENTEE };
    expect(gesteDeLaCommande({ ...base, round: leRound() })).toMatchObject({
      geste: 'coup_de_main',
      fini: false,
    });
    expect(gesteDeLaCommande({ ...base, round: leRound(null) }).geste).not.toBe('coup_de_main');
  });

  test('le bandeau : l’équipe qui joue, puis l’équipe qui aide ; pas de carte Job', () => {
    const p = { round: leRound(), team: EQUIPE, events: TENTEE };
    expect(actionDeLEquipeActive(p).texte).toBe('Gnomes A : un coup de main\u00a0?');
    expect(gesteQuiAttendLEquipe(p)).toBeNull();
    const pose = { ...COUP, aideId: 6, question: { texte: 'Qui ?', choix: ['a', 'b'] } };
    expect(actionDeLEquipeActive({ ...p, round: leRound(pose) }).texte).toBe(
      'Licornes A : répondez à la question',
    );
  });

  test('le verdict : au nom de l’équipe qui aide, puis le retour qui attendait', () => {
    const maintenant = Date.now();
    const evt = (id, eventType, teamId, payload) => ({
      id,
      eventType,
      teamId,
      payload,
      createdAt: new Date(maintenant - 1000).toISOString(),
    });
    const events = [
      evt(1, 'tour_ouvert', null, { roundNumber: 3 }),
      evt(2, 'qcm_answer', 5, { correct: false }),
    ];
    const lire = (...suite) =>
      verdictEnProjection({ round: leRound(), events: [...events, ...suite], maintenant });
    expect(lire()).toMatchObject({ teamId: 5, correct: false, retour: null });
    expect(
      lire(evt(3, 'coup_de_main', 5, { aideId: 6, correct: true, cases: 1, retour: 'Oui.' })),
    ).toMatchObject({ teamId: 6, correct: true, retour: 'Oui.', aide: true });
    expect(lire(evt(3, 'coup_de_main_refuse', 5, { retour: 'Regardez.' }))).toMatchObject({
      teamId: 5,
      correct: false,
      retour: 'Regardez.',
    });
    expect(titreDuVerdict({ correct: true, equipe: 'Licornes A', aide: true })).toBe(
      'Coup de main : bravo, Licornes A !',
    );
    // « Pas encore » : le retour est celui de l'équipe qui joue, le titre ne nomme personne.
    const essai = lire(
      evt(3, 'coup_de_main', 5, { aideId: 6, correct: false, retour: 'Regardez.' }),
    );
    expect(essai).toMatchObject({ teamId: null, correct: false, retour: 'Regardez.' });
    expect(titreDuVerdict({ correct: false, equipe: '' })).toBe('Pas encore');
    // Juste, mais aucune case gagnée : pas de « coup de main » au titre.
    expect(
      lire(evt(3, 'coup_de_main', 5, { aideId: 6, correct: true, cases: 0 })),
    ).not.toHaveProperty('aide');
  });

  test('les textes : le peuple qui aide, aucun mot interdit', () => {
    expect(phraseDuCoupDeMain([{ type: 'gnome' }])).toBe(
      'Une équipe des Gnomes peut répondre, une fois.',
    );
    expect(findForbiddenString(phraseDuCoupDeMain(COUP.equipes))).toBeNull();
  });
});

describe('useGlCoupDeMain', () => {
  test('le coup se ferme (autre équipe, autre phase) : la question tenue s’oublie', async () => {
    const { api } = brancher();
    const onRetour = vi.fn();
    const { result, rerender } = renderHook(
      ({ coup }) => useGlCoupDeMain({ gameId: 7, coup, api, onRetour }),
      { initialProps: { coup: COUP } },
    );
    await act(() => result.current.poser(6));
    expect(result.current.question.presentationToken).toBe('jeton-aide');
    rerender({ coup: null });
    expect(result.current.question).toBeNull();
    rerender({ coup: COUP });
    expect(result.current.question).toBeNull();
    await act(() => result.current.refuser());
    expect(onRetour).toHaveBeenCalledWith('Regardez la feuille.');
  });
});
