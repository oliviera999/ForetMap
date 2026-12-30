import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGL = vi.fn();
// E19 — la clé « niveau déjà vu » est propre au compte : la session simulée porte un userId.
let glSession = { auth: { userId: 42 } };
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => glSession,
}));
const SEEN_KEY = 'gl_voyageur_seen_level:42';
// « Mes badges » (la ligne repliée) a son propre test (GLSeuilBadges.test.jsx) : isolé ici pour
// que la file de réponses `mockResolvedValueOnce` reste celle du Seuil.
vi.mock('../../src/gl/components/GLSeuilBadges.jsx', () => ({
  GLSeuilBadges: ({ ouvrir }) => <div data-testid="stub-gl-rewards" data-ouvrir={ouvrir} />,
}));
// Même raison pour les défis de la Trame (partie « Tenir à deux »).
vi.mock('../../src/gl/components/defis/GLDefisEntree.jsx', () => ({
  GLDefisEntree: () => <div data-testid="stub-gl-defis-entree" />,
}));
// Même raison pour le défi de case à préparer (GLDefisCasePanel.test.jsx).
vi.mock('../../src/gl/components/tenir/GLDefisCasePanel.jsx', () => ({
  GLDefisCasePanel: () => <div data-testid="stub-gl-defis-case" />,
}));

// Même raison pour les pages neuves et la page du soir (GLSeuilPages.test.jsx).
vi.mock('../../src/gl/components/GLSeuilPages.jsx', () => ({
  GLSeuilPages: ({ gameId, teamId }) => (
    <div data-testid="stub-seuil-pages" data-partie={`${gameId}/${teamId}`} />
  ),
}));

// Les marges du copiste ont leur propre test (GLCopisteMarges.test.jsx) : simulées ici pour que
// leur lecture ne prenne pas une réponse dans la file du Seuil. Les deux morceaux gardent une
// trace de ce qu'ils reçoivent, pour vérifier où « Mon sac » les monte.
const useCopisteMarges = vi.fn(() => ({ marges: { compteurs: { notesAllumees: 3 } } }));
vi.mock('../../src/gl/components/GLCopisteMarges.jsx', () => ({
  useCopisteMarges: (...args) => useCopisteMarges(...args),
  GLCopisteMarges: ({ marges }) => (
    <div data-testid="stub-copiste-marges" data-notes={marges?.compteurs?.notesAllumees} />
  ),
  GLCopisteNouvelleNote: ({ marges }) => (
    <div data-testid="stub-copiste-nouvelle-note" data-notes={marges?.compteurs?.notesAllumees} />
  ),
}));

// Même raison pour l'album d'Olu (GLAlbumOlu.test.jsx).
const useAlbumOlu = vi.fn(() => ({ album: { pages: [{ page: 1 }] } }));
vi.mock('../../src/gl/components/GLAlbumOlu.jsx', () => ({
  useAlbumOlu: (...args) => useAlbumOlu(...args),
  GLAlbumOlu: ({ album }) => <div data-testid="stub-album-olu" data-pages={album?.pages?.length} />,
}));

import {
  GLSeuilView,
  buildSeuilSuggestions,
  prochaineOuverture,
} from '../../src/gl/components/GLSeuilView.jsx';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));

