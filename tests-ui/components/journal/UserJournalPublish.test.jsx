import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../../src/services/api', () => ({
  api: (...args) => apiMock(...args),
  AccountDeletedError: class AccountDeletedError extends Error {},
  getAuthUserId: () => 'u1',
  isLikelyNetworkTransportFailure: (err) => err?.code === 'NETWORK_UNREACHABLE',
}));

import { UserJournalView } from '../../../src/components/journal/UserJournalView.jsx';

/** Serveur factice : l'article est créé par `POST` avec la première saisie, puis `PUT`. */
function fakeServer() {
  const store = new Map();
  let nextId = 40;
  const handler = async (path, method, body) => {
    if (path === '/api/user-journal/me' && !method) {
      return { limits: { maxChars: 0, maxAssets: 0 }, articles: [...store.values()], imports: [] };
    }
    if (path === '/api/user-journal/me/articles' && method === 'POST') {
      const article = {
        id: nextId++,
        title: String(body.title || '').trim(),
        bodyMarkdown: body.bodyMarkdown,
        assets: [],
        usage: { charCount: [...body.bodyMarkdown].length, assetCount: 0 },
        createdAt: '2026-11-19T10:00:00Z',
        updatedAt: '2026-11-19T10:00:00Z',
      };
      store.set(article.id, article);
      return { article };
    }
    const m = path.match(/^\/api\/user-journal\/me\/articles\/(\d+)$/);
    if (m && method === 'PUT') {
      const prev = store.get(Number(m[1]));
      const article = {
        ...prev,
        title: String(body.title || '').trim(),
        bodyMarkdown: body.bodyMarkdown,
        usage: { charCount: [...body.bodyMarkdown].length, assetCount: 0 },
        updatedAt: '2026-11-19T10:05:00Z',
      };
      store.set(article.id, article);
      return { article };
    }
    if (path.endsWith('/embeds/resolve')) return { titles: {}, cards: {} };
    throw new Error(`appel inattendu ${method} ${path}`);
  };
  return { store, handler };
}

/**
 * Régression « publication d'article » : après « + Nouvel article », saisie, puis « Terminer »,
 * la carte de lecture affichait l'article tel que créé (vide) — « Article sans titre » et
 * « Article sans texte » — parce que le fil n'apprenait jamais ce que l'éditeur enregistrait.
 */
