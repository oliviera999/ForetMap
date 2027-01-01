import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent, within } from '@testing-library/react';
import { brancherLesAnimations } from './animationsDeTest.js';
import { DOUBLE_APPUI_MS } from '../../src/gl/utils/glToucherQuiPasse.js';

const apiGlMock = vi.fn();
const boardMock = vi.fn();
const journalMock = vi.fn();
// Faux socket : garde les écouteurs posés par la vue pour rejouer un évènement temps réel.
const socketEcouteurs = new Map();
const fauxSocket = {
  on: (nom, fn) => socketEcouteurs.set(nom, fn),
  off: (nom, fn) => {
    if (socketEcouteurs.get(nom) === fn) socketEcouteurs.delete(nom);
  },
};
const abonnements = [];
// Options du dernier abonnement (A26 : `onRefused`, `onRetour`).
const optionsAbonnement = { current: null };

// Projection pilotée (lot L6) : le compte ouvert dans ce navigateur (aucun par défaut).
const apiCompteMock = vi.fn(() => Promise.reject(new Error('aucun compte')));
const compteSession = { current: null };
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  apiGLCompte: (...args) => apiCompteMock(...args),
  getGlCompteSession: () => compteSession.current,
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: (token) => ({ socket: token ? fauxSocket : null, release() {} }),
  subscribeGlGame: (token, gameId, options) => {
    abonnements.push(Number(gameId));
    optionsAbonnement.current = options || null;
    return () => {};
  },
}));
vi.mock('../../src/gl/components/GLGameBoard.jsx', () => ({
  GLGameBoard: (props) => {
    boardMock(props);
    return <div data-testid="stub-board" />;
  },
}));
// Musique (lot ecrans-5) : la médiathèque est simulée — la piste résolue est notée, rien ne joue.
const plateauPistesMock = vi.fn(() => []);
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
}));
vi.mock('../../src/gl/assets/pistes.js', () => ({
  plateauPistes: (...args) => plateauPistesMock(...args),
  introAudio: () => ({ url: null, loop: true, gain: 0.7 }),
}));
// Sons du tour (lot ecrans-11) : on note ce qui serait joué, rien ne sonne.
const playTourSoundMock = vi.fn(() => true);
vi.mock('../../src/gl/utils/glVoyageurSounds.js', async (importOriginal) => ({
  ...(await importOriginal()),
  playTourSound: (...args) => playTourSoundMock(...args),
}));
// Le paysage sonore (30/12/2026) : il s'entend sans se voir ; on note ce que le lecteur reçoit.
const paysageMock = vi.fn();
vi.mock('../../src/gl/hooks/useGlPaysageSonore.js', () => ({
  useGlPaysageSonore: (props) => {
    paysageMock(props);
    return { joue: false, passage: false };
  },
}));
vi.mock('../../src/gl/components/mj/GLTourJournal.jsx', () => ({
  GLTourJournal: (props) => {
    journalMock(props);
    return <div data-testid="stub-journal" />;
  },
}));

import {
  GLProjectionView,
  PROJECTION_FERMEE,
  erreurDOluEnProjection,
  mentionsDEquipe,
  questionsPoseesEnProjection,
  QUESTION_POSEE_MAX_MS,
  titreDeProjection,
} from '../../src/gl/components/tenir/GLProjectionView.jsx';
import { CARTE_SANS_PAGE } from '../../src/gl/components/tenir/projection/GLProjectionCarte.jsx';
import { LEGENDE_JETONS } from '../../src/gl/components/tenir/projection/GLProjectionCarnet.jsx';
import { pageEtatLabel, pageEtatLigne } from '../../src/shared/glPageEtats.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import { GL_PROJECTION_SON_KEY } from '../../src/gl/components/MusicPlayer.jsx';
import { GL_TEMPS_REEL_REFUSE } from '../../src/gl/constants/tempsReel.js';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

/**
 * Projection « Tenir à deux » : le plateau (composant de l'onglet Cartes) en lecture seule avec
 * les calques chasse + voile ; aucun état brut (« endormie » → « dort », « palie » →
 * « pâlie »…) ; numéro de case humain (rang + 1) identique au journal.
 */
describe('titreDeProjection (DEC-117)', () => {
  test('le monde par son ordinal, puis le chapitre sans « Chapitre N — »', () => {
    const titres = [
      'Chapitre 1 — Tropiques africains',
      'Chapitre 2 — Le désert',
      'Chapitre 3 – La forêt tempérée',
      'Chapitre 4 - Le grand Nord',
    ].map((chapter_title, i) =>
      titreDeProjection({ name: 'Partie 6e B', chapter_title, chapter_plateau_number: i + 1 }),
    );
    expect(titres).toEqual([
      'Premier monde · Tropiques africains',
      'Deuxième monde · Le désert',
      'Troisième monde · La forêt tempérée',
      'Quatrième monde · Le grand Nord',
    ]);
  });

  test('sans plateau connu : le titre du chapitre tel quel ; sans chapitre : « La caravane »', () => {
    expect(titreDeProjection({ name: 'Partie', chapter_title: 'Chapitre 0 — Le départ' })).toBe(
      'Chapitre 0 — Le départ',
    );
    expect(titreDeProjection({ chapter_title: 'Épilogue', chapter_plateau_number: 7 })).toBe(
      'Épilogue',
    );
    expect(titreDeProjection({ name: 'Partie 6e B' })).toBe('La caravane');
    expect(titreDeProjection(null)).toBe('La caravane');
  });
});