function makeView(overrides = {}) {
  return {
    points: 7,
    level: 2,
    stage: { name: 'Pousse', emoji: '🌱' },
    affinity: { key: 'proche', label: 'Regard du proche', emoji: '🍄' },
    levelStart: 5,
    nextLevelAt: 15,
    pointsToNextLevel: 8,
    regards: {
      proche: { points: 6, sources: [{ key: 'species', label: 'Espèces étudiées', count: 6 }] },
      loin: {
        points: 1,
        sources: [{ key: 'feuillets_found', label: 'Pages trouvées', count: 1 }],
      },
    },
    grimoire: [
      {
        code: 'seconde_chance',
        name: 'Seconde chance',
        emoji: '🔁',
        regard: 'proche',
        levelRequired: 2,
        description: 'Lève le délai.',
        unlocked: true,
        charged: true,
        usesCount: 0,
        pointsToRecharge: 0,
      },
      {
        code: 'memoire',
        name: 'Mémoire',
        emoji: '🪶',
        regard: 'loin',
        levelRequired: 3,
        description: 'Rend lisible un feuillet.',
        unlocked: false,
        charged: false,
        usesCount: 0,
        pointsToRecharge: 0,
      },
    ],
    expedition: {
      gameId: 1,
      gameStatus: 'paused',
      chapterTitle: 'Tropiques',
      teamId: 3,
      teamName: 'Les Ronces',
      teamType: 'unicorn',
      mascotId: null,
      teammates: ['Lina', 'Sam'],
    },
    traversees: [
      {
        gameId: 9,
        gameName: 'Partie passée',
        chapterTitle: 'Déserts chauds',
        endedAt: '2026-09-20T10:00:00Z',
        teamName: 'Les Anciens',
        teamType: 'gnome',
        mascotId: null,
        teammates: ['Noé'],
      },
    ],
    gestures: [
      {
        code: 'salut',
        name: 'Saluer',
        emoji: '👋',
        levelRequired: 2,
        unlocked: true,
        bubble: { gnome: 'Bonjour, voyageur !', unicorn: 'Salut à toi, voyageur !' },
      },
      { code: 'danse', name: 'Danser', emoji: '🎶', levelRequired: 6, unlocked: false, bubble: {} },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  apiGL.mockReset();
  useCopisteMarges.mockClear();
  useAlbumOlu.mockClear();
  localStorage.clear();
  glSession = { auth: { userId: 42 } };
});

/** `apres` vient-il après `avant` dans le document ? */
const suit = (avant, apres) =>
  Boolean(avant.compareDocumentPosition(apres) & Node.DOCUMENT_POSITION_FOLLOWING);

/** Une vue de veillée complète, pour l'ordre des blocs. */
function vueLive(overrides = {}) {
  const base = makeView();
  return makeView({
    expedition: { ...base.expedition, gameStatus: 'live', gameId: 1 },
    grimoire: [
      ...base.grimoire,
      {
        code: 'loupe',
        name: 'Loupe',
        emoji: '🔍',
        regard: 'proche',
        levelRequired: 2,
        description: 'Écarte une mauvaise réponse.',
        targetKind: 'qcm',
        unlocked: true,
        charged: true,
      },
    ],
    ...overrides,
  });
}

describe('GLSeuilView — arrivée depuis un avis de la cloche', () => {
  const defiler = vi.fn();
  beforeEach(() => {
    defiler.mockReset();
    Element.prototype.scrollIntoView = function scrollIntoView() {
      defiler(this.id);
    };
  });
  afterEach(() => {
    delete Element.prototype.scrollIntoView;
  });
  const monter = (props) => {
    const onEndroitAtteint = vi.fn();
    render(<GLSeuilView modules={allModules} onEndroitAtteint={onEndroitAtteint} {...props} />);
    return onEndroitAtteint;
  };

  test('« sorts » : descend à « Mes sorts », une fois ; « badges » : confié à la ligne', async () => {
    apiGL.mockResolvedValue(makeView());
    const atteint = monter({ endroit: 'sorts' });
    await waitFor(() => expect(atteint).toHaveBeenCalledTimes(1));
    expect(defiler).toHaveBeenCalledWith('gl-seuil-grimoire');
    expect(screen.getByTestId('stub-gl-rewards')).toHaveAttribute('data-ouvrir', 'false');
    cleanup();
    monter({ endroit: 'badges' });
    expect(await screen.findByTestId('stub-gl-rewards')).toHaveAttribute('data-ouvrir', 'true');
  });

  test('pendant un tour, sac fermé : l’endroit est oublié, rien ne s’ouvrira après', async () => {
    apiGL.mockResolvedValue(vueLive());
    const atteint = monter({ endroit: 'badges', tour: { ouvert: true, gameId: 1 } });
    await waitFor(() => expect(atteint).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('stub-gl-rewards')).toBeNull();
  });
});

describe('GLSeuilView — les pages à la veillée (DEC-180, DEC-185)', () => {
  test('avant « Ce soir, tu peux… », avec la partie de l’élève', async () => {
    apiGL.mockResolvedValueOnce(vueLive());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const pages = await screen.findByTestId('stub-seuil-pages');
    expect(pages.dataset.partie).toMatch(/^1\//);
    expect(suit(pages, screen.getByText('Ce soir, tu peux…'))).toBe(true);
  });

  test('la partie se charge encore (un tour est peut-être ouvert), ou carnet coupé : rien', async () => {
    apiGL.mockResolvedValueOnce(vueLive());
    const { unmount } = render(
      <GLSeuilView modules={allModules} onNavigateTab={() => {}} plateau={null} />,
    );
    await screen.findByText('Ce soir, tu peux…');
    expect(screen.queryByTestId('stub-seuil-pages')).toBeNull();
    unmount();
    apiGL.mockResolvedValueOnce(vueLive());
    render(
      <GLSeuilView
        modules={{ ...allModules, loreCarnetEnabled: false }}
        onNavigateTab={() => {}}
      />,
    );
    await screen.findByText('Ce soir, tu peux…');
    expect(screen.queryByTestId('stub-seuil-pages')).toBeNull();
  });
});

describe('GLSeuilView — deux états, un seul écran (lot ecrans-8)', () => {
  const bourse = { gemmes: 4, coeurs: 3, gemmesSeules: true };

  test('tour ouvert : sac fermé — le sort qui se lance d’ici, la bourse, « Rejoindre le chemin »', async () => {
    const user = userEvent.setup();
    const onNavigateTab = vi.fn();
    apiGL.mockResolvedValueOnce(vueLive());
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={onNavigateTab}
        tour={{ ouvert: true, question: false, gameId: 1 }}
        bourse={bourse}
        sortsDuChapitre={<div data-testid="sorts-du-chapitre" />}
        pagesDeLaCaravane={{ tenues: 2, total: 5 }}
      />,
    );
    const racine = await screen.findByTestId('gl-seuil');
    expect(racine).toHaveAttribute('data-etat', 'ferme');
    expect(racine).toHaveAttribute('data-peuple', 'licorne');
    expect(racine).toHaveClass('gl-table');
    expect(screen.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeInTheDocument();

    // Le sort utilisable à cet instant : Seconde chance (prête, avec son bouton) — ni la Loupe
    // (elle se lance pendant une question), ni un sort fermé.
    const sac = screen.getByTestId('gl-seuil-sac');
    expect(sac.querySelectorAll('.gl-seuil-spell')).toHaveLength(1);
    expect(sac.querySelector('[data-spell="seconde_chance"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Lancer' })).toBeEnabled();
    // L'ordre : la bourse et « Rejoindre le chemin », puis le sort.
    expect(
      screen
        .getByRole('button', { name: 'Rejoindre le chemin' })
        .compareDocumentPosition(sac.querySelector('[data-spell="seconde_chance"]')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Sa bourse (écran personnel) : 4 gemmes, en jeton de verre.
    const bourseAffichee = screen.getByTestId('gl-seuil-bourse');
    expect(bourseAffichee).toHaveTextContent('4');
    expect(bourseAffichee.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();

    // Rien de la veillée : ni Lettre, ni garde-robe, ni marges, ni défis, ni regards, ni badges.
    expect(screen.queryByText('Ce soir, tu peux…')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mon expédition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mes sorts' })).toBeNull();
    for (const id of [
      'stub-copiste-marges',
      'stub-copiste-nouvelle-note',
      'stub-seuil-pages',
      'stub-gl-rewards',
      'stub-gl-defis-case',
      'sorts-du-chapitre',
      'gl-seuil-moi',
      'gl-seuil-prochaine',
      'gl-seuil-lignes',
      'gl-seuil-pages-ligne',
      'gl-seuil-garde-robe',
      'gl-seuil-but',
    ]) {
      expect(screen.queryByTestId(id), id).not.toBeInTheDocument();
    }
    // Un geste fermé est absent, pas grisé.
    expect(document.querySelector('button[disabled], [aria-disabled="true"]')).toBeNull();
    expect(document.querySelector('.is-locked')).toBeNull();
    // Les marges ne se lisent pas pendant le tour.
    expect(useCopisteMarges).toHaveBeenLastCalledWith({ actif: false });
    expect(useAlbumOlu).toHaveBeenLastCalledWith({ actif: false });
    expect(screen.queryByTestId('stub-album-olu')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Rejoindre le chemin' }));
    expect(onNavigateTab).toHaveBeenCalledWith('maps');
  });

  test('pendant le tour, un sort sans cible à cet instant se tait', async () => {
    const vue = vueLive();
    vue.grimoire = vue.grimoire.map((s) =>
      s.code === 'memoire' ? { ...s, unlocked: true, charged: true, aUneCible: false } : s,
    );
    apiGL.mockResolvedValueOnce(vue);
    render(
      <GLSeuilView modules={allModules} tour={{ ouvert: true, question: false, gameId: 1 }} />,
    );
    const sac = await screen.findByTestId('gl-seuil-sac');
    expect(sac.querySelector('[data-spell="memoire"]')).toBeNull();
    expect(sac.querySelector('[data-spell="seconde_chance"]')).not.toBeNull();
  });

  test('question en cours : la Loupe seule', async () => {
    apiGL.mockResolvedValueOnce(vueLive());
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        tour={{ ouvert: true, question: true, gameId: 1 }}
        bourse={bourse}
      />,
    );
    const sac = await screen.findByTestId('gl-seuil-sac');
    expect(screen.getByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ferme');
    expect(sac.querySelectorAll('.gl-seuil-spell')).toHaveLength(1);
    expect(sac.querySelector('[data-spell="loupe"]')).not.toBeNull();
    // Rien d'autre n'est consultable : ni bourse, ni autre sort, ni bouton.
    expect(screen.queryByTestId('gl-seuil-bourse')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('question en cours, Loupe fermée : rien n’est grisé à sa place', async () => {
    const vue = vueLive();
    vue.grimoire = vue.grimoire.map((s) => (s.code === 'loupe' ? { ...s, charged: false } : s));
    apiGL.mockResolvedValueOnce(vue);
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        tour={{ ouvert: true, question: true, gameId: 1 }}
      />,
    );
    const sac = await screen.findByTestId('gl-seuil-sac');
    expect(sac.querySelector('.gl-seuil-spell')).toBeNull();
    expect(document.querySelector('.is-locked')).toBeNull();
  });

  test('partie « en cours » sans tour ouvert : le sac est ouvert, « Ce soir, tu peux… » en tête', async () => {
    apiGL.mockResolvedValueOnce(vueLive());
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        tour={{ ouvert: false, question: false, gameId: 1 }}
        bourse={bourse}
        sortsDuChapitre={<div data-testid="sorts-du-chapitre" />}
        pagesDeLaCaravane={{ tenues: 2, total: 5 }}
      />,
    );
    const racine = await screen.findByTestId('gl-seuil');
    expect(racine).toHaveAttribute('data-etat', 'ouvert');
    expect(screen.queryByTestId('gl-seuil-sac')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rejoindre le chemin' })).toBeInTheDocument();

    // L'ordre du sac ouvert : les trois cartes, puis les deux lignes du bas (`DEC-108`).
    const blocs = [
      screen.getByRole('heading', { name: 'Ce soir, tu peux…' }),
      screen.getByRole('heading', { name: 'Mon expédition' }),
      screen.getByTestId('gl-seuil-moi'),
      screen.getByTestId('gl-seuil-prochaine'),
      screen.getByRole('heading', { name: 'Mes sorts' }),
      // Hors « Tenir à deux » : le grimoire du chapitre reste dans le sac.
      screen.getByTestId('sorts-du-chapitre'),
      screen.getByTestId('stub-copiste-marges'),
      screen.getByTestId('stub-gl-defis-case'),
      screen.getByRole('heading', { name: 'Mes traversées' }),
      screen.getByTestId('stub-gl-rewards'),
      screen.getByTestId('gl-seuil-pages-ligne'),
    ];
    for (let i = 1; i < blocs.length; i += 1) {
      expect(suit(blocs[i - 1], blocs[i]), `bloc ${i}`).toBe(true);
    }
    // En tête : le premier titre de bloc de l'écran.
    expect(racine.querySelector('h3')).toHaveTextContent('Ce soir, tu peux…');
    // Le niveau et les regards vivent dans « Mon expédition » ; les deux lignes ferment l'écran.
    const expedition = screen.getByTestId('gl-seuil-carte-expedition');
    expect(expedition).toContainElement(screen.getByTestId('gl-seuil-moi'));
    expect(expedition).toContainElement(screen.getByTestId('gl-seuil-prochaine'));
    expect(racine.lastElementChild).toBe(screen.getByTestId('gl-seuil-lignes'));
    // Les anciens titres n'existent plus.
    for (const titre of ['Moi, en voyage', 'Grimoire du voyageur']) {
      expect(screen.queryByRole('heading', { name: titre })).not.toBeInTheDocument();
    }
  });

  test('les pages de la caravane : une ligne qui mène au carnet, sans liste d’indices', async () => {
    const user = userEvent.setup();
    const onNavigateTab = vi.fn();
    apiGL.mockResolvedValueOnce(vueLive());
    const { unmount } = render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={onNavigateTab}
        pagesDeLaCaravane={{ tenues: 1, total: 5 }}
      />,
    );
    const ligne = await screen.findByTestId('gl-seuil-pages-ligne');
    expect(ligne).toHaveTextContent('Les pages de la caravane : 1 tenue sur 5');
    expect(ligne.tagName).toBe('BUTTON');
    await user.click(ligne);
    expect(onNavigateTab).toHaveBeenCalledWith('pages-caravane');
    unmount();

    apiGL.mockResolvedValueOnce(vueLive());
    const second = render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        pagesDeLaCaravane={{ tenues: 3, total: 5 }}
      />,
    );
    expect(await screen.findByTestId('gl-seuil-pages-ligne')).toHaveTextContent(
      'Les pages de la caravane : 3 tenues sur 5',
    );
    second.unmount();

    // Sans chasse servie : pas de ligne.
    apiGL.mockResolvedValueOnce(vueLive());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await screen.findByTestId('gl-seuil-lignes');
    expect(screen.queryByTestId('gl-seuil-pages-ligne')).not.toBeInTheDocument();
  });

  test('sans partie « Tenir à deux », au camp, sans équipe : toujours la veillée', async () => {
    for (const [tour, expedition] of [
      [null, makeView().expedition],
      [{ ouvert: false, question: false, gameId: null }, makeView().expedition],
      [
        { ouvert: false, question: false, gameId: 1 },
        { ...makeView().expedition, gameStatus: 'ended' },
      ],
      // Un tour ouvert, mais l'élève n'a pas d'expédition : rien à fermer.
      [{ ouvert: true, question: false, gameId: 1 }, null],
      // Un tour ouvert dans une autre partie que la sienne.
      [{ ouvert: true, question: false, gameId: 99 }, makeView().expedition],
    ]) {
      apiGL.mockResolvedValueOnce(makeView({ expedition }));
      const { unmount } = render(
        <GLSeuilView modules={allModules} onNavigateTab={() => {}} tour={tour} />,
      );
      expect(await screen.findByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ouvert');
      unmount();
    }
  });

  test('compte sans rien à faire : aucun bloc vide, aucune phrase de manque', async () => {
    apiGL.mockResolvedValueOnce(
      makeView({
        points: 0,
        level: 1,
        pointsToNextLevel: 5,
        regards: { proche: { points: 0, sources: [] }, loin: { points: 0, sources: [] } },
        grimoire: [],
        traversees: [],
        gestures: [],
        expedition: null,
      }),
    );
    const modules = {
      ...allModules,
      loreCarnetEnabled: false,
      playerJournalEnabled: false,
      loreGlossaryEnabled: false,
    };
    render(<GLSeuilView modules={modules} onNavigateTab={() => {}} />);
    const racine = await screen.findByTestId('gl-seuil');
    expect(racine).toHaveAttribute('data-etat', 'ouvert');
    expect(racine).toHaveAttribute('data-peuple', 'neutre');
    // La veillée montre ce qu'on peut faire…
    expect(screen.getByRole('heading', { name: 'Ce soir, tu peux…' })).toBeInTheDocument();
    expect(screen.getByTestId('gl-seuil-moi')).toHaveTextContent(
      '🌱 Niveau 1 · Pousse · 🍄 Regard du proche. Encore 5 points avant le niveau 2.',
    );
    // Rien à lancer, rien qui s'ouvre : ni carte « Mes sorts », ni ligne « prochaine ».
    expect(screen.queryByRole('heading', { name: 'Mes sorts' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('gl-seuil-prochaine')).not.toBeInTheDocument();
    // … jamais ce qu'on n'a pas fait.
    expect(racine.textContent).not.toMatch(/rien ici|pas encore|aucun|vide/i);
    expect(screen.queryByRole('heading', { name: 'Mes traversées' })).not.toBeInTheDocument();
    // Aucune liste ni section sans contenu.
    for (const liste of racine.querySelectorAll('ul, ol')) {
      expect(liste.children.length, liste.className).toBeGreaterThan(0);
    }
  });

  test('interrupteur coupé : pas de `.gl-table`, le titre reste « Mon sac », les deux états tiennent', async () => {
    const modules = { ...allModules, tableDeJeuEnabled: false };
    apiGL.mockResolvedValueOnce(vueLive());
    const { unmount } = render(
      <GLSeuilView
        modules={modules}
        onNavigateTab={() => {}}
        tour={{ ouvert: true, question: false, gameId: 1 }}
        bourse={bourse}
      />,
    );
    const ferme = await screen.findByTestId('gl-seuil');
    expect(ferme).not.toHaveClass('gl-table');
    expect(document.querySelector('.gl-table')).toBeNull();
    expect(ferme).toHaveAttribute('data-etat', 'ferme');
    expect(screen.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rejoindre le chemin' })).toBeInTheDocument();
    unmount();

    apiGL.mockResolvedValueOnce(vueLive());
    render(<GLSeuilView modules={modules} onNavigateTab={() => {}} tour={null} />);
    const ouvert = await screen.findByTestId('gl-seuil');
    expect(ouvert).not.toHaveClass('gl-table');
    expect(ouvert).toHaveAttribute('data-etat', 'ouvert');
    expect(screen.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ce soir, tu peux…' })).toBeInTheDocument();
  });

  test('le niveau atteint s’annonce à la veillée, pas pendant le tour', async () => {
    localStorage.setItem(SEEN_KEY, '1');
    apiGL.mockResolvedValueOnce(vueLive());
    const { unmount } = render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        tour={{ ouvert: true, question: false, gameId: 1 }}
      />,
    );
    await screen.findByTestId('gl-seuil-sac');
    expect(screen.queryByText('Niveau 2 atteint !')).not.toBeInTheDocument();
    // Rien n'est perdu : la veillée l'annoncera.
    expect(localStorage.getItem(SEEN_KEY)).toBe('1');
    unmount();

    apiGL.mockResolvedValueOnce(vueLive());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} tour={null} />);
    expect(await screen.findByText('Niveau 2 atteint !')).toBeInTheDocument();
  });
});

describe('GLSeuilView', () => {
  test('« Mon expédition » : l’équipe, puis le niveau et les deux regards en deux lignes', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const moi = await screen.findByTestId('gl-seuil-moi');
    expect(screen.getByTestId('gl-seuil-niveau')).toHaveTextContent('Niveau 2');
    expect(moi).toHaveTextContent(
      '🌱 Niveau 2 · Pousse · 🍄 Regard du proche. Encore 8 points avant le niveau 3.',
    );
    expect(screen.getByRole('progressbar', { name: /Regard du proche : 6 points/ })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: /Regard du loin : 1 points/ })).toBeTruthy();
    // Les sources d'un regard ne sont plus détaillées ici (« Feuillets trouvés » a disparu de l'écran).
    expect(moi.textContent).not.toMatch(/feuillet|Espèces étudiées/i);
    expect(screen.getByText('Les Ronces')).toBeInTheDocument();
    expect(screen.getByText(/campe entre deux séances/)).toBeInTheDocument();
    expect(screen.getByText('Avec : Lina, Sam')).toBeInTheDocument();
  });

  // Lot `mascottes-2` : la mascotte de l'équipe en cours, peinte, même sans catalogue chargé.
  test('« Mon expédition » : la mascotte peinte de l’équipe (image servie avec l’expédition)', async () => {
    const base = makeView();
    apiGL.mockResolvedValueOnce(
      makeView({
        expedition: { ...base.expedition, mascotId: 'srv-ronces', mascotImage: '/img/ronces.png' },
      }),
    );
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const carte = await screen.findByTestId('gl-seuil-carte-expedition');
    const avatar = carte.querySelector('.gl-mascot-avatar');
    expect(avatar).toHaveAttribute('data-gl-mascot-render', 'pack');
    expect(avatar.querySelector('img')).toHaveAttribute('src', '/img/ronces.png');
  });

  test('« point » au singulier, « points » au pluriel', async () => {
    apiGL.mockResolvedValueOnce(makeView({ pointsToNextLevel: 1 }));
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const moi = await screen.findByTestId('gl-seuil-moi');
    expect(moi).toHaveTextContent('Encore 1 point avant le niveau 3.');
    expect(document.body.textContent).not.toContain('point(s)');
  });

  test('une seule ligne pour la prochaine chose qui s’ouvre, et aucun verrou', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const prochaine = await screen.findByTestId('gl-seuil-prochaine');
    expect(prochaine).toHaveTextContent('Au niveau 3 : le sort 🪶 Mémoire.');
    expect(screen.getAllByText(/Au niveau \d+ :/)).toHaveLength(1);
    // Ni puce verrouillée, ni sort fermé, ni geste à venir : rien d'autre n'annonce un niveau.
    const racine = screen.getByTestId('gl-seuil');
    expect(racine.textContent).not.toContain('🔒');
    expect(racine.textContent).not.toMatch(/S’ouvre au niveau|Réservé|verrouill/i);
    expect(screen.queryByText(/Danser/)).not.toBeInTheDocument();
    expect(racine.querySelector('[data-spell="memoire"]')).toBeNull();
    expect(racine.querySelector('.is-locked')).toBeNull();
    expect(racine.querySelector('button[disabled], [aria-disabled="true"]')).toBeNull();
  });

  test('les marges du copiste : la ligne après « Ce soir, tu peux… », le bloc après « Mes sorts »', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await screen.findByTestId('gl-seuil-moi');
    const ligne = screen.getByTestId('stub-copiste-nouvelle-note');
    const bloc = screen.getByTestId('stub-copiste-marges');
    const grimoire = document.getElementById('gl-seuil-grimoire');
    expect(suit(screen.getByRole('heading', { name: 'Ce soir, tu peux…' }), ligne)).toBe(true);
    expect(suit(ligne, screen.getByRole('heading', { name: 'Mon expédition' }))).toBe(true);
    expect(suit(ligne, grimoire)).toBe(true);
    expect(suit(grimoire, bloc)).toBe(true);
    expect(ligne.dataset.notes).toBe('3');
    expect(bloc.dataset.notes).toBe('3');
    // Lues une fois le sac ouvert, pas avant.
    expect(useCopisteMarges.mock.calls[0][0]).toEqual({ actif: false });
    expect(useCopisteMarges).toHaveBeenLastCalledWith({ actif: true });
    // L'album d'Olu, juste après les marges, lu dans les mêmes conditions.
    const album = screen.getByTestId('stub-album-olu');
    expect(bloc.nextElementSibling).toBe(album);
    expect(album.dataset.pages).toBe('1');
    expect(useAlbumOlu.mock.calls[0][0]).toEqual({ actif: false });
    expect(useAlbumOlu).toHaveBeenLastCalledWith({ actif: true });
  });

  test('sans équipe : la face expédition le dit franchement', async () => {
    apiGL.mockResolvedValueOnce(makeView({ expedition: null }));
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByText(/Ton compagnon t’attend/)).toBeInTheDocument();
  });

  test('séance en cours : bouton vers le plateau', async () => {
    const user = userEvent.setup();
    const onNavigateTab = vi.fn();
    apiGL.mockResolvedValueOnce(
      makeView({ expedition: { ...makeView().expedition, gameStatus: 'live' } }),
    );
    render(<GLSeuilView modules={allModules} onNavigateTab={onNavigateTab} />);
    await user.click(await screen.findByRole('button', { name: 'Rejoindre le chemin' }));
    expect(onNavigateTab).toHaveBeenCalledWith('maps');
  });

  test('lancer Seconde chance : choisir la cible puis recharger la vue', async () => {
    const user = userEvent.setup();
    apiGL
      .mockResolvedValueOnce(makeView())
      .mockResolvedValueOnce({
        spell: 'seconde_chance',
        items: [{ target: 'species:fennec', label: 'Fennec' }],
        emptyMessage: '',
      })
      .mockResolvedValueOnce({ success: true })
      // Plus aucune fiche n'attend (`DEC-193`) : le serveur ne sert plus le sort.
      .mockResolvedValueOnce(
        makeView({ grimoire: makeView().grimoire.filter((s) => s.code !== 'seconde_chance') }),
      );
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Lancer' }));
    await user.click(await screen.findByRole('button', { name: 'Fennec' }));
    expect(apiGL).toHaveBeenCalledWith('/api/gl/voyageur/spells/seconde_chance/cast', 'POST', {
      target: 'species:fennec',
    });
    expect(await screen.findByText(/Seconde chance lancé sur « Fennec »/)).toBeInTheDocument();
    // Sa carte reste, le temps de lire ce retour ; elle ne se relance pas.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Lancer' })).toBeNull());
    expect(screen.getByText(/Seconde chance lancé sur « Fennec »/)).toBeInTheDocument();
  });

  test('niveau monté depuis la dernière visite : célébration', async () => {
    localStorage.setItem(SEEN_KEY, '1');
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByText('Niveau 2 atteint !')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(SEEN_KEY)).toBe('2'));
  });

  test('E19 — deux comptes sur le même poste : chacun garde son niveau déjà vu', async () => {
    // L'élève 2 passe au niveau 1.
    glSession = { auth: { userId: 2 } };
    apiGL.mockResolvedValueOnce(makeView({ level: 1 }));
    const premier = render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await waitFor(() => expect(localStorage.getItem('gl_voyageur_seen_level:2')).toBe('1'));
    premier.unmount();

    // L'élève 1, déjà au niveau 2, se connecte sur la même tablette.
    glSession = { auth: { userId: 1 } };
    apiGL.mockResolvedValueOnce(makeView({ level: 2 }));
    const second = render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await waitFor(() => expect(localStorage.getItem('gl_voyageur_seen_level:1')).toBe('2'));
    second.unmount();

    // L'élève 2 revient au niveau 2 : sa montée lui est bien annoncée.
    glSession = { auth: { userId: 2 } };
    apiGL.mockResolvedValueOnce(makeView({ level: 2 }));
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByText('Niveau 2 atteint !')).toBeInTheDocument();
    expect(localStorage.getItem('gl_voyageur_seen_level:2')).toBe('2');
  });

  test('compte staff (403) : message d’explication, pas d’erreur brute', async () => {
    const err = new Error('Réservé aux joueurs');
    err.status = 403;
    apiGL.mockRejectedValueOnce(err);
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(
      await screen.findByText(/Mon sac est l’espace personnel de l’élève/),
    ).toBeInTheDocument();
  });
});

