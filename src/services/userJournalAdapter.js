import { api } from './api';
import { createJournalAdapter } from '../shared/journal/journalAdapter.js';
import { announceJournalBadge } from './journalBadgeEvents.js';

const base = createJournalAdapter({ request: api, basePath: '/api/user-journal/me' });

/** Carnet ForetMap (« Mon carnet ») : client `api`, routes `/api/user-journal/me/*`. */
export const userJournalAdapter = {
  ...base,
  createArticle: (...args) => base.createArticle(...args).then(announceJournalBadge),
  updateArticle: (...args) => base.updateArticle(...args).then(announceJournalBadge),
};
