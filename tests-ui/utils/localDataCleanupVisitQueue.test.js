// @vitest-environment jsdom
//
// Tablette partagée : la file « vu » de la visite porte un propriétaire par entrée. À la
// déconnexion (réglage `privacy.clear_local_data_on_logout`), seules les entrées du compte qui
// sort sont comptées puis effacées ; celles d'un autre compte attendent leur auteur.

import { beforeEach, describe, expect, test } from 'vitest';

import {
  clearLocalDataForAccount,
  countPendingLocalActions,
} from '../../src/utils/localDataCleanup.js';
import {
  VISIT_SEEN_QUEUE_STORAGE_KEY,
  enqueueVisitSeenAction,
  loadVisitSeenQueue,
} from '../../src/utils/visitProgressClient.js';

beforeEach(() => {
  window.localStorage.clear();
});

describe('nettoyage à la déconnexion — file « vu » de la visite', () => {
  test('compte et efface seulement les entrées du compte qui sort', () => {
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, 'student:a-1');
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z2', seen: true }, 'student:b-2');
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z3', seen: true }, 'anonymous');

    expect(countPendingLocalActions('a-1')).toBe(1);
    expect(countPendingLocalActions('b-2')).toBe(1);

    clearLocalDataForAccount('a-1');

    expect(
      loadVisitSeenQueue()
        .map((item) => `${item.owner}/${item.target_id}`)
        .sort(),
    ).toEqual(['anonymous/z3', 'student:b-2/z2']);
  });

  test('file vidée par la dernière entrée du compte : clé retirée', () => {
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, 'student:a-1');
    clearLocalDataForAccount('a-1');
    expect(window.localStorage.getItem(VISIT_SEEN_QUEUE_STORAGE_KEY)).toBeNull();
  });

  test('un identifiant qui n’est qu’un suffixe d’un autre ne déborde pas', () => {
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z1', seen: true }, 'student:1');
    enqueueVisitSeenAction({ target_type: 'zone', target_id: 'z2', seen: true }, 'student:11');
    expect(countPendingLocalActions('1')).toBe(1);
    clearLocalDataForAccount('1');
    expect(loadVisitSeenQueue().map((item) => item.owner)).toEqual(['student:11']);
  });
});
