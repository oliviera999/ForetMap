import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { GLTenirEcranEquipe } from '../../src/gl/components/tenir/GLTenirEcranEquipe.jsx';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';
import { useGlChasse } from '../../src/gl/hooks/useGlChasse.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlSession: () => ({ auth: { userType: 'gl_guest', teamSession: true, teamId: 2 } }),
}));
// Le temps réel a son propre test (`useGlTempsReelCoupe.test.jsx`) : ici, aucun socket.
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
}));
// Sons du tour (lot ecrans-11) : on note ce qui serait joué, rien ne sonne.
const playTourSoundMock = vi.fn(() => true);
vi.mock('../../src/gl/utils/glVoyageurSounds.js', async (importOriginal) => ({
  ...(await importOriginal()),
  playTourSound: (...args) => playTourSoundMock(...args),
}));

/**
 * Chantier « écrans de séance », étape 4 — l'écran d'équipe en trois choses, monté en entier :
 * le bandeau, le plateau reçu, **une** carte du moment, le tiroir « L'équipe ». Ces tests
 * reprennent les scénarios de l'ancien écran empilé (supprimé le 29/11/2026 : un seul écran
 * d'équipe, quelle que soit la surface) : ce qui était un bouton grisé est désormais un bouton
 * **absent**.
 */

