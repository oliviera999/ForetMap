// @vitest-environment jsdom
//
// Tablette partagée : la copie locale d'une fresque (textes des post-it compris) porte le compte
// de son auteur, ne reste que tant que le serveur ne l'a pas, et part à la déconnexion
// (réglage `privacy.clear_local_data_on_logout`, audit du 26/12/2026, D2).

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  FRESQUE_MIRROR_PREFIX,
  mirrorKey,
  readMirror,
  writeMirror,
} from '../../../src/shared/fresque/fresqueMirror.js';
import { useFresqueBoardState } from '../../../src/shared/fresque/useFresqueBoardState.js';
import { createInitialState } from '../../../src/shared/fresque/fresqueCore.js';
import {
  clearLocalDataForAccount,
  countPendingLocalActions,
} from '../../../src/utils/localDataCleanup.js';

const base = () => ({ ...createInitialState({ lots: [], cards: {} }), clientSeq: 1 });
const boardOf = (state, revision = 0) => ({ id: 'b1', revision, state });
const mirrorKeys = () =>
  Object.keys(localStorage).filter((key) => key.startsWith(FRESQUE_MIRROR_PREFIX));

function mount({ api, ownerId = 'a-1', board = boardOf(base()) }) {
  return renderHook((props) => useFresqueBoardState(props), {
    initialProps: { api, ownerId, board },
  });
}
const edit = (hook) =>
  act(() => {
    hook.result.current.update((prev) => ({ ...prev, showBands: true }));
  });

beforeEach(() => {
  localStorage.clear();
});

describe('fresque : nettoyage à la déconnexion', () => {
  test('compte puis efface les copies du compte qui sort, pas celles d’un autre', () => {
    writeMirror('b1', 'a-1', base(), 0);
    writeMirror('b1', 'b-2', base(), 0);
    writeMirror('b3', 'a-1', base(), 0);
    writeMirror('b1', 'a-11', base(), 0);
    expect(countPendingLocalActions('a-1')).toBe(2);
    clearLocalDataForAccount('a-1');
    expect(mirrorKeys().sort()).toEqual([mirrorKey('b1', 'a-11'), mirrorKey('b1', 'b-2')].sort());
    expect(countPendingLocalActions('a-1')).toBe(0);
  });

  test('copie d’avant, sans propriétaire : effacée, sans fausse alerte', () => {
    writeMirror('b1', '', base(), 0);
    expect(countPendingLocalActions('a-1')).toBe(0);
    clearLocalDataForAccount('a-1');
    expect(mirrorKeys()).toEqual([]);
  });

  test('sans compte connu, la copie d’un élève reste à son auteur', () => {
    writeMirror('b1', 'a-1', base(), 0);
    clearLocalDataForAccount('');
    expect(mirrorKeys()).toEqual([mirrorKey('b1', 'a-1')]);
  });
});

describe('fresque : vie de la copie locale', () => {
  test('enregistrement réussi : la copie disparaît', async () => {
    const api = vi.fn(async () => ({ revision: 1 }));
    const hook = mount({ api });
    edit(hook);
    expect(readMirror('b1', 'a-1').state.showBands).toBe(true);
    await waitFor(() => expect(api).toHaveBeenCalled(), { timeout: 2000 });
    await waitFor(() => expect(mirrorKeys()).toEqual([]));
  });

  test('échec réseau : la copie reste', async () => {
    const api = vi.fn(async () => {
      throw Object.assign(new Error('x'), { code: 'NETWORK_UNREACHABLE' });
    });
    const hook = mount({ api });
    edit(hook);
    await waitFor(() => expect(hook.result.current.status).toBe('offline'), { timeout: 2000 });
    expect(mirrorKeys()).toEqual([mirrorKey('b1', 'a-1')]);
  });

  test('envoi qui aboutit après la déconnexion : la copie n’est pas recréée', async () => {
    let release;
    const api = vi.fn(() => new Promise((resolve) => (release = resolve)));
    const hook = mount({ api });
    edit(hook);
    await waitFor(() => expect(api).toHaveBeenCalled(), { timeout: 2000 });
    clearLocalDataForAccount('a-1');
    await act(async () => release({ revision: 1 }));
    expect(mirrorKeys()).toEqual([]);
  });

  test('un camarade ne reprend pas le travail non enregistré du précédent', () => {
    writeMirror('b1', 'a-1', { ...base(), clientSeq: 9, showBands: true }, 0);
    const api = vi.fn(async () => ({ revision: 1 }));
    const other = mount({ api, ownerId: 'b-2' });
    expect(other.result.current.fromMirror).toBe(false);
    const author = mount({ api, ownerId: 'a-1' });
    expect(author.result.current.fromMirror).toBe(true);
  });

  test('copie que le serveur a déjà : retirée à l’ouverture', () => {
    writeMirror('b1', 'a-1', { ...base(), clientSeq: 3 }, 0);
    mount({ api: vi.fn(), board: boardOf({ ...base(), clientSeq: 3 }, 1) });
    expect(mirrorKeys()).toEqual([]);
  });
});
