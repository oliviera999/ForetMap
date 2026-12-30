import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

import {
  GLTourProvider,
  GL_SEEN_STORAGE_KEY,
  glTourStorageKeyFor,
  useGLTour,
} from '../../src/gl/context/GLTourContext.jsx';
import { GL_WELCOME_TOUR_KEY } from '../../src/gl/constants/glDiscoveryTour.js';
import { invalidateGlHelpConfigCache } from '../../src/gl/hooks/useGlHelpContent.js';
import { invalidateGlNarratorCache } from '../../src/gl/hooks/useGlNarrator.js';

const NARRATOR = { enabled: true, speakerName: 'OLU', fallbackSilhouette: 'olu', portraits: {} };

function Probe() {
  const tour = useGLTour();
  return (
    <div>
      <div className="gl-main-inner">contenu de l’onglet</div>
      <button
        type="button"
        className="gl-help-btn"
        onClick={() => tour.startTour('maps', { force: true })}
      >
        ?
      </button>
      <span data-testid="has-tour">{String(tour.hasTour('maps'))}</span>
      <span data-testid="has-tour-unknown">{String(tour.hasTour('zzz'))}</span>
    </div>
  );
}

function renderTour(props = {}) {
  return render(
    <GLTourProvider tab="maps" enabled={false} {...props}>
      <Probe />
    </GLTourProvider>,
  );
}

describe('visite guidée GL', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue(NARRATOR);
    invalidateGlNarratorCache();
    invalidateGlHelpConfigCache();
    localStorage.clear();
  });

  test('déclare un parcours pour les onglets qui en ont un', async () => {
    renderTour();
    expect(screen.getByTestId('has-tour').textContent).toBe('true');
    expect(screen.getByTestId('has-tour-unknown').textContent).toBe('false');
  });

  test('ses boutons portent les classes de G&L (les `.btn` de ForetMap n’y sont pas chargées)', async () => {
    renderTour();
    await userEvent.click(screen.getByRole('button', { name: '?' }));
    const carte = await waitFor(() => {
      const el = document.querySelector('.discovery-tour__card');
      expect(el).not.toBeNull();
      return el;
    });
    const boutons = [...carte.querySelectorAll('.discovery-tour__actions button')];
    expect(boutons.length).toBeGreaterThan(0);
    for (const bouton of boutons) {
      expect(bouton).toHaveClass('gl-btn', 'shared-btn');
      expect(bouton).not.toHaveClass('btn');
    }
  });

  test('lancé à la demande, il affiche la bulle signée du narrateur', async () => {
    renderTour();
    await userEvent.click(screen.getByRole('button', { name: '?' }));
    expect(await screen.findByText(/Voilà le monde que ton équipe traverse/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText('OLU')).toBeTruthy());
    expect(document.querySelector('.discovery-tour')).toBeTruthy();
  });

  test('un MJ lit la variante qui lui est destinée', async () => {
    renderTour({ isStaff: true });
    await userEvent.click(screen.getByRole('button', { name: '?' }));
    expect(
      await screen.findByText('Le chemin du chapitre, tel que le voient les équipes.'),
    ).toBeTruthy();
  });

  test('les étapes visant un élément absent sont écartées', async () => {
    // `.gl-help-btn` et `.gl-main-inner` existent ici : les trois étapes du parcours
    // « maps » restent jouables, la progression l'affiche.
    renderTour();
    await userEvent.click(screen.getByRole('button', { name: '?' }));
    expect(await screen.findByText(/Étape 1 \/ 3/)).toBeTruthy();
  });

  test('l’auto-démarrage ne rejoue pas un onglet déjà vu', async () => {
    // L'accueil est marqué vu lui aussi : il passe avant tout parcours d'onglet.
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ welcome: true, maps: true }));
    renderTour({ enabled: true });
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(document.querySelector('.discovery-tour')).toBeNull();
  });

  test('l’auto-démarrage attend que l’aide soit chargée', async () => {
    /*
     * L'étape de relance de tous les parcours vise le bouton « ? », lequel n'est rendu
     * qu'une fois l'aide connue du client. Démarrer avant, c'est perdre cette bulle en
     * silence — et l'onglet étant marqué vu au passage, la perdre pour de bon.
     */
    let releaseHelp = () => {};
    const helpGate = new Promise((resolve) => {
      releaseHelp = () => resolve(NARRATOR);
    });
    apiGLMock.mockImplementation((url) =>
      String(url).includes('/help') ? helpGate : Promise.resolve(NARRATOR),
    );
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ welcome: true }));

    renderTour({ enabled: true });
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(document.querySelector('.discovery-tour')).toBeNull();

    releaseHelp();
    await waitFor(() => expect(document.querySelector('.discovery-tour')).toBeTruthy(), {
      timeout: 2000,
    });
  });

  test('la mémoire GL est distincte de celle de ForetMap', async () => {
    localStorage.setItem(
      'foretmap_discovery_seen_v1',
      JSON.stringify({ welcome: true, maps: true }),
    );
    renderTour({ enabled: true });
    await waitFor(() => expect(document.querySelector('.discovery-tour')).toBeTruthy(), {
      timeout: 2000,
    });
  });
});

