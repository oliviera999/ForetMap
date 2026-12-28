import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';

/**
 * Vitrine « Découvrir sans compte » (audit du 14/12/2026) : un tour de « Tenir à deux » joué en
 * local avec les vrais écrans d'équipe. Le plateau (`GLGameBoard`) est remplacé par une sonde qui
 * empile ses props : on vérifie son câblage (présentation `tenir`, table de jeu, vraie mascotte,
 * aucune zone dessinée) et on joue la fouille par son `onFouille`.
 */
const boardProps = [];
vi.mock('../../src/gl/components/GLGameBoard.jsx', () => ({
  GLGameBoard: (props) => {
    boardProps.push(props);
    return <div data-testid="sonde-plateau" />;
  },
}));

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlSession: () => null,
}));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { GLGuestDemoBoard } from '../../src/gl/components/GLGuestDemoBoard.jsx';
import { getRuntimeFeuilletZonesForPlateau } from '../../src/gl/data/glFeuilletZonesBundle.js';

const ZONES = getRuntimeFeuilletZonesForPlateau(1);
const MARKERS = Array.from({ length: 20 }, (_, i) => ({
  id: 100 + i,
  x_pct: 5 + i * 4,
  y_pct: 70,
  event_type: i === 0 ? 'start' : 'behavior',
  label: i === 0 ? 'Départ' : `Case ${i}`,
  order_index: i,
}));
const PACK_GNOME = { id: 'srv-gnome-vitrine', label: 'Gnome', type: 'gnome' };

function feuillet(code, titre) {
  return { feuilletCode: code, titre, displayText: `Texte de ${titre}.` };
}

/** Le chapitre de la visite, tel que `useGlGameRuntime` le passe au plateau. */
const PLATEAU = {
  chapter: { id: 3, slug: 'plateau-un', title: 'Plateau 1', plateau_number: 1 },
  markers: MARKERS,
};
const vitrine = (props) =>
  render(<GLGuestDemoBoard onExitGuest={() => {}} plateauServi={PLATEAU} {...props} />);

function mockApi({ feuillets = 'ok' } = {}) {
  let resoudreFeuillets = null;
  apiGL.mockImplementation(async (path) => {
    if (path === '/api/gl/mascots/affichage') return { mascots: [PACK_GNOME], temoin: null };
    if (path === '/api/gl/lore/demo-feuillets') {
      if (feuillets === 'attente') {
        return new Promise((resolve) => {
          resoudreFeuillets = resolve;
        });
      }
      if (feuillets === 'erreur') throw new Error('indisponible');
      return { items: ZONES.map((z, i) => feuillet(z.feuilletCode, `Page ${i + 1}`)) };
    }
    throw new Error(`appel inattendu : ${path}`);
  });
  return { resoudreFeuillets: (v) => resoudreFeuillets?.(v) };
}

const dernierPlateau = () => boardProps[boardProps.length - 1];

/** Fouille au centre d'une zone (coordonnées 0–1), comme le plateau l'enverrait. */
async function fouillerAuCentre(zone) {
  fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
  await waitFor(() => expect(dernierPlateau().fouilleMode).toBe(true));
  act(() => {
    dernierPlateau().onFouille({ x: zone.centreXp / 100, y: zone.centreYp / 100 });
  });
}

