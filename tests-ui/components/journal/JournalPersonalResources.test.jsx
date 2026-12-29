import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../../src/services/api', () => ({
  api: (...args) => apiMock(...args),
  getAuthToken: () => 'jwt',
  getAuthClaims: () => ({ userId: 'eleve-1' }),
  getAuthUserId: () => 'eleve-1',
  isLikelyNetworkTransportFailure: () => false,
  withAppBase: (p) => p,
  AccountDeletedError: class AccountDeletedError extends Error {},
}));

import { UserJournalImportCard } from '../../../src/components/journal/UserJournalImportCard.jsx';
import { MySpeciesObservations } from '../../../src/components/observations/MySpeciesObservations.jsx';
import { JOURNAL_EMBED_TYPES } from '../../../src/utils/fmJournalMeta.js';
import { renderMarkdownToSafeHtml } from '../../../src/shared/platform/markdown.js';
import { invalidateImportedRefs } from '../../../src/services/userJournalImports.js';

const OBSERVATION = {
  id: 9,
  plant_name: 'Mésange',
  plant_emoji: '🐦',
  status: 'soumise',
  observed_at: '2026-03-12',
  map_label: 'Forêt',
  text: 'Au nichoir',
  photos: [],
};
const item = (extra) => ({
  id: 4,
  title: 'Titre',
  createdAt: '2026-05-02T10:00:00Z',
  pinned: false,
  available: true,
  mapId: null,
  ...extra,
});

beforeEach(() => {
  apiMock.mockReset();
  invalidateImportedRefs();
});

describe('carte du fil — zone, observation, clé', () => {
  test('libellé propre à chaque type, « Voir » avec la cible', () => {
    const onNavigateTab = vi.fn();
    render(
      <>
        <UserJournalImportCard
          item={item({ resourceType: 'zone', resourceRef: 'mare', title: 'Mare', mapId: 'foret' })}
          onNavigateTab={onNavigateTab}
        />
        <UserJournalImportCard
          item={item({ resourceType: 'id_key', resourceRef: '7', title: 'Arbres' })}
          onNavigateTab={onNavigateTab}
        />
      </>,
    );
    expect(screen.getByText('Zone')).toBeInTheDocument();
    expect(screen.getByText('Clé d’identification')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir « Mare »' }));
    expect(onNavigateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ focusType: 'zone', focusRef: 'mare', mapId: 'foret' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Voir « Arbres »' }));
    expect(onNavigateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ focusType: 'id_key', focusRef: '7' }),
    );
  });

  test('plus accessible : le titre reste, « Voir » disparaît, l’élève peut retirer', () => {
    render(
      <UserJournalImportCard
        item={item({ resourceType: 'zone', resourceRef: 'x', title: 'Verger', available: false })}
        onNavigateTab={vi.fn()}
      />,
    );
    expect(screen.getByText('Verger')).toBeInTheDocument();
    expect(screen.getByText('Fiche non accessible')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Voir/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retirer/ })).toBeInTheDocument();
  });

  test('observation : « Voir » ouvre sa fiche sur place, relue auprès du serveur', async () => {
    const onNavigateTab = vi.fn();
    apiMock.mockResolvedValue({ observation: OBSERVATION });
    render(
      <UserJournalImportCard
        item={item({ resourceType: 'species_observation', resourceRef: '9', title: 'Mésange' })}
        onNavigateTab={onNavigateTab}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Voir « Mésange »' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Au nichoir')).toBeInTheDocument();
    expect(apiMock).toHaveBeenCalledWith('/api/species-observations/9');
    expect(onNavigateTab).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });

  test('observation refusée par le serveur : message, pas de contenu', async () => {
    apiMock.mockRejectedValue(new Error('Observation introuvable'));
    render(
      <UserJournalImportCard
        item={item({ resourceType: 'species_observation', resourceRef: '9', title: 'Mésange' })}
        onNavigateTab={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Voir « Mésange »' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Observation introuvable');
  });
});

describe('encart et bouton', () => {
  test('les encarts des trois types survivent au nettoyage du Markdown', () => {
    for (const type of ['zone', 'species_observation', 'id_key']) {
      expect(JOURNAL_EMBED_TYPES.find((t) => t.value === type)?.input).toBe('search');
      const html = renderMarkdownToSafeHtml(
        `<aside class="journal-embed" data-embed-type="${type}" data-ref="12"></aside>`,
        { allowImages: true, allowJournalEmbeds: true },
      );
      expect(html).toContain(`data-embed-type="${type}"`);
    }
  });

  test('« Mes observations » : un bouton par observation envoyée', async () => {
    apiMock.mockImplementation(async (url, method) => {
      if (url === '/api/species-observations/me') return { items: [OBSERVATION] };
      if (url.endsWith('/imports/refs')) return { refs: [] };
      if (method === 'POST') return { import: { id: 1 } };
      return {};
    });
    render(<MySpeciesObservations />);
    const card = await screen.findByTestId('species-obs-item');
    fireEvent.click(
      within(card).getByRole('button', { name: 'Ajouter « Mésange, 12/03/2026 » à mon carnet' }),
    );
    await waitFor(() => expect(within(card).getByText('✓ Dans mon carnet')).toBeInTheDocument());
    expect(apiMock).toHaveBeenCalledWith(
      '/api/user-journal/me/imports',
      'POST',
      expect.objectContaining({ resourceType: 'species_observation', resourceRef: '9' }),
    );
  });
});