const TOUT = { jeter: true, lancer: true, repondre: true, fouiller: true, lire: true, tenir: true };
const gameState = {
  game: { id: 7, status: 'live' },
  teams: [
    { id: 2, name: 'Licornes A', type: 'unicorn' },
    { id: 3, name: 'Gnomes A', type: 'gnome' },
  ],
  roster: [
    { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
    { playerId: 11, teamId: 3, pseudo: 'joueur-b', powerPoints: 9 },
  ],
};

function tenirWith(permissions = TOUT, extra = {}) {
  return {
    enabled: true,
    surface: 'tablette',
    settings: { des_count: 2, des_mode_effectif: 'serveur' },
    round: { number: 1, phase: 'jeu' },
    permissions,
    ...extra,
  };
}

/** Réponses du serveur : l'instantané du tour (`tour`), et le reste par chemin (`routes`). */
function brancher(tour = { round: { number: 1, phase: 'jeu' } }, routes = {}) {
  const etat = { tour };
  apiGlMock.mockImplementation(async (path, method) => {
    for (const [fin, reponse] of Object.entries(routes)) {
      if (String(path).endsWith(fin)) {
        return typeof reponse === 'function' ? reponse(path, method) : reponse;
      }
    }
    if (String(path).endsWith('/tenir/tour')) return etat.tour;
    if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
    if (method === 'POST') return { ok: true };
    return {};
  });
  return etat;
}

function PlateauRecu({ carteEntiere = false }) {
  return <div data-testid="plateau-recu" data-carte-entiere={carteEntiere ? 'oui' : 'non'} />;
}
// L'écran ne complète que le plateau qui lit l'état de la partie.
const plateau = <PlateauRecu gameState={{}} />;
const carteEntiereRecue = () =>
  screen.getByTestId('plateau-recu').getAttribute('data-carte-entiere');
function ecran(props = {}) {
  return (
    <GLTenirEcranEquipe
      gameState={gameState}
      tenir={tenirWith()}
      teamId={2}
      onReloadGame={vi.fn()}
      onJeter={vi.fn()}
      board={plateau}
      {...props}
    />
  );
}
const etatDuMoment = () => screen.getByTestId('gl-tenir-moment').getAttribute('data-etat');
const lecturesDuTour = () =>
  apiGlMock.mock.calls.filter(([p]) => String(p).endsWith('/tenir/tour')).length;
const gestesMontres = () =>
  [...document.querySelectorAll('[data-geste]')].map((el) => el.getAttribute('data-geste'));

/** Des pages trouvées par les Gnomes, qui attendent un lecteur de l'autre peuple. */
const pagesQuiAttendent = (...cles) =>
  cles.map((zoneKey) => ({
    zoneKey,
    titre: `La page ${zoneKey}`,
    indice: `L’indice de ${zoneKey}`,
    etat: 'trouvee',
    attendUnLecteur: true,
    trouveePar: { id: 1, type: 'gnome', name: 'Gnomes A' },
  }));

describe('GLTenirEcranEquipe — l’écran d’équipe en trois choses', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    brancher();
  });

  test('bandeau, plateau, une carte du moment ; ni en-tête de session, ni mot de surface, ni « Actualiser »', async () => {
    brancher({
      round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
      teams: [{ id: 2, hasRolledDiceThisRound: false, casesAVenir: [{ index: 1, label: 'Mare' }] }],
    });
    render(ecran());
    const racine = await screen.findByTestId('gl-tenir-equipe');
    await waitFor(() => expect(gestesMontres()).toContain('repondre'));
    // Le plateau reçu est monté dans sa zone, la carte du moment à côté.
    expect(
      within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau-recu'),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('gl-tenir-moment')).toHaveLength(1);
    // Ordre du gros bouton : répondre, lancer, fouiller, lire, sorts ; trois puces au plus.
    expect(document.querySelector('.gl-tenir-moment__gros')).toHaveAttribute(
      'data-geste',
      'repondre',
    );
    expect(gestesMontres()).toEqual(['repondre', 'lancer', 'fouiller', 'jeter']);
    // Bandeau : l'équipe, la phase en mots d'élève, les bourses de l'équipe seulement.
    const bandeau = screen.getByTestId('gl-tenir-bandeau');
    expect(bandeau).toHaveTextContent('Licornes A');
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1 · À vous de jouer');
    expect(screen.getByTestId('gl-tenir-bourses')).toHaveTextContent('joueur-a');
    expect(screen.getByTestId('gl-tenir-bourses')).toHaveTextContent('💎 4');
    expect(racine).not.toHaveTextContent('joueur-b');
    // Supprimés : le mot de surface, « Actualiser », la liste « Maintenant, vous pouvez… ».
    expect(racine).not.toHaveTextContent(/tablette|hybride|licornes ·/);
    expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull();
    expect(racine).not.toHaveTextContent('Maintenant, vous pouvez');
    expect(document.querySelector('[data-geste-possible]')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-reconnexion')).toBeNull();
    // Tiroir fermé par défaut : les cases à venir n'encombrent plus l'écran.
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-cases-a-venir')).toBeNull();
    // Lot ecrans-5 : la musique joue sur la projection seule — ni lecteur ni bouton ici.
    expect(screen.queryByTestId('gl-zone-music-toggle')).toBeNull();
    expect(screen.queryByTestId('gl-plateau-music')).toBeNull();
    expect(screen.queryByText('Activer le son')).toBeNull();
    expect(findForbiddenString(racine.textContent)).toBeNull();
  });

  test('droits fermés : les gestes fermés sont absents, jamais grisés', async () => {
    render(
      ecran({
        tenir: tenirWith(
          { jeter: true, lancer: false, repondre: false, fouiller: false, lire: true },
          { surface: 'hybride' },
        ),
      }),
    );
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(gestesMontres()).toEqual(['jeter']);
    expect(document.querySelectorAll('button:disabled')).toHaveLength(0);
    expect(document.querySelectorAll('[aria-disabled="true"]')).toHaveLength(0);
  });

  test('aucun droit ouvert en phase de jeu : la carte dit de regarder le plateau, sans bouton', async () => {
    render(ecran({ tenir: tenirWith({}, { surface: 'hybride' }) }));
    await waitFor(() => expect(etatDuMoment()).toBe('joue'));
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'Pour l’instant, regardez le chemin.',
    );
    expect(gestesMontres()).toEqual([]);
  });

  test('en retrait : une ligne au-dessus de la carte, sans motif', async () => {
    render(ecran({ tenir: tenirWith({ ...TOUT, jeter: false }, { enRetrait: true }) }));
    const ligne = await screen.findByTestId('gl-tenir-en-retrait');
    expect(ligne).toHaveTextContent('En retrait jusqu’à la fin du tour.');
    expect(screen.queryByText(/motif/i)).toBeNull();
  });

  test('jet en suspens (Relance) : case et effet affichés, « Garder ce jet » et « Relance… », rien d’autre', async () => {
    brancher({
      round: {
        number: 1,
        phase: 'jeu',
        arriveesEnSuspens: [
          {
            teamId: 2,
            markerId: 40,
            index: 4,
            total: 3,
            faces: [1, 2],
            label: 'Averse tropicale',
            question: false,
            effectSummary: 'Rien ne se passe.',
            relanceSpellCode: 'SL005',
          },
        ],
      },
    });
    const onJeter = vi.fn();
    render(ecran({ onJeter }));
    const carte = await screen.findByTestId('gl-tenir-jet-suspens');
    expect(etatDuMoment()).toBe('jet_suspens');
    expect(carte.textContent).toMatch(/Jet de l’équipe : 3/);
    expect(carte.textContent).toMatch(/case 5 « Averse tropicale »/);
    expect(carte.textContent).toMatch(/Effet de la case : Rien ne se passe\./);
    expect(gestesMontres()).toEqual([]);
    fireEvent.click(screen.getByTestId('gl-tenir-relance'));
    expect(onJeter).toHaveBeenCalledWith('SL005');
    fireEvent.click(screen.getByTestId('gl-tenir-garder-jet'));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/arrivee/garder', 'POST', {}),
    );
  });

  test('sans jet en suspens pour l’équipe : pas de carte de jet', async () => {
    brancher({
      round: { number: 1, phase: 'jeu', arriveesEnSuspens: [{ teamId: 9, total: 2 }] },
    });
    render(ecran());
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(screen.queryByTestId('gl-tenir-jet-suspens')).toBeNull();
  });

  test('« Répondre » : absent sans question due ; la question prend toute la carte, puis le retour, puis « Continuer »', async () => {
    const etat = brancher(
      { round: { number: 1, phase: 'jeu', questionsEnAttente: [] } },
      {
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
    );
    const { rerender } = render(ecran());
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(gestesMontres()).not.toContain('repondre');
    // Décision 27 : le plateau n'est flouté que pendant une question.
    const plateauDeLEcran = screen.getByTestId('gl-tenir-plateau');
    expect(plateauDeLEcran).not.toHaveClass('is-question-ouverte');
    expect(plateauDeLEcran).not.toHaveAttribute('aria-hidden');

    // Une question attend l'équipe : un évènement arrive, l'écran relit son tour.
    etat.tour = {
      round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
    };
    rerender(ecran({ gameState: { ...gameState, events: [{ id: 1, eventType: 'dice_roll' }] } }));
    const bouton = await screen.findByRole('button', { name: 'Répondre à la question' });
    expect(bouton).toHaveAttribute('data-geste', 'repondre');
    fireEvent.click(bouton);
    await screen.findByText('Qui disperse les graines du figuier ?');
    expect(etatDuMoment()).toBe('question');
    expect(gestesMontres()).toEqual([]);
    // La question de la case est ouverte : le plateau à côté se floute, la réponse ne s'y lit pas.
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveAttribute('aria-hidden', 'true');
    // Écran étroit ou bas : la question prend la place du plateau (`gl-tenir.css`).
    const corps = screen.getByTestId('gl-tenir-plateau').parentElement;
    expect(corps).toHaveClass('is-question');
    fireEvent.click(screen.getByLabelText('Le vent seul'));
    expect(screen.queryByTestId('gl-tenir-debat')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    const retour = await screen.findByTestId('gl-tenir-case-retour');
    expect(retour.textContent).toBe('Pas encore\u00a0: le figuier compte sur un oiseau.');
    expect(etatDuMoment()).toBe('retour');
    expect(screen.getByTestId('gl-tenir-reponse-donnee')).toHaveTextContent(
      /^Qui disperse les graines du figuier\s\?Votre réponse\s: Le vent seul$/,
    );
    // Répondue : le plateau revient, net.
    expect(corps).not.toHaveClass('is-question');
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveAttribute('aria-hidden');
    expect(apiGlMock).toHaveBeenCalledWith(
      '/api/gl/games/7/qcm/answer',
      'POST',
      { questionCode: 'TEX-P1-01', presentationToken: 'jeton', choiceId: 'c2' },
      { perimeSilencieux: true },
    );
    // « Continuer » acquitte : la carte revient au geste suivant.
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(screen.queryByTestId('gl-tenir-case-retour')).toBeNull();
  });

  test('délai de débat : « Valider » ne s’allume qu’après le délai réglé', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      brancher(
        { round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] } },
        {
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
        },
      );
      const tenir = tenirWith();
      tenir.settings = { ...tenir.settings, delai_debat_secondes: 8 };
      render(ecran({ tenir }));
      fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
      await screen.findByText('Qui disperse les graines du figuier ?');
      fireEvent.click(screen.getByLabelText('Le calao'));
      const valider = screen.getByRole('button', { name: 'Valider' });
      expect(valider.disabled).toBe(true);
      expect(screen.getByTestId('gl-tenir-debat').textContent).toMatch(/s’allume dans 8 s/);
      await vi.advanceTimersByTimeAsync(5000);
      await waitFor(() =>
        expect(screen.getByTestId('gl-tenir-debat').textContent).toMatch(/dans 3 s/),
      );
      expect(valider.disabled).toBe(true);
      await vi.advanceTimersByTimeAsync(3500);
      await waitFor(() => expect(valider.disabled).toBe(false));
      expect(screen.queryByTestId('gl-tenir-debat')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * Un seul écran d'équipe (décision du 23/11/2026) : au tableau, le serveur n'ouvre aucun geste
   * à l'équipe ; la tablette et le compte d'un élève montrent le même écran, dont la carte dit
   * que le tour se joue au tableau.
   */
  test('surface « tableau » : le même écran ; en phase de jeu, « Le tour se joue au tableau. », sans bouton', async () => {
    const auTableau = (phase) =>
      tenirWith({}, { surface: 'tableau', round: phase ? { number: 1, phase } : null });
    // Le carnet servi : une page dort encore, une autre est tenue.
    const chasse = {
      carnet: {
        pages: [
          { zoneKey: 'z1', etat: 'endormie', indice: 'Là où la rivière fait un coude.' },
          { zoneKey: 'z2', etat: 'tenue', titre: 'La loutre', indice: 'Au bord de l’eau.' },
        ],
        fouilles: { restantes: 2, quota: 2, sousVoile: false },
      },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
    };
    /** Ce que la colonne propose de relire, sous la carte (DEC-106) ; `null` : rien. */
    const aRelire = () => {
      const bloc = screen.queryByTestId('gl-tenir-relire');
      return bloc
        ? within(bloc)
            .getAllByRole('listitem')
            .map((l) => l.textContent)
        : null;
    };
    brancher({ round: { number: 1, phase: 'jeu' } });
    const { rerender } = render(ecran({ tenir: auTableau('jeu'), chasse }));
    await waitFor(() => expect(etatDuMoment()).toBe('joue'));
    expect(screen.getByTestId('gl-tenir-equipe')).toHaveAttribute('data-surface', 'tableau');
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'Le tour se joue au tableau.',
    );
    // DEC-106 : au tableau, l'équipe relit ses indices en attendant — dans la colonne de droite.
    expect(screen.getByTestId('gl-tenir-relire')).toHaveTextContent(
      'En attendant, relisez vos indices.',
    );
    expect(aRelire()).toEqual(['1Là où la rivière fait un coude.']);
    expect(screen.getByTestId('gl-tenir-action')).toContainElement(
      screen.getByTestId('gl-tenir-relire'),
    );
    expect(gestesMontres()).toEqual([]);
    expect(document.querySelectorAll('button:disabled')).toHaveLength(0);
    // Le reste de l'écran ne change pas : bandeau, plateau, bouton du tiroir.
    expect(screen.getByTestId('gl-tenir-bandeau')).toHaveTextContent('Licornes A');
    expect(
      within(screen.getByTestId('gl-tenir-plateau')).getByTestId('plateau-recu'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('gl-tenir-tiroir-bouton')).toBeInTheDocument();
    // Hors de la phase de jeu, la carte dit ce qu'elle dit sur toute surface.
    brancher({ round: { number: 1, phase: 'ouverture' } });
    rerender(ecran({ tenir: auTableau('ouverture'), chasse }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
        'Le tour s’ouvre : à vous de jouer dans un instant.',
      ),
    );
    brancher({ round: { number: 1, phase: 'souffle' } });
    rerender(ecran({ tenir: auTableau('souffle'), chasse }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment-souffle')).toHaveTextContent('Le voile avance.'),
    );
    brancher({ round: { number: 1, phase: 'clos' } });
    rerender(ecran({ tenir: auTableau('clos'), chasse }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment-clos')).toHaveTextContent('Le tour est terminé.'),
    );
    // Le voile avance, tour terminé : rien à relire.
    expect(aRelire()).toBeNull();
    brancher({ round: null });
    rerender(ecran({ tenir: auTableau(null), chasse }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
        'Le prof ouvre bientôt le tour.',
      ),
    );
    // Hors du tour : la colonne n'est plus vide, et la phrase d'attente ne se lit qu'une fois.
    expect(aRelire()).toEqual(['1Là où la rivière fait un coude.']);
    expect(screen.getAllByText('Le prof ouvre bientôt le tour.')).toHaveLength(1);
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
  });

  /**
   * Lot L5 (constat T9) : au tableau, la tablette de l'équipe active sait que c'est son tour, le
   * bandeau ne dit plus « À vous de jouer », et la question posée à son équipe se lit en lecture
   * seule (comme en projection). Les autres équipes ne voient pas la question.
   */
  test('au tableau : l’équipe active lit « C’est votre tour, au tableau. » et sa question, sans bouton', async () => {
    const round = {
      number: 1,
      phase: 'jeu',
      equipeActiveId: 2,
      questionsEnAttente: [{ teamId: 2, markerId: 31 }],
    };
    const events = [
      { id: 50, eventType: 'tour_ouvert', teamId: null, payload: { roundNumber: 1 } },
      {
        id: 51,
        eventType: 'marker_question_presented',
        teamId: 2,
        payload: {
          markerId: 31,
          question: 'Qui mange les feuilles du chêne ?',
          choices: ['La chenille', 'Le hérisson', 'Le renard'],
        },
        createdAt: new Date().toISOString(),
      },
    ];
    const etat = { ...gameState, events };
    const tenir = tenirWith({}, { surface: 'tableau', round });
    brancher({ round });
    const { rerender } = render(ecran({ gameState: etat, tenir }));
    await waitFor(() => expect(etatDuMoment()).toBe('joue'));
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'C’est votre tour, au tableau.',
    );
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent(
      'Tour 1 · Le tour se joue au tableau',
    );
    const bloc = screen.getByTestId('gl-tenir-question-tableau');
    expect(bloc).toHaveTextContent('Qui mange les feuilles du chêne ?');
    expect(within(bloc).getAllByRole('listitem')).toHaveLength(3);
    expect(bloc.querySelectorAll('input, button')).toHaveLength(0);
    // Décision 27 : pendant la question, le plateau se floute (la réponse ne se lit pas dessus).
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    expect(gestesMontres()).toEqual([]);
    expect(findForbiddenString(screen.getByTestId('gl-tenir-equipe').textContent)).toBeNull();

    // Une autre équipe, au même instant : la phrase de toujours, ni question ni flou.
    rerender(ecran({ gameState: etat, tenir, teamId: 3 }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
        'Le tour se joue au tableau.',
      ),
    );
    expect(screen.queryByTestId('gl-tenir-question-tableau')).toBeNull();
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent(
      'Tour 1 · Le tour se joue au tableau',
    );
  });

  test('au tableau, au poste du prof : le bandeau et la carte restent ceux du poste', async () => {
    const round = { number: 1, phase: 'jeu', equipeActiveId: 2 };
    brancher({ round });
    render(ecran({ tenir: tenirWith({}, { surface: 'tableau', round }), agirPourEquipe: true }));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-phase')).toBeInTheDocument());
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1 · À vous de jouer');
    expect(screen.getByTestId('gl-tenir-moment')).not.toHaveTextContent(
      'C’est votre tour, au tableau.',
    );
  });

  test('la main ailleurs : « Lina répond… », aucun geste ; l’écran se rallume à l’échéance', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const onReloadGame = vi.fn();
      const tenir = tenirWith(TOUT, {
        equipe: {
          gameId: 7,
          teamId: 2,
          version: 5,
          main: {
            moi: false,
            geste: 'repondre',
            tablette: false,
            prenom: 'Lina',
            texte: 'Lina répond…',
            resteSecondes: 12,
          },
          appareils: [],
        },
      });
      const { rerender } = render(ecran({ tenir, onReloadGame }));
      await waitFor(() => expect(screen.getByTestId('gl-tenir-main')).toBeInTheDocument());
      expect(screen.getByTestId('gl-tenir-main').textContent).toBe('Lina répond…');
      expect(etatDuMoment()).toBe('main_ailleurs');
      expect(gestesMontres()).toEqual([]);
      // La main échoit seule : l'écran se relit, sans attendre un évènement — et les gestes
      // reviennent d'eux-mêmes, même si la relecture n'aboutit pas.
      expect(onReloadGame).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(13500);
      expect(onReloadGame).toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByTestId('gl-tenir-main')).toBeNull());
      expect(gestesMontres()).toContain('lancer');
      // La version d'état a avancé (un autre appareil a joué) : le tour de cet écran se relit.
      const avantVersion = lecturesDuTour();
      rerender(
        ecran({ tenir: { ...tenir, equipe: { ...tenir.equipe, version: 6 } }, onReloadGame }),
      );
      await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(avantVersion));
      // La main est la sienne : rien ne s'affiche, rien ne disparaît.
      rerender(
        ecran({
          tenir: {
            ...tenir,
            equipe: { ...tenir.equipe, main: { ...tenir.equipe.main, moi: true } },
          },
          onReloadGame,
        }),
      );
      expect(screen.queryByTestId('gl-tenir-main')).toBeNull();
      expect(gestesMontres()).toContain('lancer');
    } finally {
      vi.useRealTimers();
    }
  });

  test('une tablette demande à rejoindre l’équipe : la carte ne montre que la demande ; « Accepter » répond et recharge', async () => {
    const onReloadGame = vi.fn();
    const tenir = tenirWith(TOUT, {
      equipe: {
        gameId: 7,
        teamId: 2,
        version: 1,
        main: null,
        appareils: [{ id: 91, resteSecondes: 80 }],
      },
    });
    render(ecran({ tenir, onReloadGame }));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-appareils')).toBeInTheDocument());
    expect(etatDuMoment()).toBe('appareil');
    expect(gestesMontres()).toEqual([]);
    expect(screen.getByText('Une tablette demande à rejoindre l’équipe.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gl-tenir-appareil-accepter-91'));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/games/7/tenir/sessions/91/accepter',
        'POST',
        {},
      ),
    );
    await waitFor(() => expect(onReloadGame).toHaveBeenCalled());
  });

  test('une demande d’appareil échoit seule : la carte revient aux gestes, même si la relecture n’aboutit pas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const onReloadGame = vi.fn();
      const tenir = tenirWith(TOUT, {
        equipe: {
          gameId: 7,
          teamId: 2,
          version: 1,
          main: null,
          appareils: [{ id: 91, resteSecondes: 20 }],
        },
      });
      render(ecran({ tenir, onReloadGame }));
      await waitFor(() => expect(etatDuMoment()).toBe('appareil'));
      // L'état servi ne change pas (relecture sans effet) : l'échéance locale suffit.
      await vi.advanceTimersByTimeAsync(21500);
      expect(onReloadGame).toHaveBeenCalled();
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByTestId('gl-tenir-appareils')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('spectateur : ni « Garder ce jet », ni « Accepter » une tablette, ni présences — son message reste', async () => {
    brancher({
      round: {
        number: 1,
        phase: 'jeu',
        arriveesEnSuspens: [{ teamId: 2, markerId: 40, index: 4, total: 3, faces: [1, 2] }],
      },
      presences: { requise: true, equipes: [{ teamId: 2, confirmee: false, absents: [10] }] },
    });
    render(
      ecran({
        tenir: tenirWith(
          {},
          {
            spectateur: true,
            equipe: {
              gameId: 7,
              teamId: 2,
              version: 1,
              main: null,
              appareils: [{ id: 91, resteSecondes: 80 }],
            },
          },
        ),
      }),
    );
    await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-spectateur')).toBeInTheDocument());
    expect(etatDuMoment()).toBe('joue');
    expect(screen.queryByTestId('gl-tenir-jet-suspens')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-garder-jet')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-appareils')).toBeNull();
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    expect(within(tiroir).queryByTestId('gl-presence')).toBeNull();
    expect(within(tiroir).queryByTestId('gl-presence-ouvrir')).toBeNull();
    expect(within(tiroir).queryByText(/vient d’arriver/)).toBeNull();
  });

  test('spectateur : son message, et aucun geste', async () => {
    render(ecran({ tenir: tenirWith({}, { spectateur: true }) }));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-spectateur')).toBeInTheDocument());
    expect(screen.getByTestId('gl-tenir-spectateur').textContent).toMatch(/Tu regardes ce tour/);
    expect(gestesMontres()).toEqual([]);
  });

  test('état périmé : la ligne « Voici où vous en êtes », et l’icône qui relit l’écran', async () => {
    const onReloadGame = vi.fn();
    render(ecran({ onReloadGame }));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(screen.queryByTestId('gl-tenir-reconnexion')).toBeNull();
    const lectures = lecturesDuTour();
    window.dispatchEvent(new CustomEvent('gl:equipe-etat', { detail: { code: 'ETAT_PERIME' } }));
    await waitFor(() => expect(onReloadGame).toHaveBeenCalled());
    expect(lecturesDuTour()).toBeGreaterThan(lectures);
    // Le message reste lisible : le rechargement ne l'efface pas.
    const avis = await screen.findByTestId('gl-tenir-etat-perime');
    expect(avis.textContent).toBe('L’équipe vient de jouer. Voici où vous en êtes.');
    // Un autre appareil tient la main : pas ce message-là.
    window.dispatchEvent(new CustomEvent('gl:equipe-etat', { detail: { code: 'MAIN_AILLEURS' } }));
    expect(screen.getAllByTestId('gl-tenir-etat-perime')).toHaveLength(1);
    // L'icône de reconnexion n'existe que maintenant ; son clic fait ce que faisait « Actualiser ».
    const relire = screen.getByTestId('gl-tenir-reconnexion');
    expect(relire).toHaveAccessibleName('Relire l’écran');
    const avant = { jeu: onReloadGame.mock.calls.length, tour: lecturesDuTour() };
    fireEvent.click(relire);
    await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(avant.tour));
    expect(onReloadGame.mock.calls.length).toBeGreaterThan(avant.jeu);
  });

  test('fouille : la plaque et la phrase d’invitation, le plateau prend le bord doré, « Arrêter de fouiller » en sort', async () => {
    const setFouilleMode = vi.fn();
    const chasse = (fouilleMode) => ({
      carnet: {
        pages: [
          { zoneKey: 'z1', etat: 'endormie', indice: 'Là où la rivière fait un coude.' },
          { zoneKey: 'z2', etat: 'tenue', titre: 'La loutre', indice: 'Au bord de l’eau.' },
        ],
        fouilles: { restantes: 2, quota: 2, sousVoile: false },
      },
      fouilleMode,
      setFouilleMode,
      refresh: vi.fn(),
    });
    const { rerender } = render(ecran({ chasse: chasse(false) }));
    await waitFor(() => expect(gestesMontres()).toContain('fouiller'));
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-fouille');
    // Avant la fouille, la carte ne montre pas les indices.
    expect(screen.queryByTestId('gl-indices-caravane')).toBeNull();
    fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
    expect(setFouilleMode).toHaveBeenCalledWith(true);

    rerender(ecran({ chasse: chasse(true) }));
    // Table de jeu (lot ecrans-10) : qui touche, et où ; le compte des fouilles reste à côté.
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Éclaireuse ou Éclaireur, à toi',
    );
    expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent(
      'Touchez le paysage. · 2 fouilles',
    );
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-fouille');
    // DEC-106 : les indices des pages qui dorment encore sont dans la carte — la fouille se fait
    // sans ouvrir le tiroir.
    const indices = within(screen.getByTestId('gl-tenir-maintenant')).getByTestId(
      'gl-indices-caravane',
    );
    expect(
      within(indices)
        .getAllByRole('listitem', { hidden: true })
        .map((l) => l.textContent),
    ).toEqual(['1Là où la rivière fait un coude.']);
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
    // Le bouton du tiroir (la lecture d'une page s'y ouvre) : la cible de la page arrachée.
    expect(screen.getByTestId('gl-tenir-tiroir-bouton')).toHaveAttribute(
      'data-gl-cible-page',
      'carnet',
    );
    // En fouille, la carte ne dit qu'une chose.
    expect(gestesMontres()).toEqual(['fouiller']);
    // La carte est passée en grand par-dessus la colonne : sa barre dit la même chose.
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-grand');
    expect(screen.getByTestId('gl-tenir-action')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('gl-grand-plateau-barre')).toHaveTextContent(
      'Touchez le paysage. · 2 fouillesArrêter de fouiller1Là où la rivière fait un coude.',
    );
    // Un refus se dit sur la carte en grand : la colonne qui le montre d'ordinaire est recouverte.
    rerender(ecran({ chasse: { ...chasse(true), error: 'Action impossible' } }));
    expect(
      within(screen.getByTestId('gl-grand-plateau-barre')).getByRole('alert'),
    ).toHaveTextContent('Action impossible');
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter de fouiller' }));
    expect(setFouilleMode).toHaveBeenLastCalledWith(false);
    // Interrupteur coupé : l'ancien texte.
    rerender(ecran({ chasse: chasse(true), modules: { tableDeJeuEnabled: false } }));
    expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent(
      'Touchez la carte · 2 fouilles',
    );
  });

  // Décision 27 : la question d'une zone (« Une page dort ici ») floute aussi le plateau ; la
  // fouille, elle, n'est pas une question.
  test('question de zone : le plateau se floute ; il redevient net quand la question se ferme', async () => {
    const chasse = (question) => ({
      carnet: { pages: [], fouilles: { restantes: 1, quota: 2, sousVoile: false } },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
      question,
      repondre: vi.fn(),
      clearQuestion: vi.fn(),
    });
    const question = {
      questionCode: 'CZ-P1-01',
      presentationToken: 'jeton',
      question: 'Quel animal vit dans cette zone ?',
      choices: [
        { id: 'c1', text: 'Le renne' },
        { id: 'c2', text: 'Le chameau' },
      ],
    };
    const { rerender } = render(ecran({ chasse: chasse({ question }) }));
    await waitFor(() => expect(etatDuMoment()).toBe('question'));
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-fouille');

    rerender(ecran({ chasse: chasse(null) }));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveAttribute('aria-hidden');
    // Une fouille en cours n'est pas une question : le plateau reste net, au bord doré.
    rerender(ecran({ chasse: { ...chasse(null), fouilleMode: true } }));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-fouille'));
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');
  });

  test('fouille armée, puis le droit se ferme (dernière fouille jouée ailleurs, phase qui change) : le plateau se désarme seul', async () => {
    const setFouilleMode = vi.fn();
    const chasse = (restantes) => ({
      carnet: { pages: [], fouilles: { restantes, quota: 2, sousVoile: false } },
      fouilleMode: true,
      setFouilleMode,
      refresh: vi.fn(),
    });
    const { rerender } = render(ecran({ chasse: chasse(1) }));
    await waitFor(() => expect(screen.getByTestId('gl-tenir-fouilles')).toBeInTheDocument());
    expect(setFouilleMode).not.toHaveBeenCalledWith(false);
    // Un autre appareil de l'équipe joue la dernière fouille : plus rien à fouiller ici.
    rerender(ecran({ chasse: chasse(0) }));
    await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(false));
    // Tant que la chasse n'a pas suivi, ni la carte ni le plateau ne restent en fouille.
    expect(screen.queryByTestId('gl-tenir-fouilles')).toBeNull();
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-fouille');

    // Même chose quand la phase change, fouilles restantes ou non.
    setFouilleMode.mockClear();
    rerender(
      ecran({
        chasse: chasse(1),
        tenir: tenirWith({}, { round: { number: 1, phase: 'souffle' } }),
      }),
    );
    await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(false));
  });

  test('retour d’une fouille : le verdict, « Continuer » ; le geste suivant acquitte aussi', async () => {
    const base = {
      carnet: { pages: [], fouilles: { restantes: 1, quota: 2, sousVoile: false } },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
    };
    const { rerender } = render(ecran({ chasse: { ...base, dernierVerdict: null } }));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    rerender(ecran({ chasse: { ...base, dernierVerdict: { verdict: 'froid', at: 10 } } }));
    expect(etatDuMoment()).toBe('retour');
    expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent(
      'Froid : la page dort plus loin.',
    );
    expect(gestesMontres()).toEqual([]);
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    expect(etatDuMoment()).toBe('geste');
    // Un second verdict, puis un changement de phase : le retour s'efface seul.
    rerender(ecran({ chasse: { ...base, dernierVerdict: { verdict: 'chaud', at: 20 } } }));
    expect(etatDuMoment()).toBe('retour');
    rerender(
      ecran({
        chasse: { ...base, dernierVerdict: { verdict: 'chaud', at: 20 } },
        tenir: tenirWith({}, { round: { number: 1, phase: 'souffle' } }),
      }),
    );
    await waitFor(() => expect(etatDuMoment()).toBe('souffle'));
    expect(screen.getByTestId('gl-tenir-moment-souffle')).toHaveTextContent('Le voile avance.');
  });

  // La sonde (chantier « décisions », lot moteur-4) : une bonne réponse à une question de case
  // en donne une, que le tour sert à l'équipe (`sondesRestantes`).
  describe('la sonde', () => {
    const tourAvecSonde = (sondesRestantes) => ({
      round: { number: 1, phase: 'jeu' },
      teams: [{ id: 2, hasRolledDiceThisRound: true, sondesRestantes }],
    });
    const chasseAvec = (setFouilleMode, extra = {}) => ({
      carnet: { pages: [], fouilles: { restantes: 2, quota: 2, sousVoile: false } },
      fouilleMode: false,
      sondeMode: false,
      setFouilleMode,
      refresh: vi.fn(),
      ...extra,
    });
    /** Un évènement de plus dans la partie : l'écran relit le tour, comme en séance. */
    const partieApres = (n) => ({
      ...gameState,
      events: Array.from({ length: n }, (_, i) => ({ id: i + 1, eventType: 'move', teamId: 9 })),
    });

    test('après une bonne réponse : « Sondez le paysage : touchez un dessin. » avant la fouille, plateau armé au bord doré ; puis le verdict « Sonde : … » et « Continuer »', async () => {
      const setFouilleMode = vi.fn();
      const etat = brancher(tourAvecSonde(1));
      const { rerender } = render(ecran({ chasse: chasseAvec(setFouilleMode) }));
      await waitFor(() => expect(etatDuMoment()).toBe('sonde'));
      expect(screen.getByTestId('gl-tenir-moment-sonde')).toHaveTextContent(
        'Sondez le paysage : touchez un dessin.',
      );
      // Le plateau passe en mode fouille de lui-même : son toucher enverra la sonde.
      expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-fouille');
      expect(screen.getByTestId('gl-tenir-equipe')).toHaveClass('is-fouille');
      await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(true, { sonde: true }));
      // Aucun gros bouton : la sonde se joue sur le plateau. Les deux fouilles sont toujours là.
      expect(document.querySelector('.gl-tenir-moment__gros')).toBeNull();
      expect(gestesMontres()).toEqual(['fouiller', 'jeter']);
      expect(document.querySelector('[data-geste="fouiller"]')).toHaveTextContent(
        'Fouiller · 2 fouilles',
      );
      expect(findForbiddenString(screen.getByTestId('gl-tenir-equipe').textContent)).toBeNull();

      // Le plateau est armé pour la sonde : la carte ne bouge pas, rien ne le désarme.
      setFouilleMode.mockClear();
      rerender(
        ecran({ chasse: chasseAvec(setFouilleMode, { fouilleMode: true, sondeMode: true }) }),
      );
      expect(etatDuMoment()).toBe('sonde');
      expect(setFouilleMode).not.toHaveBeenCalled();
      // Armée par l'écran et non par l'élève, la sonde n'agrandit pas la carte.
      expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-grand');
      // La sonde aussi se vise : le plateau reçu est prié de se montrer entier.
      expect(carteEntiereRecue()).toBe('oui');

      // L'équipe touche un dessin : le verdict, préfixé « Sonde : », et « Continuer ».
      etat.tour = tourAvecSonde(0);
      const avant = lecturesDuTour();
      rerender(
        ecran({
          gameState: partieApres(1),
          chasse: chasseAvec(setFouilleMode, {
            dernierVerdict: { verdict: 'chaud', sonde: true, at: 30 },
          }),
        }),
      );
      expect(etatDuMoment()).toBe('retour');
      expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent(
        'Sonde : chaud, une page dort tout près.',
      );
      expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-fouille');
      await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(avant));
      fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
      // La sonde est jouée : la carte passe à la fouille, deux fouilles intactes.
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      const gros = document.querySelector('.gl-tenir-moment__gros');
      expect(gros).toHaveAttribute('data-geste', 'fouiller');
      expect(gros).toHaveTextContent('2 fouilles');
      expect(setFouilleMode).not.toHaveBeenCalledWith(true, { sonde: true });
    });

    test('« Fouiller », en puce, passe à la fouille ; « Arrêter de fouiller » revient à la sonde', async () => {
      const setFouilleMode = vi.fn();
      brancher(tourAvecSonde(1));
      const { rerender } = render(ecran({ chasse: chasseAvec(setFouilleMode) }));
      await waitFor(() => expect(etatDuMoment()).toBe('sonde'));
      rerender(
        ecran({ chasse: chasseAvec(setFouilleMode, { fouilleMode: true, sondeMode: true }) }),
      );
      setFouilleMode.mockClear();
      fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
      expect(setFouilleMode).toHaveBeenCalledWith(true);
      // Le plateau attend une fouille : la carte est celle d'une fouille, sans rien réarmer.
      setFouilleMode.mockClear();
      rerender(ecran({ chasse: chasseAvec(setFouilleMode, { fouilleMode: true }) }));
      expect(etatDuMoment()).toBe('geste');
      expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent(
        'Touchez le paysage. · 2 fouilles',
      );
      expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
        'Éclaireuse ou Éclaireur, à toi',
      );
      expect(setFouilleMode).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Arrêter de fouiller' }));
      expect(setFouilleMode).toHaveBeenLastCalledWith(false);
      setFouilleMode.mockClear();
      rerender(ecran({ chasse: chasseAvec(setFouilleMode) }));
      expect(etatDuMoment()).toBe('sonde');
      await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(true, { sonde: true }));
    });

    test('sonde armée, puis elle n’est plus à jouer (un autre appareil l’a jouée, la phase change) : le plateau se désarme seul', async () => {
      const setFouilleMode = vi.fn();
      const etat = brancher(tourAvecSonde(1));
      const armee = () => chasseAvec(setFouilleMode, { fouilleMode: true, sondeMode: true });
      const { rerender } = render(ecran({ chasse: chasseAvec(setFouilleMode) }));
      await waitFor(() => expect(etatDuMoment()).toBe('sonde'));
      await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(true, { sonde: true }));
      rerender(ecran({ chasse: armee() }));
      expect(setFouilleMode).not.toHaveBeenCalledWith(false);
      // Un autre appareil de l'équipe joue la sonde : le tour relu n'en sert plus.
      etat.tour = tourAvecSonde(0);
      rerender(ecran({ gameState: partieApres(1), chasse: armee() }));
      await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(false));
      expect(etatDuMoment()).toBe('geste');
      expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-fouille');

      // Le prof passe au voile pendant que la sonde attend : même chose.
      etat.tour = tourAvecSonde(1);
      setFouilleMode.mockClear();
      rerender(
        ecran({
          gameState: partieApres(2),
          chasse: armee(),
          tenir: tenirWith({}, { round: { number: 1, phase: 'souffle' } }),
        }),
      );
      await waitFor(() => expect(setFouilleMode).toHaveBeenCalledWith(false));
      await waitFor(() => expect(etatDuMoment()).toBe('souffle'));
    });

    test('sans sonde, sans chasse ou sans le droit de fouiller : la carte ne la propose pas', async () => {
      const setFouilleMode = vi.fn();
      brancher(tourAvecSonde(0));
      const { unmount } = render(ecran({ chasse: chasseAvec(setFouilleMode) }));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(setFouilleMode).not.toHaveBeenCalledWith(true, { sonde: true });
      unmount();
      // Droit de fouiller fermé (fenêtre du prof en hybride) : la sonde attend avec lui.
      brancher(tourAvecSonde(1));
      render(
        ecran({
          chasse: chasseAvec(setFouilleMode),
          tenir: tenirWith({ ...TOUT, fouiller: false }, { surface: 'hybride' }),
        }),
      );
      await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(0));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByTestId('gl-tenir-moment-sonde')).toBeNull();
      expect(setFouilleMode).not.toHaveBeenCalledWith(true, { sonde: true });
    });
  });

  test('tiroir « L’équipe » : fermé par défaut ; « Lire » ouvre la liste seule ; le bouton du bandeau, les cases à venir et « Mes badges », sans carnet', async () => {
    brancher({
      round: { number: 1, phase: 'jeu' },
      teams: [
        {
          id: 2,
          hasRolledDiceThisRound: false,
          casesAVenir: [
            { index: 1, label: 'Mare', eventType: 'question' },
            { index: 2, label: null, tonalite: 'souffle' },
          ],
        },
      ],
    });
    const chasse = {
      carnet: {
        pages: pagesQuiAttendent('z1', 'z2'),
        total: 1,
        fouilles: { restantes: 0, quota: 2, sousVoile: false },
      },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
    };
    render(ecran({ chasse, tenir: tenirWith({ lire: true, tenir: true }) }));
    // Une page trouvée par l'autre peuple attend un lecteur : « Lire » est le gros bouton.
    const lire = await screen.findByRole('button', { name: /^Lire/ });
    expect(lire).toHaveAttribute('data-geste', 'lire');
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
    fireEvent.click(lire);
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    // Deux pages attendent : la liste courte de celles-là (`DEC-180`).
    expect(tiroir).toHaveAttribute('data-section', 'a-tenir');
    expect(tiroir).toHaveAccessibleName('À faire tenir');
    expect(await within(tiroir).findByTestId('gl-carnet-a-tenir')).toBeInTheDocument();
    expect(within(tiroir).queryByTestId('gl-carnet-classe')).toBeNull();
    expect(screen.getByTestId('gl-tenir-tiroir-bouton')).toHaveAttribute('aria-expanded', 'true');
    // DEC-106 : la lecture est seule dans le panneau — ni cases à venir, ni badges.
    expect(within(tiroir).queryByTestId('gl-tenir-cases-a-venir')).toBeNull();
    expect(within(tiroir).queryByRole('button', { name: 'Mes badges' })).toBeNull();
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-fermer'));
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();

    // Le bouton du bandeau l'ouvre sur l'équipe : les cases à venir, et plus le carnet.
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const cases = await screen.findByTestId('gl-tenir-cases-a-venir');
    expect(cases).toHaveTextContent('Les 2 cases à venir');
    expect(cases).toHaveTextContent('Mare');
    expect(cases).toHaveTextContent('Souffle');
    const equipe = screen.getByTestId('gl-tenir-tiroir');
    expect(equipe).toHaveAttribute('data-section', 'equipe');
    expect(within(equipe).queryByTestId('gl-tenir-tiroir-carnet')).toBeNull();
    // Compte d'un élève : « Mes badges » y est, « Changer d'équipe » non.
    expect(within(equipe).getByRole('button', { name: 'Mes badges' })).toBeInTheDocument();
    expect(screen.queryByTestId('gl-tenir-changer-equipe')).toBeNull();
  });

  // DEC-141 : la page ouverte avec sa question de lecture floute le plateau comme une question
  // de case ; le carnet ouvert sans question le laisse net.
  test('lecture d’une page : plateau flouté pendant sa question, net sans question', async () => {
    brancher({
      round: { number: 1, phase: 'jeu' },
      teams: [{ id: 2, hasRolledDiceThisRound: false }],
    });
    const carnet = {
      pages: pagesQuiAttendent('z1', 'z2'),
      total: 2,
      fouilles: { restantes: 0, quota: 2, sousVoile: false },
    };
    const base = {
      carnet,
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
      ouvrir: vi.fn(),
      closePage: vi.fn(),
      tenir: vi.fn(),
    };
    const page = {
      zoneKey: 'z1',
      etat: 'trouvee',
      peutTenir: true,
      feuillet: { titre: 'La mare', texte: 'Un texte.' },
      question: {
        questionCode: 'L-P1-01',
        presentationToken: 'jeton',
        question: 'Qui vit dans la mare ?',
        choices: [
          { id: 'c1', text: 'La grenouille' },
          { id: 'c2', text: 'Le chameau' },
        ],
      },
    };
    const tenir = tenirWith({ lire: true, tenir: true });
    const { rerender } = render(ecran({ chasse: base, tenir }));
    fireEvent.click(await screen.findByRole('button', { name: /^Lire/ }));
    await screen.findByTestId('gl-tenir-tiroir');
    // Le carnet ouvert, sans page ni question : rien à cacher, le plateau reste net.
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte');

    rerender(ecran({ chasse: { ...base, page }, tenir }));
    await screen.findByTestId('gl-page-feuille');
    // La feuille s'ouvre pendant un tour : elle se quitte pour « revenir au jeu ».
    expect(await screen.findByRole('button', { name: 'Revenir au jeu' })).toBeInTheDocument();
    // Échap ferme la page, pas le panneau « Lire » qui est derrière.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(base.closePage).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('gl-tenir-tiroir')).toBeInTheDocument();
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-tenir-plateau')).toHaveAttribute('aria-hidden', 'true');

    // La page ouverte sans question (déjà tenue) : plateau net.
    rerender(
      ecran({ chasse: { ...base, page: { ...page, etat: 'tenue', question: null } }, tenir }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveClass('is-question-ouverte'),
    );
    expect(screen.getByTestId('gl-tenir-plateau')).not.toHaveAttribute('aria-hidden');
  });

  describe('« Lire » ouvre la page (DEC-180)', () => {
    const chasseAvec = (pages, plus = {}) => ({
      carnet: { pages, total: 4, fouilles: { restantes: 0, quota: 2, sousVoile: false } },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
      ouvrir: vi.fn(),
      closePage: vi.fn(),
      ...plus,
    });
    const jouer = () =>
      brancher({
        round: { number: 1, phase: 'jeu' },
        teams: [{ id: 2, hasRolledDiceThisRound: true }],
      });
    const tenir = tenirWith({ lire: true, tenir: true });

    test('une page à faire tenir : la feuille s’ouvre tout de suite, sans tiroir', async () => {
      jouer();
      const [une] = pagesQuiAttendent('z1');
      // Une page que notre peuple a trouvée ne compte pas : elle attend les Gnomes.
      const aNous = { ...une, zoneKey: 'z8', trouveePar: { id: 2, type: 'unicorn', name: 'L' } };
      const chasse = chasseAvec([aNous, une]);
      const { rerender } = render(ecran({ chasse, tenir }));
      fireEvent.click(await screen.findByRole('button', { name: /^Lire/ }));
      expect(chasse.ouvrir).toHaveBeenCalledTimes(1);
      expect(chasse.ouvrir).toHaveBeenCalledWith('z1');
      expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
      // La page servie : la feuille, une seule, et sa question floute le plateau.
      const page = {
        zoneKey: 'z1',
        etat: 'trouvee',
        peutTenir: true,
        feuillet: { titre: 'La mare', texte: 'Un texte.' },
        question: { questionCode: 'L', question: 'Qui ?', choices: [{ id: 'a', text: 'Elle' }] },
      };
      rerender(ecran({ chasse: { ...chasse, page }, tenir }));
      expect(await screen.findAllByTestId('gl-page-feuille')).toHaveLength(1);
      expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-question-ouverte');
    });

    test('un geste déjà parti ne repart pas', async () => {
      jouer();
      const chasse = chasseAvec(pagesQuiAttendent('z1'), { busy: true });
      render(ecran({ chasse, tenir }));
      fireEvent.click(await screen.findByRole('button', { name: /^Lire/ }));
      expect(chasse.ouvrir).not.toHaveBeenCalled();
    });

    test('trois pages : la liste courte de celles-là, sans les indices ; un toucher ouvre', async () => {
      jouer();
      const [une, deux, trois] = pagesQuiAttendent('z1', 'z2', 'z3');
      const dort = { zoneKey: 'z4', etat: 'endormie', indice: 'Sous la souche' };
      const chasse = chasseAvec([une, dort, deux, trois]);
      render(ecran({ chasse, tenir }));
      fireEvent.click(await screen.findByRole('button', { name: /^Lire/ }));
      const liste = await screen.findByTestId('gl-carnet-a-tenir');
      expect(within(liste).getByRole('heading', { name: 'À faire tenir' })).toBeInTheDocument();
      expect(within(liste).getAllByRole('listitem')).toHaveLength(3);
      expect(liste).not.toHaveTextContent('Sous la souche');
      fireEvent.click(within(liste).getAllByRole('button', { name: 'Lire' })[1]);
      expect(chasse.ouvrir).toHaveBeenCalledWith('z2', null);
    });

    test('aucune page à faire tenir : « Lire » n’est pas proposé', async () => {
      jouer();
      render(ecran({ chasse: chasseAvec([]), tenir }));
      await waitFor(() => expect(etatDuMoment()).toBeTruthy());
      expect(document.querySelector('[data-geste="lire"]')).toBeNull();
    });
  });

  // La tablette d'équipe n'avait aucun chemin vers la page qu'elle vient de trouver : la carte
  // du retour le donne. L'écran est monté avec le vrai `useGlChasse` ; seul le serveur est joué.
  describe('la page trouvée se lit tout de suite (« Lire la page »)', () => {
    const question = {
      questionCode: 'CZ-P1-01',
      presentationToken: 'jeton',
      question: 'Quel animal vit dans cette zone ?',
      choices: [
        { id: 'c1', text: 'Le renne' },
        { id: 'c2', text: 'Le chameau' },
      ],
    };
    const page = {
      zoneKey: 'z1',
      etat: 'trouvee',
      peutTenir: false,
      question: null,
      feuillet: { feuilletCode: 'f1', titre: 'La mare', texte: 'Un texte sur la mare.' },
    };

    /** Le serveur de la chasse : `restantes` fouilles avant le toucher, une de moins après. */
    function serveur({ restantes = 2, correct = true, verdict = 'zone', reponsePerdue = false }) {
      const joue = { restantes, ouverte: false };
      const fouillesDites = () => ({ restantes: joue.restantes, quota: 2, sousVoile: false });
      brancher(
        { round: { number: 1, phase: 'jeu' }, teams: [{ id: 2, hasRolledDiceThisRound: true }] },
        {
          '/chasse': () => ({
            pages: [],
            total: 1,
            fouilles: fouillesDites(),
            ...(joue.ouverte ? { questionOuverte: { zoneKey: 'z1', question } } : {}),
          }),
          '/chasse/fouiller': () => {
            joue.restantes -= 1;
            if (reponsePerdue) {
              joue.ouverte = true;
              throw new Error('Réseau coupé');
            }
            return {
              verdict,
              zoneKey: verdict === 'zone' ? 'z1' : null,
              question: verdict === 'zone' ? question : null,
              fouilles: fouillesDites(),
            };
          },
          '/chasse/repondre': () => {
            joue.ouverte = false;
            return { correct, zoneKey: 'z1' };
          },
          '/chasse/pages/z1/ouvrir': page,
        },
      );
    }

    function EcranAvecChasse(props) {
      const chasse = useGlChasse({ gameId: 7 });
      return (
        <>
          <button
            type="button"
            data-testid="toucher-le-paysage"
            onClick={() => chasse.fouiller({ x: 0.5, y: 0.5 })}
          >
            paysage
          </button>
          {ecran({ ...props, chasse })}
        </>
      );
    }

    async function fouiller() {
      await waitFor(() => expect(document.querySelector('[data-geste="fouiller"]')).not.toBeNull());
      fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
      await waitFor(() => expect(screen.getByTestId('gl-tenir-moment')).toHaveClass('is-fouille'));
      fireEvent.click(screen.getByTestId('toucher-le-paysage'));
    }
    async function repondre() {
      fireEvent.click(await screen.findByLabelText('Le chameau'));
      fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
      await screen.findByTestId('gl-tenir-retour');
    }
    const lireLaPage = () => screen.queryByRole('button', { name: 'Lire la page' });
    const ouvertures = () => apiGlMock.mock.calls.filter(([p]) => String(p).endsWith('/ouvrir'));

    test.each([
      ['la première fouille du tour', 2],
      ['la dernière fouille du tour', 1],
    ])(
      '%s : « Lire la page » ouvre la feuille, sans « Tenir » ; fermée, la carte est là',
      async (_nom, restantes) => {
        serveur({ restantes });
        render(<EcranAvecChasse />);
        await fouiller();
        await repondre();
        expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent('Page trouvée !');
        fireEvent.click(lireLaPage());
        const feuille = await screen.findByTestId('gl-page-feuille');
        expect(ouvertures()).toEqual([['/api/gl/games/7/chasse/pages/z1/ouvrir', 'POST', {}]]);
        expect(within(feuille).getByRole('heading', { name: 'La mare' })).toBeInTheDocument();
        await waitFor(() => expect(feuille).toHaveTextContent('Un texte sur la mare.'), {
          timeout: 10_000,
        });
        expect(within(feuille).queryByRole('button', { name: 'Tenir' })).toBeNull();
        expect(within(feuille).queryByTestId('gl-tenir-question')).toBeNull();

        fireEvent.click(within(feuille).getByRole('button', { name: 'Revenir au jeu' }));
        await waitFor(() => expect(screen.queryByTestId('gl-page-feuille')).toBeNull());
        expect(etatDuMoment()).toBe('retour');
        expect(lireLaPage()).toBeEnabled();

        fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
        await waitFor(() => expect(etatDuMoment()).not.toBe('retour'));
        expect(lireLaPage()).toBeNull();
      },
    );

    // DEC-128 : la fouille est jouée, sa réponse n'arrive pas ; la question se reprend dans le
    // carnet. Le paysage ne doit pas rester armé, sinon il passe devant le retour.
    test('réponse de fouille perdue, question reprise : le retour et « Lire la page » sont là', async () => {
      serveur({ restantes: 2, reponsePerdue: true });
      render(<EcranAvecChasse />);
      await fouiller();
      await repondre();
      expect(etatDuMoment()).toBe('retour');
      expect(lireLaPage()).toBeInTheDocument();
    });

    test('« Pas encore » : pas de page à lire', async () => {
      serveur({ correct: false });
      render(<EcranAvecChasse />);
      await fouiller();
      await repondre();
      expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent('Pas encore');
      expect(lireLaPage()).toBeNull();
    });

    test('une fouille à côté : pas de page à lire', async () => {
      serveur({ verdict: 'froid' });
      render(<EcranAvecChasse />);
      await fouiller();
      await screen.findByTestId('gl-tenir-retour');
      expect(lireLaPage()).toBeNull();
    });

    test('sans le droit de lire (profil « court » pendant le tour) : « Continuer » seul', async () => {
      serveur({});
      render(<EcranAvecChasse tenir={tenirWith({ ...TOUT, lire: false })} />);
      await fouiller();
      await repondre();
      expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent('Page trouvée !');
      expect(lireLaPage()).toBeNull();
      expect(screen.getByTestId('gl-tenir-continuer')).toBeInTheDocument();
    });

    test('au poste du prof : pas de bouton', async () => {
      serveur({});
      render(<EcranAvecChasse agirPourEquipe />);
      await fouiller();
      await repondre();
      expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent('Page trouvée !');
      expect(lireLaPage()).toBeNull();
    });
  });

  test('une question s’ouvre : le panneau « Lire » se ferme, puis l’équipe peut le rouvrir', async () => {
    const etat = brancher(
      { round: { number: 1, phase: 'jeu', questionsEnAttente: [] } },
      {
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
      },
    );
    const chasse = {
      carnet: {
        pages: pagesQuiAttendent('z1', 'z2'),
        tenues: 0,
        trouvees: 1,
        total: 1,
        fouilles: { restantes: 0, quota: 2, sousVoile: false },
      },
      refresh: vi.fn(),
      ouvrir: vi.fn(),
      closePage: vi.fn(),
      tenir: vi.fn(),
    };
    const tenir = tenirWith({ lire: true, repondre: true, tenir: true });
    const { rerender } = render(ecran({ chasse, tenir }));
    fireEvent.click(await screen.findByRole('button', { name: /^Lire/ }));
    expect(await screen.findByTestId('gl-tenir-tiroir')).toHaveAttribute('data-section', 'a-tenir');

    etat.tour = {
      round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
    };
    const events = [{ id: 1, eventType: 'dice_roll' }];
    rerender(ecran({ chasse, tenir, gameState: { ...gameState, events } }));
    fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
    await screen.findByText('Qui disperse les graines du figuier ?');
    await waitFor(() => expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull());

    // La question reste ouverte : le tiroir rouvert ne se referme pas sous les doigts.
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    expect(await screen.findByTestId('gl-tenir-tiroir')).toBeInTheDocument();
    expect(etatDuMoment()).toBe('question');
  });

  test('tablette d’équipe : « Changer d’équipe » dans le tiroir, pas de badges', async () => {
    const onChangerEquipe = vi.fn();
    render(ecran({ tablette: true, onChangerEquipe }));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    expect(within(tiroir).queryByRole('button', { name: 'Mes badges' })).toBeNull();
    fireEvent.click(within(tiroir).getByTestId('gl-tenir-changer-equipe'));
    expect(onChangerEquipe).toHaveBeenCalled();
  });

  test('« Il manque quelqu’un ? » : dans la carte tant que l’équipe n’a rien joué, puis dans le tiroir — jamais aux deux endroits', async () => {
    const presences = { requise: true, equipes: [{ teamId: 2, confirmee: false, absents: [] }] };
    const etat = brancher({
      round: { number: 1, phase: 'jeu' },
      teams: [{ id: 2, hasRolledDiceThisRound: false }],
      presences,
    });
    const { rerender } = render(ecran());
    await screen.findByTestId('gl-presence-ouvrir');
    expect(
      within(screen.getByTestId('gl-tenir-moment')).getByTestId('gl-presence-ouvrir'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    await screen.findByTestId('gl-tenir-tiroir');
    expect(screen.getAllByTestId('gl-presence-ouvrir')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-fermer'));

    // L'équipe a lancé : la présence quitte la carte, elle vit dans le tiroir.
    etat.tour = {
      round: { number: 1, phase: 'jeu' },
      teams: [{ id: 2, hasRolledDiceThisRound: true }],
      presences,
    };
    rerender(ecran({ gameState: { ...gameState, events: [{ id: 1, eventType: 'dice_roll' }] } }));
    await waitFor(() => expect(screen.queryByTestId('gl-presence-ouvrir')).toBeNull());
    fireEvent.click(screen.getByTestId('gl-tenir-tiroir-bouton'));
    const tiroir = await screen.findByTestId('gl-tenir-tiroir');
    expect(within(tiroir).getByTestId('gl-presence-ouvrir')).toBeInTheDocument();
  });

  /**
   * Audit du 19/11/2026, J4 — le prof change la phase ou règle le sablier : l'état de la partie
   * (`tenir.round`, `tenir.sablier`) se recharge par le temps réel, pas l'instantané du tour de
   * cet écran, relu seulement après un geste de l'équipe.
   */
  describe('J4 : l’écran suit le tour servi par l’état de la partie', () => {
    const sablier = { actif: true, phase: { secondes: 300, restantSecondes: 280, enPause: false } };

    test('la phase passée par le prof s’affiche, sablier compris, même si l’instantané date', async () => {
      // L'instantané du tour reste celui de l'ouverture (pire cas : la relecture échoue ou tarde).
      brancher({ round: { number: 1, phase: 'ouverture' }, sablier: null });
      const { rerender } = render(
        ecran({ tenir: tenirWith(TOUT, { round: { number: 1, phase: 'ouverture' } }) }),
      );
      await waitFor(() =>
        expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1 · Le tour s’ouvre'),
      );
      expect(etatDuMoment()).toBe('attente');
      expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
        'Le tour s’ouvre : à vous de jouer dans un instant.',
      );
      await waitFor(() => expect(lecturesDuTour()).toBe(1));

      rerender(
        ecran({
          gameState: { ...gameState, events: [{ id: 5, eventType: 'tour_phase' }] },
          tenir: tenirWith(TOUT, { round: { number: 1, phase: 'jeu' }, sablier }),
        }),
      );
      expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1 · À vous de jouer');
      expect(screen.getByTestId('gl-sablier-phase')).toBeInTheDocument();
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      // Et l'instantané (cases à venir, présences) est relu sans geste de l'équipe.
      await waitFor(() => expect(lecturesDuTour()).toBe(2));
    });

    test('un tour suivant ouvert par le prof remplace l’instantané du tour précédent', async () => {
      brancher({
        round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
      });
      const { rerender } = render(ecran());
      await screen.findByRole('button', { name: 'Répondre à la question' });
      rerender(ecran({ tenir: tenirWith(TOUT, { round: { number: 2, phase: 'ouverture' } }) }));
      expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 2 · Le tour s’ouvre');
      // La question due au tour précédent n'est pas reportée sur le nouveau tour.
      expect(screen.queryByRole('button', { name: 'Répondre à la question' })).toBeNull();
      expect(gestesMontres()).toEqual([]);
    });

    test('compte d’un élève hors du tour : ni plaque ni prénom ; tablette et tour ouvert, la plaque', async () => {
      const lire = { lire: true, tenir: true };
      const chasse = {
        carnet: { pages: pagesQuiAttendent('z1'), total: 1, fouilles: { restantes: 0, quota: 2 } },
        fouilleMode: false,
        setFouilleMode: vi.fn(),
        refresh: vi.fn(),
      };
      const clos = { round: { number: 1, phase: 'clos' } };
      const rolesDuJour = [{ playerId: 11, role: 'secretaire', prenom: 'Louise' }];
      brancher({ ...clos, teams: [{ id: 2, rolesDuJour }] });
      const { unmount } = render(ecran({ tenir: tenirWith(lire, clos), chasse }));
      await waitFor(() => expect(gestesMontres()).toContain('lire'));
      expect(screen.queryByTestId('gl-tenir-plaque-role')).toBeNull();
      expect(document.body).not.toHaveTextContent('Louise');
      unmount();
      const { unmount: fin } = render(
        ecran({ tenir: tenirWith(lire, clos), chasse, tablette: true }),
      );
      expect(await screen.findByTestId('gl-tenir-plaque-role')).toBeInTheDocument();
      fin();
      brancher();
      render(ecran({ tenir: tenirWith({ lancer: true }) }));
      expect(await screen.findByTestId('gl-tenir-plaque-role')).toBeInTheDocument();
    });

    test('tour terminé, puis aucun tour : la carte le dit, les défis de la Trame restent en puce', async () => {
      brancher({ round: { number: 1, phase: 'clos' } });
      const { rerender } = render(
        ecran({ tenir: tenirWith({}, { round: { number: 1, phase: 'clos' } }) }),
      );
      await waitFor(() => expect(etatDuMoment()).toBe('clos'));
      expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1 · Terminé');
      expect(screen.getByTestId('gl-tenir-moment-clos')).toHaveTextContent('Le tour est terminé.');
      expect(gestesMontres()).toEqual(['trame']);

      brancher({ round: null });
      rerender(ecran({ tenir: tenirWith({}, { round: { number: 0, phase: null } }) }));
      await waitFor(() => expect(etatDuMoment()).toBe('attente'));
      expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
        'Le prof ouvre bientôt le tour.',
      );
      // DEC-106 : la phrase d'attente ne se lit qu'une fois, sur la carte (plus dans le bandeau).
      expect(screen.queryByTestId('gl-tenir-phase')).toBeNull();
      expect(screen.getByTestId('gl-tenir-bandeau')).not.toHaveTextContent('Le prof ouvre');
      expect(screen.getAllByText('Le prof ouvre bientôt le tour.')).toHaveLength(1);
    });

    test('la partie est close : « Vous êtes au camp », et « Ce qui change »', async () => {
      brancher(
        { round: { number: 3, phase: 'clos' } },
        {
          '/tenir/ce-qui-change': {
            ceQuiChange: {
              plateau: 2,
              lignes: [{ cle: 'plateau', titre: 'Le plateau', texte: 'Un nouveau monde.' }],
            },
          },
        },
      );
      render(
        ecran({
          gameState: { ...gameState, game: { id: 7, status: 'ended' } },
          tenir: tenirWith({}, { round: { number: 3, phase: 'clos' } }),
        }),
      );
      await waitFor(() => expect(etatDuMoment()).toBe('camp'));
      expect(screen.getByTestId('gl-tenir-moment-camp')).toHaveTextContent(
        'Vous êtes au camp : ce monde est traversé.',
      );
      expect(await screen.findByTestId('gl-ce-qui-change')).toHaveTextContent('Un nouveau monde.');
    });
  });

  /**
   * Audit du 19/11/2026, J7 — l'attente du prof suit les dés en attente du tour (état servi),
   * pas un état local : elle part quand le prof valide ou refuse.
   */
  describe('J7 : « Jet saisi : le prof valide. » suit les dés en attente du tour', () => {
    const physique = { settings: { des_count: 2, des_mode_effectif: 'physique' } };
    const enAttente = [{ id: 4, teamId: 2, mode: 'physique', faces: [1, 1], total: 2 }];

    test('saisie des dés : « Pas maintenant » en sort ; le jet saisi attend le prof, puis l’attente part', async () => {
      let round = { number: 1, phase: 'jeu', desEnAttente: [] };
      apiGlMock.mockImplementation(async (path, method) => {
        if (method === 'POST' && String(path).endsWith('/tenir/lancer')) {
          round = { ...round, desEnAttente: enAttente };
          return { enAttente: true };
        }
        if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
        return { round };
      });
      const vue = (r) => ecran({ tenir: tenirWith(TOUT, { ...physique, round: r }) });
      const { rerender } = render(vue(round));
      fireEvent.click(await screen.findByRole('button', { name: /Lancer les dés/ }));
      expect(etatDuMoment()).toBe('saisie_des');
      // Une sortie : l'équipe peut renoncer à saisir tout de suite.
      fireEvent.click(screen.getByTestId('gl-tenir-quitter-saisie'));
      expect(etatDuMoment()).toBe('geste');
      fireEvent.click(screen.getByRole('button', { name: /Lancer les dés/ }));
      fireEvent.click(await screen.findByRole('button', { name: /Saisir le jet/ }));
      // Le geste recharge l'état de la partie : la saisie y figure, en attente.
      await waitFor(() => expect(round.desEnAttente).toHaveLength(1));
      rerender(vue(round));
      await waitFor(() => expect(etatDuMoment()).toBe('jet_attente'));
      expect(screen.getByTestId('gl-tenir-moment-jet_attente')).toHaveTextContent(
        'Jet saisi : le prof valide.',
      );
      expect(gestesMontres()).toEqual([]);

      // Le prof valide : la saisie quitte la file, l'état de la partie se recharge.
      round = { number: 1, phase: 'jeu', desEnAttente: [] };
      rerender(vue(round));
      await waitFor(() => expect(screen.queryByText(/Jet saisi/)).toBeNull());
    });

    test('l’attente s’affiche aussi sur un second appareil de l’équipe, pas pour une autre équipe', async () => {
      const vue = (desEnAttente) =>
        ecran({
          tenir: tenirWith(TOUT, { ...physique, round: { number: 1, phase: 'jeu', desEnAttente } }),
        });
      const { rerender } = render(vue(enAttente));
      expect(await screen.findByText('Jet saisi : le prof valide.')).toBeInTheDocument();
      rerender(vue([{ ...enAttente[0], teamId: 9 }]));
      await waitFor(() => expect(screen.queryByText(/Jet saisi/)).toBeNull());
    });

    // DEC-130 : la saisie (le second écran) ne reste qu'en dés physiques.
    test('la saisie des dés ouverte se referme quand « lancer » se ferme, et ne se rouvre pas seule', async () => {
      const etat = brancher({
        round: { number: 1, phase: 'jeu' },
        teams: [{ id: 2, hasRolledDiceThisRound: false }],
      });
      const enPhysique = (props = {}) => ecran({ tenir: tenirWith(TOUT, physique), ...props });
      const { rerender } = render(enPhysique());
      fireEvent.click(await screen.findByRole('button', { name: /Lancer les dés/ }));
      expect(etatDuMoment()).toBe('saisie_des');
      // Un autre appareil de l'équipe lance : le jet est fait, même tour, même phase.
      etat.tour = {
        round: { number: 1, phase: 'jeu' },
        teams: [{ id: 2, hasRolledDiceThisRound: true }],
      };
      rerender(
        enPhysique({ gameState: { ...gameState, events: [{ id: 1, eventType: 'dice_roll' }] } }),
      );
      await waitFor(() => expect(etatDuMoment()).not.toBe('saisie_des'));
      // Le jet se rouvre (Relance) : c'est le gros bouton qui revient, pas la saisie.
      etat.tour = {
        round: { number: 1, phase: 'jeu' },
        teams: [{ id: 2, hasRolledDiceThisRound: false }],
      };
      rerender(
        enPhysique({
          gameState: {
            ...gameState,
            events: [
              { id: 1, eventType: 'dice_roll' },
              { id: 2, eventType: 'spell_effect' },
            ],
          },
        }),
      );
      await screen.findByRole('button', { name: /Lancer les dés/ });
      expect(etatDuMoment()).toBe('geste');
      expect(screen.queryByTestId('gl-tour-des')).toBeNull();
    });

    test('la saisie des dés ouverte ne survit pas au changement de phase', async () => {
      const enPhysique = (props = {}) => ecran({ tenir: tenirWith(TOUT, physique), ...props });
      const { rerender } = render(enPhysique());
      fireEvent.click(await screen.findByRole('button', { name: /Lancer les dés/ }));
      expect(etatDuMoment()).toBe('saisie_des');
      rerender(ecran({ tenir: tenirWith({}, { round: { number: 1, phase: 'souffle' } }) }));
      await waitFor(() => expect(etatDuMoment()).toBe('souffle'));
      // Tour suivant : la saisie ne se rouvre pas d'elle-même.
      rerender(ecran({ tenir: tenirWith(TOUT, { round: { number: 2, phase: 'jeu' } }) }));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByTestId('gl-tour-des')).toBeNull();
    });
  });

  /**
   * Audit du 30/11/2026, lot 3 — J15 et reste `TENIR_PHASE` (question restée ouverte), J16
   * (« Répondre » gardé), J22 (saisie de dés gardée après un refus).
   */
  describe('lot 3 : question de case et saisie des dés', () => {
    const questionServie = {
      questionCode: 'TEX-P1-01',
      presentation: {
        presentationToken: 'jeton',
        question: 'Qui disperse les graines du figuier ?',
        choices: [
          { id: 'c1', text: 'Le calao' },
          { id: 'c2', text: 'Le vent seul' },
        ],
      },
    };
    const tourAvecQuestion = {
      round: { number: 1, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
    };
    const presentations = () =>
      apiGlMock.mock.calls.filter(([p]) => String(p).endsWith('/present-question'));

    test('J15 : « Tout au tableau » pendant une question ouverte — la tablette l’oublie', async () => {
      brancher(tourAvecQuestion, { '/markers/31/present-question': questionServie });
      const { rerender } = render(ecran());
      fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
      await screen.findByText('Qui disperse les graines du figuier ?');
      expect(etatDuMoment()).toBe('question');
      // Même tour, même phase : seule la surface change.
      rerender(ecran({ tenir: tenirWith({}, { surface: 'tableau' }) }));
      await waitFor(() => expect(etatDuMoment()).not.toBe('question'));
      expect(screen.queryByText('Qui disperse les graines du figuier ?')).toBeNull();
    });

    test.each(['TENIR_PERMISSION', 'TENIR_PHASE', 'TENIR_EQUIPE_INACTIVE'])(
      'J15 : réponse refusée (%s) — la question se ferme, l’écran se relit, le message reste',
      async (code) => {
        brancher(tourAvecQuestion, {
          '/markers/31/present-question': questionServie,
          '/qcm/answer': () => {
            const err = new Error('Ce geste n’est plus ouvert.');
            err.code = code;
            err.status = 403;
            throw err;
          },
        });
        const onReloadGame = vi.fn();
        render(ecran({ onReloadGame }));
        fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
        await screen.findByText('Qui disperse les graines du figuier ?');
        const lecturesAvant = lecturesDuTour();
        fireEvent.click(screen.getByLabelText('Le vent seul'));
        fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
        await waitFor(() =>
          expect(screen.queryByText('Qui disperse les graines du figuier ?')).toBeNull(),
        );
        expect(etatDuMoment()).not.toBe('question');
        await waitFor(() => expect(lecturesDuTour()).toBeGreaterThan(lecturesAvant));
        expect(onReloadGame).toHaveBeenCalled();
        expect(screen.getByText('Ce geste n’est plus ouvert.')).toBeInTheDocument();
      },
    );

    test('J16 : deux appuis sur « Répondre » pendant la présentation — un seul tirage', async () => {
      let liberer;
      brancher(tourAvecQuestion, {
        '/markers/31/present-question': () =>
          new Promise((ok) => {
            liberer = () => ok(questionServie);
          }),
      });
      render(ecran());
      const bouton = await screen.findByRole('button', { name: 'Répondre à la question' });
      fireEvent.click(bouton);
      fireEvent.click(bouton);
      await waitFor(() => expect(presentations()).toHaveLength(1));
      expect(bouton).toBeDisabled();
      await act(async () => {
        liberer();
      });
      await screen.findByText('Qui disperse les graines du figuier ?');
      expect(presentations()).toHaveLength(1);
    });

    test('J16 : au poste du prof, deux appuis sur « Répondre » — un seul tirage', async () => {
      let liberer;
      brancher(tourAvecQuestion, {
        '/markers/31/present-question': () =>
          new Promise((ok) => {
            liberer = () => ok(questionServie);
          }),
      });
      render(
        ecran({
          agirPourEquipe: true,
          tenir: tenirWith(TOUT, { surface: 'tableau' }),
          finDuTour: { derniere: false, fin: 'voile', onSuivante: vi.fn(), occupe: false },
        }),
      );
      const bouton = await screen.findByRole('button', { name: 'Répondre à la question' });
      fireEvent.click(bouton);
      fireEvent.click(bouton);
      await waitFor(() => expect(presentations()).toHaveLength(1));
      await act(async () => {
        liberer();
      });
      await screen.findByText('Qui disperse les graines du figuier ?');
      expect(presentations()).toHaveLength(1);
    });

    test('J13 : la console occupée grise aussi la carte du moment du bloc (« occupe » de la console)', async () => {
      brancher({
        round: { number: 1, phase: 'jeu' },
        teams: [{ id: 2, hasRolledDiceThisRound: false }],
      });
      render(
        ecran({
          agirPourEquipe: true,
          tenir: tenirWith(TOUT, { surface: 'tableau' }),
          finDuTour: { derniere: false, fin: 'voile', onSuivante: vi.fn(), occupe: true },
        }),
      );
      const gros = await screen.findByRole('button', { name: /Lancer les dés/ });
      expect(gros).toBeDisabled();
    });

    test('J22 : un jet saisi refusé garde la saisie et les faces tapées', async () => {
      apiGlMock.mockImplementation(async (path, method) => {
        if (method === 'POST' && String(path).endsWith('/tenir/lancer')) {
          const err = new Error('Le jet de ce tour est déjà fait.');
          err.code = 'DEJA_LANCE';
          throw err;
        }
        if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
        return { round: { number: 1, phase: 'jeu' } };
      });
      render(
        ecran({
          tenir: tenirWith(TOUT, { settings: { des_count: 2, des_mode_effectif: 'physique' } }),
        }),
      );
      fireEvent.click(await screen.findByRole('button', { name: /Lancer les dés/ }));
      expect(etatDuMoment()).toBe('saisie_des');
      fireEvent.change(screen.getByLabelText('Dé 1'), { target: { value: '4' } });
      fireEvent.change(screen.getByLabelText('Dé 2'), { target: { value: '5' } });
      fireEvent.click(screen.getByRole('button', { name: 'Saisir le jet (9)' }));
      await screen.findByText('Le jet de ce tour est déjà fait.');
      expect(etatDuMoment()).toBe('saisie_des');
      expect(screen.getByLabelText('Dé 1')).toHaveValue('4');
      expect(screen.getByLabelText('Dé 2')).toHaveValue('5');
    });
  });

  describe('Olu, sur la tablette : « Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun. »', () => {
    const LIGNE = 'Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun.';

    test('dite une fois par la tablette, tour ouvert ; pas redite ensuite', async () => {
      const { unmount } = render(ecran({ tablette: true }));
      await waitFor(() => expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(LIGNE));
      expect(window.sessionStorage.getItem('gl_olu_comptes_dits')).toBe('1');
      // La phrase n'est plus posée sous l'écran.
      expect(screen.queryByTestId('gl-team-session-comptes')).toBeNull();
      unmount();
      render(ecran({ tablette: true }));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByText(LIGNE)).toBeNull();
    });

    test('le texte du catalogue passe devant le repli', async () => {
      brancher(
        { round: { number: 1, phase: 'jeu' } },
        {
          '/tenir/olu': {
            lignes: [
              {
                id: 'olu-pf-comptes',
                moment: 'premiere_fois',
                texte: 'Le Marché et le Seuil : depuis le compte de chacun.',
                expression: 'explique',
              },
            ],
            moments: {},
          },
        },
      );
      render(ecran({ tablette: true }));
      await waitFor(() =>
        expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(
          'Le Marché et le Seuil : depuis le compte de chacun.',
        ),
      );
    });

    test('retirée du catalogue (`actif: false`), elle ne se dit plus : le repli ne sert que sans catalogue', async () => {
      brancher(
        { round: { number: 1, phase: 'jeu' } },
        {
          '/tenir/olu': {
            lignes: [{ id: 'olu-01', moment: 'ouverture', texte: 'La caravane repart.' }],
            moments: {},
          },
        },
      );
      render(ecran({ tablette: true }));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      await waitFor(() =>
        expect(apiGlMock.mock.calls.some(([p]) => String(p).endsWith('/tenir/olu'))).toBe(true),
      );
      expect(screen.queryByText(LIGNE)).toBeNull();
      expect(window.sessionStorage.getItem('gl_olu_comptes_dits')).toBeNull();
    });

    test('pas sur le compte d’un élève, pas hors tour, pas tant que le Marché est fermé', async () => {
      const { unmount } = render(ecran());
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByText(LIGNE)).toBeNull();
      unmount();

      const horsTour = render(
        ecran({ tablette: true, tenir: tenirWith({}, { round: { number: 0, phase: null } }) }),
      );
      await waitFor(() => expect(etatDuMoment()).toBe('attente'));
      expect(screen.queryByText(LIGNE)).toBeNull();
      horsTour.unmount();

      render(
        ecran({
          tablette: true,
          tenir: tenirWith(TOUT, {
            settings: { des_count: 2, des_mode_effectif: 'serveur', marche: false },
          }),
        }),
      );
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      expect(screen.queryByText(LIGNE)).toBeNull();
      expect(window.sessionStorage.getItem('gl_olu_comptes_dits')).toBeNull();
    });
  });

  // Lot ecrans-2, étape 2 : l'équipe que le vent a posée le lit, jusqu'à son jet.
  test('vent de la caravane : la ligne pour mon équipe tant qu’elle n’a pas lancé ; rien après, ni pour une autre', async () => {
    const tourDuVent = { round: { number: 2, phase: 'jeu', ventTeamId: 2 } };
    brancher(
      { ...tourDuVent, teams: [{ id: 2, hasRolledDiceThisRound: false }] },
      { '/chasse': {} },
    );
    const { unmount } = render(ecran({ tenir: tenirWith(TOUT, tourDuVent) }));
    await waitFor(() =>
      expect(screen.getByTestId('gl-tenir-vent')).toHaveTextContent(
        'Porté par le vent : la case ne joue pas.',
      ),
    );
    unmount();

    // Après son jet : la ligne part.
    brancher({ ...tourDuVent, teams: [{ id: 2, hasRolledDiceThisRound: true }] });
    const apres = render(ecran({ tenir: tenirWith(TOUT, tourDuVent) }));
    await waitFor(() => expect(etatDuMoment()).toBeTruthy());
    await waitFor(() =>
      expect(apiGlMock.mock.calls.some(([p]) => String(p).endsWith('/tenir/tour'))).toBe(true),
    );
    await waitFor(() => expect(screen.queryByTestId('gl-tenir-vent')).toBeNull());
    apres.unmount();

    // Une autre équipe que la mienne : rien.
    const autre = { round: { number: 2, phase: 'jeu', ventTeamId: 3 } };
    brancher({ ...autre, teams: [{ id: 2, hasRolledDiceThisRound: false }] });
    render(ecran({ tenir: tenirWith(TOUT, autre) }));
    await waitFor(() => expect(etatDuMoment()).toBe('geste'));
    expect(screen.queryByTestId('gl-tenir-vent')).toBeNull();
  });

  // Décision 15 : la bulle d'Olu de l'écran d'équipe dit l'erreur du jour, sans la correction
  // tant que le prof n'a pas désigné l'équipe qui l'a trouvée.
  test('erreur du jour d’Olu : la phrase dans la bulle, puis « {équipe} a trouvé : {correction} »', async () => {
    const erreur = { id: 'olu-55', texte: 'Au pôle Nord, on croise des manchots.' };
    const correction = 'Les manchots vivent dans l’hémisphère Sud.';
    const { rerender } = render(
      ecran({ tenir: tenirWith(TOUT, { round: { number: 2, phase: 'jeu', oluErreur: erreur } }) }),
    );
    await waitFor(() => expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(erreur.texte));
    expect(screen.getByTestId('gl-olu-bulle')).not.toHaveTextContent('hémisphère');
    rerender(
      ecran({
        tenir: tenirWith(TOUT, {
          round: {
            number: 2,
            phase: 'jeu',
            oluErreur: { ...erreur, correction },
            oluCorrigeTeamId: 3,
          },
        }),
      }),
    );
    expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(
      `Gnomes A a trouvé : ${correction}`,
    );
    expect(findForbiddenString(screen.getByTestId('gl-olu-bulle').textContent)).toBeNull();
  });

  // DEC-107 : la bêtise du jour se tait pendant qu'on réfléchit (question, fouille, lecture) ;
  // elle revient, sous son étiquette, dès que la réflexion se ferme.
  describe('la bêtise d’Olu se tait pendant qu’on réfléchit (DEC-107)', () => {
    const erreur = { id: 'olu-58', texte: 'Les champignons sont des plantes.' };
    const tenirErreur = () =>
      tenirWith(TOUT, { round: { number: 2, phase: 'jeu', oluErreur: erreur } });
    const question = {
      questionCode: 'CZ-P1-01',
      presentationToken: 'jeton',
      question: 'Quel animal vit dans cette zone ?',
      choices: [
        { id: 'c1', text: 'Le renne' },
        { id: 'c2', text: 'Le chameau' },
      ],
    };
    const chasse = (extra = {}) => ({
      carnet: {
        pages: [{ zoneKey: 'z1', etat: 'endormie', indice: 'Là où la rivière fait un coude.' }],
        fouilles: { restantes: 2, quota: 2, sousVoile: false },
      },
      fouilleMode: false,
      setFouilleMode: vi.fn(),
      refresh: vi.fn(),
      question: null,
      repondre: vi.fn(),
      clearQuestion: vi.fn(),
      ...extra,
    });
    const equipe = () => screen.getByTestId('gl-tenir-equipe');
    const betiseVisible = async () => {
      await waitFor(() =>
        expect(screen.getByTestId('gl-olu-betise-titre')).toHaveTextContent('La bêtise du jour'),
      );
      expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent(erreur.texte);
    };
    const betiseTue = () => {
      expect(equipe()).not.toHaveTextContent(erreur.texte);
      expect(equipe()).not.toHaveTextContent('La bêtise du jour');
      expect(screen.queryByTestId('gl-olu-bulle')).toBeNull();
      expect(screen.getByTestId('gl-olu-repliee')).toBeInTheDocument();
    };

    test('question de zone ouverte : aucune bêtise dans l’écran ; question close : elle revient', async () => {
      const { rerender } = render(ecran({ tenir: tenirErreur(), chasse: chasse() }));
      await betiseVisible();
      rerender(ecran({ tenir: tenirErreur(), chasse: chasse({ question: { question } }) }));
      await waitFor(() => expect(etatDuMoment()).toBe('question'));
      betiseTue();
      rerender(ecran({ tenir: tenirErreur(), chasse: chasse() }));
      await waitFor(() => expect(etatDuMoment()).toBe('geste'));
      await betiseVisible();
    });

    test('question de case présentée : aucune bêtise', async () => {
      brancher(
        {
          round: { number: 2, phase: 'jeu', questionsEnAttente: [{ teamId: 2, markerId: 31 }] },
          teams: [{ id: 2, hasRolledDiceThisRound: true }],
        },
        {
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
        },
      );
      const tenir = tenirWith(TOUT, {
        round: {
          number: 2,
          phase: 'jeu',
          oluErreur: erreur,
          questionsEnAttente: [{ teamId: 2, markerId: 31 }],
        },
      });
      render(ecran({ tenir }));
      await betiseVisible();
      await waitFor(() => expect(gestesMontres()).toContain('repondre'));
      fireEvent.click(document.querySelector('[data-geste="repondre"]'));
      await screen.findByText('Qui disperse les graines du figuier ?');
      expect(etatDuMoment()).toBe('question');
      betiseTue();
    });

    test('fouille en cours : aucune bêtise ; « Arrêter de fouiller » la rend', async () => {
      const { rerender } = render(ecran({ tenir: tenirErreur(), chasse: chasse() }));
      await betiseVisible();
      rerender(ecran({ tenir: tenirErreur(), chasse: chasse({ fouilleMode: true }) }));
      await waitFor(() => expect(screen.getByTestId('gl-tenir-plateau')).toHaveClass('is-fouille'));
      betiseTue();
      rerender(ecran({ tenir: tenirErreur(), chasse: chasse() }));
      await betiseVisible();
    });

    test('lecture d’une page (geste « Lire ») : aucune bêtise tant que le panneau est ouvert', async () => {
      // Une page trouvée par l'autre peuple attend un lecteur : « Lire » est ouvert.
      const aLire = chasse({
        carnet: {
          pages: pagesQuiAttendent('z1', 'z2'),
          fouilles: { restantes: 0, quota: 2, sousVoile: false },
        },
      });
      render(ecran({ tenir: tenirErreur(), chasse: aLire }));
      await betiseVisible();
      await waitFor(() => expect(gestesMontres()).toContain('lire'));
      fireEvent.click(document.querySelector('[data-geste="lire"]'));
      await waitFor(() => expect(screen.getByTestId('gl-tenir-tiroir')).toBeInTheDocument());
      betiseTue();
    });
  });

  test('rien à montrer sans équipe ou sans « Tenir à deux »', () => {
    const { container, rerender } = render(ecran({ teamId: 99 }));
    expect(container).toBeEmptyDOMElement();
    rerender(ecran({ tenir: { ...tenirWith(), enabled: false } }));
    expect(container).toBeEmptyDOMElement();
  });

  test('table de jeu (lot ecrans-7) : data-peuple gnome, licorne ou neutre ; aucune bourse de plus', async () => {
    const teams = [
      { id: 2, name: 'Licornes A', type: 'unicorn' },
      { id: 3, name: 'Gnomes A', type: 'gnome' },
      { id: 4, name: 'Chimères A', type: 'chimere' },
    ];
    const roster = [
      ...gameState.roster,
      { playerId: 12, teamId: 4, pseudo: 'joueur-c', powerPoints: 2 },
    ];
    const { rerender } = render(ecran({ gameState: { ...gameState, teams, roster } }));
    const racine = await screen.findByTestId('gl-tenir-equipe');
    expect(racine).toHaveClass('gl-table');
    expect(racine).toHaveAttribute('data-peuple', 'licorne');
    expect(screen.getByTestId('gl-tenir-bourses')).toHaveTextContent('joueur-a');
    expect(racine).not.toHaveTextContent('joueur-b');
    rerender(ecran({ gameState: { ...gameState, teams, roster }, teamId: 3 }));
    expect(screen.getByTestId('gl-tenir-equipe')).toHaveAttribute('data-peuple', 'gnome');
    expect(screen.getByTestId('gl-tenir-equipe')).not.toHaveTextContent('joueur-a');
    rerender(ecran({ gameState: { ...gameState, teams, roster }, teamId: 4 }));
    expect(screen.getByTestId('gl-tenir-equipe')).toHaveAttribute('data-peuple', 'neutre');
    // Table éteinte : ni classe ni peuple, l'écran d'avant.
    rerender(ecran({ modules: { tableDeJeuEnabled: false } }));
    expect(screen.getByTestId('gl-tenir-equipe')).not.toHaveClass('gl-table');
    expect(screen.getByTestId('gl-tenir-equipe')).not.toHaveAttribute('data-peuple');
  });

  test('les moments forts (lot ecrans-11) : jamais sur la tablette d’équipe', async () => {
    const etat = brancher({ round: { number: 1, phase: 'jeu' } });
    const { rerender } = render(ecran({ tablette: true }));
    await screen.findByTestId('gl-tenir-equipe');
    etat.tour = { round: { number: 2, phase: 'ouverture' } };
    rerender(
      ecran({
        tablette: true,
        tenir: tenirWith(TOUT, { round: { number: 2, phase: 'ouverture' } }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 2'));
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  describe('la couleur du monde et la nuit polaire (lot ecrans-11)', () => {
    const markers = [
      { id: 1, order_index: 0, sous_biome_slug: 'taiga' },
      { id: 2, order_index: 1, sous_biome_slug: 'toundra_ete' },
      { id: 3, order_index: 2, sous_biome_slug: 'toundra_hiver' },
    ];
    const partie = (position, game = {}) => ({
      ...gameState,
      game: { ...gameState.game, ...game },
      markers,
      teams: gameState.teams.map((t) => ({ ...t, position_marker_id: position })),
    });

    test('le biome en cours sur la racine, avec sa teinte ; pas de nuit l’été', async () => {
      render(ecran({ gameState: partie(2) }));
      const racine = await screen.findByTestId('gl-tenir-equipe');
      expect(racine).toHaveAttribute('data-biome', 'toundra');
      expect(racine).toHaveAttribute('data-sous-biome', 'toundra_ete');
      expect(racine).not.toHaveAttribute('data-nuit');
      expect(racine.style.getPropertyValue('--gl-biome-ambient')).toBe('#6b5e14');
    });

    test('toundra_hiver : la nuit polaire, quel que soit le chapitre', async () => {
      for (const chapitre of [6, 7]) {
        const { unmount } = render(
          ecran({ gameState: partie(3, { chapter_id: chapitre, chapter_plateau_number: 4 }) }),
        );
        const racine = await screen.findByTestId('gl-tenir-equipe');
        expect(racine).toHaveAttribute('data-nuit', 'true');
        expect(racine.style.getPropertyValue('--gl-nuit-fond')).toBe('#0f1d2e');
        expect(racine.style.getPropertyValue('--gl-nuit-texte')).toBe('#eef2f6');
        unmount();
      }
    });

    test('biome sans teinte : le biome, aucune teinte ; table éteinte : rien', async () => {
      const mangrove = {
        ...gameState,
        markers: [{ id: 1, order_index: 0, sous_biome_slug: 'mangrove' }],
        teams: gameState.teams.map((t) => ({ ...t, position_marker_id: 1 })),
      };
      const { rerender } = render(ecran({ gameState: mangrove }));
      const racine = await screen.findByTestId('gl-tenir-equipe');
      expect(racine).toHaveAttribute('data-biome', 'mangrove');
      expect(racine.style.getPropertyValue('--gl-biome-ambient')).toBe('');
      rerender(ecran({ gameState: partie(3), modules: { tableDeJeuEnabled: false } }));
      const eteinte = screen.getByTestId('gl-tenir-equipe');
      expect(eteinte).not.toHaveAttribute('data-biome');
      expect(eteinte).not.toHaveAttribute('data-nuit');
      expect(eteinte.style.getPropertyValue('--gl-nuit-fond')).toBe('');
    });

    test('poste du prof : ni teinte ni nuit (la console reste l’outil ForêtMap)', async () => {
      render(ecran({ gameState: partie(3), agirPourEquipe: true }));
      const racine = await screen.findByTestId('gl-tenir-equipe');
      expect(racine).not.toHaveAttribute('data-biome');
      expect(racine).not.toHaveAttribute('data-nuit');
    });
  });

  describe('les sons du tour (lot ecrans-11)', () => {
    const avecEvenements = (events) => ({ ...gameState, events });
    const ouvert = [{ id: 1, eventType: 'tour_ouvert', payload: { roundNumber: 1 } }];
    beforeEach(() => playTourSoundMock.mockClear());

    test('tablette : son propre jet sonne (verre pour des Licornes), celui d’une autre équipe non', async () => {
      const { rerender } = render(ecran({ tablette: true, gameState: avecEvenements(ouvert) }));
      await screen.findByTestId('gl-tenir-equipe');
      rerender(
        ecran({
          tablette: true,
          gameState: avecEvenements([...ouvert, { id: 2, eventType: 'dice_roll', teamId: 3 }]),
        }),
      );
      await waitFor(() => expect(screen.getByTestId('gl-tenir-equipe')).toBeInTheDocument());
      expect(playTourSoundMock).not.toHaveBeenCalled();
      rerender(
        ecran({
          tablette: true,
          gameState: avecEvenements([
            ...ouvert,
            { id: 2, eventType: 'dice_roll', teamId: 3 },
            { id: 3, eventType: 'dice_roll', teamId: 2 },
          ]),
        }),
      );
      await waitFor(() =>
        expect(playTourSoundMock).toHaveBeenCalledWith('des', {
          surface: 'tablette',
          people: 'unicorn',
        }),
      );
      expect(playTourSoundMock).toHaveBeenCalledTimes(1);
    });

    test('compte d’un élève, tour ouvert : rien ne sonne', async () => {
      const { rerender } = render(ecran({ gameState: avecEvenements(ouvert) }));
      await screen.findByTestId('gl-tenir-equipe');
      rerender(
        ecran({
          gameState: avecEvenements([
            ...ouvert,
            { id: 2, eventType: 'dice_roll', teamId: 2 },
            { id: 3, eventType: 'qcm_answer', teamId: 2, payload: { correct: true } },
            { id: 4, eventType: 'page_tenue', teamId: 2 },
          ]),
        }),
      );
      await waitFor(() => expect(screen.getByTestId('gl-tenir-equipe')).toBeInTheDocument());
      expect(playTourSoundMock).not.toHaveBeenCalled();
    });
  });

  describe('retour du jet (DEC-110)', () => {
    const maintenant = new Date().toISOString();
    const jete = {
      ...gameState,
      events: [
        {
          id: 40,
          teamId: 2,
          eventType: 'dice_roll',
          payload: { total: 7, faces: [3, 4], beneficiaryTeamId: 2, roundNumber: 1 },
          createdAt: maintenant,
        },
        {
          id: 41,
          teamId: 2,
          eventType: 'move',
          payload: { markerId: 31, markerLabel: 'Carte question faune', index: 8, fromDice: true },
          createdAt: maintenant,
        },
      ],
    };
    const tourApresJet = (equipe) => ({
      round: {
        number: 1,
        phase: 'jeu',
        questionsEnAttente: [{ teamId: equipe, markerId: 31 }],
      },
      teams: [{ id: equipe, hasRolledDiceThisRound: true }],
    });

    test('la tablette de l’équipe dit où le jet l’a menée, au-dessus du geste suivant', async () => {
      brancher(tourApresJet(2));
      render(ecran({ gameState: jete }));
      await waitFor(() => expect(gestesMontres()).toContain('repondre'));
      expect(screen.getByTestId('gl-tenir-apres-jet')).toHaveTextContent(
        'Vous avancez de 7 cases : Carte question faune.',
      );
    });

    test('sur la tablette d’une autre équipe : rien', async () => {
      brancher(tourApresJet(3));
      render(ecran({ gameState: jete, teamId: 3 }));
      await waitFor(() => expect(gestesMontres()).toContain('repondre'));
      expect(screen.queryByTestId('gl-tenir-apres-jet')).toBeNull();
    });
  });
});

/**
 * Chantier « recette », lot des-1 (DEC-130) : en dés tirés par l'application, un seul toucher
 * lance ; les dés roulent sur la tablette, retombent sur les faces servies, l'addition se lit,
 * puis le pion avance, puis seulement le geste suivant.
 */
describe('GLTenirEcranEquipe — les dés roulent sur la tablette (DEC-130)', () => {
  /** Un plateau de test qui dit où il montre chaque équipe (comme `GLMapView`, il lit `gameState`). */
  function PlateauDeTest({ gameState: etat }) {
    return (
      <ul data-testid="plateau-de-test">
        {(etat?.teams || []).map((t) => (
          <li key={t.id} data-testid={`pion-${t.id}`}>
            {String(t.position_marker_id ?? '')}
          </li>
        ))}
      </ul>
    );
  }
  const etatDeDepart = {
    ...gameState,
    teams: [
      { id: 2, name: 'Licornes A', type: 'unicorn', position_marker_id: 1 },
      { id: 3, name: 'Gnomes A', type: 'gnome', position_marker_id: 1 },
    ],
    events: [{ id: 1, eventType: 'tour_ouvert', payload: { roundNumber: 1 } }],
  };
  const apresLeJet = {
    ...etatDeDepart,
    teams: [
      { id: 2, name: 'Licornes A', type: 'unicorn', position_marker_id: 9 },
      { id: 3, name: 'Gnomes A', type: 'gnome', position_marker_id: 1 },
    ],
    events: [
      ...etatDeDepart.events,
      {
        id: 2,
        teamId: 2,
        eventType: 'dice_roll',
        payload: { mode: 'serveur', faces: [5, 3], total: 8, serverRoll: true, roundNumber: 1 },
      },
    ],
  };
  const vue = (etat) => (
    <GLTenirEcranEquipe
      gameState={etat}
      tenir={tenirWith()}
      teamId={2}
      onReloadGame={vi.fn()}
      onJeter={vi.fn()}
      board={<PlateauDeTest gameState={etat} />}
    />
  );

  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    brancher({ round: { number: 1, phase: 'jeu' } });
  });

  test('un toucher lance : les cubes roulent, puis les faces servies, l’addition, puis le pion', async () => {
    const { rerender } = render(vue(etatDeDepart));
    const gros = await screen.findByRole('button', { name: /Lancer les dés/ });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(gros);
      // Pas de second écran : le jet part tout de suite.
      expect(screen.queryByTestId('gl-tour-des')).toBeNull();
      const appelsLancer = () =>
        apiGlMock.mock.calls.filter(
          ([p, m]) => m === 'POST' && String(p).endsWith('/tenir/lancer'),
        );
      await waitFor(() => expect(appelsLancer()).toHaveLength(1));
      expect(appelsLancer()[0][2]).toEqual({ mode: 'serveur' });
      expect(screen.getByTestId('gl-tenir-des')).toHaveAttribute('data-etape', 'attente');
      expect(screen.getAllByTestId('gl-dice-cube')).toHaveLength(2);

      // Le jet servi arrive : le pion reste à sa case tant que l'addition n'est pas lue.
      rerender(vue(apresLeJet));
      expect(screen.getByTestId('gl-tenir-des')).toHaveAttribute('data-etape', 'roule');
      expect(screen.getByTestId('pion-2')).toHaveTextContent('1');
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByTestId('gl-tenir-des')).toHaveAttribute('data-etape', 'pose');
      expect(
        screen.getAllByTestId('gl-dice-cube').map((c) => c.getAttribute('data-value')),
      ).toEqual(['5', '3']);
      expect(screen.getByTestId('gl-tenir-des-texte')).toHaveTextContent('5 + 3 = 8');
      expect(screen.getByTestId('pion-2')).toHaveTextContent('1');
      // Aucun geste pendant les dés.
      expect(gestesMontres()).toEqual([]);

      await act(async () => {
        vi.advanceTimersByTime(1200);
      });
      expect(screen.getByTestId('gl-tenir-des')).toHaveAttribute('data-etape', 'pion');
      expect(screen.getByTestId('pion-2')).toHaveTextContent('9');

      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.queryByTestId('gl-tenir-des')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('un jet refusé : les cubes s’arrêtent, la carte revient', async () => {
    brancher(
      { round: { number: 1, phase: 'jeu' } },
      {
        '/tenir/lancer': () => {
          throw new Error('Le jet de ce tour est déjà fait.');
        },
      },
    );
    render(vue(etatDeDepart));
    fireEvent.click(await screen.findByRole('button', { name: /Lancer les dés/ }));
    await screen.findByText('Le jet de ce tour est déjà fait.');
    expect(screen.queryByTestId('gl-tenir-des')).toBeNull();
  });
});