describe('buildSeuilSuggestions', () => {
  test('pousse d’abord vers le regard le moins exercé, puis le sortilège prêt', () => {
    const out = buildSeuilSuggestions(makeView(), allModules);
    expect(out.map((s) => s.id)).toEqual(['carnet', 'species', 'spell']);
  });

  // T4 (30/12/2026) : « Ce soir, tu peux… » se continue par un verbe à l'infinitif.
  test('chaque libellé finit la phrase du titre', () => {
    const sansSort = { ...makeView(), grimoire: [] };
    sansSort.expedition = { ...sansSort.expedition, gameStatus: 'live' };
    const eteint = { ...allModules, loreCarnetEnabled: false };
    const libelles = [
      ...buildSeuilSuggestions(makeView(), allModules),
      ...buildSeuilSuggestions(sansSort, allModules),
      ...buildSeuilSuggestions(sansSort, eteint),
    ].map((s) => s.label);
    expect(libelles).toContain('étudier une espèce dans La nature');
    expect(libelles).toContain('rejoindre ton expédition sur le chemin');
    for (const l of libelles) expect(l).toMatch(/^\p{Ll}+(er|re|ir) /u);
  });

  test('ne propose jamais un onglet dont le module est éteint', () => {
    const modules = { ...allModules, loreCarnetEnabled: false, playerJournalEnabled: false };
    const out = buildSeuilSuggestions(makeView(), modules);
    expect(out.map((s) => s.id)).toEqual(['lore', 'species', 'spell']);
  });
});

