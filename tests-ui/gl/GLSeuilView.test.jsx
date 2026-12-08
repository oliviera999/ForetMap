import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGL = vi.fn();
// E19 — la clé « niveau déjà vu » est propre au compte : la session simulée porte un userId.
let glSession = { auth: { userId: 42 } };
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => glSession,
}));
const SEEN_KEY = 'gl_voyageur_seen_level:42';
// « Mes badges » (moteur commun) a son propre test (GLRewardsPanel.test.jsx) : isolé ici pour
// que la file de réponses `mockResolvedValueOnce` reste celle du Seuil.
vi.mock('../../src/gl/components/GLRewardsPanel.jsx', () => ({
  GLRewardsPanel: () => <div data-testid="stub-gl-rewards" />,
}));
// Même raison pour le défi de case à préparer (GLDefisCasePanel.test.jsx).
vi.mock('../../src/gl/components/tenir/GLDefisCasePanel.jsx', () => ({
  GLDefisCasePanel: () => <div data-testid="stub-gl-defis-case" />,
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

import { GLSeuilView, buildSeuilSuggestions } from '../../src/gl/components/GLSeuilView.jsx';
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
        sources: [{ key: 'feuillets_found', label: 'Feuillets trouvés', count: 1 }],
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
        pagesDeLaCaravane={<div data-testid="pages-de-la-caravane" />}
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
    // Sa bourse (écran personnel) : 4 gemmes, en jeton de verre.
    const bourseAffichee = screen.getByTestId('gl-seuil-bourse');
    expect(bourseAffichee).toHaveTextContent('4');
    expect(bourseAffichee.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();

    // Rien de la veillée : ni Lettre, ni garde-robe, ni marges, ni défis, ni regards, ni badges.
    expect(screen.queryByText('Ce soir, tu peux…')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Moi, en voyage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mon expédition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Grimoire du voyageur' })).toBeNull();
    for (const id of [
      'stub-copiste-marges',
      'stub-copiste-nouvelle-note',
      'stub-gl-rewards',
      'stub-gl-defis-case',
      'sorts-du-chapitre',
      'pages-de-la-caravane',
      'gl-seuil-garde-robe',
      'gl-but-annee',
    ]) {
      expect(screen.queryByTestId(id), id).not.toBeInTheDocument();
    }
    // Un geste fermé est absent, pas grisé.
    expect(document.querySelector('button[disabled], [aria-disabled="true"]')).toBeNull();
    expect(document.querySelector('.is-locked')).toBeNull();
    // Les marges ne se lisent pas pendant le tour.
    expect(useCopisteMarges).toHaveBeenLastCalledWith({ actif: false });

    await user.click(screen.getByRole('button', { name: 'Rejoindre le chemin' }));
    expect(onNavigateTab).toHaveBeenCalledWith('maps');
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
        pagesDeLaCaravane={<div data-testid="pages-de-la-caravane" />}
      />,
    );
    const racine = await screen.findByTestId('gl-seuil');
    expect(racine).toHaveAttribute('data-etat', 'ouvert');
    expect(screen.queryByTestId('gl-seuil-sac')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rejoindre le chemin' })).toBeInTheDocument();

    // L'ordre des blocs du sac ouvert.
    const blocs = [
      screen.getByRole('heading', { name: 'Ce soir, tu peux…' }),
      screen.getByRole('heading', { name: 'Mon expédition' }),
      screen.getByTestId('pages-de-la-caravane'),
      screen.getByTestId('sorts-du-chapitre'),
      screen.getByRole('heading', { name: 'Grimoire du voyageur' }),
      screen.getByTestId('stub-copiste-marges'),
      screen.getByTestId('stub-gl-defis-case'),
      screen.getByRole('heading', { name: 'Moi, en voyage' }),
      screen.getByRole('heading', { name: 'Mes traversées' }),
      screen.getByTestId('stub-gl-rewards'),
    ];
    for (let i = 1; i < blocs.length; i += 1) {
      expect(suit(blocs[i - 1], blocs[i]), `bloc ${i}`).toBe(true);
    }
    // En tête : le premier titre de bloc de l'écran.
    expect(racine.querySelector('h3')).toHaveTextContent('Ce soir, tu peux…');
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
    expect(screen.getByText('Observer, nommer, mesurer.')).toBeInTheDocument();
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
  test('affiche les deux faces : niveau à deux regards et expédition', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'Moi, en voyage' })).toBeInTheDocument();
    expect(screen.getByText('Pousse')).toBeInTheDocument();
    expect(document.querySelector('.gl-seuil-face__affinity')).toHaveTextContent(
      'Regard du proche',
    );
    expect(screen.getByRole('progressbar', { name: /Regard du proche : 6 points/ })).toBeTruthy();
    expect(screen.getByText('Les Ronces')).toBeInTheDocument();
    expect(screen.getByText(/campe entre deux séances/)).toBeInTheDocument();
    expect(screen.getByText('Avec : Lina, Sam')).toBeInTheDocument();
    expect(screen.getByText(/Au niveau 3 : le sortilège/)).toBeInTheDocument();
    expect(screen.getByText('S’ouvre au niveau 3')).toBeInTheDocument();
  });

  test('les marges du copiste : la ligne dans les annonces, le bloc après le grimoire', async () => {
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await screen.findByRole('heading', { name: 'Moi, en voyage' });
    const ligne = screen.getByTestId('stub-copiste-nouvelle-note');
    const bloc = screen.getByTestId('stub-copiste-marges');
    const grimoire = document.getElementById('gl-seuil-grimoire');
    expect(suit(document.querySelector('.gl-seuil__header'), ligne)).toBe(true);
    expect(suit(ligne, grimoire)).toBe(true);
    expect(suit(grimoire, bloc)).toBe(true);
    expect(ligne.dataset.notes).toBe('3');
    expect(bloc.dataset.notes).toBe('3');
    // Lues une fois le sac ouvert, pas avant.
    expect(useCopisteMarges.mock.calls[0][0]).toEqual({ actif: false });
    expect(useCopisteMarges).toHaveBeenLastCalledWith({ actif: true });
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
      .mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await user.click(await screen.findByRole('button', { name: 'Lancer' }));
    await user.click(await screen.findByRole('button', { name: 'Fennec' }));
    expect(apiGL).toHaveBeenCalledWith('/api/gl/voyageur/spells/seconde_chance/cast', 'POST', {
      target: 'species:fennec',
    });
    expect(await screen.findByText(/Seconde chance lancé sur « Fennec »/)).toBeInTheDocument();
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

  test('ne propose jamais un onglet dont le module est éteint', () => {
    const modules = { ...allModules, loreCarnetEnabled: false, playerJournalEnabled: false };
    const out = buildSeuilSuggestions(makeView(), modules);
    expect(out.map((s) => s.id)).toEqual(['lore', 'species', 'spell']);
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
    await screen.findByRole('heading', { name: 'Moi, en voyage' });
    expect(screen.queryByRole('heading', { name: 'Mes traversées' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Tes expéditions terminées viendront/)).not.toBeInTheDocument();
    expect(screen.getByTestId('stub-gl-rewards')).toBeInTheDocument();
  });

  test('geste débloqué : la mascotte de l’équipe parle ; geste verrouillé : niveau requis', async () => {
    const user = userEvent.setup();
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    await user.click(await screen.findByRole('button', { name: /Saluer/ }));
    // Équipe licorne (expédition de makeView) : la bulle du peuple licorne.
    expect(screen.getByText('Salut à toi, voyageur !')).toBeInTheDocument();
    expect(screen.getByText(/Danser · niveau 6/)).toBeInTheDocument();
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

describe('GLSeuilView — sons du voyageur', () => {
  test('bouton Sons : coupe puis réactive, mémorisé pour l’élève', async () => {
    const user = userEvent.setup();
    apiGL.mockResolvedValueOnce(makeView());
    render(<GLSeuilView modules={allModules} onNavigateTab={() => {}} />);
    const btn = await screen.findByRole('button', { name: /Sons activés/ });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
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
    await screen.findByRole('heading', { name: 'Moi, en voyage' });
    expect(screen.queryByRole('button', { name: /Sons/ })).toBeNull();
  });
});
