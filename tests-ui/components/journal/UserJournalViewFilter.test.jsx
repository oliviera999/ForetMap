import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../../src/services/api', () => ({
  api: (...args) => apiMock(...args),
  AccountDeletedError: class AccountDeletedError extends Error {},
  // Carnet hors ligne (piste D) : compte connecté et détection de panne réseau.
  getAuthUserId: () => 'u1',
  isLikelyNetworkTransportFailure: (err) => err?.code === 'NETWORK_UNREACHABLE',
}));
vi.mock('../../../src/components/journal/UserJournalArticleCard.jsx', () => ({
  UserJournalArticleCard: ({ article, onDelete }) => (
    <div>
      <div data-testid="article">{article.title || 'article'}</div>
      <button type="button" onClick={() => onDelete(article.id)}>
        supprimer l’article
      </button>
    </div>
  ),
}));

import { UserJournalView } from '../../../src/components/journal/UserJournalView.jsx';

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
      resourceRef: 'humus',
      title: 'Humus',
      createdAt: '2026-05-02T10:00:00Z',
    },
  ],
};

/** Miroir ForetMap du test G&L « B.7 » : le fil partagé (`useJournalFeed`) filtre, cherche, trie. */
describe('UserJournalView — filtre / recherche / tri sur le fil partagé', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockResolvedValue(DATA);
  });

  test('charge le carnet, filtre par type et recherche', async () => {
    render(<UserJournalView onNavigateTab={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());
    expect(apiMock).toHaveBeenCalledWith('/api/user-journal/me');
    expect(screen.getByText('Humus')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filtrer par type d’entrée'), {
      target: { value: 'import' },
    });
    expect(screen.queryByTestId('article')).not.toBeInTheDocument();
    expect(screen.getByText('Humus')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filtrer par type d’entrée'), {
      target: { value: 'all' },
    });
    fireEvent.change(screen.getByLabelText('Rechercher dans mon carnet'), {
      target: { value: 'renard' },
    });
    expect(screen.getByTestId('article')).toBeInTheDocument();
    expect(screen.queryByText('Humus')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Rechercher dans mon carnet'), {
      target: { value: 'zzzzz' },
    });
    expect(screen.getByText(/Aucune entrée ne correspond/i)).toBeInTheDocument();
  });

  test('« + Nouvel article » s’ajoute en tête, sans rien demander au serveur', async () => {
    render(<UserJournalView onNavigateTab={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await waitFor(() => expect(screen.getAllByTestId('article')).toHaveLength(2));
    expect(screen.getAllByTestId('article')[0]).toHaveTextContent(/^article$/);
    expect(apiMock.mock.calls.every(([, method]) => !method)).toBe(true);
  });

  test('filtre par zone : dès deux zones, sans les articles d’ailleurs', async () => {
    const article = (id, zoneId, zoneName) => ({ id, title: `Note ${id}`, zoneId, zoneName });
    const seule = [article(1, 'z1', 'Mare'), article(2, null, null)];
    apiMock.mockResolvedValue({ ...DATA, articles: seule });
    const { unmount } = render(<UserJournalView />);
    await waitFor(() => expect(screen.getAllByTestId('article')).toHaveLength(2));
    expect(screen.queryByLabelText('Filtrer par zone')).toBeNull();
    unmount();

    apiMock.mockResolvedValue({ ...DATA, articles: [...seule, article(3, 'z2', 'Compost')] });
    render(<UserJournalView />);
    const select = await screen.findByLabelText('Filtrer par zone');
    expect([...select.options].map((o) => o.text)).toEqual(['Toutes', 'Compost', 'Mare']);
    fireEvent.change(select, { target: { value: 'z1' } });
    expect(screen.getAllByTestId('article').map((n) => n.textContent)).toEqual(['Note 1']);
    expect(screen.queryByText('Humus')).toBeNull();
    // Un nouvel article reste visible : le filtre revient à « toutes ».
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel article' }));
    await waitFor(() => expect(screen.getAllByTestId('article')).toHaveLength(4));
    expect(select).toHaveValue('all');
  });

  test('erreur de chargement : message et bouton « Réessayer »', async () => {
    apiMock.mockRejectedValueOnce(new Error('Panne'));
    render(<UserJournalView onNavigateTab={() => {}} />);
    await waitFor(() => expect(screen.getByText('Panne')).toBeInTheDocument());
    apiMock.mockResolvedValue(DATA);
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());
  });

  test('refus du serveur : message visible, rien ne quitte le fil, boutons réactivés', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    let refuse = true;
    apiMock.mockImplementation(async (_path, method) => {
      if (!method) return DATA;
      if (refuse) throw new Error('Serveur occupé');
      return { ok: true };
    });
    render(<UserJournalView onNavigateTab={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('article')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Retirer « Humus »' }));
    expect(await screen.findByText('Serveur occupé')).toBeInTheDocument();
    expect(confirm).toHaveBeenLastCalledWith('Retirer « Humus » du carnet ?');
    expect(screen.getByText('Humus')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirer « Humus »' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Épingler « Humus »' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Épingler « Humus »' })).toBeEnabled(),
    );
    expect(screen.getByText('Serveur occupé')).toBeInTheDocument();

    refuse = false;
    fireEvent.click(screen.getByRole('button', { name: 'supprimer l’article' }));
    await waitFor(() => expect(screen.queryByTestId('article')).not.toBeInTheDocument());
    expect(screen.queryByText('Serveur occupé')).not.toBeInTheDocument();
  });
});
