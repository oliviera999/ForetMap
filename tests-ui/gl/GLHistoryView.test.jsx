import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';

// Scènes d'essai (fausses clés) : aucune image n'est versionnée, la médiathèque locale est vide.
const SCENES = {
  4: [
    { key: 'recit_04-chap4_lac-gele-taiga', url: '/uploads/essai/lac.png', caption: null },
    {
      key: 'recit_04-chap4_taiga-marche-neige',
      url: '/uploads/essai/taiga.png',
      caption: 'Légende de la médiathèque',
    },
  ],
};
const AILLEURS = {
  'toundra-hiver-aurores': {
    key: 'recit_05-chap5_toundra-hiver-aurores',
    url: '/uploads/essai/aurores.png',
    caption: null,
  },
};

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
    chapterIllustrations: (n) => SCENES[n] || [],
    findRecitSceneByName: (name) => AILLEURS[name] || null,
  };
});

const session = vi.hoisted(() => ({ auth: null, token: null }));
vi.mock('../../src/gl/hooks/useGLSession.js', () => ({
  useGLSession: () => ({ auth: session.auth, token: session.token }),
}));

const api = vi.hoisted(() => ({ summary: null, me: {} }));
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(async (path) => {
    if (String(path).startsWith('/api/gl/learning/gating/summary')) {
      return { resource_type: 'chapter_story', items: api.summary ? [api.summary] : [] };
    }
    if (String(path).startsWith('/api/gl/learning/me')) return api.me;
    return {};
  }),
  getGlSession: () => null,
  saveGlSession: () => {},
  clearGlSession: () => {},
}));

const { GLHistoryView } = await import('../../src/gl/components/GLHistoryView.jsx');

function gameState(plateau, story) {
  return { game: { chapter_plateau_number: plateau, story_markdown: story } };
}

afterEach(() => {
  cleanup();
  session.auth = null;
  session.token = null;
  api.summary = null;
  api.me = {};
});

describe('GLHistoryView — figures légendées', () => {
  test('chaque scène citée devient une figure légendée entre deux morceaux de texte', async () => {
    const { container } = render(
      <GLHistoryView
        gameState={gameState(
          4,
          'Avant.\n\n![Le lac gelé.](scene:lac-gele-taiga)\n\nPendant.\n\n![Les aurores.](scene:toundra-hiver-aurores)\n![](scene:taiga-marche-neige)\n\nAprès.',
        )}
      />,
    );
    await waitFor(() => expect(container.querySelectorAll('figure')).toHaveLength(3));
    const figures = [...container.querySelectorAll('figure.gl-history__figure')];
    expect(figures.map((f) => f.querySelector('figcaption')?.textContent)).toEqual([
      'Le lac gelé.',
      'Les aurores.',
      'Légende de la médiathèque',
    ]);
    expect(figures[0].querySelector('img').getAttribute('alt')).toBe('Le lac gelé.');
    expect(figures[0].className).toContain('gl-history__figure--first');
    expect(figures[0].querySelector('img').getAttribute('loading')).toBe('lazy');
    // Deux figures qui se suivent : une rangée.
    expect(container.querySelectorAll('.gl-history__figures figure')).toHaveLength(2);
    // Pas d'image brute dans le markdown.
    expect(container.querySelectorAll('.gl-history img:not(figure img)')).toHaveLength(0);
    // Le texte cite des scènes : pas de galerie de fin.
    expect(screen.queryByText('Images du chapitre')).toBeNull();
    expect(screen.getByText('Après.')).toBeTruthy();
  });

  test('forme HTML de l’éditeur riche rendue en figure', async () => {
    const { container } = render(
      <GLHistoryView
        gameState={gameState(
          4,
          `Texte.\n\n<img src="scene:lac-gele-taiga" alt="Le lac d'hiver." class="gl-content-image" />\n\nSuite.`,
        )}
      />,
    );
    await waitFor(() => expect(container.querySelectorAll('figure')).toHaveLength(1));
    expect(container.querySelector('figcaption').textContent).toBe("Le lac d'hiver.");
  });

  test('sans scène citée : galerie de fin « Images du chapitre »', async () => {
    const { container } = render(
      <GLHistoryView gameState={gameState(4, 'Un récit sans image.')} />,
    );
    await waitFor(() => expect(screen.getByText('Images du chapitre')).toBeTruthy());
    await waitFor(() =>
      expect(container.querySelectorAll('.gl-history__gallery-grid figure')).toHaveLength(2),
    );
  });

  test('référence introuvable retirée, sans figure', async () => {
    const { container } = render(
      <GLHistoryView gameState={gameState(4, 'A\n\n![x](scene:nulle-part)\n\nB')} />,
    );
    await waitFor(() => expect(screen.getByText('B')).toBeTruthy());
    expect(container.querySelectorAll('figure')).toHaveLength(0);
  });
});