describe('GLProjectionView', () => {
  beforeEach(() => {
    compteSession.current = null;
    apiCompteMock.mockReset();
    apiCompteMock.mockImplementation(() => Promise.reject(new Error('aucun compte')));
    apiGlMock.mockReset();
    boardMock.mockReset();
    journalMock.mockReset();
    plateauPistesMock.mockClear();
    socketEcouteurs.clear();
    abonnements.length = 0;
    optionsAbonnement.current = null;
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/games/9') {
        return Promise.resolve({
          game: { id: 9, name: 'Classe 6e — plateau 1', plateau_number: 1 },
          markers: [
            { id: 1, x_pct: 5, y_pct: 20, order_index: 0 },
            { id: 2, x_pct: 15, y_pct: 20, order_index: 1 },
          ],
          teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 2 }],
          tenir: { state: { voilePosition: 8 } },
        });
      }
      if (path === '/api/gl/games/9/tenir/tour') {
        return Promise.resolve({
          round: { number: 2, phase: 'jeu', equipeActiveId: null },
          teams: [{ id: 7, name: 'Les Racines', type: 'gnome', pathIndex: 1, auCamp: false }],
        });
      }
      if (path === '/api/gl/games/9/chasse') {
        return Promise.resolve({
          tenues: 1,
          total: 3,
          pages: [
            { zoneKey: 'cz-p1-01', indice: 'Là où…', etat: 'endormie' },
            { zoneKey: 'cz-p1-02', indice: 'Là où…', etat: 'palie' },
            {
              zoneKey: 'cz-p1-03',
              indice: 'Là où…',
              etat: 'tenue',
              tenuePar: { name: 'Les Lucioles' },
            },
          ],
          empreintes: [],
          kraa: null,
        });
      }
      return Promise.resolve(null);
    });
  });

  test('affiche le plateau en lecture seule avec les calques tenir, et les libellés d’état', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const props = boardMock.mock.calls.at(-1)[0];
    expect(props.canMoveMascot).toBe(false);
    expect(props.canRequestAction).toBe(false);
    expect(props.canSpellCast).toBe(false);
    // Le plateau du tableau : la scène épurée, sans aucun bouton (étape 2 du chantier).
    expect(props.presentation).toBe('projection');
    expect(props.tenirLayers.voilePosition).toBe(8);
    expect(props.tenirLayers.carnet.total).toBe(3);
    expect(props.markers).toHaveLength(2);
    expect(screen.getByTestId('gl-projection-voile').textContent).toBe('voile : case 9');
    expect(screen.getByText(/case 2/)).toBeTruthy();
    // Le carnet en jetons (projection-4, `DEC-137`) : l'état en mots est le nom du jeton, lu et
    // pas écrit.
    expect(screen.getByRole('img', { name: 'dort' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'pâlie' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'tenue par Les Lucioles' })).toBeTruthy();
    expect(screen.queryByText('dort')).toBeNull();
    expect(document.body.textContent).not.toMatch(/endormie|palie\b|revelee|trouvee|reparee/);
  });

  // Lot ecrans-10 : la projection voit le résultat d'une fouille, jamais sa visée.
  test('la fouille au tableau : jamais armée, la cible de la page arrachée, l’oiseau témoin lu', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const props = boardMock.mock.calls.at(-1)[0];
    // Pas de lanterne : le plateau du tableau ne reçoit jamais le mode fouille.
    expect(props.fouilleMode).toBeUndefined();
    expect(props.onFouille).toBeUndefined();
    // Le carnet de la colonne est la cible de la feuille qui vole.
    expect(screen.getByTestId('gl-projection-carnet')).toHaveAttribute(
      'data-gl-cible-page',
      'carnet',
    );
    // L'oiseau s'anime aussi au tableau : catalogue de rendu (mascottes + témoin), un seul appel,
    // jamais le catalogue de choix.
    await waitFor(() =>
      expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/mascots/affichage')).toBe(true),
    );
    expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/mascots')).toBe(false);
    expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/mascots/temoin')).toBe(false);
  });

  // Bug du 30/11/2026 : au tableau, les mascottes des équipes tombaient en avatar SVG de repli.
  test('mascottes des équipes : le pack publié, rien pendant le chargement, jamais le repli', async () => {
    const pack = {
      id: 'srv-racines',
      label: 'Gnome des racines',
      type: 'gnome',
      renderer: 'sprite_cut',
      spriteCut: { stateFrames: { idle: { srcs: ['/uploads/p/idle_0.png'], fps: 8 } } },
    };
    let livrer;
    const affichage = new Promise((resolve) => {
      livrer = resolve;
    });
    const parDefaut = apiGlMock.getMockImplementation();
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/mascots/affichage') return affichage;
      if (path === '/api/gl/games/9') {
        return parDefaut(path).then((data) => ({
          ...data,
          teams: data.teams.map((t) => ({ ...t, mascot_id: pack.id })),
        }));
      }
      return parDefaut(path);
    });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByText('Les Racines')).toBeTruthy());
    const pastille = () =>
      screen.getByTestId('gl-projection').querySelector('.gl-projection__team .gl-mascot-avatar');
    // Pendant le chargement : un emplacement vide, ni le pack ni l'ancien dessin.
    expect(pastille()).toHaveAttribute('data-gl-mascot-render', 'loading');
    expect(document.querySelector('.gl-projection__team .gl-mascot-svg')).toBeNull();
    // Le plateau reçoit la même source (le provider l'enveloppe).
    await act(async () => {
      livrer({ mascots: [pack], temoin: null });
    });
    await waitFor(() => expect(pastille()).toHaveAttribute('data-gl-mascot-render', 'pack'));
    expect(pastille()).toHaveAttribute('data-gl-mascot-id', pack.id);
  });

  /**
   * Audit du 19/11/2026, J1 — une projection est une session invitée : le runtime de l'app ne
   * recharge rien pour elle. La vue s'abonne elle-même aux évènements de la partie.
   */
  test('J1 : se recharge sur un évènement temps réel de la partie, sans F5', async () => {
    const tourDe = { round: null, teams: [] };
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/games/9') {
        return Promise.resolve({
          game: { id: 9, name: 'Classe', chapter_title: 'Tropiques africains' },
          markers: [],
          teams: [],
        });
      }
      if (path === '/api/gl/games/9/tenir/tour') return Promise.resolve({ ...tourDe });
      return Promise.resolve(null);
    });
    render(<GLProjectionView gameId={9} token="jeton-projection" refreshKey={0} />);
    await waitFor(() => expect(screen.getByText('Le prof ouvre bientôt le tour.')).toBeTruthy());
    // Le bandeau ne dit plus le titre du monde (projection-4, `DEC-137`).
    expect(screen.queryByText('Tropiques africains')).toBeNull();
    // Aucun tour ouvert : les mêmes mots que l'écran d'équipe, jamais « en attente ».
    expect(screen.getByTestId('gl-projection-tour').textContent).toBe(
      'Le prof ouvre bientôt le tour.',
    );
    expect(abonnements).toEqual([9]);
    expect(typeof socketEcouteurs.get('gl:game:event')).toBe('function');
    expect(typeof socketEcouteurs.get('gl:game:equipe')).toBe('function');

    // Le prof ouvre le tour et passe en jeu, une équipe lance : trois évènements coup sur coup.
    tourDe.round = { number: 1, phase: 'jeu', equipeActiveId: null };
    const lectures = apiGlMock.mock.calls.filter(([p]) => p.endsWith('/tenir/tour')).length;
    act(() => {
      socketEcouteurs.get('gl:game:event')({ gameId: 9, eventType: 'tour_ouvert' });
      socketEcouteurs.get('gl:game:event')({ gameId: 9, eventType: 'tour_phase' });
      socketEcouteurs.get('gl:game:equipe')({ gameId: 9 });
      // Un évènement d'une autre partie ne recharge rien.
      socketEcouteurs.get('gl:game:event')({ gameId: 12, eventType: 'tour_phase' });
    });
    await waitFor(() => expect(screen.getByText(/Tour 1 · À vous de jouer/)).toBeTruthy(), {
      timeout: 3000,
    });
    // La rafale est regroupée : une seule relecture.
    expect(apiGlMock.mock.calls.filter(([p]) => p.endsWith('/tenir/tour')).length).toBe(
      lectures + 1,
    );
  });

  test('J1 : un évènement d’une autre partie seule ne recharge pas', async () => {
    render(<GLProjectionView gameId={9} token="jeton-projection" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    const lectures = apiGlMock.mock.calls.length;
    act(() => socketEcouteurs.get('gl:game:event')({ gameId: 12, eventType: 'tour_phase' }));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(apiGlMock.mock.calls.length).toBe(lectures);
  });

  /**
   * Chantier « écrans de séance », étape 3 — le mode tableau : une grille (bandeau, plateau,
   * colonne de droite, faits marquants), lue du fond de la salle.
   */
  /** Lot ecrans-5 : la projection est le seul écran qui joue de la musique. */
  describe('le son', () => {
    const partie = (game = {}) =>
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: {
              id: 9,
              name: 'Classe 6e',
              chapter_plateau_number: 1,
              chapter_biomes: [{ slug: 'savane' }, { slug: 'jungle_afc' }],
              biome: 'jungle_afc',
              ...game,
            },
            markers: [{ id: 1, x_pct: 5, y_pct: 20, order_index: 0 }],
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 1 }],
            events: [],
            tenir: { state: { voilePosition: -1 } },
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({ round: { number: 1, phase: 'jeu' }, teams: [] });
        }
        return Promise.resolve(null);
      });

    test('« Activer le son » dans les outils du bas de la colonne ; après le clic, « Couper le son », et le choix est mémorisé', async () => {
      partie();
      render(<GLProjectionView gameId={9} token="t" />);
      const lecteur = await screen.findByTestId('gl-plateau-music');
      // Lot projection-4 : les outils quittent le bandeau, en petit sous le carnet.
      expect(lecteur.closest('.gl-projection__banner')).toBeNull();
      expect(lecteur.closest('.gl-projection__outils')).toBeTruthy();
      expect(lecteur).toHaveAttribute('data-son', 'a-activer');
      // Aucune lecture avant le geste : la piste n'est même pas cherchée.
      expect(plateauPistesMock).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Activer le son' }));
      expect(screen.getByRole('button', { name: 'Couper le son' })).toBeInTheDocument();
      expect(localStorage.getItem(GL_PROJECTION_SON_KEY)).toBe('1');
      // Plateau du chapitre, biome du chapitre (premier biome rattaché) : même règle qu'avant.
      expect(plateauPistesMock).toHaveBeenCalledWith(1, 'savane', null);
      expect(findForbiddenString(document.body.textContent)).toBeNull();
    });

    /** Une forêt de quatre cases ; `voile`, `tenues`, la phase et la fin de partie au choix. */
    const foret = ({ voile = -1, tenues = 0, phase = 'jeu', status = 'active' } = {}) =>
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe 6e', status, chapter_plateau_number: 3 },
            markers: [1, 2, 3, 4].map((id) => ({
              id,
              x_pct: id * 10,
              y_pct: 20,
              order_index: id,
              sous_biome_slug: 'foret_caducifoliee',
            })),
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 1 }],
            events: [],
            tenir: { state: { voilePosition: voile } },
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({ round: { number: 1, phase }, teams: [] });
        }
        if (path === '/api/gl/games/9/chasse') {
          return Promise.resolve({ total: 3, tenues, pages: [] });
        }
        return Promise.resolve(null);
      });
    /** Les animaux qui s'entendent encore, tels que le lecteur les reçoit. */
    const sonsEntendus = () =>
      (paysageMock.mock.lastCall?.[0]?.paysage?.sons || [])
        .filter((son) => son.sEntend)
        .map((son) => son.cle);
    const aucunAnimalEcrit = () =>
      expect(document.body.textContent).not.toMatch(/les sons d|merle|crapaud|chouette|épeiche|♪/i);

    test('les sons de la forêt s’entendent sans s’écrire : le voile en tait, une page en ramène', async () => {
      foret({ voile: 1, tenues: 1 });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-projection-carnet');
      expect(sonsEntendus()).toEqual(['merle-noir', 'crapaud-commun', 'chouette-hulotte']);
      expect(paysageMock.mock.lastCall[0].sEntend).toBe(true);
      aucunAnimalEcrit();
      expect(findForbiddenString(document.body.textContent)).toBeNull();
    });

    test('au camp, les sons gardés par la classe, sans leur nom ; à l’ouverture, rien ne s’entend', async () => {
      foret({ voile: 3, tenues: 2, phase: 'clos', status: 'ended' });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-projection-camp');
      expect(sonsEntendus()).toEqual(['crapaud-commun', 'chouette-hulotte']);
      expect(paysageMock.mock.lastCall[0].sEntend).toBe(true);
      aucunAnimalEcrit();
      unmount();
      foret({ phase: 'ouverture' });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-projection-carnet');
      expect(paysageMock.mock.lastCall[0].sEntend).toBe(false);
    });

    test('une relecture manquée des pages ne fait taire aucun son', async () => {
      foret({ voile: 1, tenues: 1 });
      const { rerender } = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
      await screen.findByTestId('gl-projection-carnet');
      const avant = sonsEntendus();
      expect(avant).toHaveLength(3);
      const lire = apiGlMock.getMockImplementation();
      apiGlMock.mockClear();
      apiGlMock.mockImplementation((path) =>
        path === '/api/gl/games/9/chasse' ? Promise.reject(new Error('panne')) : lire(path),
      );
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/9/chasse'));
      await act(async () => {});
      expect(sonsEntendus()).toEqual(avant);
    });

    test('son déjà activé sur ce poste : rien à activer', async () => {
      localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
      partie();
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() =>
        expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-son', 'actif'),
      );
      expect(screen.queryByRole('button', { name: 'Activer le son' })).toBeNull();
      await waitFor(() => expect(plateauPistesMock).toHaveBeenCalledWith(1, 'savane', null));
    });

    test('la musique suit la case la plus avancée (sous-biome), puis l’intro sans plateau', async () => {
      localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe', chapter_plateau_number: 4, chapter_biomes: [] },
            markers: [
              { id: 1, x_pct: 5, y_pct: 20, order_index: 0, sous_biome_slug: 'taiga' },
              { id: 2, x_pct: 15, y_pct: 20, order_index: 1, sous_biome_slug: 'toundra_hiver' },
            ],
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 2 }],
            events: [],
            tenir: { state: { voilePosition: -1 } },
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') return Promise.resolve({ round: null });
        return Promise.resolve(null);
      });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(plateauPistesMock).toHaveBeenCalledWith(4, 'toundra_hiver', null));
    });

    test('lien fermé (403) : ni lecteur ni bouton', async () => {
      apiGlMock.mockImplementation(() =>
        Promise.reject(Object.assign(new Error('x'), { status: 403 })),
      );
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByText(PROJECTION_FERMEE);
      expect(screen.queryByTestId('gl-plateau-music')).toBeNull();
    });
  });

  describe('mode tableau', () => {
    const partie = ({
      phase = 'jeu',
      status = 'live',
      passeur = null,
      lumiere = null,
      tourEnPlus = {},
      vueEnPlus = {},
    } = {}) =>
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: {
              id: 9,
              name: 'Classe 6e',
              plateau_number: 1,
              chapter_title: 'Chapitre 1 — Tropiques africains',
              chapter_plateau_number: 1,
              status,
            },
            markers: [
              { id: 1, x_pct: 5, y_pct: 20, order_index: 0 },
              { id: 2, x_pct: 15, y_pct: 20, order_index: 1 },
            ],
            teams: [
              {
                id: 7,
                name: 'Les Racines',
                type: 'gnome',
                mascot_id: 'gl-gnome',
                color: '#65a30d',
              },
              { id: 8, name: 'Les Crinières', type: 'unicorn', mascot_id: null, color: null },
            ],
            tenir: { state: { voilePosition: 1 } },
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({
            round: { number: 3, phase, equipeActiveId: 8, passeur, ...tourEnPlus },
            teams: [
              {
                id: 7,
                name: 'Les Racines',
                type: 'gnome',
                pathIndex: 1,
                auCamp: false,
                unDe: true,
                desProchainJet: 1,
              },
              { id: 8, name: 'Les Crinières', type: 'unicorn', pathIndex: 6, auCamp: true },
            ],
            lumiere,
            sablier: { phase: { secondes: 300, restantSecondes: 120, enPause: true } },
            ...vueEnPlus,
          });
        }
        if (path === '/api/gl/games/9/chasse') {
          return Promise.resolve({
            tenues: 1,
            total: 3,
            pages: [
              { zoneKey: 'z1', indice: 'Là où le vent se pose', etat: 'endormie' },
              {
                zoneKey: 'z2',
                titre: 'Un oiseau bleu',
                indice: 'Là où…',
                etat: 'trouvee',
                trouveePar: { name: 'Les Racines' },
              },
              {
                zoneKey: 'z3',
                titre: 'La colonne',
                indice: 'Là où…',
                etat: 'tenue',
                trouveePar: { name: 'Les Racines' },
                tenuePar: { name: 'Les Crinières' },
              },
            ],
          });
        }
        if (path === '/api/gl/games/9/defis-case') return Promise.resolve({ defis: [] });
        return Promise.resolve(null);
      });
    const PAGE = { titre: 'Premier pays. Un oiseau bleu.', texte: 'Le chemin continue.' };
    const texteVisible = () => screen.getByTestId('gl-projection').textContent;

    test('pendant le jeu : bandeau d’une ligne, plateau, équipes en pastilles, carnet en jetons, plus de faits (projection-4)', async () => {
      partie({ lumiere: { active: true, total: 12, palier: 100 } });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      const racine = screen.getByTestId('gl-projection');
      expect(racine.dataset.vue).toBe('plateau');
      expect(racine.classList.contains('gl-projection--carte')).toBe(false);

      // Bandeau (lot projection-4, `DEC-137`) : plus de titre du monde (le cartouche peint du
      // plateau le dit), jamais le nom de la partie ; le tour et sa phase en mots d'élève, la case
      // du voile, le sablier.
      expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
      expect(texteVisible()).not.toContain('Tropiques africains');
      expect(texteVisible()).not.toContain('Classe 6e');
      const bandeau = racine.querySelector('.gl-projection__banner');
      expect(screen.getByTestId('gl-projection-tour').textContent).toBe('Tour 3 · À vous de jouer');
      expect(within(bandeau).getByTestId('gl-projection-voile').textContent).toBe('voile : case 2');
      expect(within(bandeau).getByTestId('gl-sablier-phase')).toBeTruthy();

      // À droite : une pastille par équipe (mascotte, nom, case, ce qui la concerne).
      const pastilles = [...racine.querySelectorAll('.gl-projection__team')];
      expect(pastilles).toHaveLength(2);
      expect(pastilles[0].querySelector('.gl-mascot-avatar')).not.toBeNull();
      expect(pastilles[0].style.getPropertyValue('--gl-team-color')).toBe('#65a30d');
      // Ce qui la concerne tient en pictogrammes, avec leur nom pour un lecteur d'écran.
      expect(pastilles[0].querySelector('.gl-projection__team-case').textContent).toBe(
        'Gnomes · case 2',
      );
      expect(
        [...pastilles[0].querySelectorAll('.gl-projection__mention')].map((m) => [
          m.dataset.mention,
          m.querySelector('.gl-visually-hidden').textContent,
        ]),
      ).toEqual([
        ['voile', 'sous le voile'],
        ['de', 'ce tour-ci : un seul dé'],
      ]);
      expect(pastilles[1].textContent).toBe('Les CrinièresLicornes · au camp');
      // Au tableau, l'équipe dont c'est le tour se repère.
      expect(pastilles[1].classList.contains('is-active')).toBe(true);
      expect(pastilles[0].classList.contains('is-active')).toBe(false);

      // La Lumière en jauge.
      const lumiere = screen.getByTestId('gl-projection-lumiere');
      expect(lumiere.textContent).toContain('12 / 100');
      const jauge = lumiere.querySelector('progress');
      expect(jauge.getAttribute('max')).toBe('100');
      expect(jauge.getAttribute('value')).toBe('12');

      // Le carnet en jetons (`DEC-137`) : un par page, son état en mots pour un lecteur d'écran
      // (lu, pas écrit), jamais l'indice ; le titre du carnet ne change pas.
      const carnet = screen.getByTestId('gl-projection-carnet');
      expect(within(carnet).getByRole('heading').textContent).toBe('Pages tenues · 1 / 3');
      const jetons = within(carnet).getAllByTestId('gl-projection-jeton');
      expect(jetons.map((j) => j.className.replace('gl-projection__jeton ', ''))).toEqual([
        'gl-projection__jeton--dort',
        'gl-projection__jeton--trouvee',
        'gl-projection__jeton--tenue',
      ]);
      expect(
        within(carnet)
          .getAllByRole('img')
          .map((i) => i.getAttribute('aria-label')),
      ).toEqual(['dort', 'trouvée par Les Racines', 'tenue par Les Crinières']);
      expect(carnet.textContent).toBe('Pages tenues · 1 / 3');
      expect(texteVisible()).not.toContain('Là où');

      // Plus de pied « faits marquants » pendant le tour (`DEC-137`).
      expect(screen.queryByTestId('gl-projection-faits')).toBeNull();
      expect(journalMock).not.toHaveBeenCalled();

      // Rien à toucher pendant le jeu (hors « Activer le son », une fois par poste, lot
      // ecrans-5), et aucun mot interdit.
      expect(
        [...racine.querySelectorAll('button')].map((b) => b.getAttribute('data-testid')),
      ).toEqual(['gl-projection-agrandir', 'gl-projection-activer-son']);
      // Le bouton du grand plateau est dans le bandeau, jamais dans le plateau.
      expect(screen.getByTestId('gl-projection-board').querySelector('button')).toBeNull();
      expect(findForbiddenString(texteVisible())).toBeNull();
    });

    test('sans Lumière ouverte : pas de jauge', async () => {
      partie({ lumiere: { active: false, total: 99, palier: 100 } });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.queryByTestId('gl-projection-lumiere')).toBeNull();
    });

    test('la page du jour : son titre de la main de Sélène, signée ; le titre de la carte, non (`DEC-202`)', async () => {
      const signee = { ...PAGE, feuilletCode: 'ep-I-sem', signature: '— S.' };
      partie({ phase: 'clos', passeur: signee });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-accroche');
      expect(within(carte).getByRole('heading', { level: 2 }).className).toBe('');
      expect(within(carte).getByText(PAGE.titre)).toHaveClass('gl-main-selene--titre');
      expect(within(carte).getByTestId('gl-page-signature').textContent).toBe('— S.');
      expect(within(carte).getByText(PAGE.texte)).not.toHaveClass('gl-main-selene');
      unmount();

      // À la demande, le titre de la carte est celui de la page. Sans signature, rien n'est ajouté.
      partie({ phase: 'souffle', passeur: { ...signee, signature: null } });
      render(<GLProjectionView gameId={9} token="t" />);
      fireEvent.click(await screen.findByRole('button', { name: 'La page du jour' }));
      const page = screen.getByTestId('gl-projection-page');
      const titre = within(page).getByRole('heading', { level: 2 });
      expect(titre.textContent).toBe(PAGE.titre);
      expect(titre).toHaveClass('gl-main-selene--titre');
      expect(within(page).queryByTestId('gl-page-signature')).toBeNull();
    });

    test('une page servie sans titre : « La page du jour » reste en Caudex (`DEC-202`)', async () => {
      partie({ phase: 'souffle', passeur: { ...PAGE, feuilletCode: 'ep-VI-01', titre: null } });
      render(<GLProjectionView gameId={9} token="t" />);
      fireEvent.click(await screen.findByRole('button', { name: 'La page du jour' }));
      const carte = screen.getByTestId('gl-projection-page');
      expect(within(carte).getByRole('heading', { level: 2 }).className).toBe('');
      expect(carte.querySelector('.gl-main-selene')).toBeNull();
    });

    test('à la clôture : la carte « À la prochaine séance » remplace l’écran ; « Voir le plateau » y ramène', async () => {
      partie({ phase: 'clos', passeur: PAGE });
      render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-accroche');
      const racine = screen.getByTestId('gl-projection');
      expect(racine.dataset.vue).toBe('carte');
      expect(racine.classList.contains('gl-projection--carte')).toBe(true);
      expect(within(carte).getByRole('heading', { level: 2 }).textContent).toBe(
        'À la prochaine séance',
      );
      expect(carte.textContent).toContain('Premier pays. Un oiseau bleu.');
      expect(carte.textContent).toContain('Le chemin continue.');
      // D7 : aucun indice de page à la projection, même à la clôture (projection-3).
      expect(screen.queryByTestId('gl-projection-accroche-indice')).toBeNull();
      expect(carte.textContent).not.toContain('Là où le vent se pose');
      // Plein écran : ni plateau, ni colonne, ni faits marquants derrière la carte.
      expect(screen.queryByTestId('gl-projection-board')).toBeNull();
      expect(screen.queryByTestId('gl-projection-cote')).toBeNull();
      expect(screen.queryByTestId('gl-projection-faits')).toBeNull();
      // Les jetons et leur légende (lot recit-1) ; pas de page offerte à dire ici.
      const pages = within(carte).getByTestId('gl-projection-pages-carte');
      expect(within(pages).getAllByTestId('gl-projection-jeton')).toHaveLength(3);
      expect(within(pages).getByTestId('gl-projection-legende').textContent).toBe(LEGENDE_JETONS);
      expect(LEGENDE_JETONS).toBe(
        'Pointillé : elle dort · vert : trouvée · bleu : tenue · gris : pâlie',
      );
      expect(screen.queryByTestId('gl-projection-pages-offertes')).toBeNull();
      // Le bandeau reste : la classe lit « Tour terminé ».
      expect(screen.getByTestId('gl-projection-tour').textContent).toContain('Tour 3 · Terminé');
      // En bas à droite du parchemin : « Voir le plateau » (projection-4, étape 9).
      expect(
        carte.querySelector(
          '.gl-projection__carte-pied [data-testid="gl-projection-voir-plateau"]',
        ),
      ).not.toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Voir le plateau' }));
      expect(screen.queryByTestId('gl-projection-accroche')).toBeNull();
      expect(screen.getByTestId('stub-board')).toBeTruthy();
      expect(screen.getByTestId('gl-projection').dataset.vue).toBe('plateau');
      // Une sortie dans chaque sens : le bandeau rouvre la carte.
      fireEvent.click(screen.getByRole('button', { name: 'À la prochaine séance' }));
      expect(screen.getByTestId('gl-projection-accroche')).toBeTruthy();
      expect(screen.queryByTestId('stub-board')).toBeNull();
    });

    test('à la clôture, sans page du jour : « La caravane se repose. À la prochaine séance ! »', async () => {
      partie({ phase: 'clos', passeur: null });
      render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-accroche');
      expect(within(carte).getByTestId('gl-projection-carte-repos').textContent).toBe(
        CARTE_SANS_PAGE,
      );
      expect(CARTE_SANS_PAGE).toBe('La caravane se repose. À la prochaine séance !');
      expect(findForbiddenString(carte.textContent)).toBeNull();
    });

    test('DEC-116 : le texte de la page se lit en Markdown, sans astérisque ni lien', async () => {
      partie({
        phase: 'clos',
        passeur: { titre: 'Un oiseau bleu', texte: 'Un *mot* et **deux**. [Lien](https://x.org)' },
      });
      render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-accroche');
      const passeur = carte.querySelector('.gl-tour-passeur');
      expect(passeur.textContent).toContain('Un mot et deux. Lien');
      expect(passeur.textContent).not.toContain('*');
      expect(passeur.querySelector('em')?.textContent).toBe('mot');
      expect(passeur.querySelector('p strong')?.textContent).toBe('deux');
      expect(passeur.querySelector('a')).toBeNull();
    });

    test('le choix « Voir le plateau » ne vaut que pour ce moment : au tour clos suivant, la carte revient', async () => {
      const tourDe = { number: 3 };
      partie({ phase: 'clos', passeur: PAGE });
      const base = apiGlMock.getMockImplementation();
      apiGlMock.mockImplementation(async (path) => {
        const data = await base(path);
        if (path === '/api/gl/games/9/tenir/tour') data.round.number = tourDe.number;
        return data;
      });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-projection-accroche');
      fireEvent.click(screen.getByRole('button', { name: 'Voir le plateau' }));
      expect(screen.queryByTestId('gl-projection-accroche')).toBeNull();
      tourDe.number = 4;
      act(() => socketEcouteurs.get('gl:game:event')({ gameId: 9, eventType: 'tour_clos' }));
      await waitFor(() => expect(screen.getByTestId('gl-projection-accroche')).toBeTruthy(), {
        timeout: 3000,
      });
    });

    test('pendant le souffle : le plateau reste à l’écran, la page du jour s’ouvre à la demande', async () => {
      partie({ phase: 'souffle', passeur: PAGE });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.getByTestId('gl-projection-tour').textContent).toContain('Le voile avance');
      expect(screen.queryByTestId('gl-projection-page')).toBeNull();
      expect(document.querySelector('.gl-tour-passeur')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'La page du jour' }));
      const carte = screen.getByTestId('gl-projection-page');
      // Le titre de la page sert de titre à la carte : il n'est pas redit dans le texte.
      expect(within(carte).getByRole('heading', { level: 2 }).textContent).toBe(
        'Premier pays. Un oiseau bleu.',
      );
      expect(carte.querySelector('.gl-tour-passeur strong')).toBeNull();
      expect(carte.textContent).toContain('Le chemin continue.');
      // Ce n'est pas la fin de séance : ni « À la prochaine séance », ni indice.
      expect(screen.queryByTestId('gl-projection-accroche')).toBeNull();
      expect(screen.queryByTestId('gl-projection-accroche-indice')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Voir le plateau' }));
      expect(screen.getByTestId('stub-board')).toBeTruthy();
    });

    test('pendant le jeu, sans page du jour : aucune carte, aucun bouton', async () => {
      partie();
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.queryByTestId('gl-projection-ouvrir-carte')).toBeNull();
      // Le grand plateau (une icône nommée) et « Activer le son » (lot ecrans-5), tant que le son n'a pas été activé sur ce poste.
      expect(
        screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') || b.textContent),
      ).toEqual(['Agrandir la carte', 'Activer le son']);
    });

    test('au camp : la carte du camp d’office — le monde, la page du jour, « Ce qui change » (projection-4)', async () => {
      partie({
        phase: 'clos',
        status: 'ended',
        passeur: PAGE,
        vueEnPlus: {
          pagesOffertes: [
            { titre: 'Le nid', equipe: 'Les Racines' },
            { titre: 'La fourmi', equipe: 'Les Crinières' },
          ],
        },
      });
      render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-camp');
      expect(screen.queryByTestId('gl-projection-accroche')).toBeNull();
      expect(screen.queryByTestId('stub-journal')).toBeNull();
      // La carte du camp porte le monde et son chapitre (`titreDeProjection`, `DEC-117`).
      expect(within(carte).getByRole('heading', { level: 2 }).textContent).toBe(
        'Premier monde · Tropiques africains',
      );
      expect(carte.textContent).toContain('Le chemin continue.');
      // Lot recit-1 : les jetons, leur légende, et les pages offertes à la caravane.
      expect(screen.getByTestId('gl-projection-legende').textContent).toBe(LEGENDE_JETONS);
      expect(screen.getByTestId('gl-projection-pages-offertes').textContent).toBe(
        'Pages offertes à la caravane : « Le nid », par Les Racines · « La fourmi », par Les Crinières.',
      );
      // « Ce qui change » est passé du pied « faits » à la carte du camp.
      await waitFor(() =>
        expect(
          apiGlMock.mock.calls.some(([p]) => p === '/api/gl/games/9/tenir/ce-qui-change'),
        ).toBe(true),
      );
      expect(screen.queryByTestId('gl-projection-faits')).toBeNull();
      // Le plateau reste à portée d'un clic, et la carte se rouvre.
      fireEvent.click(screen.getByRole('button', { name: 'Voir le plateau' }));
      expect(screen.getByTestId('stub-board')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Premier monde · Tropiques africains' }));
      expect(screen.getByTestId('gl-projection-camp')).toBeTruthy();
    });

    // Lot ecrans-2, étape 2 : la pastille de l'équipe que le vent a posée le dit, jusqu'à son jet.
    test('vent de la caravane : la pastille de l’équipe posée par le vent porte la phrase', async () => {
      partie({ tourEnPlus: { ventTeamId: 7 } });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      const [racines, crinieres] = [...document.querySelectorAll('.gl-projection__team')];
      expect(racines.textContent).toContain('Porté par le vent : la case ne joue pas.');
      expect(crinieres.textContent).not.toContain('vent');
    });

    // Décision 15 : l'erreur du jour d'Olu se voit en projection ; la correction n'arrive
    // qu'après que le prof a désigné l'équipe qui l'a trouvée, ou à la clôture du tour.
    describe('erreur du jour d’Olu', () => {
      const ERREUR = { id: 'olu-55', texte: 'Au pôle Nord, on croise des manchots.' };
      const CORRECTION = 'Les manchots vivent dans l’hémisphère Sud.';
      // Lot projection-4 (`DEC-139`) : un seul Olu, sous le plateau — la bêtise du jour est la
      // ligne de fond de sa bulle, comme sur la tablette (`ligneErreurDuJour`, `GLOluBetise`).
      const bloc = () => document.querySelector('[data-betise="true"]');

      test.each(['ouverture', 'jeu'])(
        'en %s : « La bêtise du jour » et la phrase, sans la correction, dans la bulle unique',
        async (phase) => {
          partie({ phase, tourEnPlus: { oluErreur: ERREUR, oluCorrigeTeamId: null } });
          render(<GLProjectionView gameId={9} token="t" />);
          await waitFor(() => expect(bloc()).toBeTruthy());
          expect(screen.getByTestId('gl-olu-betise-titre').textContent).toBe('La bêtise du jour');
          expect(screen.getByTestId('gl-olu-betise-texte').textContent).toBe(ERREUR.texte);
          expect(bloc().textContent).not.toContain('hémisphère');
          // Un seul Olu : l'ancien bloc au-dessus du plateau a disparu.
          expect(screen.queryByTestId('gl-projection-olu')).toBeNull();
          expect(document.querySelectorAll('[data-testid="gl-olu-bulle"]')).toHaveLength(1);
          expect(
            screen.getByTestId('gl-projection-sous').contains(screen.getByTestId('gl-olu-bulle')),
          ).toBe(true);
          expect(
            within(screen.getByTestId('gl-projection-cote')).queryByTestId('gl-olu-bulle'),
          ).toBeNull();
          expect(findForbiddenString(bloc().textContent)).toBeNull();
        },
      );

      test('trouvée : « {équipe} a trouvé : {correction} » sous la phrase', async () => {
        partie({
          tourEnPlus: { oluErreur: { ...ERREUR, correction: CORRECTION }, oluCorrigeTeamId: 7 },
        });
        render(<GLProjectionView gameId={9} token="t" />);
        await waitFor(() => expect(bloc()).toBeTruthy());
        expect(screen.getByTestId('gl-olu-betise-trouvee').textContent).toBe(
          `Les Racines a trouvé\u00a0: ${CORRECTION}`,
        );
      });

      test('au souffle : la bêtise s’efface', async () => {
        partie({
          phase: 'souffle',
          tourEnPlus: { oluErreur: { ...ERREUR, correction: CORRECTION }, oluCorrigeTeamId: 7 },
        });
        render(<GLProjectionView gameId={9} token="t" />);
        await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
        expect(bloc()).toBeNull();
      });

      test('à la clôture : la carte prime ; sur le plateau, plus de bêtise (comme la tablette)', async () => {
        partie({
          phase: 'clos',
          passeur: PAGE,
          tourEnPlus: { oluErreur: { ...ERREUR, correction: CORRECTION }, oluCorrigeTeamId: null },
        });
        render(<GLProjectionView gameId={9} token="t" />);
        await screen.findByTestId('gl-projection-accroche');
        expect(bloc()).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Voir le plateau' }));
        expect(bloc()).toBeNull();
      });

      test('sans erreur servie (réglage coupé, marche 2 pas montée) : rien', async () => {
        partie({ tourEnPlus: { oluErreur: null } });
        render(<GLProjectionView gameId={9} token="t" />);
        await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
        expect(bloc()).toBeNull();
      });

      test('erreurDOluEnProjection : jamais la correction avant le geste du prof', () => {
        const servie = { ...ERREUR, correction: CORRECTION };
        expect(erreurDOluEnProjection({ phase: 'jeu', oluErreur: servie }).etat).toBe('phrase');
        expect(erreurDOluEnProjection({ phase: 'jeu', oluErreur: servie }).correction).toBe('');
        expect(erreurDOluEnProjection({ phase: 'clos', oluErreur: ERREUR })).toBeNull();
        expect(erreurDOluEnProjection(null)).toBeNull();
      });
    });
  });

  // Relecture garde-fous (lot 6) : à la clôture du chapitre le lien est révoqué, et la classe
  // lisait le refus brut du serveur, sans savoir quoi faire (garde-fou 11).
  /**
   * Lot ecrans-4.4 (décision 27, part « projection ») : pendant qu'une question de case est
   * posée, le plateau de la projection est flouté ; au tableau, la question de l'équipe active se
   * lit par-dessus — énoncé et choix, jamais la bonne réponse.
   */
  describe('question de case posée', () => {
    const il_y_a = (ms) => new Date(Date.now() - ms).toISOString();
    const presentee = (extra = {}) => ({
      id: 21,
      teamId: 7,
      eventType: 'marker_question_presented',
      createdAt: il_y_a(5_000),
      payload: {
        markerId: 2,
        questionCode: 'QCM0042',
        markerLabel: 'Le gué',
        question: 'Qui disperse les graines du figuier ?',
        choices: ['Le calao', 'Le vent seul', 'La pluie'],
      },
      ...extra,
    });
    const reponse = (correct) => ({
      id: 22,
      teamId: 7,
      eventType: 'qcm_answer',
      createdAt: il_y_a(1_000),
      payload: { markerId: 2, questionCode: 'QCM0042', correct, choiceId: 1 },
    });
    const brancher = ({
      events = [presentee()],
      dues = [{ teamId: 7, markerId: 2 }],
      phase = 'jeu',
      surface = 'tableau',
      active = 7,
    } = {}) =>
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe 6e', plateau_number: 1, status: 'live' },
            markers: [
              { id: 1, x_pct: 5, y_pct: 20, order_index: 0 },
              { id: 2, x_pct: 15, y_pct: 20, order_index: 1 },
            ],
            teams: [
              { id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 2 },
              { id: 8, name: 'Les Crinières', type: 'unicorn', position_marker_id: 1 },
            ],
            tenir: { state: { voilePosition: -1 } },
            events: [
              { id: 10, teamId: null, eventType: 'tour_ouvert', payload: { roundNumber: 2 } },
              ...events,
            ],
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({
            surface,
            round: { number: 2, phase, equipeActiveId: active, questionsEnAttente: dues },
            teams: [
              { id: 7, name: 'Les Racines', type: 'gnome', pathIndex: 1, auCamp: false },
              { id: 8, name: 'Les Crinières', type: 'unicorn', pathIndex: 0, auCamp: false },
            ],
          });
        }
        if (path === '/api/gl/games/9/chasse') {
          return Promise.resolve({ tenues: 0, total: 0, pages: [], empreintes: [], kraa: null });
        }
        return Promise.resolve(null);
      });
    const plateau = () => screen.getByTestId('gl-projection-board');

    test('au tableau : plateau flouté, la question de l’équipe active et ses choix — aucune marque de la bonne réponse', async () => {
      brancher();
      render(<GLProjectionView gameId={9} token="t" />);
      const question = await screen.findByTestId('gl-projection-question');
      expect(plateau()).toHaveClass('is-question-ouverte');
      expect(plateau()).toHaveAttribute('aria-hidden', 'true');
      expect(question).toHaveTextContent('La question de la case');
      // La question se lit ici : pas de ligne « … répond à une question » en double.
      expect(screen.queryByTestId('gl-projection-repond')).toBeNull();
      expect(question).toHaveTextContent('Les Racines');
      expect(question).toHaveTextContent('Qui disperse les graines du figuier ?');
      // Même typographie que l'écran d'équipe : un signe double ne commence jamais une ligne.
      expect(question.textContent).toContain('figuier\u00a0?');
      expect(
        within(question)
          .getAllByRole('listitem')
          .map((li) => li.textContent),
      ).toEqual(['Le calao', 'Le vent seul', 'La pluie']);
      // Lecture seule : rien à toucher, rien qui distingue un choix d'un autre.
      expect(
        question.querySelectorAll('button, input, [aria-checked], [data-correct]'),
      ).toHaveLength(0);
      expect(new Set([...question.querySelectorAll('li')].map((li) => li.className)).size).toBe(1);
      expect(findForbiddenString(question.textContent)).toBeNull();
      // La musique baisse pendant la question (lot ecrans-5).
      expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-attenue', 'true');
    });

    test('question répondue (juste ou « pas encore ») ou passée : le plateau redevient net', async () => {
      // « Pas encore » : la question reste due, mais elle n'est plus à l'écran de l'équipe.
      brancher({ events: [presentee(), reponse(false)] });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(plateau()).not.toHaveClass('is-question-ouverte');
      expect(plateau()).not.toHaveAttribute('aria-hidden');
      expect(screen.queryByTestId('gl-projection-question')).toBeNull();
      // La musique revient à son volume.
      expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-attenue', 'false');
      unmount();
      // Bonne réponse, ou question passée : elle n'est plus due.
      brancher({ events: [presentee(), reponse(true)], dues: [] });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(plateau()).not.toHaveClass('is-question-ouverte');
      expect(screen.queryByTestId('gl-projection-question')).toBeNull();
    });

    test('question due mais pas encore présentée, ou hors de la phase de jeu : plateau net', async () => {
      brancher({ events: [] });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(plateau()).not.toHaveClass('is-question-ouverte');
      unmount();
      brancher({ phase: 'souffle' });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(plateau()).not.toHaveClass('is-question-ouverte');
      expect(screen.queryByTestId('gl-projection-question')).toBeNull();
    });

    test('sur tablettes (plusieurs équipes à la fois) : le plateau se floute, sans afficher la question', async () => {
      brancher({ surface: 'tablette' });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(plateau()).toHaveClass('is-question-ouverte'));
      expect(screen.queryByTestId('gl-projection-question')).toBeNull();
      // Le flou dit sa raison (constat U1) : qui répond, jamais l'énoncé.
      const ligne = screen.getByTestId('gl-projection-repond');
      expect(ligne.textContent).toBe('Les Racines répondent à une question');
      expect(screen.queryByText(/figuier/)).toBeNull();
      expect(findForbiddenString(ligne.textContent)).toBeNull();
      // Plateau flouté = une question est posée : la musique baisse aussi.
      expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-attenue', 'true');
    });

    test('la ligne du flou : les équipes qui ont déjà leur carte ne sont pas redites ; rien une fois répondu', async () => {
      const zone = {
        id: 24,
        teamId: 7,
        eventType: 'fouille',
        createdAt: il_y_a(1_000),
        payload: { verdict: 'zone', zoneKey: 'z1' },
      };
      const dues = [
        { teamId: 7, markerId: 2 },
        { teamId: 8, markerId: 2 },
      ];
      brancher({
        surface: 'tablette',
        active: null,
        dues,
        events: [presentee(), presentee({ id: 23, teamId: 8 }), zone],
      });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      expect((await screen.findByTestId('gl-projection-repond')).textContent).toBe(
        'Les Crinières répondent à une question',
      );
      expect(screen.getAllByTestId('gl-projection-question-neutre')).toHaveLength(1);
      unmount();
      brancher({ surface: 'tablette', active: null, events: [presentee(), reponse(false)] });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.queryByTestId('gl-projection-repond')).toBeNull();
    });

    test('sans le texte dans l’évènement (présentation d’avant ce lot) : le flou vaut quand même', async () => {
      const sansTexte = presentee();
      delete sansTexte.payload.question;
      delete sansTexte.payload.choices;
      brancher({ events: [sansTexte] });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(plateau()).toHaveClass('is-question-ouverte'));
      expect(screen.queryByTestId('gl-projection-question')).toBeNull();
    });

    test('questionsPoseesEnProjection (pur) : due, présentée ce tour-ci, sans réponse depuis, et récente', () => {
      const round = { number: 2, phase: 'jeu', questionsEnAttente: [{ teamId: 7, markerId: 2 }] };
      const debut = { id: 10, teamId: null, eventType: 'tour_ouvert', payload: { roundNumber: 2 } };
      const posee = questionsPoseesEnProjection({ round, events: [debut, presentee()] });
      expect(posee).toEqual([
        {
          teamId: 7,
          markerId: 2,
          texte: 'Qui disperse les graines du figuier ?',
          choix: ['Le calao', 'Le vent seul', 'La pluie'],
        },
      ]);
      // Une présentation d'un tour précédent ne compte pas.
      expect(questionsPoseesEnProjection({ round, events: [presentee({ id: 5 }), debut] })).toEqual(
        [],
      );
      // Une autre équipe, un autre repère : rien.
      expect(
        questionsPoseesEnProjection({ round, events: [debut, presentee({ teamId: 8 })] }),
      ).toEqual([]);
      // Représentée après un « pas encore » : de nouveau posée.
      expect(
        questionsPoseesEnProjection({
          round,
          events: [debut, presentee(), reponse(false), presentee({ id: 23 })],
        }),
      ).toHaveLength(1);
      // Passée : elle n'attend plus (même si le tour la listait encore).
      expect(
        questionsPoseesEnProjection({
          round,
          events: [
            debut,
            presentee(),
            { id: 24, teamId: 7, eventType: 'question_case_passee', payload: { markerId: 2 } },
          ],
        }),
      ).toEqual([]);
      // Audit du 01/12, J17 — refermée sans réponse (« Fermer ») : plus posée, le flou se lève…
      const fermee = {
        id: 25,
        teamId: 7,
        eventType: 'question_case_fermee',
        payload: { markerId: 2, roundNumber: 2 },
      };
      expect(questionsPoseesEnProjection({ round, events: [debut, presentee(), fermee] })).toEqual(
        [],
      );
      // … et représentée ensuite, elle est de nouveau posée.
      expect(
        questionsPoseesEnProjection({
          round,
          events: [debut, presentee(), fermee, presentee({ id: 26 })],
        }),
      ).toHaveLength(1);
      // Présentée il y a plus de quinze minutes : la présentation ne vaut plus.
      expect(
        questionsPoseesEnProjection({
          round,
          events: [debut, presentee({ createdAt: il_y_a(QUESTION_POSEE_MAX_MS + 60_000) })],
        }),
      ).toEqual([]);
      expect(questionsPoseesEnProjection({ round: null, events: [] })).toEqual([]);
    });
  });

  test('lien révoqué ou échu (403) : une phrase qui dit qui a la main, pas le refus du serveur', async () => {
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/games/9/chasse') return Promise.resolve(null);
      return Promise.reject(
        Object.assign(new Error('Accès refusé à cette partie'), { status: 403 }),
      );
    });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByText(PROJECTION_FERMEE)).toBeTruthy());
    expect(screen.queryByText(/Accès refusé/)).toBeNull();
  });

  /**
   * Audit G&L du 02/12, A26 : sortie de la salle par le serveur, la projection se relit ; relue,
   * elle dit qu'elle ne reçoit plus le voyage et réessaie tout de suite ; lien révoqué (403) :
   * « projection fermée ». Rendue à la salle (accusé), elle se relit et le message s'efface.
   */
  test('A26 : refus → relecture, message et reessayer() ; retour → relecture, message effacé', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(typeof optionsAbonnement.current?.onRefused).toBe('function'));
    const relectures = () => apiGlMock.mock.calls.filter(([p]) => p === '/api/gl/games/9').length;
    await waitFor(() => expect(relectures()).toBe(1));
    const reessayer = vi.fn(() => true);
    await act(async () => {
      optionsAbonnement.current.onRefused({ gameId: '9', attempts: 1, reessayer });
    });
    await waitFor(() => expect(screen.getByText(GL_TEMPS_REEL_REFUSE)).toBeTruthy());
    expect(relectures()).toBe(2);
    expect(reessayer).toHaveBeenCalledTimes(1);
    expect(findForbiddenString(GL_TEMPS_REEL_REFUSE)).toBeNull();

    await act(async () => {
      optionsAbonnement.current.onRetour({ gameId: '9' });
    });
    await waitFor(() => expect(screen.queryByText(GL_TEMPS_REEL_REFUSE)).toBeNull());
    expect(relectures()).toBe(3);
  });

  test('A26 : refus puis relecture 403 → « projection fermée », sans réabonnement', async () => {
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(typeof optionsAbonnement.current?.onRefused).toBe('function'));
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/9'));
    apiGlMock.mockImplementation(() =>
      Promise.reject(Object.assign(new Error('Accès refusé à cette partie'), { status: 403 })),
    );
    const reessayer = vi.fn(() => true);
    await act(async () => {
      optionsAbonnement.current.onRefused({ gameId: '9', attempts: 1, reessayer });
    });
    await waitFor(() => expect(screen.getByText(PROJECTION_FERMEE)).toBeTruthy());
    expect(reessayer).not.toHaveBeenCalled();
  });

  test('une autre erreur garde son message', async () => {
    apiGlMock.mockImplementation(() =>
      Promise.reject(Object.assign(new Error('Erreur serveur'), { status: 500 })),
    );
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByText('Erreur serveur')).toBeTruthy());
  });

  test('mentionsDEquipe : sous le voile, un seul dé (ce tour-ci ou au prochain)', () => {
    expect(mentionsDEquipe({ pathIndex: 4 }, 2)).toEqual([]);
    expect(mentionsDEquipe({ pathIndex: 2 }, 2)).toEqual([{ cle: 'voile', nom: 'sous le voile' }]);
    // Tant que le voile n'est pas sur le plateau, personne n'est dessous.
    expect(mentionsDEquipe({ pathIndex: 0 }, -1)).toEqual([]);
    expect(
      mentionsDEquipe({ pathIndex: 9, auCamp: true, unDe: true, desProchainJet: 2 }, 2),
    ).toEqual([{ cle: 'de', nom: 'au prochain tour : un seul dé' }]);
    expect(mentionsDEquipe({ pathIndex: 9, unDe: true, desProchainJet: 1 }, 2)).toEqual([
      { cle: 'de', nom: 'ce tour-ci : un seul dé' },
    ]);
  });

  test('mentionsDEquipe : le vent de la caravane, jusqu’au jet de l’équipe, en ouverture ou en jeu', () => {
    const VENT = { cle: 'vent', nom: 'Porté par le vent : la case ne joue pas.' };
    const tour = { number: 2, phase: 'jeu', ventTeamId: 7 };
    expect(mentionsDEquipe({ id: 7, pathIndex: 4 }, 2, tour)).toEqual([VENT]);
    expect(mentionsDEquipe({ id: 7, pathIndex: 4 }, 2, { ...tour, phase: 'ouverture' })).toEqual([
      VENT,
    ]);
    expect(mentionsDEquipe({ id: 7, pathIndex: 4, hasRolledDiceThisRound: true }, 2, tour)).toEqual(
      [],
    );
    expect(mentionsDEquipe({ id: 8, pathIndex: 4 }, 2, tour)).toEqual([]);
    expect(mentionsDEquipe({ id: 7, pathIndex: 4 }, 2, { ...tour, phase: 'souffle' })).toEqual([]);
    expect(mentionsDEquipe({ id: 7, pathIndex: 4 }, 2)).toEqual([]);
  });

  // Lot ecrans-11, étape 1 : la projection monte les moments forts.
  describe('les moments forts (lot ecrans-11)', () => {
    function tourVariable() {
      const etat = { number: 2 };
      const base = apiGlMock.getMockImplementation();
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({
            round: { number: etat.number, phase: 'ouverture', equipeActiveId: null },
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', pathIndex: 1, auCamp: false }],
          });
        }
        return base(path);
      });
      return etat;
    }

    test('le tour s’ouvre : la projection montre « Tour {n} »', async () => {
      const etat = tourVariable();
      const { rerender } = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
      etat.number = 3;
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      const moment = await screen.findByTestId('gl-moment-fort');
      expect(moment).toHaveAttribute('data-moment', 'tour');
      expect(within(moment).getByText('Tour 3')).toBeTruthy();
    });

    test('interrupteur de la table coupé : aucun moment fort', async () => {
      const etat = tourVariable();
      const modules = { tableDeJeuEnabled: false };
      const { rerender } = render(
        <GLProjectionView gameId={9} token="t" refreshKey={0} modules={modules} />,
      );
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      etat.number = 3;
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} modules={modules} />);
      await waitFor(() => expect(screen.getByText(/Tour 3/)).toBeTruthy());
      expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    });
  });

  describe('la couleur du monde et la nuit polaire (lot ecrans-11)', () => {
    function partieSur(sousBiome, extraGame = {}) {
      const base = apiGlMock.getMockImplementation();
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe 6e', plateau_number: 4, ...extraGame },
            markers: [
              { id: 1, x_pct: 5, y_pct: 20, order_index: 0, sous_biome_slug: 'taiga' },
              { id: 2, x_pct: 15, y_pct: 20, order_index: 1, sous_biome_slug: sousBiome },
            ],
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 2 }],
            tenir: { state: { voilePosition: 0 } },
          });
        }
        return base(path);
      });
    }

    test('le biome sur la racine ; toundra_ete : pas de nuit', async () => {
      partieSur('toundra_ete');
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() =>
        expect(screen.getByTestId('gl-projection')).toHaveAttribute('data-biome', 'toundra'),
      );
      const racine = screen.getByTestId('gl-projection');
      expect(racine).not.toHaveAttribute('data-nuit');
      expect(racine.style.getPropertyValue('--gl-biome-ambient')).toBe('#6b5e14');
    });

    test('toundra_hiver : la nuit polaire, quel que soit le chapitre', async () => {
      for (const chapitre of [6, 7]) {
        partieSur('toundra_hiver', { chapter_id: chapitre });
        const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
        await waitFor(() =>
          expect(screen.getByTestId('gl-projection')).toHaveAttribute('data-nuit', 'true'),
        );
        unmount();
      }
    });

    test('biome sans teinte : aucune teinte ; table éteinte : ni biome ni nuit', async () => {
      partieSur('desert_froid');
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() =>
        expect(screen.getByTestId('gl-projection')).toHaveAttribute('data-biome', 'desert_froid'),
      );
      expect(screen.getByTestId('gl-projection').style.getPropertyValue('--gl-biome-ambient')).toBe(
        '',
      );
      unmount();
      partieSur('toundra_hiver');
      render(<GLProjectionView gameId={9} token="t" modules={{ tableDeJeuEnabled: false }} />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.getByTestId('gl-projection')).not.toHaveAttribute('data-biome');
      expect(screen.getByTestId('gl-projection')).not.toHaveAttribute('data-nuit');
    });
  });

  describe('les sons du tour (lot ecrans-11)', () => {
    function partieAvecEvenements() {
      const etat = {
        events: [{ id: 1, eventType: 'tour_ouvert', payload: { roundNumber: 2 } }],
        voile: 3,
      };
      const base = apiGlMock.getMockImplementation();
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe 6e', plateau_number: 1, chapter_plateau_number: 1 },
            markers: [{ id: 1, x_pct: 5, y_pct: 20, order_index: 0 }],
            teams: [{ id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 1 }],
            events: etat.events,
            tenir: { state: { voilePosition: etat.voile } },
          });
        }
        return base(path);
      });
      return etat;
    }

    beforeEach(() => {
      playTourSoundMock.mockClear();
      localStorage.clear();
    });

    test('le voile avance : la musique pâlit, aucun son ajouté', async () => {
      localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
      const etat = partieAvecEvenements();
      const { rerender } = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-palir', '0');
      etat.events = [...etat.events, { id: 2, eventType: 'voile_avance', payload: {} }];
      etat.voile = 4;
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      await waitFor(() =>
        expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-palir', '1'),
      );
      expect(playTourSoundMock).not.toHaveBeenCalled();
    });

    test('une bonne réponse sonne au tableau, au volume de la projection ; rien avant « Activer le son »', async () => {
      const etat = partieAvecEvenements();
      const { rerender } = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      etat.events = [
        ...etat.events,
        { id: 2, eventType: 'qcm_answer', teamId: 7, payload: { correct: true } },
      ];
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      await waitFor(() => expect(apiGlMock.mock.calls.length).toBeGreaterThan(3));
      await act(async () => {});
      // Le son n'est pas activé sur ce poste : rien.
      expect(playTourSoundMock).not.toHaveBeenCalled();
      localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
      etat.events = [
        ...etat.events,
        { id: 3, eventType: 'qcm_answer', teamId: 7, payload: { correct: true } },
      ];
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={2} />);
      await waitFor(() =>
        expect(playTourSoundMock).toHaveBeenCalledWith('bonne-reponse', { surface: 'projection' }),
      );
    });
  });

  // Lot L4a (plan du 14/12/2026) : les moments du tour en projection — dés, dé gris, verdict,
  // péripétie. La première lecture ne montre rien ; un évènement relu ne rejoue rien.
  describe('les moments du tour (L4a)', () => {
    const il_y_a = (ms) => new Date(Date.now() - ms).toISOString();
    function partie({ surface = 'tableau', events = [], dues = [] } = {}) {
      const etat = { events, dues, surface };
      apiGlMock.mockImplementation((path) => {
        if (path === '/api/gl/games/9') {
          return Promise.resolve({
            game: { id: 9, name: 'Classe 6e', plateau_number: 1, status: 'live' },
            markers: [
              { id: 1, x_pct: 5, y_pct: 20, order_index: 0 },
              { id: 2, x_pct: 15, y_pct: 20, order_index: 1 },
            ],
            teams: [
              { id: 7, name: 'Les Racines', type: 'gnome', position_marker_id: 2 },
              { id: 8, name: 'Les Crinières', type: 'unicorn', position_marker_id: 1 },
            ],
            tenir: { state: { voilePosition: -1 } },
            events: [
              { id: 10, teamId: null, eventType: 'tour_ouvert', payload: { roundNumber: 2 } },
              ...etat.events,
            ],
          });
        }
        if (path === '/api/gl/games/9/tenir/tour') {
          return Promise.resolve({
            surface: etat.surface,
            round: { number: 2, phase: 'jeu', equipeActiveId: 7, questionsEnAttente: etat.dues },
            teams: [
              { id: 7, name: 'Les Racines', type: 'gnome', pathIndex: 1, auCamp: false },
              { id: 8, name: 'Les Crinières', type: 'unicorn', pathIndex: 0, auCamp: false },
            ],
          });
        }
        if (path === '/api/gl/games/9/chasse') {
          return Promise.resolve({ tenues: 0, total: 0, pages: [], empreintes: [], kraa: null });
        }
        return Promise.resolve(null);
      });
      return etat;
    }
    const jet = (id, extra = {}) => ({
      id,
      teamId: 7,
      eventType: 'dice_roll',
      createdAt: il_y_a(500),
      payload: { mode: 'physique', faces: [5, 3], values: [5, 3], total: 8, roundNumber: 2 },
      ...extra,
    });
    const reponse = (id, correct, retour) => ({
      id,
      teamId: 7,
      eventType: 'qcm_answer',
      createdAt: il_y_a(500),
      payload: { markerId: 2, correct, choiceId: 1, ...(retour ? { retour } : {}) },
    });
    const peripetie = (id) => ({
      id,
      teamId: 7,
      eventType: 'peripetie',
      createdAt: il_y_a(500),
      payload: { id: 'per-12', texte: 'Un orage éclate : la caravane s’abrite.' },
    });
    async function monter() {
      const vue = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      await act(async () => {});
      return vue;
    }
    async function relire(rerender, cle) {
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={cle} />);
      await act(async () => {});
    }

    beforeEach(() => {
      glOverlayQueue.reset();
    });

    test('première lecture : rien ; un jet nouveau : les dés et « 5 + 3 = 8 » ; relu : rien de plus', async () => {
      const etat = partie({ events: [jet(11)] });
      const { rerender } = await monter();
      expect(screen.queryByTestId('gl-projection-des')).toBeNull();
      etat.events = [...etat.events, jet(12)];
      await relire(rerender, 1);
      const des = await screen.findByTestId('gl-projection-des');
      expect(des).toHaveAttribute('data-mode', 'physique');
      expect(within(des).getByTestId('gl-projection-des-texte')).toHaveTextContent('5 + 3 = 8');
      // Aucune bourse, aucun mot interdit.
      expect(findForbiddenString(des.textContent)).toBeNull();
      await waitFor(() => expect(screen.queryByTestId('gl-projection-des')).toBeNull(), {
        timeout: 4000,
      });
      // Le même jet relu (rechargement) ne se rejoue pas.
      await relire(rerender, 2);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(screen.queryByTestId('gl-projection-des')).toBeNull();
    });

    test('le verdict : « Les Racines : pas encore », puis le retour servi', async () => {
      const etat = partie();
      const { rerender } = await monter();
      etat.events = [reponse(13, false, 'Pas encore. Le vent ne mange pas de figues.')];
      await relire(rerender, 1);
      const verdict = await screen.findByTestId('gl-projection-verdict');
      expect(verdict).toHaveTextContent('Les Racines : pas encore');
      expect(within(verdict).getByTestId('gl-projection-verdict-retour')).toHaveTextContent(
        'Le vent ne mange pas de figues.',
      );
      expect(findForbiddenString(verdict.textContent)).toBeNull();
    });

    test('une réponse déjà là à l’ouverture de la projection : pas de verdict', async () => {
      partie({ events: [reponse(13, true)] });
      await monter();
      expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
    });

    test('jamais par-dessus une question posée : les dés attendent derrière elle', async () => {
      const presentee = {
        id: 14,
        teamId: 7,
        eventType: 'marker_question_presented',
        createdAt: il_y_a(500),
        payload: { markerId: 2, question: 'Qui disperse les graines ?', choices: ['A', 'B'] },
      };
      const etat = partie({ events: [presentee], dues: [{ teamId: 7, markerId: 2 }] });
      const { rerender } = await monter();
      expect(screen.getByTestId('gl-projection-question')).toBeTruthy();
      etat.events = [presentee, jet(15, { teamId: 8 })];
      await relire(rerender, 1);
      expect(screen.getByTestId('gl-projection-question')).toBeTruthy();
      expect(screen.queryByTestId('gl-projection-des')).toBeNull();
    });

    test('la péripétie : son texte en plein écran, sans « On passe » ; passée ailleurs : rien', async () => {
      const etat = partie({ events: [peripetie(16)] });
      const { rerender } = await monter();
      const overlay = await screen.findByTestId('gl-peripetie-overlay');
      expect(overlay).toHaveTextContent('Un orage éclate : la caravane s’abrite.');
      expect(overlay).toHaveTextContent('Les Racines');
      expect(within(overlay).queryByRole('button')).toBeNull();
      etat.events = [
        peripetie(16),
        { id: 17, teamId: 7, eventType: 'peripetie_passee', payload: { id: 'per-12' } },
      ];
      await relire(rerender, 1);
      await waitFor(() => expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull());
    });

    test('surface « Tablettes » : ni dés, ni verdict, ni péripétie ; le dé gris du voile, si', async () => {
      const etat = partie({ surface: 'tablettes', events: [peripetie(16)] });
      const { rerender } = await monter();
      expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
      etat.events = [peripetie(16), jet(18), reponse(19, true)];
      await relire(rerender, 1);
      expect(screen.queryByTestId('gl-projection-des')).toBeNull();
      expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
      etat.events = [
        ...etat.events,
        { id: 20, eventType: 'voile_avance', createdAt: il_y_a(500), payload: { total: 4 } },
      ];
      await relire(rerender, 2);
      const des = await screen.findByTestId('gl-projection-des');
      expect(des).toHaveAttribute('data-type', 'gris');
    });
  });
});