describe('UserJournalView — publication d’un article', () => {
  let server;
  beforeEach(() => {
    apiMock.mockReset();
    server = fakeServer();
    apiMock.mockImplementation(server.handler);
  });

  test('« Terminer » juste après la saisie affiche le titre et le texte écrits', async () => {
    render(<UserJournalView />);
    await waitFor(() => expect(screen.getByText(/Ton carnet est encore vide/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await waitFor(() => expect(screen.getByTestId('journal-article-edit')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Titre de l’article'), {
      target: { value: 'Les champignons' },
    });
    fireEvent.change(screen.getByLabelText('Contenu de l’article'), {
      target: { value: 'J’ai vu un **cèpe** sous le chêne.' },
    });
    // Clic avant la fin du délai d'auto-enregistrement.
    fireEvent.click(screen.getByRole('button', { name: 'Terminer l’édition' }));

    const card = await screen.findByTestId('journal-article-read');
    expect(card).toHaveTextContent('Les champignons');
    expect(card).toHaveTextContent('J’ai vu un cèpe sous le chêne.');
    expect(card).not.toHaveTextContent('Article sans titre');
    expect(card).not.toHaveTextContent('Article sans texte');

    // L'enregistrement de sortie part bien au serveur.
    await waitFor(() => expect(server.store.get(40)?.title).toBe('Les champignons'));
    expect(server.store.get(40).bodyMarkdown).toBe('J’ai vu un **cèpe** sous le chêne.');
  });

  test('« Terminer » après l’auto-enregistrement affiche aussi le contenu enregistré', async () => {
    render(<UserJournalView />);
    await waitFor(() => expect(screen.getByText(/Ton carnet est encore vide/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await waitFor(() => expect(screen.getByTestId('journal-article-edit')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Titre de l’article'), {
      target: { value: 'Mare' },
    });
    fireEvent.change(screen.getByLabelText('Contenu de l’article'), {
      target: { value: 'Des têtards.' },
    });
    await waitFor(() => expect(server.store.get(40)?.bodyMarkdown).toBe('Des têtards.'), {
      timeout: 3000,
    });
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: 'Terminer l’édition' }));
    const card = await screen.findByTestId('journal-article-read');
    expect(card).toHaveTextContent('Mare');
    expect(card).toHaveTextContent('Des têtards.');
  });

  test('la frappe pendant un enregistrement en vol n’est pas écrasée, ni l’espace final du titre', async () => {
    let release = null;
    apiMock.mockImplementation(async (path, method, body) => {
      if (path.endsWith('/me/articles') && !release) {
        // Première saisie (création) : retenue jusqu'à ce que le test la libère.
        await new Promise((resolve) => {
          release = resolve;
        });
      }
      return server.handler(path, method, body);
    });
    render(<UserJournalView />);
    await waitFor(() => expect(screen.getByText(/Ton carnet est encore vide/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await waitFor(() => expect(screen.getByTestId('journal-article-edit')).toBeInTheDocument());

    const titleInput = screen.getByLabelText('Titre de l’article');
    const bodyInput = screen.getByLabelText('Contenu de l’article');
    fireEvent.change(titleInput, { target: { value: 'La mare ' } });
    fireEvent.change(bodyInput, { target: { value: 'Des têtards' } });
    await waitFor(() => expect(release).not.toBeNull(), { timeout: 3000 });

    // L'élève continue d'écrire pendant que l'enregistrement est en vol.
    fireEvent.change(bodyInput, { target: { value: 'Des têtards et une grenouille.' } });
    await act(async () => {
      release();
    });

    expect(titleInput).toHaveValue('La mare ');
    expect(bodyInput).toHaveValue('Des têtards et une grenouille.');
    // L'envoi suivant porte la suite au serveur.
    await waitFor(
      () => expect(server.store.get(40)?.bodyMarkdown).toBe('Des têtards et une grenouille.'),
      { timeout: 3000 },
    );
    expect(server.store.get(40).title).toBe('La mare');
    // Même champ, jamais remonté : le curseur ne bouge pas quand l'article arrive au serveur.
    expect(screen.getByLabelText('Contenu de l’article')).toBe(bodyInput);
    expect(server.store.size).toBe(1);
  });

  test('« Terminer » sans avoir rien écrit : aucune trace, ni dans le fil ni au serveur', async () => {
    render(<UserJournalView />);
    await screen.findByText(/Ton carnet est encore vide/);
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await screen.findByTestId('journal-article-edit');
    fireEvent.change(screen.getByLabelText('Contenu de l’article'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terminer l’édition' }));
    await screen.findByText(/Ton carnet est encore vide/);
    expect(screen.queryByTestId('journal-article-read')).toBeNull();
    expect(apiMock.mock.calls.some(([, method]) => method === 'POST')).toBe(false);
  });

  test('supprimer pendant la création : l’article n’existe plus nulle part', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<UserJournalView />);
    await screen.findByText(/Ton carnet est encore vide/);
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await screen.findByTestId('journal-article-edit');
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    apiMock.mockImplementation(async (path, method, body) => {
      if (path.endsWith('/me/articles') && method === 'POST') await held;
      const m = path.match(/articles\/(\d+)$/);
      if (m && method === 'DELETE') return server.store.delete(Number(m[1])) && { ok: true };
      return server.handler(path, method, body);
    });
    fireEvent.change(screen.getByLabelText('Contenu de l’article'), { target: { value: 'Oups' } });
    await waitFor(
      () => expect(apiMock.mock.calls.some(([, method]) => method === 'POST')).toBe(true),
      { timeout: 3000 },
    );
    fireEvent.click(screen.getByRole('button', { name: /Supprimer/ }));
    await act(async () => release());
    await screen.findByText(/Ton carnet est encore vide/);
    await waitFor(() => expect(server.store.size).toBe(0));
    expect(apiMock.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(1);
  });
});