describe('GLGuestDemoBoard — vitrine « Tenir à deux »', () => {
  beforeEach(() => {
    boardProps.length = 0;
    apiGL.mockReset();
  });

  test('rendu type Tenir : bandeau, carte du moment, plateau en présentation tenir', async () => {
    mockApi();
    vitrine();
    expect(screen.getByTestId('gl-tenir-bandeau')).toHaveTextContent('Visiteurs');
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1');
    const carte = screen.getByTestId('gl-tenir-maintenant');
    expect(within(carte).getByText('Gestionnaire, à toi')).toBeInTheDocument();
    expect(carte.querySelector('[data-geste="lancer"]')).toHaveTextContent('Lancer les dés');
    // Plus de dés virtuels du jeu classique (D6, « jusqu'à 5 dés »).
    expect(screen.queryByTestId('gl-guest-demo-dice-fab')).toBeNull();
    expect(screen.queryByText(/jusqu.à 5 dés/)).toBeNull();

    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    const plateau = dernierPlateau();
    expect(plateau.presentation).toBe('tenir');
    expect(plateau.tableDeJeu).toBe(true);
    expect(plateau.tenirLayers).toBeTruthy();
    expect(plateau.showPlateauMarkers).toBe(true);
    // Aucune zone dessinée : ni polygone de page, ni zone à traverser.
    expect(plateau.showPlateauZones).toBeFalsy();
    expect(plateau.feuilletZones ?? []).toHaveLength(0);
    expect(plateau.markerArrivalEnabled).toBe(false);
  });

  test('mascotte : un vrai pack du catalogue de rendu, jamais l’avatar de repli', async () => {
    mockApi();
    vitrine();
    await waitFor(() => expect(dernierPlateau().teams[0].mascot_id).toBe(PACK_GNOME.id));
    expect(apiGL).toHaveBeenCalledWith('/api/gl/mascots/affichage');
    expect(dernierPlateau().teams[0].type).toBe('gnome');
    expect(screen.getByTestId('gl-tenir-equipe')).toHaveAttribute('data-mascotte', PACK_GNOME.id);
  });

  test('jet : deux dés, l’équipe avance de case en case, la carte le dit', async () => {
    mockApi();
    const alea = vi.spyOn(Math, 'random').mockReturnValueOnce(0.4).mockReturnValueOnce(0.6);
    vitrine();
    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    expect(dernierPlateau().teams[0].position_marker_id).toBe(100);
    fireEvent.click(document.querySelector('[data-geste="lancer"]'));
    alea.mockRestore();
    // 0,4 → 3 ; 0,6 → 4 : sept cases.
    expect(screen.getByTestId('gl-tenir-apres-jet')).toHaveTextContent(
      'Les dés font 3 et 4. Vous avancez de 7 cases : Case 7.',
    );
    expect(dernierPlateau().teams[0].position_marker_id).toBe(107);
    expect(dernierPlateau().boardMovement?.isNumberedPath).toBe(true);
    // Le geste suivant : fouiller.
    expect(document.querySelector('[data-geste="fouiller"]')).toHaveTextContent('Fouiller');
  });

  test('page trouvée puis lue : aucun cœur, aucun coût, aucun nom de zone du jeu classique', async () => {
    mockApi();
    vitrine();
    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    await fouillerAuCentre(ZONES[1]);
    expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent('Page trouvée !');
    // Le carnet du plateau : le centre de la page trouvée, jamais son polygone.
    const page = dernierPlateau().tenirLayers.carnet.pages[0];
    expect(page.zoneKey).toBe(ZONES[1].zoneId);
    expect(page.contour).toEqual({ x: ZONES[1].centreXp / 100, y: ZONES[1].centreYp / 100 });
    expect(page.points).toBeUndefined();
    expect(dernierPlateau().tenirLayers.carnet.kraa.etat).toBe('page_trouvee');

    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    fireEvent.click(document.querySelector('[data-geste="lire"]'));
    const dialogue = await screen.findByRole('dialog', { name: 'Page 2' });
    await waitFor(() => expect(dialogue).toHaveTextContent('Texte de Page 2.'));
    // Un visiteur ne garde pas de phrase : une seule sortie, celle du jeu.
    expect(within(dialogue).getByRole('button', { name: 'Revenir au jeu' })).toBeInTheDocument();
    expect(dialogue.querySelector('[data-phrase]')).toBeNull();
    // Garde-fou 5 : une seule monnaie, aucun cœur ; et le texte de zone du jeu classique (titre,
    // bulle) ne s'affiche plus.
    const page2 = document.body.textContent;
    expect(page2).not.toMatch(/c(œ|oe)ur/i);
    expect(page2).not.toContain('❤');
    expect(page2).not.toMatch(/Coût/);
    expect(page2).not.toContain(ZONES[1].titre);
    expect(page2).not.toContain(ZONES[1].popover);
  });

  test('fouille à côté : froid, une plume, la fouille est comptée', async () => {
    mockApi();
    vitrine();
    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    fireEvent.click(document.querySelector('[data-geste="fouiller"]'));
    act(() => {
      dernierPlateau().onFouille({ x: 0.97, y: 0.03 });
    });
    expect(screen.getByTestId('gl-tenir-retour')).toHaveTextContent(
      'Froid : la page dort plus loin.',
    );
    expect(dernierPlateau().tenirLayers.carnet.empreintes).toHaveLength(1);
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    expect(document.querySelector('[data-geste="fouiller"]')).toHaveTextContent('1 fouille');
  });

  test('M4 : « Ouverture de la page… » seul pendant le chargement, jamais avec une erreur', async () => {
    const api = mockApi({ feuillets: 'attente' });
    vitrine();
    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    await fouillerAuCentre(ZONES[0]);
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    fireEvent.click(document.querySelector('[data-geste="lire"]'));
    const dialogue = await screen.findByRole('dialog');
    expect(dialogue).toHaveTextContent('Ouverture de la page…');
    expect(dialogue).not.toHaveTextContent(/indisponible|ne se lit pas/);
    await act(async () => {
      api.resoudreFeuillets({ items: [feuillet(ZONES[0].feuilletCode, 'Premier matin')] });
    });
    await waitFor(() => expect(dialogue).toHaveTextContent('Texte de Premier matin.'));
    expect(dialogue).not.toHaveTextContent('Ouverture de la page…');
  });

  test('M4 : en cas d’échec, l’erreur seule, sans chargement sans fin', async () => {
    mockApi({ feuillets: 'erreur' });
    vitrine();
    await waitFor(() => expect(dernierPlateau().markers).toHaveLength(MARKERS.length));
    await fouillerAuCentre(ZONES[0]);
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    fireEvent.click(document.querySelector('[data-geste="lire"]'));
    const dialogue = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(dialogue).toHaveTextContent('Cette page ne se lit pas pour le moment.'),
    );
    expect(dialogue).not.toHaveTextContent('Ouverture de la page…');
    expect(dialogue).not.toHaveTextContent(/feuillet/i);
  });

  test('chapitre pas encore lu, ou d’un autre plateau : chemin de repli, la vitrine reste jouable', async () => {
    mockApi();
    for (const plateauServi of [
      null,
      { chapter: { slug: 'autre', plateau_number: 2 }, markers: MARKERS },
    ]) {
      const { unmount } = vitrine({ plateauServi });
      const chemin = dernierPlateau().markers;
      expect(chemin.length).toBeGreaterThanOrEqual(2);
      expect(chemin.every((m) => Number(m.id) < 0)).toBe(true);
      expect(document.querySelector('[data-geste="lancer"]')).not.toBeNull();
      unmount();
    }
    // D15 : le jeu a déjà lu les chapitres, la vitrine ne les relit pas.
    expect(apiGL.mock.calls.map(([path]) => path)).not.toContain('/api/gl/chapters');
  });

  /** Trouve et lit les quatre pages. */
  async function lireLesQuatrePages() {
    for (const zone of ZONES) {
      if (!document.querySelector('[data-geste="fouiller"]')) {
        // Fouilles du tour épuisées : on lance, le voile avance, le tour suivant s'ouvre seul.
        const lancer = document.querySelector('[data-geste="lancer"]');
        if (lancer) fireEvent.click(lancer);
        await waitFor(
          () => expect(document.querySelector('[data-geste="fouiller"]')).not.toBeNull(),
          { timeout: 4000 },
        );
      }
      await fouillerAuCentre(zone);
      fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
      fireEvent.click(document.querySelector('[data-geste="lire"]'));
      const dialogue = await screen.findByRole('dialog');
      await waitFor(() => expect(dialogue).toHaveTextContent('Texte de'));
      fireEvent.click(within(dialogue).getAllByRole('button', { name: 'Revenir au jeu' }).at(-1));
    }
    return screen.findByTestId('gl-guest-demo-wall');
  }

  test('O3 : les quatre pages lues, le mur ne propose plus de « Créer un compte »', async () => {
    mockApi();
    const onExitGuest = vi.fn();
    const onClassCode = vi.fn();
    vitrine({ onExitGuest, onClassCode });
    const mur = await lireLesQuatrePages();
    expect(mur).toHaveTextContent('c’est ton prof qui te le donne');
    expect(within(mur).queryByRole('button', { name: 'Créer un compte' })).toBeNull();
    expect(within(mur).queryByRole('button', { name: 'Se connecter' })).toBeNull();
    fireEvent.click(within(mur).getByRole('button', { name: 'Retour à la connexion' }));
    expect(onExitGuest).toHaveBeenCalledTimes(1);
    fireEvent.click(within(mur).getByRole('button', { name: 'J’ai le code de la classe' }));
    expect(onClassCode).toHaveBeenCalledTimes(1);
  }, 20_000);

  test('D1 : le mur prend la place de la carte, reçoit le focus, et « Recommencer » relance', async () => {
    mockApi();
    vitrine();
    const mur = await lireLesQuatrePages();
    // Là où le visiteur vient de toucher, sans la phrase d'une partie en classe.
    expect(screen.getByTestId('gl-tenir-action')).toContainElement(mur);
    expect(document.body).not.toHaveTextContent('Regardez les autres équipes');
    await waitFor(() =>
      expect(within(mur).getByRole('heading', { name: /journal s’interrompt/ })).toHaveFocus(),
    );
    fireEvent.click(within(mur).getByRole('button', { name: 'Recommencer' }));
    expect(screen.queryByTestId('gl-guest-demo-wall')).toBeNull();
    expect(screen.getByTestId('gl-tenir-phase')).toHaveTextContent('Tour 1');
    expect(document.querySelector('[data-geste="lancer"]')).not.toBeNull();
    expect(screen.queryByTestId('gl-guest-demo-relire')).toBeNull();
    expect(screen.getByTestId('gl-tenir-equipe')).toHaveFocus();
  }, 20_000);

  test('D1 : sur une borne, « Recommencer » recharge la page', async () => {
    mockApi();
    const onRestart = vi.fn();
    vitrine({ kioskMode: true, onRestart });
    const mur = await lireLesQuatrePages();
    fireEvent.click(within(mur).getByRole('button', { name: 'Recommencer' }));
    expect(onRestart).toHaveBeenCalledTimes(1);
  }, 20_000);

  test('D13 : fermée avant d’être ouverte, la page reste à lire ; lue, elle se relit', async () => {
    const api = mockApi({ feuillets: 'attente' });
    vitrine();
    await fouillerAuCentre(ZONES[0]);
    fireEvent.click(screen.getByTestId('gl-tenir-continuer'));
    fireEvent.click(document.querySelector('[data-geste="lire"]'));
    const fermer = async () => {
      const dialogue = await screen.findByRole('dialog');
      fireEvent.click(within(dialogue).getAllByRole('button', { name: 'Revenir au jeu' }).at(-1));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await fermer();
    expect(screen.queryByTestId('gl-guest-demo-relire')).toBeNull();
    // Toujours proposée : par le gros bouton ou par une puce.
    expect(document.querySelector('[data-geste="lire"]')).not.toBeNull();

    await act(async () => {
      api.resoudreFeuillets({ items: [feuillet(ZONES[0].feuilletCode, 'Premier matin')] });
    });
    fireEvent.click(document.querySelector('[data-geste="lire"]'));
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveTextContent('Texte de Premier matin.'),
    );
    await fermer();
    expect(document.querySelector('[data-geste="lire"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Premier matin' }));
    expect(await screen.findByRole('dialog', { name: 'Premier matin' })).toBeInTheDocument();
  });

  test('D9 : Olu dit « l’équipe avance », sans accord cassé', async () => {
    mockApi();
    vitrine();
    fireEvent.click(document.querySelector('[data-geste="lancer"]'));
    expect(document.body).toHaveTextContent('Les dés ont parlé : l’équipe avance.');
    expect(document.body).not.toHaveTextContent('Visiteurs avance');
  });
});