/**
 * Lot L4b (plan « le tour au tableau », 14/12/2026) — la colonne : qui joue et quoi faire, qui
 * suit, le sablier de l'équipe, les compteurs des pastilles, les cases à venir avec leur effet,
 * Olu commentateur, les pages qui attendent un lecteur. Jamais une bourse, jamais un indice.
 */
describe('GLProjectionView — la colonne (lot L4b)', () => {
  const BRUME = {
    id: 2,
    x_pct: 15,
    y_pct: 20,
    order_index: 1,
    label: 'Brume du col',
    event_type: 'souffle',
  };
  const iso = (ms) => new Date(ms).toISOString();

  function partie({ question = false } = {}) {
    const maintenant = Date.now();
    const events = [
      {
        id: 1,
        eventType: 'tour_ouvert',
        payload: { roundNumber: 2 },
        createdAt: iso(maintenant - 60000),
      },
      {
        id: 2,
        eventType: 'tour_phase',
        payload: { roundNumber: 2, phase: 'jeu' },
        createdAt: iso(maintenant - 30000),
      },
      ...(question
        ? [
            {
              id: 3,
              teamId: 3,
              eventType: 'marker_question_presented',
              payload: { markerId: 2, question: 'Qui mange la chenille ?', choices: ['A', 'B'] },
              createdAt: iso(maintenant - 25000),
            },
          ]
        : []),
      {
        id: question ? 4 : 3,
        teamId: 5,
        eventType: 'dice_roll',
        payload: { total: 4, faces: [1, 3], beneficiaryTeamId: 5, roundNumber: 2 },
        createdAt: iso(maintenant - 20000),
      },
    ];
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/games/9') {
        return Promise.resolve({
          game: { id: 9, name: 'Classe 6e', chapter_plateau_number: 1 },
          markers: [{ id: 1, x_pct: 5, y_pct: 20, order_index: 0, event_type: 'start' }, BRUME],
          teams: [
            { id: 3, name: 'Licornes A', type: 'unicorn', position_marker_id: 1 },
            { id: 5, name: 'Gnomes B', type: 'gnome', position_marker_id: 2 },
          ],
          events,
          tenir: { state: { voilePosition: -1 } },
        });
      }
      if (path === '/api/gl/games/9/tenir/tour') {
        return Promise.resolve({
          surface: 'tableau',
          sablier: { actif: true, equipeSecondes: 180, phase: null },
          round: {
            number: 2,
            phase: 'jeu',
            equipeActiveId: 3,
            ordre: [3, 5],
            questionsEnAttente: question ? [{ teamId: 3, markerId: 2 }] : [],
          },
          teams: [
            {
              id: 3,
              name: 'Licornes A',
              type: 'unicorn',
              pathIndex: 0,
              auCamp: false,
              hasRolledDiceThisRound: question,
              desProchainJet: 2,
              fouilles: { quota: 2, utilisees: 0, restantes: 2 },
              casesAVenir: [
                { index: 1, label: 'Brume du col', eventType: 'souffle', tonalite: 'souffle' },
              ],
            },
            {
              id: 5,
              name: 'Gnomes B',
              type: 'gnome',
              pathIndex: 1,
              auCamp: false,
              hasRolledDiceThisRound: true,
              fouilles: { quota: 2, utilisees: 1, restantes: 1 },
              casesAVenir: [],
            },
          ],
        });
      }
      if (path === '/api/gl/games/9/chasse') {
        return Promise.resolve({
          tenues: 0,
          total: 2,
          pages: [
            { zoneKey: 'cz-p1-01', indice: 'Sous la grande pierre plate', etat: 'endormie' },
            {
              zoneKey: 'cz-p1-02',
              indice: 'Là où l’eau chante',
              etat: 'trouvee',
              titre: 'La source',
              attendUnLecteur: true,
              trouveePar: { id: 5, name: 'Gnomes B', type: 'gnome' },
            },
          ],
          empreintes: [],
          kraa: null,
        });
      }
      if (path === '/api/gl/games/9/tenir/olu') {
        return Promise.resolve({
          moments: { dice_roll: 'jet' },
          lignes: [
            {
              id: 'OLU-J1',
              moment: 'jet',
              texte: '{equipe} avance de {n} cases.',
              expression: 'content',
            },
          ],
        });
      }
      return Promise.resolve(null);
    });
  }

  beforeEach(() => {
    apiGlMock.mockReset();
    boardMock.mockReset();
    journalMock.mockReset();
    resetGlTenirOluCache();
    glOverlayQueue.reset();
  });

  test('le bandeau, « ensuite », les compteurs, Olu sous le plateau ; plus de cases à venir', async () => {
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('gl-projection-action')).toBeTruthy());
    expect(screen.getByTestId('gl-projection-action').textContent).toBe(
      'Licornes A : lancez les dés',
    );
    // Plus de « Puis : … » : l'équipe qui joue après l'équipe active porte « ensuite ».
    expect(screen.queryByTestId('gl-projection-ordre')).toBeNull();
    const ensuite = screen.getByTestId('gl-projection-ensuite');
    expect(ensuite.textContent).toBe('ensuite');
    expect(ensuite.closest('.gl-projection__team')).toHaveAttribute('data-team-id', '5');
    expect(screen.getAllByTestId('gl-projection-ensuite')).toHaveLength(1);
    // Les équipes dans l'ordre du tour, l'active cerclée.
    const equipes = [...document.querySelectorAll('.gl-projection__team')];
    expect(equipes.map((e) => e.dataset.teamId)).toEqual(['3', '5']);
    expect(equipes[0]).toHaveClass('is-active');
    expect(screen.getByTestId('gl-projection-sablier-equipe').textContent).toMatch(/2:\d\d/);
    // Les fouilles restantes : l'équipe active seulement, un pictogramme et un nombre.
    const compteurs = screen.getAllByTestId('gl-projection-compteurs');
    expect(compteurs).toHaveLength(1);
    expect(compteurs[0].closest('.gl-projection__team')).toHaveClass('is-active');
    expect(within(compteurs[0]).getByText('2 fouilles restantes')).toBeTruthy();
    expect(document.body.textContent).not.toContain('dés lancés');
    // Les cases à venir se lisent sur le plateau : ni liste, ni étage élastique dans la colonne.
    expect(screen.queryByTestId('gl-projection-elastique')).toBeNull();
    expect(screen.getByTestId('gl-projection').textContent).not.toContain('Brume du col');
    // Avant le jet, « Pages à faire tenir » attend.
    expect(screen.queryByTestId('gl-projection-pages-en-attente')).toBeNull();
    // Olu commente le dernier évènement, sous le plateau (plus dans la colonne).
    await waitFor(() =>
      expect(screen.getByTestId('gl-projection-olu-bulle').textContent).toContain(
        'Gnomes B avance de 4 cases.',
      ),
    );
    expect(
      within(screen.getByTestId('gl-projection-sous')).getByTestId('gl-projection-olu-bulle'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('gl-projection-cote')).queryByTestId('gl-projection-olu-bulle'),
    ).toBeNull();
    // Plus de faits marquants pendant le tour.
    expect(screen.queryByTestId('gl-projection-faits')).toBeNull();
    // Jamais un indice (lecture seule, D7), une bourse, un mot interdit.
    const texte = screen.getByTestId('gl-projection').textContent;
    expect(texte).not.toMatch(/Sous la grande pierre|Là où l’eau chante|bourse/i);
    expect(screen.queryByTestId('gl-projection-indices')).toBeNull();
    expect(document.querySelector('.gl-tenir-bourse')).toBeNull();
    expect(findForbiddenString(texte)).toBe(null);
  });

  test('après le jet de l’équipe active : « Pages à faire tenir » dans la bande, sous le plateau', async () => {
    partie({ question: true });
    // La question posée tient le plateau : on la retire pour ne garder que l'après-jet.
    const base = apiGlMock.getMockImplementation();
    apiGlMock.mockImplementation(async (path) => {
      const data = await base(path);
      if (path === '/api/gl/games/9/tenir/tour') data.round.questionsEnAttente = [];
      // Olu n'a rien à dire : sa ligne passerait devant, le temps d'être lue.
      if (path === '/api/gl/games/9/tenir/olu') data.lignes = [];
      return data;
    });
    render(<GLProjectionView gameId={9} token="t" />);
    const attente = await screen.findByTestId('gl-projection-pages-en-attente');
    expect(attente.textContent).toContain('La source attend les Licornes');
    expect(attente.parentElement).toBe(screen.getByTestId('gl-projection-sous'));
  });

  test('Olu se tait pendant une péripétie, et revient ensuite', async () => {
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy());
    let id = null;
    act(() => {
      id = glOverlayQueue.request('peripetie');
    });
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    act(() => glOverlayQueue.release(id));
    expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
  });

  test('une question posée : « répondez à la question », Olu se tait', async () => {
    partie({ question: true });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('gl-projection-question')).toBeTruthy());
    expect(screen.getByTestId('gl-projection-action').textContent).toBe(
      'Licornes A : répondez à la question',
    );
    // Le catalogue d'Olu lu, la bulle reste muette tant que la question est posée (le jet de
    // Gnomes B, dernier évènement, aurait sa ligne).
    await waitFor(() =>
      expect(apiGlMock.mock.calls.some(([p]) => p === '/api/gl/games/9/tenir/olu')).toBe(true),
    );
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    expect(findForbiddenString(screen.getByTestId('gl-projection').textContent)).toBe(null);
  });
});

