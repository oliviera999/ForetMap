import { getAuthUserId, isLikelyNetworkTransportFailure } from './api';
import { userJournalAdapter } from './userJournalAdapter.js';
import { createOfflineJournalAdapter } from '../shared/journal/offlineJournalAdapter.js';
import { journalDraftQueue } from '../utils/journalDraftQueue.js';

/**
 * Carnet ForêtMap tolérant l'absence de réseau : la mécanique partagée
 * (`shared/journal/offlineJournalAdapter.js`) avec le client, la file et le compte du produit.
 * @param {{ onOfflineChange?: (offline: boolean) => void }} [options]
 */
export const createUserJournalOfflineAdapter = ({ onOfflineChange } = {}) =>
  createOfflineJournalAdapter({
    base: userJournalAdapter,
    queue: journalDraftQueue,
    getOwnerId: getAuthUserId,
    isNetworkFailure: isLikelyNetworkTransportFailure,
    onOfflineChange,
  });
