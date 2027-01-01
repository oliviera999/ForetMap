import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Le module d'appel n'est jamais utilisé ici : la commande reçoit son `api` (le compte du prof).
const apiGlMock = vi.fn(() => Promise.reject(new Error('apiGL ne doit pas servir ici')));
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

// Lot cartes-1 : la médiathèque de test n'a les cartes Job que quand `images.cartes` est vrai.
const images = vi.hoisted(() => ({ cartes: false }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.cartes && /^GL_carte_job_/.test(String(cle))
        ? `/uploads/media-library/${cle}.webp`
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

const {
  GLProjectionCommande,
  GLProjectionInterrupteur,
  commandeOuverte,
  gesteDeLaCommande,
  finDeLOrdreDuTour,
  FIN_A_CONFIRMER_MS,
  RELECTURE_MANQUEE_MS,
} = await import('../../src/gl/components/tenir/projection/GLProjectionCommande.jsx');

const { DOUBLE_APPUI_MS } = await import('../../src/gl/utils/glToucherQuiPasse.js');
const { GLAppuiLong, APPUI_LONG_MS, gesteDuProf, GLProjectionGesteDuProf } =
  await import('../../src/gl/components/tenir/projection/GLProjectionGesteDuProf.jsx');

const GAME = 7;
const EQUIPE = 5;

function vueEquipe(extra = {}) {
  return {
    id: EQUIPE,
    name: 'Licornes A',
    hasRolledDiceThisRound: false,
    auCamp: false,
    fouilles: { quota: 2, restantes: 2 },
    desProchainJet: 2,
    ...extra,
  };
}

function leTour({ round = {}, equipe = {}, surface = 'tableau', desMode = 'serveur' } = {}) {
  return {
    gameId: GAME,
    roundNumber: 3,
    surface,
    desMode,
    round: {
      number: 3,
      phase: 'jeu',
      equipeActiveId: EQUIPE,
      questionsEnAttente: [],
      ...round,
    },
    teams: [vueEquipe(equipe), { id: 6, name: 'Gnomes B', hasRolledDiceThisRound: false }],
  };
}

/** `api` du compte du prof : sert le tour, accepte les gestes. */
function brancher({ tour = leTour(), lancer = { ok: true }, repondre = null } = {}) {
  const api = vi.fn(async (path, method = 'GET') => {
    const p = String(path);
    if (method === 'GET' && p.endsWith('/tenir/tour')) return tour;
    if (method === 'POST' && p.endsWith('/tenir/lancer')) {
      if (lancer instanceof Error) throw lancer;
      return lancer;
    }
    if (method === 'POST' && p.includes('/present-question')) {
      return {
        questionCode: 'Q1',
        presentation: {
          presentationToken: 'jeton-presentation',
          question: 'Qui mange les feuilles ?',
          choices: [
            { id: 0, text: 'La chenille' },
            { id: 1, text: 'Le caillou' },
          ],
        },
      };
    }
    if (method === 'POST' && p.endsWith('/qcm/answer')) {
      return repondre || { correct: true, feedback: 'Oui : la chenille mange les feuilles.' };
    }
    return { ok: true };
  });
  return api;
}

function chasseFactice(extra = {}) {
  return {
    carnet: null,
    error: '',
    busy: false,
    fouilleMode: false,
    sondeMode: false,
    setFouilleMode: vi.fn(),
    refresh: vi.fn(),
    question: null,
    dernierVerdict: null,
    fouiller: vi.fn(),
    repondre: vi.fn(),
    clearQuestion: vi.fn(),
    ...extra,
  };
}

const appels = (api, fin) =>
  api.mock.calls.filter(([path, method]) => method === 'POST' && String(path).endsWith(fin));

function monter(props = {}) {
  const api = props.api === undefined ? brancher() : props.api;
  const utils = render(
    <GLProjectionCommande
      gameId={GAME}
      tour={leTour()}
      gameState={{ events: [] }}
      teamId={EQUIPE}
      chasse={chasseFactice()}
      {...props}
      api={api}
    />,
  );
  return { api, ...utils };
}

describe('commandeOuverte (pur)', () => {
  const api = () => null;
  test('au tableau, pendant le jeu, pour l’équipe active, avec le compte du prof', () => {
    expect(commandeOuverte({ tour: leTour(), teamId: EQUIPE, api })).toBe(true);
  });
  test('fermée hors tableau, hors jeu, pour une autre équipe, ou sans compte', () => {
    expect(commandeOuverte({ tour: leTour({ surface: 'tablette' }), teamId: EQUIPE, api })).toBe(
      false,
    );
    expect(
      commandeOuverte({ tour: leTour({ round: { phase: 'souffle' } }), teamId: EQUIPE, api }),
    ).toBe(false);
    expect(commandeOuverte({ tour: leTour(), teamId: 6, api })).toBe(false);
    expect(commandeOuverte({ tour: leTour(), teamId: EQUIPE, api: null })).toBe(false);
    expect(commandeOuverte({ tour: null, teamId: EQUIPE, api })).toBe(false);
  });
});

describe('gesteDeLaCommande (pur)', () => {
  const round = leTour().round;
  test('lancer d’abord ; puis la question due ; puis la sonde ; puis la fouille', () => {
    expect(gesteDeLaCommande({ round, teamId: EQUIPE, vue: vueEquipe() }).geste).toBe('lancer');
    const due = { ...round, questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] };
    expect(
      gesteDeLaCommande({
        round: due,
        teamId: EQUIPE,
        vue: vueEquipe({ hasRolledDiceThisRound: true }),
      }),
    ).toMatchObject({ geste: 'repondre', questionDue: { markerId: 40 } });
    expect(
      gesteDeLaCommande({
        round,
        teamId: EQUIPE,
        vue: vueEquipe({ hasRolledDiceThisRound: true, sondesRestantes: 1 }),
      }).geste,
    ).toBe('sonder');
    expect(
      gesteDeLaCommande({
        round,
        teamId: EQUIPE,
        vue: vueEquipe({ hasRolledDiceThisRound: true }),
      }),
    ).toMatchObject({ geste: 'fouiller', fouillesRestantes: 2 });
    expect(
      gesteDeLaCommande({
        round,
        teamId: EQUIPE,
        vue: vueEquipe({ hasRolledDiceThisRound: true, fouilles: { quota: 2, restantes: 0 } }),
      }).geste,
    ).toBeNull();
  });

  test('une question déjà tentée passe après la fouille, comme au poste du prof', () => {
    const due = { ...round, questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] };
    const events = [
      {
        eventType: 'pas_encore',
        teamId: EQUIPE,
        payload: { kind: 'case', markerId: 40, roundNumber: 3 },
      },
    ];
    const vue = vueEquipe({ hasRolledDiceThisRound: true });
    expect(gesteDeLaCommande({ round: due, teamId: EQUIPE, vue, events }).geste).toBe('fouiller');
    const sansFouille = vueEquipe({
      hasRolledDiceThisRound: true,
      fouilles: { quota: 2, restantes: 0 },
    });
    expect(gesteDeLaCommande({ round: due, teamId: EQUIPE, vue: sansFouille, events }).geste).toBe(
      'repondre',
    );
  });

  test('une question posée que la commande ne tient pas : la reprendre', () => {
    const due = { ...round, questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] };
    expect(
      gesteDeLaCommande({
        round: due,
        teamId: EQUIPE,
        vue: vueEquipe({ hasRolledDiceThisRound: true }),
        questionPosee: true,
      }).geste,
    ).toBe('reprendre');
    // Posée, mais plus due (elle vient d'être répondue) : rien à reprendre.
    expect(
      gesteDeLaCommande({ round, teamId: EQUIPE, vue: vueEquipe(), questionPosee: true }).geste,
    ).toBeNull();
  });
});

