/**
 * Brouillons du carnet ForêtMap écrits sans réseau : la file partagée
 * (`shared/journal/journalDraftQueue.js`) avec la clé de stockage du produit et la zone.
 * La clé et le format ne changent pas : des brouillons peuvent attendre sur des tablettes.
 */

import { createJournalDraftQueue } from '../shared/journal/journalDraftQueue.js';

export const JOURNAL_DRAFT_QUEUE_STORAGE_KEY = 'foretmap_journal_draft_queue';

export const journalDraftQueue = createJournalDraftQueue({
  storageKey: JOURNAL_DRAFT_QUEUE_STORAGE_KEY,
  normalizeFields: (raw) => ({ zoneId: String(raw.zoneId ?? '').trim() || null }),
  requestFields: ['zoneId'],
});