describe('accueil GL — OLU se présente à la première connexion', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue(NARRATOR);
    invalidateGlNarratorCache();
    invalidateGlHelpConfigCache();
    localStorage.clear();
  });

  test('à la toute première venue, l’accueil passe avant le parcours de l’onglet', async () => {
    renderTour({ enabled: true });
    expect(await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.queryByText(/Voilà le monde que ton équipe traverse/)).toBeNull();
  });

  test('une fois vu, l’onglet reprend son propre parcours', async () => {
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true }));
    renderTour({ enabled: true });
    expect(
      await screen.findByText(/Voilà le monde que ton équipe traverse/, {}, { timeout: 2000 }),
    ).toBeTruthy();
  });

  test('OLU ne raconte pas le lore : l’accueil renvoie l’histoire au jeu', async () => {
    renderTour({ enabled: true });
    await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 2000 });
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(await screen.findByText(/ce n’est pas la mienne à raconter/)).toBeTruthy();
  });

  test('un invité n’est pas accueilli de force — sa progression est éphémère', async () => {
    renderTour({ enabled: false });
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(document.querySelector('.discovery-tour')).toBeNull();
  });
});

/**
 * Décision I5 de l'addendum 2 (24/11/2026) : la visite d'Olu ne démarre jamais pendant un tour,
 * se ferme au changement d'onglet sans compter comme vue, et ne se relance pas à chaque
 * sous-onglet.
 */
describe('la visite d’Olu se tient (lot ecrans-6.2)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue(NARRATOR);
    invalidateGlNarratorCache();
    invalidateGlHelpConfigCache();
    localStorage.clear();
  });

  function vus() {
    return JSON.parse(localStorage.getItem('gl_discovery_seen_v1') || '{}');
  }

  test('tour ouvert pour l’élève : aucune bulle, et rien n’est marqué vu', async () => {
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true }));
    renderTour({ enabled: true, paused: true });
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(document.querySelector('.discovery-tour')).toBeNull();
    expect(vus().maps).toBeUndefined();
  });

  test('le tour s’ouvre pendant la visite : la bulle se ferme, la visite repartira', async () => {
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true }));
    const { rerender } = renderTour({ enabled: true });
    expect(
      await screen.findByText(/Voilà le monde que ton équipe traverse/, {}, { timeout: 2000 }),
    ).toBeTruthy();
    rerender(
      <GLTourProvider tab="maps" enabled paused>
        <Probe />
      </GLTourProvider>,
    );
    await waitFor(() => expect(document.querySelector('.discovery-tour')).toBeNull());
    await waitFor(() => expect(vus().maps).toBeUndefined());
  });

  test('changement d’onglet : la bulle se ferme, le parcours n’est pas marqué vu', async () => {
    localStorage.setItem('gl_discovery_seen_v1', JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true }));
    const { rerender } = renderTour({ enabled: true });
    expect(
      await screen.findByText(/Voilà le monde que ton équipe traverse/, {}, { timeout: 2000 }),
    ).toBeTruthy();
    rerender(
      <GLTourProvider tab="world" enabled>
        <Probe />
      </GLTourProvider>,
    );
    await waitFor(() =>
      expect(screen.queryByText(/Voilà le monde que ton équipe traverse/)).toBeNull(),
    );
    await waitFor(() => expect(vus().maps).toBeUndefined());
    // De retour sur l'onglet, la visite repart.
    rerender(
      <GLTourProvider tab="maps" enabled>
        <Probe />
      </GLTourProvider>,
    );
    expect(
      await screen.findByText(/Voilà le monde que ton équipe traverse/, {}, { timeout: 2000 }),
    ).toBeTruthy();
    await waitFor(() => expect(vus().maps).toBe(true));
  });

  test('un sous-onglet d’un onglet principal déjà présenté ne lance pas de bulle', async () => {
    // « Écosystèmes » vu : « Biodiversité », du même onglet principal (« La nature »), se tait.
    localStorage.setItem(
      'gl_discovery_seen_v1',
      JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true, ecosystemes: true }),
    );
    render(
      <GLTourProvider tab="biodiversite" enabled>
        <Probe />
      </GLTourProvider>,
    );
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(document.querySelector('.discovery-tour')).toBeNull();
    expect(vus().biodiversite).toBeUndefined();
  });

  test('le « ? » rouvre la visite d’un onglet déjà vu', async () => {
    localStorage.setItem(
      'gl_discovery_seen_v1',
      JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true, maps: true }),
    );
    render(
      <GLTourProvider tab="maps" enabled>
        <Probe />
      </GLTourProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: '?' }));
    expect(await screen.findByText(/Voilà le monde que ton équipe traverse/)).toBeTruthy();
  });
});