describe('« Nous avons fini » (pur, projection-3)', () => {
  const round = leTour().round;
  test('fini une fois les dés lancés, la question de case répondue ou tentée', () => {
    expect(gesteDeLaCommande({ round, teamId: EQUIPE, vue: vueEquipe() }).fini).toBe(false);
    const lance = vueEquipe({ hasRolledDiceThisRound: true });
    // Les fouilles restantes ne retiennent pas l'équipe.
    expect(gesteDeLaCommande({ round, teamId: EQUIPE, vue: lance })).toMatchObject({
      geste: 'fouiller',
      fini: true,
    });
    const due = { ...round, questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] };
    expect(gesteDeLaCommande({ round: due, teamId: EQUIPE, vue: lance }).fini).toBe(false);
    const events = [
      {
        eventType: 'pas_encore',
        teamId: EQUIPE,
        payload: { kind: 'case', markerId: 40, roundNumber: 3 },
      },
    ];
    expect(gesteDeLaCommande({ round: due, teamId: EQUIPE, vue: lance, events }).fini).toBe(true);
  });

  test('le geste du voile après la dernière équipe : dé gris, suite de l’escalier, voile éteint', () => {
    expect(finDeLOrdreDuTour({ tenir: { settings: {} }, round: {} })).toBe('voile');
    expect(
      finDeLOrdreDuTour({ tenir: { escalier: { modules: ['chasse'] }, settings: {} }, round: {} }),
    ).toBe('suite');
    expect(finDeLOrdreDuTour({ tenir: {}, round: { souffle: { ferme: true } } })).toBe('suite');
    expect(finDeLOrdreDuTour({ tenir: { settings: { voile: false } }, round: {} })).toBe('dort');
  });
});