describe('GLHistoryView — « Marquer comme lu » selon le lecteur', () => {
  test('compte d’élève : bouton « Marquer comme lu » et avertissement visible du délai', async () => {
    session.auth = { userType: 'gl_player', userId: '7' };
    session.token = 'jeton';
    api.summary = {
      resource_ref: '1',
      required: true,
      ask_count: 1,
      pending_count: 1,
      satisfied: false,
      locked: false,
      retry_hours: 1,
      allowed_wrong_attempts: 0,
      wrong_attempts: 0,
    };
    render(<GLHistoryView gameState={gameState(1, 'Un récit.')} />);
    expect(await screen.findByRole('button', { name: /Marquer comme lu/ })).toBeTruthy();
    const warning = await screen.findByTestId('learning-gating-warning');
    expect(warning.textContent).toBe(
      '1 question sur ce que tu viens de lire. Si tu te trompes, tu pourras réessayer dans 1 heure.',
    );
    expect(screen.queryByTestId('gl-history-reading-line')).toBeNull();
  });

  test('histoire déjà lue : « Histoire lue ✓ », sans bouton', async () => {
    session.auth = { userType: 'gl_player', userId: '7' };
    session.token = 'jeton';
    api.me = { chapter_story_plateaux: ['1'] };
    render(<GLHistoryView gameState={gameState(1, 'Un récit.')} />);
    expect(await screen.findByText('Histoire lue ✓')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Marquer comme lu/ })).toBeNull();
  });

  test('pendant le délai : bouton absent, heure de réessai à la place', async () => {
    session.auth = { userType: 'gl_player', userId: '7' };
    session.token = 'jeton';
    const until = new Date(Date.now() + 30 * 60 * 1000);
    api.summary = {
      resource_ref: '1',
      required: true,
      ask_count: 0,
      pending_count: 1,
      satisfied: false,
      locked: true,
      locked_until: until.toISOString(),
      retry_hours: 1,
    };
    render(<GLHistoryView gameState={gameState(1, 'Un récit.')} />);
    const line = await screen.findByTestId('learning-gating-locked');
    const clock = `${until.getHours()} h ${String(until.getMinutes()).padStart(2, '0')}`;
    expect(line.textContent).toBe(`Pas encore validé. Tu pourras réessayer à ${clock}.`);
    expect(screen.queryByRole('button', { name: /Marquer comme lu/ })).toBeNull();
  });

  test('tablette d’équipe : la ligne, pas le bouton', async () => {
    session.auth = { userType: 'gl_guest', actor: { kind: 'team', teamId: 3 } };
    render(<GLHistoryView gameState={gameState(1, 'Un récit.')} />);
    expect(screen.getByTestId('gl-history-reading-line').textContent).toBe(
      "Chacune et chacun valide l'histoire depuis son compte.",
    );
    expect(screen.queryByRole('button', { name: /Marquer comme lu/ })).toBeNull();
  });

  test('prof : rien ; chapitre sans plateau : rien', async () => {
    session.auth = { userType: 'gl_admin' };
    const { container, rerender } = render(<GLHistoryView gameState={gameState(1, 'Un récit.')} />);
    expect(container.querySelector('[data-testid^="gl-history-reading"]')).toBeNull();
    session.auth = { userType: 'gl_player', userId: '7' };
    rerender(<GLHistoryView gameState={gameState(null, 'Prologue.')} />);
    expect(container.querySelector('[data-testid^="gl-history-reading"]')).toBeNull();
  });
});
