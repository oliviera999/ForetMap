import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * Images de « Mon journal » : lues par la route authentifiée avec le jeton G&L (jamais celui de
 * ForêtMap, jamais par une adresse ouverte), partout où l'article s'affiche.
 */

const ROUTE = '/api/gl/player-journal/assets/9/file';
const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
  getGlToken: () => 'jeton-gl',
}));

import { GLPlayerJournalArticleCard } from '../../src/gl/components/GLPlayerJournalArticleCard.jsx';
import { GLPlayerJournalReadModal } from '../../src/gl/components/GLPlayerJournalReadModal.jsx';
import { resetGlJournalImagesForTests } from '../../src/gl/services/glJournalImages.js';
import { playerJournalAdapter } from '../../src/gl/services/playerJournalAdapter.js';
import { renderMarkdownToSafeHtml } from '../../src/shared/platform/markdown.js';

const enTexte = {
  id: 1,
  title: 'La mare',
  bodyMarkdown: `Vu.\n\n<img src="${ROUTE}" alt="Mon dessin" />`,
  createdAt: '2026-05-01T10:00:00Z',
  assets: [{ id: 9, url: ROUTE }],
};
const enVignette = { ...enTexte, bodyMarkdown: 'Vu.' };

let fetchMock;

beforeEach(() => {
  resetGlJournalImagesForTests();
  apiGLMock.mockReset();
  apiGLMock.mockResolvedValue({ titles: {}, cards: {} });
  localStorage.setItem('foretmap_session', JSON.stringify({ token: 'jeton-foret' }));
  fetchMock = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x']) }));
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:journal');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

function expectFetchedWithGlToken() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toContain(ROUTE);
  expect(init.headers.get('Authorization')).toBe('Bearer jeton-gl');
}

describe('images du journal G&L', () => {
  test('le filtre Markdown garde l’adresse de la route, exacte seulement', () => {
    const html = (src) => renderMarkdownToSafeHtml(`![a](${src})`, { allowImages: true });
    expect(html(ROUTE)).toContain(ROUTE);
    expect(html('/api/gl/player-journal/me')).not.toContain('<img');
    expect(html(`${ROUTE}/../../me`)).not.toContain('<img');
  });

  test('carte de lecture : image du texte, puis vignette', async () => {
    const { unmount } = render(
      <GLPlayerJournalArticleCard
        adapter={playerJournalAdapter}
        article={enTexte}
        onDelete={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.getByAltText('Mon dessin').getAttribute('src')).toBe('blob:journal'),
    );
    expectFetchedWithGlToken();
    unmount();
    render(
      <GLPlayerJournalArticleCard
        adapter={playerJournalAdapter}
        article={enVignette}
        onDelete={() => {}}
      />,
    );
    const thumb = await screen.findByAltText(/Illustration 1/);
    expect(thumb.getAttribute('src')).toBe('blob:journal');
  });

  test('édition : vignette et aperçu', async () => {
    const { container } = render(
      <GLPlayerJournalArticleCard
        adapter={playerJournalAdapter}
        article={enTexte}
        editing
        onDelete={() => {}}
      />,
    );
    await waitFor(() =>
      expect(container.querySelector('.gl-player-journal__assets img')?.getAttribute('src')).toBe(
        'blob:journal',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }));
    await waitFor(() =>
      expect(screen.getByAltText('Mon dessin').getAttribute('src')).toBe('blob:journal'),
    );
    expectFetchedWithGlToken();
  });

  test('fenêtre du prof et livre', async () => {
    apiGLMock.mockImplementation((url) =>
      Promise.resolve(
        String(url).includes('/players/')
          ? { player: { id: 7, pseudo: 'joueur7' }, articles: [enTexte], imports: [] }
          : { titles: {}, cards: {} },
      ),
    );
    render(<GLPlayerJournalReadModal playerId={7} open onClose={() => {}} />);
    await waitFor(() =>
      expect(screen.getByAltText('Mon dessin').getAttribute('src')).toBe('blob:journal'),
    );
    fireEvent.click(screen.getByRole('button', { name: /Imprimer \/ PDF/i }));
    await waitFor(() =>
      expect(screen.getByTestId('journal-book').querySelector('img').getAttribute('src')).toBe(
        'blob:journal',
      ),
    );
  });
});