describe('GLProjectionCommande', () => {
  beforeEach(() => {
    apiGlMock.mockClear();
  });

  test('projection sans compte du prof : rien, aucun appel', async () => {
    const { container } = monter({ api: null });
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    expect(apiGlMock).not.toHaveBeenCalled();
  });

  test('hors tableau, hors jeu, ou pour une autre équipe : rien', async () => {
    for (const props of [
      { tour: leTour({ surface: 'tablette' }) },
      { tour: leTour({ round: { phase: 'ouverture' } }) },
      { tour: leTour({ round: { phase: 'souffle' } }) },
      { teamId: 6 },
    ]) {
      const { container, api, unmount } = monter(props);
      await act(async () => {});
      expect(container).toBeEmptyDOMElement();
      expect(api).not.toHaveBeenCalled();
      unmount();
    }
  });

  test('« Lancer les dés » : deux cubes dessinés ; le jet part pour l’équipe active, une seule fois', async () => {
    const onRelire = vi.fn();
    const { api } = monter({ onRelire });
    const bouton = await screen.findByRole('button', { name: 'Lancer les dés' });
    expect(bouton).toHaveAttribute('data-geste', 'lancer');
    expect(bouton.querySelectorAll('.gl-projection-commande__cube')).toHaveLength(2);
    // Double appui (souris et TBI) : un seul jet.
    await act(async () => {
      fireEvent.click(bouton);
      fireEvent.click(bouton);
    });
    await waitFor(() => expect(appels(api, '/tenir/lancer')).toHaveLength(1));
    expect(appels(api, '/tenir/lancer')[0][2]).toEqual({ mode: 'serveur', teamId: EQUIPE });
    expect(String(appels(api, '/tenir/lancer')[0][0])).toBe(`/api/gl/games/${GAME}/tenir/lancer`);
    await waitFor(() => expect(onRelire).toHaveBeenCalled());
  });

  test('le rôle au-dessus du geste (cartes-1, DEC-156) : la carte Job et son nom, sans « à toi »', async () => {
    images.cartes = true;
    try {
      const tour = leTour({ equipe: { type: 'unicorn' } });
      monter({ tour, api: brancher({ tour }) });
      await screen.findByRole('button', { name: 'Lancer les dés' });
      const role = screen.getByTestId('gl-projection-commande-role');
      expect(role.textContent).toBe('Gestionnaire');
      expect(screen.getByTestId('gl-projection-carte-role')).toHaveAttribute(
        'data-carte',
        'GL_carte_job_licorne_gestionnaire',
      );
      expect(screen.getByTestId('gl-projection-carte-role')).toHaveAttribute('alt', 'Gestionnaire');
      // Le rôle vient avant le geste.
      const lancer = screen.getByRole('button', { name: 'Lancer les dés' });
      expect(role.compareDocumentPosition(lancer)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(role.parentElement).toBe(lancer.parentElement);
    } finally {
      images.cartes = false;
    }
  });

  test('sans image : le nom du rôle seul ; « Fouiller » appelle l’Éclaireuse ou l’Éclaireur', async () => {
    const tour = leTour({ equipe: { type: 'gnome', hasRolledDiceThisRound: true } });
    monter({ tour, api: brancher({ tour }) });
    await screen.findByRole('button', { name: /Fouiller/ });
    expect(screen.getByTestId('gl-projection-commande-role').textContent).toBe(
      'Éclaireuse ou Éclaireur',
    );
    expect(screen.queryByTestId('gl-projection-carte-role')).toBeNull();
  });

  test('rôles du jour (lot roles-1) : le rôle en petit, le prénom de qui le porte en grand', async () => {
    const tour = leTour({
      equipe: {
        type: 'gnome',
        effectif: 4,
        rolesDuJour: [
          { playerId: 1, role: 'gestionnaire', prenom: 'Inès' },
          { playerId: 2, role: 'eclaireur', prenom: 'Malo' },
          { playerId: 3, role: 'secretaire', prenom: 'Lou' },
          { playerId: 4, role: 'assistant', prenom: 'Sam' },
        ],
      },
    });
    monter({ tour, api: brancher({ tour }) });
    await screen.findByRole('button', { name: 'Lancer les dés' });
    const role = screen.getByTestId('gl-projection-commande-role');
    expect(role.querySelector('.gl-projection-commande__role-petit').textContent).toBe(
      'Gestionnaire',
    );
    expect(role.querySelector('strong').textContent).toBe('Inès');
  });

  test('un seul dé ce tour-ci : « Lancer le dé », un cube', async () => {
    const tour = leTour({ equipe: { desProchainJet: 1 } });
    monter({ tour, api: brancher({ tour }) });
    const bouton = await screen.findByRole('button', { name: 'Lancer le dé' });
    expect(bouton.querySelectorAll('.gl-projection-commande__cube')).toHaveLength(1);
  });

  test('dés physiques : la saisie des faces, envoyée pour l’équipe active', async () => {
    const tour = leTour({ desMode: 'physique' });
    const { api } = monter({ tour, api: brancher({ tour }) });
    const dé1 = await screen.findByLabelText('Dé 1');
    fireEvent.change(dé1, { target: { value: '4' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Saisir le jet/ }));
    });
    await waitFor(() => expect(appels(api, '/tenir/lancer')).toHaveLength(1));
    expect(appels(api, '/tenir/lancer')[0][2]).toEqual({
      mode: 'physique',
      faces: [4, 1],
      teamId: EQUIPE,
    });
  });

  test('« Répondre à la question » : la projection présente, les choix se touchent, la réponse part', async () => {
    const tour = leTour({
      round: { questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] },
      equipe: { hasRolledDiceThisRound: true },
    });
    const onQuestion = vi.fn();
    const { api } = monter({ tour, api: brancher({ tour }), onQuestion });
    const bouton = await screen.findByRole('button', { name: 'Répondre à la question' });
    await act(async () => {
      fireEvent.click(bouton);
      fireEvent.click(bouton);
    });
    const presentations = api.mock.calls.filter(([p]) => String(p).includes('/present-question'));
    expect(presentations).toHaveLength(1);
    expect(presentations[0][0]).toBe(`/api/gl/games/${GAME}/markers/40/present-question`);
    expect(presentations[0][2]).toEqual({ teamId: EQUIPE });
    expect(await screen.findByText('Qui mange les feuilles ?')).toBeInTheDocument();
    expect(onQuestion).toHaveBeenLastCalledWith(true);
    // Chaque choix est une ligne pleine largeur (même carte que l'écran d'équipe).
    expect(screen.getAllByTestId('gl-tenir-choix')).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'La chenille' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    });
    await waitFor(() => expect(appels(api, '/qcm/answer')).toHaveLength(1));
    expect(appels(api, '/qcm/answer')[0][2]).toMatchObject({
      questionCode: 'Q1',
      presentationToken: 'jeton-presentation',
      choiceId: 0,
      teamId: EQUIPE,
    });
    await waitFor(() => expect(onQuestion).toHaveBeenLastCalledWith(false));
  });

  test('projection rechargée pendant une question : « Reprendre la question » la présente de nouveau', async () => {
    const tour = leTour({
      round: { questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] },
      equipe: { hasRolledDiceThisRound: true },
    });
    const { container, api } = monter({ tour, api: brancher({ tour }), questionPosee: true });
    // Pas tout de suite : la question que la commande vient de poser arrive aussi par la salle.
    await act(async () => {});
    expect(container.querySelector('button')).toBeNull();
    const bouton = await screen.findByRole(
      'button',
      { name: 'Reprendre la question' },
      { timeout: 3000 },
    );
    fireEvent.click(bouton);
    expect(await screen.findByText('Qui mange les feuilles ?')).toBeInTheDocument();
    const appels = api.mock.calls.filter(([path]) => String(path).includes('/present-question'));
    expect(appels).toHaveLength(1);
    // La même question, pas un nouveau tirage.
    expect(appels[0][2]).toEqual({ teamId: EQUIPE, reprendre: true });
  });

  describe('« Lire une page » (chantier « corrections visuelles »)', () => {
    const lance = (extra = {}) =>
      leTour({
        equipe: { type: 'gnome', hasRolledDiceThisRound: true, ...extra },
        round: { ordre: [EQUIPE, 6] },
      });

    test('après « Fouiller », avant « Nous avons fini », avec le rôle de la ou du Secrétaire', async () => {
      const tour = lance();
      const onLirePage = vi.fn();
      monter({ tour, api: brancher({ tour }), pagesALire: 2, onLirePage });
      const lire = await screen.findByRole('button', { name: /^Lire une page/ });
      const gestes = [...document.querySelectorAll('button[data-geste]')].map(
        (b) => b.dataset.geste,
      );
      expect(gestes).toEqual(['fouiller', 'lire', 'fini']);
      expect(lire.textContent).toContain('2 pages');
      expect(screen.getByTestId('gl-projection-commande-role-lire').textContent).toBe('Secrétaire');
      fireEvent.click(lire);
      expect(onLirePage).toHaveBeenCalledTimes(1);
    });

    test('plus de fouille : il reste « Lire une page » et « Nous avons fini »', async () => {
      const tour = lance({ fouilles: { quota: 2, restantes: 0 } });
      monter({ tour, api: brancher({ tour }), pagesALire: 1, onLirePage: vi.fn() });
      expect((await screen.findByRole('button', { name: /^Lire une page/ })).textContent).toContain(
        '1 page',
      );
      expect(screen.queryByRole('button', { name: /Fouiller/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Nous avons fini' })).toBeInTheDocument();
    });

    test('jamais avant les dés, pendant une fouille armée, ni sans page', async () => {
      const avant = leTour();
      const { unmount } = monter({ tour: avant, pagesALire: 2, onLirePage: vi.fn() });
      await screen.findByRole('button', { name: 'Lancer les dés' });
      expect(document.querySelector('[data-geste="lire"]')).toBeNull();
      unmount();
      const tour = lance();
      monter({
        tour,
        api: brancher({ tour }),
        pagesALire: 2,
        onLirePage: vi.fn(),
        chasse: chasseFactice({ fouilleMode: true }),
      });
      await screen.findByRole('button', { name: 'Arrêter de fouiller' });
      expect(document.querySelector('[data-geste="lire"]')).toBeNull();
    });
  });

  test('un sort : une ligne quand l’escalier les a ouverts, sans liste, ni prix, ni gemme', async () => {
    const tour = leTour({ equipe: { type: 'gnome' } });
    const { unmount } = monter({
      tour,
      api: brancher({ tour }),
      gameState: { events: [], tenir: { enabled: true, escalier: { sorts: ['SL037'] } } },
    });
    expect((await screen.findByTestId('gl-projection-commande-sorts')).textContent).toBe(
      'Assistante ou Assistant\u00a0: un sort à jeter\u00a0? Dites-le au prof.',
    );
    unmount();
    monter({
      tour,
      api: brancher({ tour }),
      gameState: { events: [], tenir: { enabled: true, escalier: { sorts: [] } } },
    });
    await screen.findByRole('button', { name: 'Lancer les dés' });
    expect(screen.queryByTestId('gl-projection-commande-sorts')).toBeNull();
  });

  test('la sonde : le plateau s’arme de lui-même, la consigne se lit', async () => {
    const tour = leTour({ equipe: { hasRolledDiceThisRound: true, sondesRestantes: 1 } });
    const chasse = chasseFactice();
    monter({ tour, api: brancher({ tour }), chasse });
    expect(await screen.findByText('Sondez le paysage : touchez un dessin.')).toBeInTheDocument();
    expect(chasse.setFouilleMode).toHaveBeenCalledWith(true, { sonde: true });
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('l’oiseau trouve : une ligne, aucun geste à toucher, et un toucher ouvre la question', async () => {
    const tour = leTour({ equipe: { hasRolledDiceThisRound: true } });
    const chasse = chasseFactice({
      trouvaille: { cle: 'a', x: 0.4, y: 0.6 },
      montrerQuestion: vi.fn(),
    });
    const onQuestion = vi.fn();
    monter({ tour, api: brancher({ tour }), chasse, onQuestion });
    expect(await screen.findByText('Une page dort ici.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    // Le plateau reste net : l'oiseau s'y voit.
    expect(onQuestion).toHaveBeenLastCalledWith(false);
    // Le double appui de la fouille ne coupe pas la scène ; un toucher plus tard, si.
    fireEvent.pointerDown(document.body);
    expect(chasse.montrerQuestion).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 650));
    fireEvent.pointerDown(document.body);
    expect(chasse.montrerQuestion).toHaveBeenCalledTimes(1);
  });

  test('« Fouiller » arme le plateau ; armé, « Touchez le paysage. » et « Arrêter de fouiller »', async () => {
    const tour = leTour({ equipe: { hasRolledDiceThisRound: true } });
    const chasse = chasseFactice();
    const api = brancher({ tour });
    const { rerender } = monter({ tour, api, chasse });
    const bouton = await screen.findByRole('button', { name: /Fouiller/ });
    expect(bouton).toHaveAttribute('data-geste', 'fouiller');
    expect(bouton).toHaveTextContent('2 fouilles');
    fireEvent.click(bouton);
    expect(chasse.setFouilleMode).toHaveBeenCalledWith(true);
    const armee = { ...chasse, fouilleMode: true };
    rerender(
      <GLProjectionCommande
        gameId={GAME}
        tour={tour}
        gameState={{ events: [] }}
        teamId={EQUIPE}
        chasse={armee}
        api={api}
      />,
    );
    expect(screen.getByTestId('gl-projection-commande-fouille')).toHaveTextContent(
      'Touchez le paysage.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter de fouiller' }));
    expect(chasse.setFouilleMode).toHaveBeenLastCalledWith(false);
  });

  test('la fouille d’une page qui dort ouvre sa question ici', async () => {
    const tour = leTour({ equipe: { hasRolledDiceThisRound: true } });
    const chasse = chasseFactice({
      question: {
        zoneKey: 'cz-p1-01',
        question: {
          questionCode: 'Z1',
          presentationToken: 't',
          question: 'Une page dort-elle ici ?',
          choices: [{ id: 2, text: 'Oui' }],
        },
      },
    });
    const onQuestion = vi.fn();
    monter({ tour, api: brancher({ tour }), chasse, onQuestion });
    expect(await screen.findByText('Une page dort-elle ici ?')).toBeInTheDocument();
    expect(onQuestion).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Oui' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
    });
    expect(chasse.repondre).toHaveBeenCalledWith(2);
  });

  test('un geste refusé : le message en français, la projection se relit, le bouton revient', async () => {
    const refus = Object.assign(new Error('Ce n’est plus le moment de lancer.'), {
      status: 409,
      code: 'TENIR_PHASE',
    });
    const tour = leTour();
    const onRelire = vi.fn();
    monter({ tour, api: brancher({ tour, lancer: refus }), onRelire });
    const bouton = await screen.findByRole('button', { name: 'Lancer les dés' });
    await act(async () => {
      fireEvent.click(bouton);
    });
    expect(await screen.findByTestId('gl-projection-commande-message')).toHaveTextContent(
      'Ce n’est plus le moment de lancer.',
    );
    expect(onRelire).toHaveBeenCalled();
    // Jamais figé : le geste reste touchable.
    expect(screen.getByRole('button', { name: 'Lancer les dés' })).toBeEnabled();
  });

  test('rien n’est montré tant que le compte du prof n’a pas lu le tour (aucun bouton grisé)', async () => {
    let servir = null;
    const api = vi.fn(
      () =>
        new Promise((resolve) => {
          servir = resolve;
        }),
    );
    const { container } = monter({ api });
    await act(async () => {});
    expect(container.querySelector('button')).toBeNull();
    await act(async () => {
      servir(leTour());
    });
    expect(screen.getByRole('button', { name: 'Lancer les dés' })).toBeEnabled();
  });
});