describe('GLSeuilView — les mots du voyage (T2)', () => {
  test('« Quatrième monde · Grand Nord », jamais « Chapitre 4 »', async () => {
    const vue = makeView();
    vue.expedition = {
      ...vue.expedition,
      chapterTitle: 'Chapitre 4 — Grand Nord',
      chapterPlateau: 4,
    };
    vue.traversees = [
      { ...vue.traversees[0], chapterTitle: 'Chapitre 2 — Aride chaud', chapterPlateau: 2 },
    ];
    apiGL.mockResolvedValueOnce(vue);
    const { container } = render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByText(/Quatrième monde · Grand Nord/)).toBeInTheDocument();
    expect(screen.getByText(/Deuxième monde · Aride chaud/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/chapitre/i);
  });
});

describe('GLSeuilView — suite S2/S3/S6', () => {
  test('Mes traversées : les expéditions passées avec leurs compagnons', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'Mes traversées' })).toBeInTheDocument();
    expect(screen.getByText('Les Anciens')).toBeInTheDocument();
    expect(screen.getByText('Avec : Noé')).toBeInTheDocument();
  });

  test('aucune traversée : pas de bloc vide (les badges restent)', async () => {
    apiGL.mockResolvedValueOnce(makeView({ traversees: [] }));
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await screen.findByTestId('gl-seuil-moi');
    expect(screen.queryByRole('heading', { name: 'Mes traversées' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Tes expéditions terminées viendront/)).not.toBeInTheDocument();
    expect(screen.getByTestId('stub-gl-rewards')).toBeInTheDocument();
  });

  test('geste ouvert : la mascotte de l’équipe parle ; un geste pas encore ouvert n’est pas montré', async () => {
    const user = userEvent.setup();
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await user.click(await screen.findByRole('button', { name: /Saluer/ }));
    // Équipe licorne (expédition de makeView) : la bulle du peuple licorne.
    expect(screen.getByText('Salut à toi, voyageur !')).toBeInTheDocument();
    expect(screen.queryByText(/Danser/)).not.toBeInTheDocument();
  });

  test('Loupe dans le grimoire : pas de bouton Lancer, elle se lance pendant une question', async () => {
    const view = makeView();
    view.grimoire.push({
      code: 'loupe',
      name: 'Loupe',
      emoji: '🔍',
      regard: 'proche',
      levelRequired: 2,
      targetKind: 'qcm',
      description: 'Écarte une mauvaise réponse.',
      unlocked: true,
      charged: true,
      usesCount: 0,
      pointsToRecharge: 0,
    });
    apiGL.mockResolvedValueOnce(view);
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByText('Prêt — se lance pendant une question')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Lancer' })).toHaveLength(1);
  });
});

