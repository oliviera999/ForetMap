import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { GLTourEquipeActive } from '../../src/gl/components/mj/GLTourEquipeActive.jsx';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'tok',
  getGlSession: () => ({ auth: { userType: 'gl_admin' } }),
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
}));
vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({
    confirm: vi.fn().mockResolvedValue(true),
    prompt: vi.fn().mockResolvedValue(''),
  }),
}));
// Le plateau a ses propres tests : ici, un témoin qui dit ce qu'il reçoit et laisse toucher.
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: (props) => (
    <button
      type="button"
      data-testid="plateau"
      data-arrivee={String(props.markerArrivalEnabled)}
      data-equipe={String(props.playerTeamId)}
      data-presentation={String(props.presentation)}
      data-fouille={String(!!props.fouilleMode)}
      onClick={() => props.onFouille?.({ x: 0.25, y: 0.5 })}
    >
      plateau
    </button>
  ),
}));

/**
 * Lot ecrans-4.2 — le bloc « Équipe active » de la console, au tableau : l'écran de l'équipe
 * active, d'où le prof (ou un élève venu au poste) joue ses gestes **pour elle**. Chaque appel
 * porte `teamId` ; aucune bourse n'est montrée.
 */

const PROF = {
  jeter: true,
  lancer: true,
  repondre: true,
  fouiller: true,
  lire: true,
  tenir: true,
};

