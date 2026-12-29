import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  JOURNAL_DRAFT_BODY_MAX,
  clientUuidOfLocalArticle,
  createJournalDraftQueue,
  isLocalArticleId,
} from '../../../src/shared/journal/journalDraftQueue.js';

const KEY = 'test_journal_drafts';
const queue = createJournalDraftQueue({
  storageKey: KEY,
  normalizeFields: (raw) => ({ zoneId: raw.zoneId || null, zoneName: raw.zoneName || null }),
  requestFields: ['zoneId'],
});
const write = (id, content, userId = 'u1') => queue.save(userId, `draft-${id}`, content);

beforeEach(() => localStorage.removeItem(KEY));

describe('brouillons du carnet écrits sans réseau', () => {
  test('un brouillon est propre à son compte', () => {
    write('aaaa', { title: 'A' });
    write('bbbb', { title: 'B' }, 'u2');
    expect(queue.listFor('u1').map((d) => d.title)).toEqual(['A']);
    expect(queue.listFor('u2').map((d) => d.title)).toEqual(['B']);
    expect(write('cccc', { title: 'C' }, '')).toBeNull();
  });

  test('article local : identifiant, compteurs, champs du produit ; contenu envoyé', () => {
    const draft = write('aaaa', {
      title: 'Mare',
      bodyMarkdown: 'Tritons 🦎',
      zoneId: 'z1',
      zoneName: 'Mare',
    });
    const article = queue.toArticle(draft);
    expect(isLocalArticleId(article.id)).toBe(true);
    expect(clientUuidOfLocalArticle(article.id)).toBe('draft-aaaa');
    expect(article).toMatchObject({
      title: 'Mare',
      zoneId: 'z1',
      zoneName: 'Mare',
      local: true,
      unsaved: false,
      pinned: false,
      assets: [],
      offlineError: '',
    });
    expect(article.usage.charCount).toBe([...'Tritons 🦎'].length);
    expect(queue.requestContent(draft)).toEqual({
      title: 'Mare',
      bodyMarkdown: 'Tritons 🦎',
      zoneId: 'z1',
    });
  });

  test('un texte trop long pour l’appareil n’est pas écrit (la saisie précédente reste)', () => {
    write('aaaa', { title: 'Court', bodyMarkdown: 'ok' });
    const bodyMarkdown = 'x'.repeat(JOURNAL_DRAFT_BODY_MAX + 1);
    expect(write('aaaa', { title: 'Long', bodyMarkdown })).toBeNull();
    expect(queue.listFor('u1')[0]).toMatchObject({ title: 'Court', bodyMarkdown: 'ok' });
  });

  test('envoi : brouillons vides retirés, brouillon édité laissé, refus gardé avec le texte', async () => {
    write('vide', { title: ' ' });
    write('edite', { bodyMarkdown: 'en cours' });
    write('pret', { bodyMarkdown: 'à envoyer' });
    write('refuse', { bodyMarkdown: 'zone supprimée', zoneId: 'z9' });
    const send = vi.fn(async (draft) => {
      if (draft.zoneId === 'z9') {
        throw Object.assign(new Error('Zone introuvable'), { status: 400 });
      }
      return { article: { id: 42 } };
    });
    const skip = new Set(['draft-edite']);
    const out = await queue.flush(send, 'u1', { skip });
    expect(send.mock.calls.map(([d]) => d.client_uuid)).toEqual(['draft-pret', 'draft-refuse']);
    expect(out.synced).toBe(1);
    expect(out.refused[0].message).toBe('Zone introuvable');
    expect(queue.listFor('u1').map((d) => d.client_uuid)).toEqual(['draft-refuse', 'draft-edite']);
    expect(queue.toArticle(queue.get('draft-refuse')).offlineError).toBe('Zone introuvable');

    // Corrigé par l'élève : le refus est levé, le brouillon repart.
    write('refuse', { bodyMarkdown: 'zone supprimée', zoneId: null });
    await queue.flush(send, 'u1', { skip });
    expect(queue.listFor('u1').map((d) => d.client_uuid)).toEqual(['draft-edite']);
  });
});
