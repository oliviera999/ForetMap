import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
  getGlSession: () => ({ token: 't', auth: { userType: 'gl_player', userId: 12 } }),
}));
vi.mock('../../src/gl/hooks/useGlHelpContent.js', () => ({
  useGlHelpContent: () => ({ title: '', body: '' }),
}));
vi.mock('../../src/gl/components/GLHelpPanel.jsx', () => ({ GLHelpPanel: () => null }));
vi.mock('../../src/gl/components/GLPlayerJournalArticleCard.jsx', () => ({
  GLPlayerJournalArticleCard: ({ article, onDelete, onTogglePin }) => (
    <div>
      <div data-testid="article">{article.title || 'article'}</div>
      <button type="button" onClick={() => onDelete(article.id)}>
        supprimer l’article
      </button>
      <button type="button" onClick={() => onTogglePin(article.id, true)}>
        épingler l’article
      </button>
    </div>
  ),
}));

import { GLPlayerJournalView } from '../../src/gl/components/GLPlayerJournalView.jsx';

const DATA = {
  limits: { maxChars: 0, maxAssets: 0 },
  articles: [
    {
      id: 1,
      title: 'Note sur les renards',
      bodyMarkdown: 'texte',
      createdAt: '2026-05-01T10:00:00Z',
    },
  ],
  imports: [
    {
      id: 2,
      resourceType: 'glossary',
      resourceRef: 'GL1',
      title: 'Photosynthèse',
      createdAt: '2026-05-02T10:00:00Z',
    },
  ],
};

describe('GLPlayerJournalView — filtre / recherche / tri (B.7)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue(DATA);
  });

  test('filtre par type et recherche restreignent le fil', async () => {
    render(<GLPlayerJournalView gameState={null} onNavigateTab={() => {}} />);

    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());
    // Les deux entrées visibles au départ
    expect(screen.getByTestId('article')).toBeInTheDocument();
    expect(screen.getByText('Photosynthèse')).toBeInTheDocument();

    // Filtre « Imports » → l'article disparaît
    fireEvent.change(screen.getByLabelText('Filtrer par type d’entrée'), {
      target: { value: 'import' },
    });
    expect(screen.queryByTestId('article')).not.toBeInTheDocument();
    expect(screen.getByText('Photosynthèse')).toBeInTheDocument();

    // Repasse à Tout puis recherche « renard » → seul l'article correspond
    fireEvent.change(screen.getByLabelText('Filtrer par type d’entrée'), {
      target: { value: 'all' },
    });
    fireEvent.change(screen.getByLabelText('Rechercher dans mon journal'), {
      target: { value: 'renard' },
    });
    expect(screen.getByTestId('article')).toBeInTheDocument();
    expect(screen.queryByText('Photosynthèse')).not.toBeInTheDocument();

    // Recherche sans correspondance → message dédié
    fireEvent.change(screen.getByLabelText('Rechercher dans mon journal'), {
      target: { value: 'zzzzz' },
    });
    expect(screen.getByText(/Aucune entrée ne correspond/i)).toBeInTheDocument();
  });

  test('refus du serveur : message visible, rien ne quitte le fil, boutons réactivés', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    let refuse = true;
    apiGLMock.mockImplementation(async (_path, method) => {
      if (!method || method === 'GET') return DATA;
      if (refuse) throw new Error('Serveur occupé');
      return { ok: true };
    });
    render(<GLPlayerJournalView gameState={null} onNavigateTab={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());

    for (const name of [
      'Retirer « Photosynthèse »',
      'Épingler « Photosynthèse »',
      'supprimer l’article',
      'épingler l’article',
    ]) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(await screen.findByText('Serveur occupé')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
      expect(screen.getByTestId('article')).toBeInTheDocument();
      expect(screen.getByText('Photosynthèse')).toBeInTheDocument();
      // Le message s'efface à l'action suivante réussie.
      refuse = false;
      fireEvent.click(screen.getByRole('button', { name: /pingler « Photosynthèse »/ }));
      await waitFor(() => expect(screen.queryByText('Serveur occupé')).not.toBeInTheDocument());
      fireEvent.click(await screen.findByRole('button', { name: 'Désépingler « Photosynthèse »' }));
      await screen.findByRole('button', { name: 'Épingler « Photosynthèse »' });
      refuse = true;
    }
  });

  test('retirer un élément : « de ton journal », jamais « du carnet » (DEC-113)', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<GLPlayerJournalView gameState={null} onNavigateTab={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer « Photosynthèse »' }));
    await waitFor(() =>
      expect(confirm).toHaveBeenLastCalledWith('Retirer « Photosynthèse » de ton journal ?'),
    );
  });

  test('couverture du livre : le nom du joueur connecté, sinon « Mon journal »', async () => {
    const openBook = async (auth) => {
      const view = render(<GLPlayerJournalView gameState={null} auth={auth} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Imprimer mon journal' }));
      return view;
    };
    const { unmount } = await openBook({ userType: 'gl_player', displayName: 'joueur-a' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Journal de joueur-a$/);
    unmount();
    await openBook({ userType: 'gl_player', displayName: '' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Mon journal$/);
  });
});