describe('GLProjectionCommande — « Nous avons fini » (projection-3)', () => {
  const lance = { hasRolledDiceThisRound: true };
  const enOrdre = (ordre) => leTour({ equipe: lance, round: { ordre } });
  const sansFouille = (ordre) =>
    leTour({ equipe: { ...lance, fouilles: { quota: 2, restantes: 0 } }, round: { ordre } });

  test('avant les dés : pas de « Nous avons fini »', async () => {
    const tour = leTour({ round: { ordre: [EQUIPE, 6] } });
    monter({ tour, api: brancher({ tour }) });
    await screen.findByRole('button', { name: 'Lancer les dés' });
    expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
  });

  test('dés lancés : « Fouiller » puis, dernière puce, « Nous avons fini » et « Main à : … »', async () => {
    const tour = enOrdre([EQUIPE, 6]);
    monter({ tour, api: brancher({ tour }) });
    await screen.findByRole('button', { name: 'Nous avons fini' });
    const commande = screen.getByTestId('gl-projection-commande');
    const gestes = [...commande.querySelectorAll('button[data-geste]')].map((b) => b.dataset.geste);
    expect(gestes).toEqual(['fouiller', 'fini']);
    expect(screen.getByTestId('gl-projection-commande-fin')).toHaveTextContent('Main à : Gnomes B');
  });

  test('plus de fouille : un toucher passe la main, sans motif', async () => {
    const tour = sansFouille([EQUIPE, 6]);
    const onRelire = vi.fn();
    const { api } = monter({ tour, api: brancher({ tour }), onRelire });
    const fini = await screen.findByRole('button', { name: 'Nous avons fini' });
    await act(async () => {
      fireEvent.click(fini);
      fireEvent.click(fini);
    });
    await waitFor(() => expect(appels(api, '/tenir/tour/equipe-suivante')).toHaveLength(1));
    expect(appels(api, '/tenir/tour/equipe-suivante')[0][2]).toEqual({ equipeAttendue: EQUIPE });
    await waitFor(() => expect(onRelire).toHaveBeenCalled());
  });

  test('une question de case due, jamais tentée : pas de « Nous avons fini »', async () => {
    const tour = leTour({
      equipe: lance,
      round: { ordre: [EQUIPE, 6], questionsEnAttente: [{ teamId: EQUIPE, markerId: 40 }] },
    });
    monter({ tour, api: brancher({ tour }) });
    await screen.findByRole('button', { name: 'Répondre à la question' });
    expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
  });

  test('pendant une fouille armée : pas de « Nous avons fini »', async () => {
    const tour = enOrdre([EQUIPE, 6]);
    monter({ tour, api: brancher({ tour }), chasse: chasseFactice({ fouilleMode: true }) });
    await screen.findByRole('button', { name: 'Arrêter de fouiller' });
    expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
  });

  test('dernière équipe : « Puis le voile avance » ; le toucher le dit à la projection, sans appel', async () => {
    const tour = sansFouille([6, EQUIPE]);
    const onDerniereFinie = vi.fn();
    const { api, rerender } = monter({ tour, api: brancher({ tour }), onDerniereFinie });
    const fini = await screen.findByRole('button', { name: 'Nous avons fini' });
    expect(screen.getByTestId('gl-projection-commande-fin')).toHaveTextContent(
      'Puis le voile avance',
    );
    fireEvent.click(fini);
    expect(onDerniereFinie).toHaveBeenCalledTimes(1);
    expect(appels(api, '/tenir/tour/equipe-suivante')).toHaveLength(0);
    rerender(
      <GLProjectionCommande
        gameId={GAME}
        tour={tour}
        gameState={{ events: [] }}
        teamId={EQUIPE}
        chasse={chasseFactice()}
        api={api}
        derniereFinie
      />,
    );
    expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
  });

  // Panne du 31/12/2026 : aux séances 1 et 2 du chapitre 1, le voile est fermé ; la dernière équipe
  // n'avait aucun bouton et le tour ne se finissait que depuis la console.
  test.each([
    ['voile fermé par l’escalier', { escalier: { modules: ['chasse'] }, settings: {} }],
    ['voile éteint', { settings: { voile: false } }],
  ])('dernière équipe, %s : « Nous avons fini » est là, sans parler du voile', async (_, tenir) => {
    const tour = leTour({
      equipe: { ...lance, fouilles: { quota: 2, restantes: 0 } },
      round: { ordre: [6, EQUIPE] },
    });
    const onDerniereFinie = vi.fn();
    monter({
      tour,
      api: brancher({ tour }),
      gameState: { events: [], tenir },
      onDerniereFinie,
    });
    const fini = await screen.findByRole('button', { name: 'Nous avons fini' });
    const fin = screen.getByTestId('gl-projection-commande-fin');
    expect(fin).toHaveTextContent('Puis on passe à la suite');
    expect(fin).not.toHaveTextContent('voile');
    fireEvent.click(fini);
    expect(onDerniereFinie).toHaveBeenCalledTimes(1);
  });

  test('il reste des fouilles : un premier toucher le dit, un second, posé, passe la main', async () => {
    const tour = enOrdre([EQUIPE, 6]);
    const { api } = monter({ tour, api: brancher({ tour }) });
    const passages = () => appels(api, '/tenir/tour/equipe-suivante');
    const nous = await screen.findByRole('button', { name: 'Nous avons fini' });
    vi.useFakeTimers();
    try {
      // Un double appui ne confirme rien.
      fireEvent.click(nous);
      const encore = screen.getByRole('button', { name: 'Finir quand même' });
      expect(screen.getByTestId('gl-projection-commande-fin')).toHaveTextContent(
        'Il reste 2 fouilles',
      );
      fireEvent.click(encore);
      expect(passages()).toHaveLength(0);
      // Sans second toucher, le bouton revient seul.
      act(() => vi.advanceTimersByTime(FIN_A_CONFIRMER_MS));
      fireEvent.click(screen.getByRole('button', { name: 'Nous avons fini' }));
      act(() => vi.advanceTimersByTime(DOUBLE_APPUI_MS));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Finir quand même' }));
      });
      expect(passages()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('la main est passée : plus aucun bouton avant que la projection relise le tour', async () => {
    const tour = sansFouille([EQUIPE, 6]);
    const { api } = monter({ tour, api: brancher({ tour }) });
    const fini = await screen.findByRole('button', { name: 'Nous avons fini' });
    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(fini);
      });
      expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
      expect(api.mock.calls.filter(([p]) => String(p).endsWith('/equipe-suivante'))).toHaveLength(
        1,
      );
      // Relecture perdue : le bouton revient seul.
      await act(async () => vi.advanceTimersByTimeAsync(FIN_A_CONFIRMER_MS));
      expect(screen.getByRole('button', { name: 'Nous avons fini' })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('la main arrive : aucun bouton le temps d’un double appui, puis « Lancer les dés »', async () => {
    const fouillesFinies = { ...lance, fouilles: { quota: 2, restantes: 0 } };
    const tour = leTour({ equipe: fouillesFinies, round: { ordre: [EQUIPE, 6] } });
    const api = brancher({ tour });
    const { rerender } = monter({ tour, api });
    await screen.findByRole('button', { name: 'Nous avons fini' });
    const suivant = leTour({
      equipe: fouillesFinies,
      round: { ordre: [EQUIPE, 6], equipeActiveId: 6 },
    });
    vi.useFakeTimers();
    try {
      rerender(
        <GLProjectionCommande
          gameId={GAME}
          tour={suivant}
          gameState={{ events: [] }}
          teamId={6}
          chasse={chasseFactice()}
          api={api}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Lancer les dés' })).toBeNull();
      act(() => vi.advanceTimersByTime(DOUBLE_APPUI_MS));
      expect(screen.getByRole('button', { name: 'Lancer les dés' })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('GLProjectionCommande — le compte du prof lit mal le tour', () => {
  test('première lecture manquée : la commande réessaie seule, les dés reviennent', async () => {
    const tour = leTour();
    const sain = brancher({ tour });
    let pannes = 1;
    const api = vi.fn((path, method = 'GET', ...reste) => {
      if (method === 'GET' && String(path).endsWith('/tenir/tour') && pannes > 0) {
        pannes -= 1;
        return Promise.reject(new Error('Réseau indisponible'));
      }
      return sain(path, method, ...reste);
    });
    vi.useFakeTimers();
    try {
      monter({ tour, api });
      await act(async () => {});
      expect(screen.queryByRole('button', { name: 'Lancer les dés' })).toBeNull();
      await act(async () => vi.advanceTimersByTimeAsync(RELECTURE_MANQUEE_MS));
      expect(screen.getByRole('button', { name: 'Lancer les dés' })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('première lecture lente (Wi-Fi du lycée) : la commande l’attend, sans la redemander', async () => {
    const tour = leTour();
    const sain = brancher({ tour });
    let lectures = 0;
    const api = vi.fn((path, method = 'GET', ...reste) => {
      if (method === 'GET' && String(path).endsWith('/tenir/tour')) {
        lectures += 1;
        return new Promise((ok) => {
          setTimeout(() => ok(tour), RELECTURE_MANQUEE_MS * 3);
        });
      }
      return sain(path, method, ...reste);
    });
    vi.useFakeTimers();
    try {
      monter({ tour, api });
      await act(async () => vi.advanceTimersByTimeAsync(RELECTURE_MANQUEE_MS * 3));
      expect(lectures).toBe(1);
      expect(screen.getByRole('button', { name: 'Lancer les dés' })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('sa lecture manque la sonde gagnée : celle de la projection la rend', async () => {
    const lance = { hasRolledDiceThisRound: true };
    const vieux = leTour({ equipe: { ...lance, sondesRestantes: 0 } });
    const frais = leTour({ equipe: { ...lance, sondeDue: true } });
    monter({ tour: frais, api: brancher({ tour: vieux }), tourLuA: Date.now() + 60_000 });
    expect(await screen.findByText('Sondez le paysage : touchez un dessin.')).toBeInTheDocument();
  });

  test('sa lecture est plus vieille que celle de la projection : le compte des fouilles suit la plus fraîche', async () => {
    const lance = { hasRolledDiceThisRound: true };
    const vieux = leTour({ equipe: lance });
    const frais = leTour({ equipe: { ...lance, fouilles: { quota: 2, restantes: 1 } } });
    const props = { tour: vieux, api: brancher({ tour: vieux }), tourLuA: 1 };
    const { rerender, api } = monter(props);
    expect(await screen.findByRole('button', { name: /Fouiller/ })).toHaveTextContent('2 fouilles');
    rerender(
      <GLProjectionCommande
        gameId={GAME}
        tour={frais}
        tourLuA={Date.now() + 1000}
        gameState={{ events: [] }}
        teamId={EQUIPE}
        chasse={chasseFactice()}
        api={api}
      />,
    );
    expect(screen.getByRole('button', { name: /Fouiller/ })).toHaveTextContent('1 fouille');
  });
});

describe('GLProjectionCommande — une page lue par l’autre peuple (projection-3)', () => {
  const lance = { hasRolledDiceThisRound: true };
  const questionLecture = {
    presentationToken: 'jeton-lecture',
    questionCode: 'L1',
    question: 'Que garde la source ?',
    choices: [
      { id: 0, text: 'Une eau claire' },
      { id: 1, text: 'Un caillou' },
    ],
  };

  test('la question de lecture en plein écran, pour l’équipe choisie ; la réponse part pour elle', async () => {
    const tour = leTour({ equipe: lance, round: { ordre: [EQUIPE, 6] } });
    const tenir = vi.fn();
    const onQuestion = vi.fn();
    const chasse = chasseFactice({
      page: {
        zoneKey: 'cz-1',
        peutTenir: true,
        question: questionLecture,
        feuillet: {
          titre: 'La source',
          texte: 'Une source au pied du rocher.',
          signature: '— S.',
        },
      },
      tenir,
      closePage: vi.fn(),
    });
    monter({
      tour,
      api: brancher({ tour }),
      chasse,
      lecture: { zoneKey: 'cz-1', teamId: 6, name: 'Gnomes B' },
      onQuestion,
    });
    const carte = await screen.findByTestId('gl-projection-commande-lecture');
    expect(carte).toHaveTextContent('Tenir la page · Gnomes B');
    expect(carte).toHaveTextContent('Une source au pied du rocher.');
    // Deux colonnes : la page entière d'abord, puis la question et « Tenir ».
    expect(screen.getByTestId('gl-projection-commande')).toHaveClass(
      'gl-projection-commande--lecture',
    );
    expect([...carte.children].map((e) => e.dataset.testid)).toEqual([
      'gl-projection-page-lue',
      'gl-tenir-question',
    ]);
    // De la main de Sélène, et signée (`DEC-202`) ; la question, non.
    expect(screen.getByRole('heading', { name: 'La source' })).toHaveClass('gl-main-selene--titre');
    expect(screen.getByTestId('gl-page-signature')).toHaveTextContent('— S.');
    expect(carte.querySelector('.gl-tenir-question .gl-main-selene')).toBeNull();
    expect(screen.getByTestId('gl-projection-commande')).toHaveAttribute('data-geste', 'question');
    expect(onQuestion).toHaveBeenLastCalledWith(true);
    // Ni « Fouiller » ni « Nous avons fini » pendant la question.
    expect(screen.queryByRole('button', { name: 'Nous avons fini' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Une eau claire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tenir' }));
    await waitFor(() => expect(tenir).toHaveBeenCalledWith(0, 6));
  });

  test('la page tenue : son retour se lit dans la commande, la page se ferme', async () => {
    const tour = leTour({ equipe: lance, round: { ordre: [EQUIPE, 6] } });
    const closePage = vi.fn();
    const onFinLecture = vi.fn();
    monter({
      tour,
      api: brancher({ tour }),
      chasse: chasseFactice({
        page: {
          zoneKey: 'cz-1',
          peutTenir: false,
          etat: 'tenue',
          question: null,
          feedback: 'La page tient à deux.',
        },
        closePage,
      }),
      lecture: { zoneKey: 'cz-1', teamId: 6, name: 'Gnomes B' },
      onFinLecture,
    });
    expect(await screen.findByTestId('gl-projection-commande-retour-lecture')).toHaveTextContent(
      'La page tient à deux.',
    );
    expect(closePage).toHaveBeenCalled();
    expect(onFinLecture).toHaveBeenCalled();
  });

  test('avec la bande de lecture, le retour d’une page se lit sous le plateau, pas dans la colonne', async () => {
    const tour = leTour({ equipe: lance, round: { ordre: [EQUIPE, 6] } });
    const onRetour = vi.fn();
    monter({
      tour,
      api: brancher({ tour }),
      chasse: chasseFactice({
        page: { zoneKey: 'cz-1', peutTenir: false, question: null, feedback: 'La page tient.' },
        closePage: vi.fn(),
      }),
      lecture: { zoneKey: 'cz-1', teamId: 6, name: 'Gnomes B' },
      onRetour,
    });
    await waitFor(() => expect(onRetour).toHaveBeenLastCalledWith('La page tient.'));
    expect(screen.queryByTestId('gl-projection-commande-retour-lecture')).toBeNull();
    // Le geste suivant l'efface.
    fireEvent.click(screen.getByRole('button', { name: /Fouiller/ }));
    await waitFor(() => expect(onRetour).toHaveBeenLastCalledWith(''));
  });
});

describe('gestes du prof en appui long (projection-3)', () => {
  test('relâché à 900 ms : rien ; tenu une seconde : l’appel part une fois', () => {
    vi.useFakeTimers();
    try {
      const onAppui = vi.fn();
      render(<GLAppuiLong libelle="Clore le tour" onAppui={onAppui} />);
      const bouton = screen.getByRole('button', { name: 'Clore le tour' });
      expect(screen.getByText('Maintenir une seconde')).toBeTruthy();
      expect(APPUI_LONG_MS).toBe(1000);
      fireEvent.pointerDown(bouton);
      expect(bouton).toHaveAttribute('data-maintenu', 'true');
      act(() => vi.advanceTimersByTime(900));
      fireEvent.pointerUp(bouton);
      act(() => vi.advanceTimersByTime(2000));
      expect(onAppui).not.toHaveBeenCalled();
      expect(bouton).not.toHaveAttribute('data-maintenu');
      // Un simple clic ne fait rien non plus.
      fireEvent.click(bouton);
      expect(onAppui).not.toHaveBeenCalled();
      fireEvent.pointerDown(bouton);
      act(() => vi.advanceTimersByTime(1000));
      expect(onAppui).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(3000));
      fireEvent.pointerUp(bouton);
      expect(onAppui).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('un appui interrompu (pointeur annulé) ne part pas ; au clavier, Espace tenu', () => {
    vi.useFakeTimers();
    try {
      const onAppui = vi.fn();
      render(<GLAppuiLong libelle="Ouvrir le tour" onAppui={onAppui} />);
      const bouton = screen.getByRole('button', { name: 'Ouvrir le tour' });
      fireEvent.pointerDown(bouton);
      act(() => vi.advanceTimersByTime(500));
      fireEvent.pointerCancel(bouton);
      act(() => vi.advanceTimersByTime(1000));
      expect(onAppui).not.toHaveBeenCalled();
      fireEvent.keyDown(bouton, { key: ' ' });
      act(() => vi.advanceTimersByTime(1000));
      fireEvent.keyUp(bouton, { key: ' ' });
      expect(onAppui).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('un geste à la fois, et seulement quand il est ouvert', () => {
    const t = (round, extra = {}) => ({ surface: 'tableau', round, ...extra });
    expect(gesteDuProf({ tour: t(null) })).toBe('ouvrir');
    expect(gesteDuProf({ tour: t({ phase: 'clos' }) })).toBe('ouvrir');
    expect(gesteDuProf({ tour: t({ phase: 'clos' }), auCamp: true })).toBeNull();
    expect(gesteDuProf({ tour: t({ phase: 'ouverture' }) })).toBe('jeu');
    // Au tableau, le dé gris attend la dernière équipe.
    expect(gesteDuProf({ tour: t({ phase: 'jeu' }) })).toBeNull();
    expect(gesteDuProf({ tour: t({ phase: 'jeu' }), derniereFinie: true })).toBe('deGris');
    expect(
      gesteDuProf({ tour: t({ phase: 'jeu' }), derniereFinie: true, finDeLOrdre: 'dort' }),
    ).toBe('suite');
    expect(
      gesteDuProf({ tour: t({ phase: 'jeu' }), derniereFinie: true, finDeLOrdre: 'suite' }),
    ).toBe('suite');
    expect(gesteDuProf({ tour: t({ phase: 'jeu' }), finDeLOrdre: 'suite' })).toBeNull();
    // Sur les tablettes : pendant tout le jeu.
    expect(gesteDuProf({ tour: t({ phase: 'jeu' }, { surface: 'tablette' }) })).toBe('deGris');
    expect(
      gesteDuProf({ tour: t({ phase: 'jeu' }, { surface: 'tablette' }), finDeLOrdre: 'suite' }),
    ).toBe('suite');
    expect(gesteDuProf({ tour: t({ phase: 'souffle' }) })).toBe('clore');
    expect(gesteDuProf({ tour: t({ phase: 'souffle' }), desEnCours: true })).toBeNull();
    expect(gesteDuProf({ tour: null })).toBeNull();
  });

  test('les libellés servis ; rien sans geste', () => {
    const { rerender } = render(<GLProjectionGesteDuProf geste="deGris" />);
    expect(screen.getByRole('button', { name: 'Lancer le dé gris' })).toBeTruthy();
    rerender(<GLProjectionGesteDuProf geste="jeu" />);
    expect(screen.getByRole('button', { name: 'À vous de jouer' })).toBeTruthy();
    rerender(<GLProjectionGesteDuProf geste="suite" />);
    expect(screen.getByRole('button', { name: 'Passer à la suite' })).toBeTruthy();
    rerender(<GLProjectionGesteDuProf geste={null} />);
    expect(screen.queryByTestId('gl-projection-geste-prof')).toBeNull();
  });
});

describe('GLProjectionCommande — les dés dans l’ordre (projection-3, DEC-130)', () => {
  /** Le tour relu par le compte du prof passe à « dés lancés » dès que le jet est accepté. */
  function brancherJet() {
    let lance = false;
    const api = vi.fn(async (path, method = 'GET') => {
      const p = String(path);
      if (method === 'GET' && p.endsWith('/tenir/tour')) {
        return leTour({ equipe: lance ? { hasRolledDiceThisRound: true } : {} });
      }
      if (method === 'POST' && p.endsWith('/tenir/lancer')) {
        lance = true;
        return { ok: true, mode: 'serveur', total: 5 };
      }
      return { ok: true };
    });
    return api;
  }
  const jet = {
    id: 10,
    teamId: EQUIPE,
    eventType: 'dice_roll',
    payload: { faces: [2, 3], total: 5 },
  };
  const monterJet = (props) =>
    render(
      <GLProjectionCommande
        gameId={GAME}
        tour={leTour()}
        gameState={{ events: [] }}
        teamId={EQUIPE}
        chasse={chasseFactice()}
        {...props}
      />,
    );

  test('le tour relu arrive avant les dés : le geste suivant attend la fin du jet sur la projection', async () => {
    const api = brancherJet();
    const { rerender } = monterJet({ api, jetFiniJusqua: 0 });
    fireEvent.click(await screen.findByRole('button', { name: 'Lancer les dés' }));
    await waitFor(() => expect(appels(api, '/tenir/lancer')).toHaveLength(1));
    await act(async () => {});
    // Le compte du prof sait déjà que les dés sont lancés : rien ne s'affiche encore.
    expect(screen.queryByRole('button', { name: /Fouiller/ })).toBeNull();
    const avecJet = (jetFiniJusqua) => (
      <GLProjectionCommande
        gameId={GAME}
        tour={leTour({ equipe: { hasRolledDiceThisRound: true } })}
        gameState={{ events: [jet] }}
        teamId={EQUIPE}
        chasse={chasseFactice()}
        api={api}
        jetFiniJusqua={jetFiniJusqua}
      />
    );
    // Les dés roulent sur la projection, puis le pion : toujours rien.
    rerender(avecJet(0));
    await act(async () => {});
    expect(screen.queryByRole('button', { name: /Fouiller/ })).toBeNull();
    // Le jet est joué en entier : « Fouiller » paraît.
    rerender(avecJet(10));
    expect(await screen.findByRole('button', { name: /Fouiller/ })).toBeTruthy();
  });

  test('mouvement réduit (aucune animation) : le geste suivant tout de suite', async () => {
    const api = brancherJet();
    monterJet({ api });
    fireEvent.click(await screen.findByRole('button', { name: 'Lancer les dés' }));
    expect(await screen.findByRole('button', { name: /Fouiller/ })).toBeTruthy();
  });
});

describe('GLProjectionInterrupteur', () => {
  test('« Les élèves jouent au tableau » : un interrupteur, qui bascule', () => {
    const onChange = vi.fn();
    const { rerender } = render(<GLProjectionInterrupteur actif onChange={onChange} />);
    const bouton = screen.getByRole('switch', { name: 'Les élèves jouent au tableau' });
    expect(bouton).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(bouton);
    expect(onChange).toHaveBeenCalledWith(false);
    rerender(<GLProjectionInterrupteur actif={false} onChange={onChange} />);
    expect(bouton).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(bouton);
    expect(onChange).toHaveBeenLastCalledWith(true);
  });
});