describe('GLSeuilView — « Mes sorts » d’une partie « Tenir à deux » (DEC-108)', () => {
  const messager = {
    code: 'messager',
    name: 'Messager',
    emoji: '🕊️',
    regard: 'loin',
    levelRequired: 2,
    description: 'Porte un mot.',
    targetKind: 'messager',
    perimetre: 'hors_perimetre',
    unlocked: true,
    charged: true,
  };
  const but = { code: 'CONSECRATION', nom: 'Consécration', emoji: '🏅', cout: 8, ouverte: false };
  const sortsServis = {
    moments: [
      {
        key: 'avant',
        label: 'Avant de lancer',
        sorts: [
          {
            code: 'PROGRESSION',
            nom: 'Progression',
            emoji: '👣',
            cout: 2,
            coutParCase: 2,
            fenetre: 'avant_jet',
            effetCourt: 'Avance d’une à trois cases.',
            ouvert: true,
            payable: true,
          },
        ],
      },
      {
        key: 'fin_chapitre',
        label: 'Au camp ou en veillée',
        sorts: [
          {
            code: 'LETTRE',
            nom: 'Lettre',
            emoji: '✉️',
            cout: 3,
            fenetre: 'seuil_veillee',
            effetCourt: 'Écris à la classe de l’an prochain.',
            ouvert: true,
            payable: true,
          },
        ],
      },
    ],
  };

  function vueTenir(overrides = {}) {
    const base = makeView();
    return makeView({
      grimoire: [...base.grimoire, messager],
      expedition: { ...base.expedition, gameStatus: 'live', tenir: true, teamType: 'gnome' },
      butDeLAnnee: but,
      ...overrides,
    });
  }

  /** Les routes lues par l'écran, par adresse (l'ordre des lectures n'est pas un contrat). */
  function servir(vue, sorts = sortsServis) {
    apiGL.mockImplementation((url) => {
      if (url === '/api/gl/voyageur/me') return Promise.resolve(vue);
      if (url === '/api/gl/games/1/tenir/sorts') return Promise.resolve(sorts);
      return Promise.reject(new Error(`route inattendue : ${url}`));
    });
  }

  test('seulement les sorts qui se jouent d’ici : ni grimoire du chapitre, ni sort de l’autre peuple, ni Messager', async () => {
    const user = userEvent.setup();
    const onLancerSort = vi.fn();
    servir(vueTenir());
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        tour={{ ouvert: false, question: false, gameId: 1 }}
        bourse={{ gemmes: 4, coeurs: 0, gemmesSeules: true }}
        sortsDuChapitre={<div data-testid="sorts-du-chapitre" />}
        onLancerSort={onLancerSort}
      />,
    );
    const lettre = await screen.findByTestId('gl-seuil-sort');
    const carte = screen.getByTestId('gl-seuil-carte-sorts');
    expect(screen.getByRole('heading', { name: 'Mes sorts' })).toBeInTheDocument();
    // La Lettre (fenêtre de veillée), avec son prix en gemme dessinée.
    expect(lettre).toHaveAttribute('data-spell', 'LETTRE');
    expect(lettre).toHaveTextContent('Lettre');
    const prix = lettre.querySelector('[data-testid="gl-sort-prix"]');
    expect(prix).toHaveTextContent('3');
    expect(prix.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    // Ce que le serveur ne sert pas à cette équipe n'existe pas ici : la liste vient de lui seul.
    expect(carte.querySelectorAll('[data-testid="gl-seuil-sort"]')).toHaveLength(1);
    // Un sort du tour (Progression) ne se joue pas du sac ; le grimoire du chapitre non plus.
    expect(carte.textContent).not.toContain('Progression');
    expect(screen.queryByTestId('sorts-du-chapitre')).not.toBeInTheDocument();
    // Le Messager (hors périmètre) n'est montré nulle part, même prêt.
    expect(screen.getByTestId('gl-seuil').textContent).not.toMatch(/Messager|Réservé/);
    // Le sort du voyageur prêt reste là ; celui qui n'est pas ouvert n'y est pas.
    expect(carte.querySelector('[data-spell="seconde_chance"]')).not.toBeNull();
    expect(carte.querySelector('[data-spell="memoire"]')).toBeNull();
    // Aucun verrou, aucun bouton grisé.
    expect(screen.getByTestId('gl-seuil').textContent).not.toContain('🔒');
    expect(
      document.querySelector('.is-locked, button[disabled], [aria-disabled="true"]'),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Lancer Lettre' }));
    expect(onLancerSort).toHaveBeenCalledWith('LETTRE');
  });

  test('la Consécration en jauge vers ses 8 gemmes, sans bouton', async () => {
    servir(vueTenir());
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        bourse={{ gemmes: 4, coeurs: 0, gemmesSeules: true }}
        onLancerSort={() => {}}
      />,
    );
    const carte = await screen.findByTestId('gl-seuil-but');
    expect(carte).toHaveTextContent('Consécration');
    const jauge = screen.getByRole('progressbar', { name: 'Consécration : 4 gemmes sur 8' });
    expect(jauge).toHaveAttribute('aria-valuenow', '4');
    expect(jauge).toHaveAttribute('aria-valuemax', '8');
    expect(carte.querySelector('.gl-seuil-but__compte')).toHaveTextContent('4 sur 8');
    expect(carte.querySelectorAll('[data-testid="gl-gemme"]').length).toBeGreaterThan(0);
    expect(carte.querySelector('button')).toBeNull();
    expect(carte).toHaveTextContent('Le but de l’année : elle s’ouvre au troisième trimestre.');
  });

  test('la Consécration devenue lançable : dans les sorts, plus en jauge', async () => {
    servir(vueTenir({ butDeLAnnee: { ...but, ouverte: true } }), {
      moments: [
        {
          key: 'fin_chapitre',
          sorts: [
            {
              code: 'CONSECRATION',
              nom: 'Consécration',
              emoji: '🏅',
              cout: 8,
              fenetre: 'trimestre_3',
              ouvert: true,
              payable: true,
            },
          ],
        },
      ],
    });
    render(
      <GLSeuilView
        modules={allModules}
        onNavigateTab={() => {}}
        bourse={{ gemmes: 9, coeurs: 0, gemmesSeules: true }}
        onLancerSort={() => {}}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Lancer Consécration' })).toBeEnabled();
    expect(screen.queryByTestId('gl-seuil-but')).not.toBeInTheDocument();
  });

  test('l’élève ne peut pas lancer (pas de geste servi) : aucun sort du chapitre, aucune lecture', async () => {
    servir(vueTenir());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await screen.findByTestId('gl-seuil-carte-sorts');
    expect(screen.queryByTestId('gl-seuil-sort')).not.toBeInTheDocument();
    expect(apiGL.mock.calls.map((c) => c[0])).not.toContain('/api/gl/games/1/tenir/sorts');
  });

  test('liste des sorts indisponible : la carte s’en passe, sans message d’erreur', async () => {
    apiGL.mockImplementation((url) =>
      url === '/api/gl/voyageur/me'
        ? Promise.resolve(vueTenir())
        : Promise.reject(new Error('Serveur indisponible')),
    );
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} onLancerSort={() => {}} />);
    await screen.findByTestId('gl-seuil-carte-sorts');
    await waitFor(() =>
      expect(apiGL.mock.calls.map((c) => c[0])).toContain('/api/gl/games/1/tenir/sorts'),
    );
    expect(screen.queryByTestId('gl-seuil-sort')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Serveur indisponible')).not.toBeInTheDocument();
  });
});