function etatDePartie({ events = [] } = {}) {
  return {
    game: { id: 7, name: 'Partie', status: 'live', chapter_spells: [] },
    teams: [
      { id: 1, name: 'Gnomes A', type: 'gnome' },
      { id: 2, name: 'Licornes A', type: 'unicorn' },
    ],
    markers: [],
    events,
    roster: [
      { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
      { playerId: 11, teamId: 2, pseudo: 'joueur-b', powerPoints: 7 },
      { playerId: 12, teamId: 1, pseudo: 'joueur-c', powerPoints: 5 },
    ],
    tenir: {
      enabled: true,
      surface: 'tableau',
      settings: { des_count: 2, des_mode_effectif: 'physique', surplus_reserve: true },
      state: { voilePosition: -1 },
      round: { number: 1, phase: 'jeu', ordre: [2, 1], equipeActiveId: 2 },
      permissions: PROF,
      // Le prof reçoit toutes les réserves : le bloc n'en montre aucune.
      reserves: [{ teamId: 2, power: 3 }],
    },
  };
}

/** Réponses du serveur : la vue du tour, le carnet du prof, et le reste par fin de chemin. */
function brancher({ tour = {}, carnet = {}, routes = {} } = {}) {
  const vueTour = {
    round: { number: 1, phase: 'jeu', ordre: [2, 1], equipeActiveId: 2, ...tour.round },
    teams: [
      {
        id: 2,
        hasRolledDiceThisRound: false,
        casesAVenir: [],
        fouilles: { quota: 2, utilisees: 0, restantes: 2, sousVoile: false },
        sondesRestantes: 0,
        ...tour.equipe,
      },
    ],
  };
  apiGlMock.mockImplementation(async (path, method) => {
    for (const [fin, reponse] of Object.entries(routes)) {
      if (String(path).endsWith(fin)) {
        return typeof reponse === 'function' ? reponse(path, method) : reponse;
      }
    }
    if (String(path).endsWith('/tenir/tour')) return vueTour;
    // Le carnet du prof ne porte pas de fouilles (elles viennent du tour).
    if (String(path).endsWith('/chasse')) {
      return { pages: [], total: 0, tenues: 0, trouvees: 0, fouilles: null, ...carnet };
    }
    if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
    if (String(path).includes('/tenir/sorts')) return { moments: [] };
    if (method === 'POST') return { ok: true };
    return {};
  });
}

function bloc(props = {}) {
  return (
    <GLTourEquipeActive
      gameState={etatDePartie()}
      tenir={etatDePartie().tenir}
      teamId={2}
      vue={{ id: 2, pathIndex: 4, hasRolledDiceThisRound: false }}
      token="tok"
      onReloadGame={vi.fn()}
      {...props}
    />
  );
}
const appels = (fin) => apiGlMock.mock.calls.filter(([p]) => String(p).endsWith(fin));
const gestesMontres = () =>
  [...document.querySelectorAll('[data-geste]')].map((el) => el.getAttribute('data-geste'));

describe('GLTourEquipeActive — le bloc « Équipe active » de la console, au tableau', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    brancher();
  });

  test('monte l’écran de l’équipe active : titre, plateau épuré sans fenêtre, gestes du prof — et aucune bourse', async () => {
    render(bloc({ pied: <span data-testid="pied-recu" /> }));
    const racine = await screen.findByTestId('gl-tour-equipe-active');
    expect(within(racine).getByRole('heading', { level: 3 })).toHaveTextContent(
      'Équipe active : Licornes A',
    );
    expect(screen.getByTestId('gl-tour-equipe-active-precisions')).toHaveTextContent('case 5');
    const ecran = await screen.findByTestId('gl-tenir-equipe');
    expect(ecran).toHaveAttribute('data-poste', 'true');
    // Le plateau du bloc : épuré, pour l'équipe active, sans fenêtre de case.
    const plateau = within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau');
    expect(plateau).toHaveAttribute('data-presentation', 'tenir');
    expect(plateau).toHaveAttribute('data-equipe', '2');
    expect(plateau).toHaveAttribute('data-arrivee', 'false');
    // Les mêmes boutons que sur une tablette, ouverts par le serveur au prof.
    await waitFor(() => expect(gestesMontres()).toEqual(['lancer', 'fouiller', 'jeter']));
    expect(document.querySelector('.gl-tenir-moment__gros')).toHaveAttribute(
      'data-geste',
      'lancer',
    );
    // Le poste du prof ne lit pas « Le tour se joue au tableau. » : c'est la phrase des élèves.
    expect(racine).not.toHaveTextContent('Le tour se joue au tableau.');
    // Bourses masquées : ni dans le bandeau, ni dans le tiroir ; ni réserve, ni badges, ni
    // « Changer d'équipe ».
    expect(screen.queryByTestId('gl-tenir-bourses')).toBeNull();
    expect(racine.textContent).not.toMatch(/💎|joueur-a|joueur-b/);
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    expect(screen.queryByTestId('gl-tenir-tiroir-bourses')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-reserve')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-changer-equipe')).toBeNull();
    expect(within(tiroir).queryByText('Mes badges')).toBeNull();
    expect(tiroir.textContent).not.toMatch(/💎/);
    // Ce que la console pose sous l'écran.
    expect(screen.getByTestId('pied-recu')).toBeInTheDocument();
  });

  test('lancer : la saisie des dés part pour l’équipe active (`teamId`)', async () => {
    render(bloc());
    fireEvent.click(await screen.findByRole('button', { name: 'Lancer les dés' }));
    fireEvent.click(await screen.findByRole('button', { name: /Saisir le jet/ }));
    await waitFor(() => expect(appels('/tenir/lancer')).toHaveLength(1));
    expect(appels('/tenir/lancer')[0]).toEqual([
      '/api/gl/games/7/tenir/lancer',
      'POST',
      { mode: 'physique', faces: [1, 1], teamId: 2 },
    ]);
  });

  test('question de case : la présentation et la réponse portent `teamId` ; le plateau se floute', async () => {
    brancher({
      tour: { round: { questionsEnAttente: [{ teamId: 2, markerId: 31 }] } },
      routes: {
        '/markers/31/present-question': {
          questionCode: 'TEX-P1-01',
          presentation: {
            presentationToken: 'jeton',
            question: 'Qui disperse les graines du figuier ?',
            choices: [
              { id: 'c1', text: 'Le calao' },
              { id: 'c2', text: 'Le vent seul' },
            ],
          },
        },
        '/qcm/answer': {
          correct: false,
          feedback: 'Pas encore : le figuier compte sur un oiseau.',
        },
      },
    });
    render(bloc());
    fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
    await screen.findByText('Qui disperse les graines du figuier ?');
    expect(appels('/markers/31/present-question')[0]).toEqual([
      '/api/gl/games/7/markers/31/present-question',
      'POST',
      { teamId: 2 },
    ]);
    // Le bloc hérite du plateau flouté pendant une question (décision 27).
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    fireEvent.click(screen.getByLabelText('Le calao'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await screen.findByTestId('gl-tenir-case-retour');
    expect(appels('/qcm/answer')[0]).toEqual([
      '/api/gl/games/7/qcm/answer',
      'POST',
      { questionCode: 'TEX-P1-01', presentationToken: 'jeton', choiceId: 'c1', teamId: 2 },
      { perimeSilencieux: true },
    ]);
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');
  });

  test('fouiller : le plateau du bloc passe en mode fouille ; le toucher et la réponse de zone portent `teamId`', async () => {
    brancher({
      routes: {
        '/chasse/fouiller': {
          verdict: 'zone',
          zoneKey: 'z1',
          question: {
            presentationToken: 'jeton-zone',
            questionCode: 'Q-Z1',
            question: 'Quel animal gratte la terre ?',
            choices: [
              { id: 0, text: 'Le blaireau' },
              { id: 1, text: 'La carpe' },
            ],
          },
        },
        '/chasse/repondre': { correct: true, zoneKey: 'z1', feedback: 'La page est trouvée.' },
      },
    });
    render(bloc());
    await waitFor(() => expect(gestesMontres()).toContain('fouiller'));
    expect(screen.getByTestId('plateau')).toHaveAttribute('data-fouille', 'false');
    fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
    await waitFor(() =>
      expect(screen.getByTestId('plateau')).toHaveAttribute('data-fouille', 'true'),
    );
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-fouille');
    fireEvent.click(screen.getByTestId('plateau'));
    await screen.findByText('Quel animal gratte la terre ?');
    expect(appels('/chasse/fouiller')[0]).toEqual([
      '/api/gl/games/7/chasse/fouiller',
      'POST',
      { x: 0.25, y: 0.5, teamId: 2 },
    ]);
    fireEvent.click(screen.getByLabelText('Le blaireau'));
    fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
    await waitFor(() => expect(appels('/chasse/repondre')).toHaveLength(1));
    expect(appels('/chasse/repondre')[0][2]).toEqual({
      presentationToken: 'jeton-zone',
      questionCode: 'Q-Z1',
      choiceId: 0,
      teamId: 2,
    });
  });

  test('sonder : la sonde gagnée par l’équipe arme le plateau, et part avec `sonde` et `teamId`', async () => {
    brancher({
      tour: { equipe: { hasRolledDiceThisRound: true, sondesRestantes: 1 } },
      routes: { '/chasse/fouiller': { verdict: 'chaud', zoneKey: null } },
    });
    render(bloc());
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'sonde'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('plateau')).toHaveAttribute('data-fouille', 'true'),
    );
    fireEvent.click(screen.getByTestId('plateau'));
    await waitFor(() => expect(appels('/chasse/fouiller')).toHaveLength(1));
    expect(appels('/chasse/fouiller')[0][2]).toEqual({ x: 0.25, y: 0.5, teamId: 2, sonde: true });
  });

  test('lire et faire tenir : la page s’ouvre et se tient pour l’équipe active (`teamId`)', async () => {
    brancher({
      tour: { equipe: { hasRolledDiceThisRound: true, fouilles: { quota: 2, restantes: 0 } } },
      carnet: {
        total: 1,
        trouvees: 1,
        pages: [
          {
            zoneKey: 'z9',
            indice: 'Sous la pierre',
            titre: 'La page du ruisseau',
            etat: 'trouvee',
            attendUnLecteur: true,
            trouveePar: { id: 1, name: 'Gnomes A', type: 'gnome' },
          },
        ],
      },
      routes: {
        '/chasse/pages/z9/ouvrir': {
          etat: 'trouvee',
          peutTenir: true,
          feuillet: { titre: 'La page du ruisseau', texte: 'Le ruisseau compte.' },
          question: {
            presentationToken: 'jeton-lecture',
            questionCode: 'LECT-z9',
            question: 'Que compte le ruisseau ?',
            choices: [
              { id: 0, text: 'Ses pierres' },
              { id: 1, text: 'Ses poissons' },
            ],
          },
        },
        '/chasse/pages/z9/tenir': { correct: true, etat: 'tenue', feedback: 'Page tenue à deux.' },
      },
    });
    render(bloc());
    const lire = await screen.findByRole('button', { name: /^Lire/ });
    expect(lire).toHaveAttribute('data-geste', 'lire');
    fireEvent.click(lire);
    const carnet = await screen.findByTestId('gl-tenir-tiroir-carnet');
    fireEvent.click(within(carnet).getByRole('button', { name: 'Lire' }));
    await screen.findByText('Que compte le ruisseau ?');
    expect(appels('/chasse/pages/z9/ouvrir')[0]).toEqual([
      '/api/gl/games/7/chasse/pages/z9/ouvrir',
      'POST',
      { teamId: 2 },
    ]);
    fireEvent.click(screen.getByLabelText('Ses pierres'));
    fireEvent.click(screen.getByRole('button', { name: 'Tenir' }));
    await waitFor(() => expect(appels('/chasse/pages/z9/tenir')).toHaveLength(1));
    expect(appels('/chasse/pages/z9/tenir')[0][2]).toEqual({
      presentationToken: 'jeton-lecture',
      questionCode: 'LECT-z9',
      choiceId: 0,
      teamId: 2,
    });
  });

  test('une péripétie déjà passée (évènement `peripetie_passee` de l’équipe) ne revient pas', async () => {
    const peripetie = {
      id: 5,
      eventType: 'peripetie',
      teamId: 2,
      payload: { id: 'per-1', texte: 'Une mangouste a volé le dé.' },
      createdAt: new Date().toISOString(),
    };
    const passee = (teamId) => ({
      id: 6,
      eventType: 'peripetie_passee',
      teamId,
      payload: { id: 'per-1' },
      createdAt: new Date().toISOString(),
    });
    // Passée par une autre équipe : elle reste à lire.
    const autre = etatDePartie({ events: [peripetie, passee(1)] });
    const { rerender } = render(bloc({ gameState: autre, tenir: autre.tenir }));
    expect(await screen.findByRole('button', { name: 'On passe' })).toBeInTheDocument();
    // Passée pour cette équipe (une tablette, ou le poste) : la carte revient aux gestes.
    const vue = etatDePartie({ events: [peripetie, passee(2)] });
    rerender(bloc({ gameState: vue, tenir: vue.tenir }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'On passe' })).toBeNull());
    expect(appels('/tenir/peripetie/passer')).toHaveLength(0);
  });

  test('sorts et péripétie : la liste des sorts est lue pour l’équipe ; « On passe » porte `teamId`', async () => {
    const etat = etatDePartie({
      events: [
        {
          id: 5,
          eventType: 'peripetie',
          teamId: 2,
          payload: { id: 'per-1', texte: 'Une mangouste a volé le dé.' },
          createdAt: new Date().toISOString(),
        },
      ],
    });
    const { rerender } = render(bloc({ gameState: etat, tenir: etat.tenir }));
    fireEvent.click(await screen.findByRole('button', { name: 'On passe' }));
    await waitFor(() => expect(appels('/tenir/peripetie/passer')).toHaveLength(1));
    expect(appels('/tenir/peripetie/passer')[0][2]).toEqual({ id: 'per-1', teamId: 2 });
    rerender(bloc());
    await waitFor(() => expect(gestesMontres()).toContain('jeter'));
    fireEvent.click(document.querySelector('[data-geste="jeter"]'));
    await waitFor(() =>
      expect(apiGlMock.mock.calls.some(([p]) => String(p).endsWith('/tenir/sorts?teamId=2'))).toBe(
        true,
      ),
    );
  });

  test('fin du tour de l’équipe (`finDuTour`) : la carte passe la main, mène au voile, ou laisse « Passer »', async () => {
    const joue = { hasRolledDiceThisRound: true, fouilles: { quota: 2, restantes: 0 } };
    const finDuTour = (extra = {}) => ({
      derniere: false,
      fin: 'voile',
      onSuivante: vi.fn(),
      onVoile: vi.fn(),
      onPasser: vi.fn(),
      ...extra,
    });
    // L'équipe a fini, une autre suit : « Équipe suivante ».
    brancher({ tour: { equipe: joue } });
    const suivante = finDuTour();
    const { unmount } = render(bloc({ finDuTour: suivante }));
    fireEvent.click(await screen.findByRole('button', { name: 'Équipe suivante' }));
    expect(suivante.onSuivante).toHaveBeenCalledTimes(1);
    expect(suivante.onVoile).not.toHaveBeenCalled();
    unmount();
    // Dernière équipe de l'ordre : le geste du voile, jamais « Équipe suivante ».
    const derniere = finDuTour({ derniere: true });
    const vue = render(bloc({ finDuTour: derniere }));
    fireEvent.click(await screen.findByRole('button', { name: 'Le voile avance' }));
    expect(derniere.onVoile).toHaveBeenCalledTimes(1);
    expect(derniere.onSuivante).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Équipe suivante' })).toBeNull();
    vue.unmount();
    // Avant la fin : « Passer », en lien discret.
    brancher();
    const enCours = finDuTour();
    render(bloc({ finDuTour: enCours }));
    fireEvent.click(await screen.findByTestId('gl-tenir-passer'));
    expect(enCours.onPasser).toHaveBeenCalledTimes(1);
  });

  test('piste d’un « pas encore » : la même feuille que sur une tablette, en lecture seule, puis « Revenir au jeu »', async () => {
    brancher({
      routes: {
        '/chasse/fouiller': {
          verdict: 'zone',
          zoneKey: 'z1',
          question: {
            presentationToken: 'jeton-zone',
            questionCode: 'Q-Z1',
            question: 'Quel animal gratte la terre ?',
            choices: [
              { id: 0, text: 'Le blaireau' },
              { id: 1, text: 'La carpe' },
            ],
          },
        },
        '/chasse/repondre': {
          correct: false,
          zoneKey: 'z1',
          feedback: 'Pas encore : la page dort ici.',
          piste: {
            type: 'fiche',
            code: 'SP0277',
            nom: 'Fourmi magnan',
            texte: 'La réponse se trouve dans la fiche « Fourmi magnan ».',
          },
        },
        '/species/SP0277': {
          species: { species_code: 'SP0277', type: 'faune', nom_commun: 'Fourmi magnan' },
        },
      },
    });
    render(bloc());
    await waitFor(() => expect(gestesMontres()).toContain('fouiller'));
    fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
    await waitFor(() =>
      expect(screen.getByTestId('plateau')).toHaveAttribute('data-fouille', 'true'),
    );
    fireEvent.click(screen.getByTestId('plateau'));
    await screen.findByText('Quel animal gratte la terre ?');
    fireEvent.click(screen.getByLabelText('La carpe'));
    fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la fiche' }));
    const feuille = await screen.findByRole('dialog');
    expect(within(feuille).getByRole('heading', { name: 'Fourmi magnan' })).toBeInTheDocument();
    expect(
      within(feuille)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Revenir au jeu']);
    fireEvent.click(screen.getByTestId('gl-piste-revenir'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'retour');
  });

  test('rien à montrer sans l’équipe dans la partie lue', () => {
    const { container } = render(bloc({ teamId: 99 }));
    expect(container.querySelector('[data-testid="gl-tour-equipe-active"]')).toBeNull();
  });
});
