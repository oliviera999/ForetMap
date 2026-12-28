// Carnet ForêtMap sans réseau : ce que le produit branche sur la mécanique partagée (clé de
// stockage, zone, compte, client). La mécanique elle-même : `offlineJournalAdapter.test.js`.
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../src/services/api', async (importOriginal) => ({
  ...(await importOriginal()),
  api: vi.fn(),
  getAuthUserId: vi.fn(() => 'u1'),
}));

const { api, NETWORK_FAILURE_CODE } = await import('../../src/services/api');
const { createUserJournalOfflineAdapter } =
  await import('../../src/services/userJournalOfflineAdapter.js');

const KEY = 'foretmap_journal_draft_queue';
/** Brouillon tel que l'ancienne version l'a écrit sur une tablette. */
const ANCIEN = {
  user_id: 'u1',
  client_uuid: '0b9f4d1e-1111-4222-8333-444455556666',
  title: 'Compost',
  bodyMarkdown: 'Retourné.',
  zoneId: 'z1',
  created_at: '2026-12-01T08:00:00.000Z',
  updated_at: '2026-12-01T08:05:00.000Z',
  refused: false,
  error: '',
  queued_at: 1796112000000,
};

beforeEach(() => {
  api.mockReset();
  localStorage.setItem(KEY, JSON.stringify([ANCIEN]));
});

describe('carnet ForêtMap sans réseau', () => {
  test('un brouillon laissé par la version précédente est montré, modifiable, puis envoyé', async () => {
    const adapter = createUserJournalOfflineAdapter();
    api.mockRejectedValueOnce(
      Object.assign(new Error('Pas de réseau'), { code: NETWORK_FAILURE_CODE }),
    );
    const { articles } = await adapter.fetchJournal();
    expect(articles).toMatchObject([
      { title: 'Compost', zoneId: 'z1', local: true, createdAt: ANCIEN.created_at },
    ]);
    await adapter.updateArticle(articles[0].id, {
      title: 'Compost',
      bodyMarkdown: 'Retourné deux fois.',
      zoneId: 'z1',
    });
    // Même clé de stockage, même format : une version précédente le relirait aussi.
    const [stored] = JSON.parse(localStorage.getItem(KEY));
    expect(stored).toEqual({
      ...ANCIEN,
      bodyMarkdown: 'Retourné deux fois.',
      updated_at: stored.updated_at,
    });

    api.mockResolvedValueOnce({ article: { id: 77 } });
    expect((await adapter.flushDrafts()).synced).toBe(1);
    expect(api).toHaveBeenLastCalledWith('/api/user-journal/me/articles', 'POST', {
      client_uuid: ANCIEN.client_uuid,
      title: 'Compost',
      bodyMarkdown: 'Retourné deux fois.',
      zoneId: 'z1',
    });
    expect(JSON.parse(localStorage.getItem(KEY))).toEqual([]);
  });
});