/**
 * `DEC-111` (lot compte-1) : le tutoriel d'Olu (« Salut, moi c'est OLU ») se tient une fois par
 * compte — mémoire propre au compte, et commencé, il compte même interrompu (il ne repart plus
 * sur chaque onglet).
 */
describe('le tutoriel d’Olu, une fois par compte (DEC-111)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue(NARRATOR);
    invalidateGlNarratorCache();
    invalidateGlHelpConfigCache();
    localStorage.clear();
  });

  test('la clé de mémoire est propre au compte ; sans identité, celle de l’appareil', () => {
    expect(glTourStorageKeyFor({ userType: 'gl_player', userId: '7' })).toBe(
      'gl_discovery_seen_v1:gl_player:7',
    );
    expect(glTourStorageKeyFor({ userType: 'gl_player', userId: 8 })).toBe(
      'gl_discovery_seen_v1:gl_player:8',
    );
    expect(glTourStorageKeyFor({ userType: 'gl_player' })).toBe(GL_SEEN_STORAGE_KEY);
    expect(glTourStorageKeyFor(null)).toBe(GL_SEEN_STORAGE_KEY);
  });

  test('l’accueil interrompu par un changement d’onglet ne repart pas sur l’onglet suivant', async () => {
    const cle = glTourStorageKeyFor({ userType: 'gl_player', userId: '7' });
    const { rerender } = render(
      <GLTourProvider tab="maps" enabled storageKey={cle}>
        <Probe />
      </GLTourProvider>,
    );
    expect(await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 2000 })).toBeTruthy();
    // Il continue par-dessus l'onglet suivant (bulles centrées, aucun onglet visé)…
    rerender(
      <GLTourProvider tab="world" enabled storageKey={cle}>
        <Probe />
      </GLTourProvider>,
    );
    expect(screen.getByText('Salut, moi c’est OLU')).toBeTruthy();
    // … et il est déjà vu pour ce compte.
    expect(JSON.parse(localStorage.getItem(cle) || '{}')[GL_WELCOME_TOUR_KEY]).toBe(true);
  });

  test('un tour qui s’ouvre ferme l’accueil sans le rendre à rejouer', async () => {
    const cle = glTourStorageKeyFor({ userType: 'gl_player', userId: '7' });
    const { rerender } = render(
      <GLTourProvider tab="maps" enabled storageKey={cle}>
        <Probe />
      </GLTourProvider>,
    );
    expect(await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 2000 })).toBeTruthy();
    rerender(
      <GLTourProvider tab="maps" enabled paused storageKey={cle}>
        <Probe />
      </GLTourProvider>,
    );
    await waitFor(() => expect(document.querySelector('.discovery-tour')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(JSON.parse(localStorage.getItem(cle) || '{}')[GL_WELCOME_TOUR_KEY]).toBe(true);
  });

  test('deux comptes sur un même appareil : chacun est accueilli une fois', async () => {
    const lea = glTourStorageKeyFor({ userType: 'gl_player', userId: '7' });
    const sam = glTourStorageKeyFor({ userType: 'gl_player', userId: '8' });
    localStorage.setItem(lea, JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true, maps: true }));
    render(
      <GLTourProvider tab="maps" enabled storageKey={sam}>
        <Probe />
      </GLTourProvider>,
    );
    expect(await screen.findByText('Salut, moi c’est OLU', {}, { timeout: 2000 })).toBeTruthy();
  });

  test('la mémoire d’avant (appareil) est reprise une fois par le premier compte', async () => {
    localStorage.setItem(
      GL_SEEN_STORAGE_KEY,
      JSON.stringify({ [GL_WELCOME_TOUR_KEY]: true, maps: true }),
    );
    const cle = glTourStorageKeyFor({ userType: 'gl_player', userId: '7' });
    render(
      <GLTourProvider tab="maps" enabled storageKey={cle} legacyStorageKey={GL_SEEN_STORAGE_KEY}>
        <Probe />
      </GLTourProvider>,
    );
    await waitFor(() => expect(apiGLMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(document.querySelector('.discovery-tour')).toBeNull();
    expect(JSON.parse(localStorage.getItem(cle))).toEqual({
      [GL_WELCOME_TOUR_KEY]: true,
      maps: true,
    });
    expect(localStorage.getItem(GL_SEEN_STORAGE_KEY)).toBeNull();
  });

  test('désactivé (tablette d’équipe, invité) : aucun accueil', async () => {
    render(
      <GLTourProvider tab="maps" enabled={false}>
        <Probe />
      </GLTourProvider>,
    );
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.queryByText('Salut, moi c’est OLU')).toBeNull();
  });
});