/**
 * Lot L6 (plan « le tour au tableau », 14/12/2026) — projection pilotée depuis le poste du prof :
 * avec le compte du prof ouvert dans le même navigateur, la projection porte les gestes de
 * l'équipe active au tableau ; sans lui, elle reste en lecture seule, sans aucun bouton de plus.
 */
describe('GLProjectionView — projection pilotée (lot L6)', () => {
  const iso = (ms) => new Date(ms).toISOString();

  function leTour({
    aLance = false,
    surface = 'tableau',
    questionDue = false,
    phase = 'jeu',
    round = {},
  } = {}) {
    return {
      gameId: 9,
      roundNumber: 2,
      surface,
      desMode: 'serveur',
      round: {
        number: 2,
        phase,
        equipeActiveId: 3,
        ordre: [3, 5],
        questionsEnAttente: questionDue ? [{ teamId: 3, markerId: 2 }] : [],
        ...round,
      },
      teams: [
        {
          id: 3,
          name: 'Licornes A',
          type: 'unicorn',
          pathIndex: aLance ? 1 : 0,
          auCamp: false,
          hasRolledDiceThisRound: aLance,
          desProchainJet: 2,
          fouilles: { quota: 2, utilisees: 0, restantes: 2 },
          casesAVenir: [],
        },
        { id: 5, name: 'Gnomes B', type: 'gnome', pathIndex: 1, auCamp: false },
      ],
    };
  }

  function partie({
    tour = leTour(),
    events = [],
    carnet = { tenues: 0, total: 1, pages: [], empreintes: [], kraa: null },
    ouvrirPage = null,
  } = {}) {
    const etat = {
      game: { id: 9, name: 'Classe 6e', chapter_plateau_number: 1 },
      markers: [
        { id: 1, x_pct: 5, y_pct: 20, order_index: 0, event_type: 'start' },
        { id: 2, x_pct: 15, y_pct: 20, order_index: 1, event_type: 'question' },
      ],
      teams: [
        { id: 3, name: 'Licornes A', type: 'unicorn', position_marker_id: 1 },
        { id: 5, name: 'Gnomes B', type: 'gnome', position_marker_id: 2 },
      ],
      events,
      tenir: { state: { voilePosition: -1 } },
    };
    // La projection lit avec son jeton…
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/games/9') return Promise.resolve(etat);
      if (path === '/api/gl/games/9/tenir/tour') return Promise.resolve(tour);
      if (path === '/api/gl/games/9/chasse') return Promise.resolve(carnet);
      return Promise.resolve(null);
    });
    // … et agit avec le compte du prof.
    apiCompteMock.mockImplementation((path, method = 'GET') => {
      if (method === 'GET' && path === '/api/gl/games/9/tenir/tour') return Promise.resolve(tour);
      if (method === 'GET' && path === '/api/gl/games/9/chasse') return Promise.resolve(carnet);
      if (method === 'POST' && path === '/api/gl/games/9/chasse/fouiller') {
        return Promise.resolve({ verdict: 'froid', zoneKey: null, question: null });
      }
      if (method === 'POST' && ouvrirPage && path.includes('/chasse/pages/')) {
        return Promise.resolve(ouvrirPage);
      }
      return Promise.resolve({ ok: true });
    });
  }

  const posts = (mock) => mock.mock.calls.filter(([, method]) => method && method !== 'GET');
  /** Le temps d'un double appui passé, le plateau armé reçoit le toucher. */
  const viser = () => act(() => new Promise((r) => setTimeout(r, DOUBLE_APPUI_MS + 20)));

  beforeEach(() => {
    apiGlMock.mockReset();
    apiCompteMock.mockReset();
    boardMock.mockReset();
    journalMock.mockReset();
    resetGlTenirOluCache();
    glOverlayQueue.reset();
    sessionStorage.clear();
    compteSession.current = { token: 'jeton-prof', auth: { userType: 'gl_admin' } };
  });

  test('le plateau entier se touche : la commande est le premier étage de la colonne (projection-4)', async () => {
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await screen.findByRole('button', { name: 'Lancer les dés' });
    // Plus de variante de grille pilotée : la commande ne pousse jamais le plateau.
    expect(screen.getByTestId('gl-projection')).not.toHaveClass('gl-projection--pilotee');
    const cellule = screen.getByTestId('gl-projection-pilotage');
    expect(screen.getByTestId('gl-projection-cote').firstElementChild).toBe(cellule);
    expect(within(cellule).getByTestId('gl-projection-commande')).toBeTruthy();
    expect(
      within(screen.getByTestId('gl-projection-board')).queryByTestId('gl-projection-commande'),
    ).toBeNull();
    expect(cellule).not.toHaveClass('gl-projection__pilotage--question');
  });

  test('une page trouvée par les Gnomes : touchée, une Licorne la lit, sa question en plein écran (projection-3)', async () => {
    const carnet = {
      tenues: 0,
      total: 1,
      empreintes: [],
      kraa: null,
      pages: [
        {
          zoneKey: 'cz-1',
          etat: 'trouvee',
          titre: 'La source',
          attendUnLecteur: true,
          trouveePar: { id: 5, name: 'Gnomes B', type: 'gnome' },
        },
      ],
    };
    partie({
      tour: leTour({ aLance: true }),
      carnet,
      ouvrirPage: {
        zoneKey: 'cz-1',
        etat: 'trouvee',
        peutTenir: true,
        feuillet: { titre: 'La source', texte: 'Une source.' },
        question: {
          presentationToken: 'pl',
          questionCode: 'L1',
          question: 'Que garde la source ?',
          choices: [
            { id: 0, text: 'Une eau claire' },
            { id: 1, text: 'Un caillou' },
          ],
        },
      },
    });
    render(<GLProjectionView gameId={9} token="t" />);
    const aLire = await screen.findByTestId('gl-projection-page-a-lire');
    // Dans la bande sous le plateau, touchable au tableau.
    expect(
      within(screen.getByTestId('gl-projection-sous')).getByTestId('gl-projection-page-a-lire'),
    ).toBe(aLire);
    expect(screen.getAllByTestId('gl-projection-pages-en-attente')).toHaveLength(1);
    fireEvent.click(aLire);
    const lecteurs = screen.getByTestId('gl-projection-lecteurs');
    expect(
      within(lecteurs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Licornes A']);
    fireEvent.click(within(lecteurs).getByRole('button', { name: 'Licornes A' }));
    await screen.findByTestId('gl-projection-commande-lecture');
    const ouvertures = posts(apiCompteMock).filter(([path]) => path.includes('/ouvrir'));
    expect(ouvertures[0][0]).toBe('/api/gl/games/9/chasse/pages/cz-1/ouvrir');
    expect(ouvertures[0][2]).toEqual({ teamId: 3 });
    expect(screen.getByTestId('gl-projection-board')).toHaveClass('is-question-ouverte');
    // L'équipe qui joue lit elle-même : le bandeau lui dit de répondre, pas de fouiller.
    expect(screen.getByTestId('gl-projection-action')).toHaveTextContent(
      'Licornes A : répondez à la question',
    );
  });

  test('« Lire une page » : une seule page s’ouvre aussitôt, pour l’équipe active', async () => {
    partie({
      tour: leTour({ aLance: true }),
      carnet: {
        tenues: 0,
        total: 2,
        empreintes: [],
        kraa: null,
        pages: [
          {
            zoneKey: 'cz-1',
            etat: 'trouvee',
            titre: 'La source',
            attendUnLecteur: true,
            trouveePar: { id: 5, name: 'Gnomes B', type: 'gnome' },
          },
          {
            zoneKey: 'cz-2',
            etat: 'trouvee',
            titre: 'Le gué',
            attendUnLecteur: true,
            trouveePar: { id: 3, name: 'Licornes A', type: 'unicorn' },
          },
        ],
      },
      ouvrirPage: { zoneKey: 'cz-1', etat: 'trouvee', peutTenir: false, feuillet: null },
    });
    render(<GLProjectionView gameId={9} token="t" />);
    // Deux pages attendent, une seule est pour les Licornes.
    const lire = await screen.findByRole('button', { name: /^Lire une page/ });
    expect(lire).toHaveTextContent('1 page');
    fireEvent.click(lire);
    await waitFor(() =>
      expect(
        posts(apiCompteMock).filter(([path]) => path.endsWith('/chasse/pages/cz-1/ouvrir')),
      ).toHaveLength(1),
    );
    expect(screen.queryByTestId('gl-projection-lecteurs')).toBeNull();
  });

  describe('la bêtise du jour d’Olu (projection-3)', () => {
    const oluErreur = { texte: 'Les champignons sont des plantes.', correction: '' };

    test('pilotée : « Qui l’a trouvée ? », une équipe par bouton ; un toucher la désigne', async () => {
      partie({ tour: leTour({ round: { oluErreur } }) });
      render(<GLProjectionView gameId={9} token="t" />);
      const bloc = await screen.findByTestId('gl-projection-olu-designer');
      expect(bloc).toHaveTextContent("Qui l'a trouvée ?");
      // Sous la bulle d'Olu, sous le plateau (projection-4).
      expect(screen.getByTestId('gl-projection-sous').contains(bloc)).toBe(true);
      expect(
        within(bloc)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Licornes A', 'Gnomes B']);
      fireEvent.click(within(bloc).getByRole('button', { name: 'Gnomes B' }));
      await waitFor(() =>
        expect(
          posts(apiCompteMock).filter(([path]) => path.endsWith('/tenir/tour/olu-corrige')),
        ).toHaveLength(1),
      );
      const [[, , corps]] = posts(apiCompteMock).filter(([path]) =>
        path.endsWith('/tenir/tour/olu-corrige'),
      );
      expect(corps).toEqual({ teamId: 5 });
    });

    test('pendant l’ouverture aussi, et sur les tablettes', async () => {
      partie({ tour: leTour({ phase: 'ouverture', surface: 'tablette', round: { oluErreur } }) });
      render(<GLProjectionView gameId={9} token="t" />);
      expect(await screen.findByTestId('gl-projection-olu-designer')).toBeTruthy();
    });

    test('lecture seule : la bêtise dans la bulle d’Olu, sans bouton', async () => {
      compteSession.current = null;
      partie({ tour: leTour({ round: { oluErreur } }) });
      render(<GLProjectionView gameId={9} token="t" />);
      const olu = await screen.findByTestId('gl-projection-olu-bulle');
      await act(async () => {});
      expect(within(olu).getByTestId('gl-olu-betise-texte')).toHaveTextContent(oluErreur.texte);
      expect(within(olu).queryByRole('button')).toBeNull();
      expect(screen.queryByTestId('gl-projection-olu-designer')).toBeNull();
    });

    test('désignée : « {équipe} a trouvé : {correction} », plus de bouton', async () => {
      partie({
        tour: leTour({
          round: {
            oluErreur: { texte: oluErreur.texte, correction: 'Ce ne sont pas des plantes.' },
            oluCorrigeTeamId: 5,
          },
        }),
      });
      render(<GLProjectionView gameId={9} token="t" />);
      const correction = await screen.findByTestId('gl-olu-betise-trouvee');
      expect(correction).toHaveTextContent('Gnomes B a trouvé : Ce ne sont pas des plantes.');
      expect(screen.queryByTestId('gl-projection-olu-designer')).toBeNull();
    });
  });

  describe('les gestes du prof, en appui long (projection-3)', () => {
    const tenir = async (bouton) => {
      fireEvent.pointerDown(bouton);
      await act(async () => {
        await new Promise((r) => setTimeout(r, 1050));
      });
      fireEvent.pointerUp(bouton);
    };
    const appelsProf = (fin) => posts(apiCompteMock).filter(([path]) => path.endsWith(fin));

    test('aucun tour : « Ouvrir le tour », tenu une seconde', async () => {
      partie({ tour: { ...leTour(), round: null, roundNumber: 0 } });
      render(<GLProjectionView gameId={9} token="t" />);
      const bouton = await screen.findByRole('button', { name: 'Ouvrir le tour' });
      expect(screen.getByTestId('gl-projection-geste-prof')).toHaveTextContent(
        'Maintenir une seconde',
      );
      fireEvent.click(bouton);
      expect(appelsProf('/tenir/tour/ouvrir')).toHaveLength(0);
      await tenir(bouton);
      await waitFor(() => expect(appelsProf('/tenir/tour/ouvrir')).toHaveLength(1));
    });

    test('ouverture : « À vous de jouer » passe en jeu', async () => {
      partie({ tour: leTour({ phase: 'ouverture' }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await tenir(await screen.findByRole('button', { name: 'À vous de jouer' }));
      await waitFor(() => expect(appelsProf('/tenir/tour/phase')).toHaveLength(1));
      expect(appelsProf('/tenir/tour/phase')[0][2]).toEqual({ phase: 'jeu' });
    });

    test('la dernière équipe a fini : « Lancer le dé gris », faces tirées par le serveur', async () => {
      const tour = leTour({ aLance: true, round: { ordre: [5, 3] } });
      tour.teams[0].fouilles = { quota: 2, utilisees: 2, restantes: 0 };
      partie({ tour });
      render(<GLProjectionView gameId={9} token="t" />);
      expect(screen.queryByRole('button', { name: 'Lancer le dé gris' })).toBeNull();
      fireEvent.click(await screen.findByRole('button', { name: 'Nous avons fini' }));
      await tenir(await screen.findByRole('button', { name: 'Lancer le dé gris' }));
      await waitFor(() => expect(appelsProf('/tenir/tour/phase')).toHaveLength(1));
      expect(appelsProf('/tenir/tour/phase')[0][2]).toEqual({
        phase: 'souffle',
        faces: null,
        dort: false,
      });
      expect(appelsProf('/tenir/tour/equipe-suivante')).toHaveLength(0);
    });

    // Panne du 31/12/2026 : aux séances 1 et 2, rien ne finissait le tour à la projection.
    test('voile encore fermé : « Passer à la suite », sans dé gris', async () => {
      const tour = leTour({ aLance: true, round: { ordre: [5, 3], souffle: { ferme: true } } });
      tour.teams[0].fouilles = { quota: 2, utilisees: 2, restantes: 0 };
      partie({ tour });
      render(<GLProjectionView gameId={9} token="t" />);
      fireEvent.click(await screen.findByRole('button', { name: 'Nous avons fini' }));
      expect(screen.queryByRole('button', { name: 'Lancer le dé gris' })).toBeNull();
      await tenir(await screen.findByRole('button', { name: 'Passer à la suite' }));
      await waitFor(() => expect(appelsProf('/tenir/tour/phase')).toHaveLength(1));
      expect(appelsProf('/tenir/tour/phase')[0][2]).toEqual({ phase: 'souffle', dort: true });
    });

    test('après le voile : « Clore le tour »', async () => {
      partie({ tour: leTour({ phase: 'souffle' }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await tenir(await screen.findByRole('button', { name: 'Clore le tour' }));
      await waitFor(() => expect(appelsProf('/tenir/tour/phase')).toHaveLength(1));
      expect(appelsProf('/tenir/tour/phase')[0][2]).toEqual({ phase: 'clos' });
    });

    test('tour clos : « Ouvrir le tour » sur la carte « À la prochaine séance »', async () => {
      partie({ tour: leTour({ phase: 'clos' }) });
      render(<GLProjectionView gameId={9} token="t" />);
      const carte = await screen.findByTestId('gl-projection-accroche');
      expect(await within(carte).findByRole('button', { name: 'Ouvrir le tour' })).toBeTruthy();
    });

    test('lecture seule : aucun geste du prof', async () => {
      compteSession.current = null;
      partie({ tour: leTour({ phase: 'ouverture' }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
      await act(async () => {});
      expect(screen.queryByTestId('gl-projection-geste-prof')).toBeNull();
    });
  });

  describe('le sablier du tour, depuis l’onglet piloté (projection-3)', () => {
    const avecSablier = (auto) => ({
      ...leTour({ aLance: true }),
      sablier: { phase: { secondes: 60, restantSecondes: 0, enPause: false, auto } },
    });
    const passages = () =>
      posts(apiCompteMock).filter(([path]) => path.endsWith('/tenir/tour/phase'));

    test('réglage allumé : à la fin du sablier, le souffle, une seule fois', async () => {
      partie({ tour: avecSablier(true) });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-sablier-phase');
      await waitFor(() => expect(passages()).toHaveLength(1));
      expect(passages()[0][2]).toEqual({ phase: 'souffle' });
      // Le refus du second passage (console ouverte) ne se dit pas.
      expect(screen.queryByTestId('gl-projection-prof-message')).toBeNull();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 600));
      });
      expect(passages()).toHaveLength(1);
    });

    test('réglage éteint : rien', async () => {
      partie({ tour: avecSablier(false) });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-sablier-phase');
      await act(async () => {});
      expect(passages()).toHaveLength(0);
    });

    test('lecture seule : rien', async () => {
      compteSession.current = null;
      partie({ tour: avecSablier(true) });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByTestId('gl-sablier-phase');
      await act(async () => {});
      expect(apiCompteMock).not.toHaveBeenCalled();
    });
  });

  test('les dés dans l’ordre : les dés, puis le pion, puis le geste suivant ; Olu se tait (DEC-130)', async () => {
    partie();
    // Après le jet : l'évènement des dés et l'équipe sur sa nouvelle case arrivent ensemble.
    let lance = false;
    const etatApres = {
      game: { id: 9, name: 'Classe 6e', chapter_plateau_number: 1 },
      markers: [
        { id: 1, x_pct: 5, y_pct: 20, order_index: 0, event_type: 'start' },
        { id: 2, x_pct: 15, y_pct: 20, order_index: 1, event_type: 'question' },
      ],
      teams: [
        { id: 3, name: 'Licornes A', type: 'unicorn', position_marker_id: 2 },
        { id: 5, name: 'Gnomes B', type: 'gnome', position_marker_id: 2 },
      ],
      events: [
        {
          id: 10,
          teamId: 3,
          eventType: 'dice_roll',
          payload: { faces: [1], total: 1, mode: 'serveur', unDe: true },
          createdAt: new Date().toISOString(),
        },
      ],
      tenir: { state: { voilePosition: -1 } },
    };
    const lireAvant = apiGlMock.getMockImplementation();
    apiGlMock.mockImplementation((path) => {
      if (lance && path === '/api/gl/games/9') return Promise.resolve(etatApres);
      if (lance && path === '/api/gl/games/9/tenir/tour')
        return Promise.resolve(leTour({ aLance: true }));
      return lireAvant(path);
    });
    const compteAvant = apiCompteMock.getMockImplementation();
    apiCompteMock.mockImplementation((path, method = 'GET') => {
      if (method === 'POST' && path.endsWith('/tenir/lancer')) {
        lance = true;
        return Promise.resolve({ ok: true, mode: 'serveur', total: 1 });
      }
      if (lance && method === 'GET' && path.endsWith('/tenir/tour')) {
        return Promise.resolve(leTour({ aLance: true }));
      }
      return compteAvant(path, method);
    });
    render(<GLProjectionView gameId={9} token="t" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Lancer les dés' }));
    const position = () =>
      boardMock.mock.calls.at(-1)[0].teams.find((t) => Number(t.id) === 3).position_marker_id;
    await screen.findByTestId('gl-projection-des');
    // Les dés roulent : le pion n'a pas bougé, aucun geste suivant.
    expect(position()).toBe(1);
    expect(screen.queryByRole('button', { name: /Fouiller/ })).toBeNull();
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    // Les dés posés : le pion avance, puis seulement « Fouiller ».
    await waitFor(() => expect(position()).toBe(2), { timeout: 6000 });
    expect(await screen.findByRole('button', { name: /Fouiller/ }, { timeout: 4000 })).toBeTruthy();
  }, 15000);

  // Le grand plateau (30/12/2026) : d'office pendant la fouille et le déplacement, fixé d'un clic.
  describe('le grand plateau', () => {
    const racine = () => screen.getByTestId('gl-projection');
    const cellule = () => screen.getByTestId('gl-projection-board');
    const fouiller = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /Fouiller/ }));
      await waitFor(() => expect(racine()).toHaveAttribute('data-grand', 'fouille'));
    };

    test('un clic l’agrandit, un second le rend ; le plateau n’est jamais remonté', async () => {
      partie({ tour: leTour({ aLance: true }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByRole('button', { name: /Fouiller/ });
      const plateau = screen.getByTestId('stub-board');
      expect(racine()).not.toHaveAttribute('data-grand');
      fireEvent.click(cellule());
      expect(racine()).toHaveAttribute('data-grand', 'fixe');
      expect(racine()).toHaveClass('gl-projection--grand');
      expect(racine()).not.toHaveClass('gl-projection--grand-bande');
      // Les gestes de l'équipe restent là, tout de suite.
      expect(screen.getByRole('button', { name: /Fouiller/ })).toBeEnabled();
      fireEvent.click(cellule());
      expect(racine()).not.toHaveAttribute('data-grand');
      // Le bouton du bandeau et Échap font la même chose.
      fireEvent.click(screen.getByRole('button', { name: 'Agrandir la carte' }));
      expect(racine()).toHaveAttribute('data-grand', 'fixe');
      expect(screen.getByRole('button', { name: 'Réduire la carte' })).toBeTruthy();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(racine()).not.toHaveAttribute('data-grand');
      expect(screen.getByTestId('stub-board')).toBe(plateau);
    });

    test('la fouille l’agrandit, les indices en bande basse ; son clic fouille, il ne réduit pas', async () => {
      partie({ tour: leTour({ aLance: true }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await fouiller();
      expect(racine()).toHaveClass('gl-projection--grand-armee');
      // Le bouton suit la commande, dans la bande basse ; il n'y en a jamais deux.
      expect(screen.getAllByTestId('gl-projection-agrandir')).toHaveLength(1);
      fireEvent.click(cellule());
      expect(racine()).toHaveAttribute('data-grand', 'fouille');
      // « Arrêter de fouiller » : retour aussitôt.
      fireEvent.click(screen.getByRole('button', { name: 'Arrêter de fouiller' }));
      await waitFor(() => expect(racine()).not.toHaveAttribute('data-grand'));
    });

    test('après la fouille, le temps de lire le verdict, puis retour ; un second appui ne fixe rien', async () => {
      partie({ tour: leTour({ aLance: true }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await fouiller();
      await viser();
      vi.useFakeTimers();
      try {
        await act(async () => {
          await boardMock.mock.calls.at(-1)[0].onFouille({ x: 0.4, y: 0.5 });
        });
        expect(cellule()).not.toHaveClass('is-armee');
        expect(racine()).toHaveAttribute('data-grand', 'fouille');
        fireEvent.click(cellule());
        expect(racine()).toHaveAttribute('data-grand', 'fouille');
        // La commande tient sur une ligne : le verdict en mots se lit dans la bande.
        expect(screen.getByTestId('gl-projection-retour').textContent).toMatch(/froid/i);
        act(() => vi.advanceTimersByTime(4600));
        expect(racine()).not.toHaveAttribute('data-grand');
      } finally {
        vi.useRealTimers();
      }
    });

    test('rendu pendant une fouille : plus d’agrandissement d’office avant la main suivante', async () => {
      partie({ tour: leTour({ aLance: true }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await fouiller();
      fireEvent.click(screen.getByRole('button', { name: 'Réduire la carte' }));
      expect(racine()).not.toHaveAttribute('data-grand');
      // La fouille reste armée : rien n'est perdu.
      expect(cellule()).toHaveClass('is-armee');
    });

    test('une surcouche rend aussitôt la mise en page ; le plateau fixé revient après elle', async () => {
      partie({ tour: leTour({ aLance: true }) });
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByRole('button', { name: /Fouiller/ });
      fireEvent.click(cellule());
      let place;
      act(() => {
        place = glOverlayQueue.request('peripetie');
      });
      expect(racine()).not.toHaveAttribute('data-grand');
      expect(racine()).not.toHaveClass('gl-projection--grand');
      act(() => glOverlayQueue.release(place));
      expect(racine()).toHaveAttribute('data-grand', 'fixe');
    });

    test('rechargée : rien ne se rejoue, rien ne reste fixé', async () => {
      const deplacement = {
        id: 40,
        teamId: 3,
        eventType: 'move',
        payload: { markerId: 2, bonus: true },
        createdAt: new Date().toISOString(),
      };
      partie({ tour: leTour({ aLance: true }), events: [deplacement] });
      const { unmount } = render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByRole('button', { name: /Fouiller/ });
      expect(racine()).not.toHaveAttribute('data-grand');
      fireEvent.click(cellule());
      expect(racine()).toHaveAttribute('data-grand', 'fixe');
      unmount();
      render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByRole('button', { name: /Fouiller/ });
      expect(racine()).not.toHaveAttribute('data-grand');
    });

    test('un sort déplace l’équipe active : en grand, puis retour ; une autre équipe : rien', async () => {
      const etat = { tour: leTour({ aLance: true }), events: [] };
      partie(etat);
      const { rerender } = render(<GLProjectionView gameId={9} token="t" />);
      await screen.findByRole('button', { name: /Fouiller/ });
      const move = (id, teamId) => ({
        id,
        teamId,
        eventType: 'move',
        payload: { markerId: 2, spell: 'SL037' },
        createdAt: new Date().toISOString(),
      });
      partie({ ...etat, events: [move(50, 5)] });
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      await act(async () => {});
      expect(racine()).not.toHaveAttribute('data-grand');
      partie({ ...etat, events: [move(50, 5), move(51, 3)] });
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={2} />);
      await waitFor(() => expect(racine()).toHaveAttribute('data-grand', 'deplacement'));
      await waitFor(() => expect(racine()).not.toHaveAttribute('data-grand'), { timeout: 4000 });
    });

    test('le plein écran du navigateur : proposé s’il existe, un refus ne dit rien, sa sortie rend le plateau', async () => {
      const demander = vi.fn(() => Promise.reject(new TypeError('refusé')));
      Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
      document.documentElement.requestFullscreen = demander;
      try {
        partie({ tour: leTour({ aLance: true }) });
        render(<GLProjectionView gameId={9} token="t" />);
        await screen.findByRole('button', { name: /Fouiller/ });
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Plein écran' }));
        });
        expect(demander).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('alert')).toBeNull();
        fireEvent.click(cellule());
        expect(racine()).toHaveAttribute('data-grand', 'fixe');
        act(() => {
          document.dispatchEvent(new Event('fullscreenchange'));
        });
        expect(racine()).not.toHaveAttribute('data-grand');
      } finally {
        delete document.fullscreenEnabled;
        delete document.documentElement.requestFullscreen;
      }
    });
  });

  test('la phase change pendant que l’oiseau trouve : sa question ne s’ouvre jamais ensuite', async () => {
    const anims = brancherLesAnimations();
    partie({ tour: leTour({ aLance: true }) });
    const { rerender } = render(<GLProjectionView gameId={9} token="t" refreshKey={0} />);
    fireEvent.click(await screen.findByRole('button', { name: /Fouiller/ }));
    await waitFor(() => expect(boardMock.mock.calls.at(-1)[0].fouilleMode).toBe(true));
    await viser();
    const lecture = apiCompteMock.getMockImplementation();
    apiCompteMock.mockImplementation((path, method = 'GET') =>
      String(path).endsWith('/chasse/fouiller')
        ? Promise.resolve({
            verdict: 'zone',
            zoneKey: 'z1',
            kraa: { x: 0.4, y: 0.5, etat: 'zone', at: '2026-12-31T10:00:00Z' },
            question: { questionCode: 'Q1', question: 'Qui ?', choices: [{ id: 'a', text: 'A' }] },
          })
        : lecture(path, method),
    );
    vi.useFakeTimers();
    try {
      await act(async () => {
        await boardMock.mock.calls.at(-1)[0].onFouille({ x: 0.4, y: 0.5 });
      });
      const commande = () => screen.queryByTestId('gl-projection-commande');
      expect(commande()).toHaveAttribute('data-geste', 'trouvaille');
      // Le sablier passe au souffle, puis un nouveau jeu s'ouvre : rien ne ressort.
      partie({ tour: leTour({ aLance: true, phase: 'souffle' }) });
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={1} />);
      await act(async () => vi.advanceTimersByTime(3000));
      partie({ tour: leTour({ aLance: true }) });
      rerender(<GLProjectionView gameId={9} token="t" refreshKey={2} />);
      await act(async () => vi.advanceTimersByTime(3000));
      expect(commande()).not.toBeNull();
      expect(screen.queryByTestId('gl-tenir-question')).toBeNull();
    } finally {
      vi.useRealTimers();
      anims.debrancher();
    }
  });

  test('interrupteur éteint : ni cellule de commande, ni grille pilotée', async () => {
    sessionStorage.setItem('gl_projection_pilote_9', '0');
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await screen.findByTestId('gl-projection-interrupteur');
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-pilotage')).toBeNull();
    expect(screen.getByTestId('gl-projection')).not.toHaveClass('gl-projection--pilotee');
  });

  test('sans compte du prof : ni interrupteur, ni geste, et le plateau ne se touche pas', async () => {
    compteSession.current = null;
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-interrupteur')).toBeNull();
    expect(screen.queryByTestId('gl-projection-commande')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lancer les dés' })).toBeNull();
    expect(apiCompteMock).not.toHaveBeenCalled();
    expect(boardMock.mock.calls.at(-1)[0].onFouille).toBeUndefined();
  });

  test('compte d’élève dans ce navigateur : lecture seule', async () => {
    compteSession.current = { token: 'eleve', auth: { userType: 'gl_player', userId: '4' } };
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-interrupteur')).toBeNull();
    expect(screen.queryByTestId('gl-projection-commande')).toBeNull();
    expect(apiCompteMock).not.toHaveBeenCalled();
  });

  test('compte du prof : l’interrupteur, puis « Lancer les dés » pour l’équipe active, avec son compte', async () => {
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    const interrupteur = await screen.findByTestId('gl-projection-interrupteur');
    expect(interrupteur).toHaveAttribute('aria-checked', 'true');
    expect(interrupteur).toHaveTextContent('Les élèves jouent au tableau');
    const lancer = await screen.findByRole('button', { name: 'Lancer les dés' });
    await act(async () => {
      fireEvent.click(lancer);
    });
    await waitFor(() =>
      expect(
        posts(apiCompteMock).filter(([p]) => p === '/api/gl/games/9/tenir/lancer'),
      ).toHaveLength(1),
    );
    expect(posts(apiCompteMock).find(([p]) => p.endsWith('/tenir/lancer'))[2]).toEqual({
      mode: 'serveur',
      teamId: 3,
    });
    // Jamais avec le jeton de la projection.
    expect(posts(apiGlMock)).toHaveLength(0);
    expect(findForbiddenString(screen.getByTestId('gl-projection').textContent)).toBe(null);
  });

  test('l’interrupteur éteint : plus de geste ; le choix est gardé dans l’onglet', async () => {
    partie();
    render(<GLProjectionView gameId={9} token="t" />);
    await screen.findByRole('button', { name: 'Lancer les dés' });
    fireEvent.click(screen.getByTestId('gl-projection-interrupteur'));
    expect(screen.getByTestId('gl-projection-interrupteur')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.queryByTestId('gl-projection-commande')).toBeNull();
    expect(sessionStorage.getItem('gl_projection_pilote_9')).toBe('0');
  });

  test('surface « Tablettes » : l’interrupteur reste, aucun geste', async () => {
    partie({ tour: leTour({ surface: 'tablette' }) });
    render(<GLProjectionView gameId={9} token="t" />);
    await screen.findByTestId('gl-projection-interrupteur');
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-commande')).toBeNull();
  });

  test('« Fouiller » arme le plateau de la projection ; son toucher fouille pour l’équipe active', async () => {
    partie({ tour: leTour({ aLance: true }) });
    render(<GLProjectionView gameId={9} token="t" />);
    const fouiller = await screen.findByRole('button', { name: /Fouiller/ });
    expect(boardMock.mock.calls.at(-1)[0].fouilleMode).toBe(false);
    act(() => {
      fireEvent.click(fouiller);
    });
    await waitFor(() => expect(boardMock.mock.calls.at(-1)[0].fouilleMode).toBe(true));
    expect(screen.getByTestId('gl-projection-board')).toHaveClass('is-armee');
    expect(screen.getByTestId('gl-projection-board')).toHaveAttribute('data-armee', 'fouille');
    await viser();
    const { onFouille } = boardMock.mock.calls.at(-1)[0];
    // Double toucher : une seule fouille.
    await act(async () => {
      onFouille({ x: 0.4, y: 0.5 });
      onFouille({ x: 0.4, y: 0.5 });
    });
    const fouilles = posts(apiCompteMock).filter(([p]) => p.endsWith('/chasse/fouiller'));
    expect(fouilles).toHaveLength(1);
    expect(fouilles[0][2]).toEqual({ x: 0.4, y: 0.5, teamId: 3 });
    await waitFor(() =>
      expect(screen.getByTestId('gl-projection-board')).not.toHaveClass('is-armee'),
    );
  });

  // Panne du 31/12/2026 : un double appui sur « Fouiller » fouillait sous le bouton.
  test('un double appui sur « Fouiller » ne coûte pas une fouille', async () => {
    partie({ tour: leTour({ aLance: true }) });
    render(<GLProjectionView gameId={9} token="t" />);
    fireEvent.click(await screen.findByRole('button', { name: /Fouiller/ }));
    await waitFor(() => expect(boardMock.mock.calls.at(-1)[0].fouilleMode).toBe(true));
    await act(async () => boardMock.mock.calls.at(-1)[0].onFouille({ x: 0.9, y: 0.05 }));
    const fouilles = () =>
      posts(apiCompteMock).filter(([p]) => p.endsWith('/chasse/fouiller')).length;
    expect(fouilles()).toBe(0);
    // Le plateau reste armé : le toucher suivant fouille.
    expect(screen.getByTestId('gl-projection-board')).toHaveClass('is-armee');
    await viser();
    await act(async () => boardMock.mock.calls.at(-1)[0].onFouille({ x: 0.4, y: 0.5 }));
    expect(fouilles()).toBe(1);
  });

  test('après une fouille, le bouton et la pastille disent le même nombre, sans attendre la relecture', async () => {
    partie({ tour: leTour({ aLance: true }) });
    const lecture = apiCompteMock.getMockImplementation();
    apiCompteMock.mockImplementation((path, method = 'GET') =>
      String(path).endsWith('/chasse/fouiller')
        ? Promise.resolve({
            verdict: 'froid',
            zoneKey: null,
            question: null,
            fouilles: { quota: 2, utilisees: 1, restantes: 1 },
          })
        : lecture(path, method),
    );
    render(<GLProjectionView gameId={9} token="t" />);
    fireEvent.click(await screen.findByRole('button', { name: /Fouiller/ }));
    await waitFor(() => expect(boardMock.mock.calls.at(-1)[0].fouilleMode).toBe(true));
    await viser();
    // Le réseau traîne : aucune relecture n'arrive après la fouille.
    apiGlMock.mockImplementation(() => new Promise(() => {}));
    const compte = apiCompteMock.getMockImplementation();
    apiCompteMock.mockImplementation((path, method = 'GET') =>
      method === 'GET' ? new Promise(() => {}) : compte(path, method),
    );
    await act(async () => {
      boardMock.mock.calls.at(-1)[0].onFouille({ x: 0.4, y: 0.5 });
    });
    expect(await screen.findByRole('button', { name: /Fouiller/ })).toHaveTextContent('1 fouille');
    expect(screen.getByText('1 fouille restante')).toBeTruthy();
  });

  // `DEC-191` : au tableau, pendant la fouille de l'équipe active, les indices servis près de son
  // pion, dans la bande sous le plateau ; ils partent avec la fin de la fouille.
  test('au tableau, pendant la fouille : les indices près du pion, sans numéro ; partis à la fin de la fouille', async () => {
    const carnet = {
      tenues: 0,
      total: 3,
      pages: [
        { zoneKey: 'z1', indice: 'Sous la grande pierre plate.', etat: 'endormie' },
        { zoneKey: 'z2', indice: 'Là où l’eau chante.', etat: 'trouvee' },
        { zoneKey: 'z3', indice: 'Au pied du baobab.', etat: 'revelee' },
        { zoneKey: 'z4', indice: 'Loin, tout au nord.', etat: 'endormie' },
      ],
      indicesProches: ['z3', 'z1'],
      empreintes: [],
      kraa: null,
    };
    partie({ tour: leTour({ aLance: true }), carnet });
    render(<GLProjectionView gameId={9} token="t" />);
    const fouiller = await screen.findByRole('button', { name: /Fouiller/ });
    expect(screen.queryByTestId('gl-projection-indices')).toBeNull();
    act(() => {
      fireEvent.click(fouiller);
    });
    const indices = await screen.findByTestId('gl-projection-indices');
    expect(within(indices).getByRole('heading').textContent).toBe(
      'Deux indices près de votre pion',
    );
    // Dans l'ordre servi, texte entier ; les autres pages qui dorment ne s'y lisent pas.
    expect(
      within(indices)
        .getAllByTestId('gl-projection-indice')
        .map((l) => l.textContent),
    ).toEqual(['Au pied du baobab.', 'Sous la grande pierre plate.']);
    expect(indices.parentElement).toBe(screen.getByTestId('gl-projection-sous'));
    // Aucun polygone, aucune zone, aucun « chaud / froid » de plus.
    expect(boardMock.mock.calls.at(-1)[0].showPlateauZones).toBe(false);
    // « Arrêter de fouiller » : la liste part.
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter de fouiller' }));
    await waitFor(() => expect(screen.queryByTestId('gl-projection-indices')).toBeNull());
  });

  test('surface « Tablettes » : jamais d’indices au tableau (D7)', async () => {
    const carnet = {
      tenues: 0,
      total: 1,
      pages: [{ zoneKey: 'z1', indice: 'Sous la grande pierre plate.', etat: 'endormie' }],
      empreintes: [],
      kraa: null,
    };
    partie({ tour: leTour({ aLance: true, surface: 'tablette' }), carnet });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('stub-board')).toBeTruthy());
    await act(async () => {});
    expect(screen.queryByTestId('gl-projection-indices')).toBeNull();
    expect(screen.getByTestId('gl-projection').textContent).not.toContain('Sous la grande pierre');
  });

  // Lot projection-4, étape 8 (`DEC-141`) : en lecture seule, une question de zone ou de lecture
  // posée sur une tablette floute le plateau, sous une carte neutre — jamais l'énoncé.
  test('lecture seule, question de zone sur une tablette : plateau flouté, carte neutre, jamais l’énoncé', async () => {
    compteSession.current = null;
    const maintenant = Date.now();
    partie({
      tour: leTour({ aLance: true, surface: 'tablette' }),
      events: [
        {
          id: 1,
          eventType: 'tour_ouvert',
          payload: { roundNumber: 2 },
          createdAt: new Date(maintenant - 60000).toISOString(),
        },
        {
          id: 2,
          teamId: 5,
          eventType: 'fouille',
          payload: { verdict: 'zone', zoneKey: 'z1', questionCode: 'GQ-1' },
          createdAt: new Date(maintenant - 2000).toISOString(),
        },
      ],
    });
    render(<GLProjectionView gameId={9} token="t" />);
    const carte = await screen.findByTestId('gl-projection-question-neutre');
    expect(carte).toHaveAttribute('data-kind', 'zone');
    expect(within(carte).getByRole('heading').textContent).toBe('Question de la zone · Gnomes B');
    expect(carte.textContent).toContain(
      "L'équipe répond sur sa tablette. Parlez-en ensemble, puis choisissez.",
    );
    expect(screen.getByTestId('gl-projection-board')).toHaveClass('is-question-ouverte');
    expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-attenue', 'true');
    expect(screen.queryByTestId('gl-projection-question')).toBeNull();
    expect(findForbiddenString(carte.textContent)).toBeNull();
  });

  test('une question présentée par la console : lecture seule, aucun bouton de réponse', async () => {
    const maintenant = Date.now();
    partie({
      tour: leTour({ aLance: true, questionDue: true }),
      events: [
        {
          id: 1,
          eventType: 'tour_ouvert',
          payload: { roundNumber: 2 },
          createdAt: iso(maintenant - 60000),
        },
        {
          id: 2,
          teamId: 3,
          eventType: 'marker_question_presented',
          payload: { markerId: 2, question: 'Qui mange la chenille ?', choices: ['A', 'B'] },
          createdAt: iso(maintenant - 5000),
        },
      ],
    });
    render(<GLProjectionView gameId={9} token="t" />);
    await waitFor(() => expect(screen.getByTestId('gl-projection-question')).toBeTruthy());
    await screen.findByTestId('gl-projection-interrupteur');
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Répondre à la question' })).toBeNull();
    expect(screen.getByTestId('gl-projection-question').querySelector('button, input')).toBeNull();
  });

  test('« Répondre à la question » : la projection présente ; ses choix se touchent, sans doublon en lecture seule', async () => {
    partie({ tour: leTour({ aLance: true, questionDue: true }) });
    apiCompteMock.mockImplementation((path, method = 'GET') => {
      if (method === 'GET' && path.endsWith('/tenir/tour')) {
        return Promise.resolve(leTour({ aLance: true, questionDue: true }));
      }
      if (path.endsWith('/present-question')) {
        return Promise.resolve({
          questionCode: 'Q1',
          presentation: {
            presentationToken: 'p',
            question: 'Qui mange la chenille ?',
            choices: [
              { id: 0, text: 'La mésange' },
              { id: 1, text: 'Le rocher' },
            ],
          },
        });
      }
      return Promise.resolve({ pages: [], empreintes: [] });
    });
    render(<GLProjectionView gameId={9} token="t" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Répondre à la question' }));
    await screen.findByRole('radio', { name: 'La mésange' });
    expect(screen.getByTestId('gl-projection-commande')).toHaveAttribute('data-geste', 'question');
    expect(screen.getByTestId('gl-projection-board')).toHaveClass('is-question-ouverte');
    // La question passe au centre du plateau flouté (projection-3).
    expect(screen.getByTestId('gl-projection-pilotage')).toHaveClass(
      'gl-projection__pilotage--question',
    );
    expect(screen.queryByTestId('gl-projection-question')).toBeNull();
  });

  test('une péripétie au tableau : « On passe » la passe pour l’équipe, avec le compte du prof', async () => {
    const maintenant = Date.now();
    partie({
      tour: leTour({ aLance: true }),
      events: [
        {
          id: 1,
          eventType: 'tour_ouvert',
          payload: { roundNumber: 2 },
          createdAt: iso(maintenant - 60000),
        },
        {
          id: 2,
          teamId: 3,
          eventType: 'peripetie',
          payload: { id: 'per-1', texte: 'Un pont de lianes vous attend.' },
          createdAt: iso(maintenant - 2000),
        },
      ],
    });
    render(<GLProjectionView gameId={9} token="t" />);
    const onPasse = await screen.findByRole('button', { name: 'On passe' });
    await act(async () => {
      fireEvent.click(onPasse);
    });
    await waitFor(() =>
      expect(
        posts(apiCompteMock).filter(([p]) => p.endsWith('/tenir/peripetie/passer')),
      ).toHaveLength(1),
    );
    expect(posts(apiCompteMock).find(([p]) => p.endsWith('/peripetie/passer'))[2]).toEqual({
      id: 'per-1',
      teamId: 3,
    });
  });
});