describe('prochaineOuverture', () => {
  test('la chose au niveau requis le plus proche, une seule', () => {
    expect(prochaineOuverture(makeView())).toEqual({
      niveau: 3,
      chose: 'le sort 🪶 Mémoire',
    });
  });

  test('un geste de mascotte, si c’est lui qui s’ouvre d’abord', () => {
    const vue = makeView({ grimoire: [] });
    expect(prochaineOuverture(vue)).toEqual({ niveau: 6, chose: 'le geste 🎶 Danser' });
    // Sans équipe, pas de mascotte : aucun geste annoncé.
    expect(prochaineOuverture({ ...vue, expedition: null })).toBeNull();
  });

  test('jamais un sort hors périmètre, ni une chose déjà ouverte ou à un niveau déjà passé', () => {
    const vue = makeView({
      level: 4,
      gestures: [],
      grimoire: [
        { code: 'a', name: 'Ouvert', emoji: '🔁', levelRequired: 2, unlocked: true },
        { code: 'b', name: 'Passé', emoji: '🪶', levelRequired: 3, unlocked: false },
        {
          code: 'messager',
          name: 'Messager',
          emoji: '🕊️',
          levelRequired: 5,
          unlocked: false,
          perimetre: 'hors_perimetre',
        },
        { code: 'c', name: 'Boussole', emoji: '🧭', levelRequired: 7, unlocked: false },
      ],
    });
    expect(prochaineOuverture(vue)).toEqual({ niveau: 7, chose: 'le sort 🧭 Boussole' });
    expect(prochaineOuverture(null)).toBeNull();
    expect(prochaineOuverture(makeView({ grimoire: [], gestures: [] }))).toBeNull();
  });
});

describe('GLSeuilView — sons du voyageur', () => {
  test('bouton Sons : coupe puis réactive, mémorisé pour l’élève', async () => {
    const user = userEvent.setup();
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const btn = await screen.findByRole('button', { name: /Sons activés/ });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    // Un bouton secondaire de la charte (`DEC-162`) : il passe par `GLButton`.
    expect(btn).toHaveClass('gl-btn', 'gl-btn--secondary');
    await user.click(btn);
    expect(screen.getByRole('button', { name: /Sons coupés/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(localStorage.getItem('gl_voyageur_sfx_muted')).toBe('1');
  });

  test('module des sons éteint par l’admin : pas de bouton', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(
      <GLSeuilView
        modules={{ ...allModules, voyageurSoundsEnabled: false }}
        onNavigateTab={() => {}}
      />,
    );
    await screen.findByTestId('gl-seuil-moi');
    expect(screen.queryByRole('button', { name: /Sons/ })).toBeNull();
  });
});
