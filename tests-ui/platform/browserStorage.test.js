// @vitest-environment jsdom
//
// Stockage bloqué (cookies refusés, cadre tiers) : la simple **lecture** de
// `window.localStorage` / `window.sessionStorage` lève une `SecurityError`, avant tout
// `getItem`. Les accès « sûrs » la laissaient passer (audit du 20/12/2026, B20).

import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  safeLocalStorageGetItem,
  safeLocalStorageReadJson,
  safeLocalStorageRemoveItem,
  safeLocalStorageSetItem,
  safeLocalStorageWriteJson,
  safeSessionStorageGetItem,
  safeSessionStorageRemoveItem,
  safeSessionStorageSetItem,
} from '../../src/shared/platform/browserStorage.js';
import { blockWebStorage } from '../helpers/blockWebStorage.js';

describe('browserStorage — accès au stockage refusé par le navigateur', () => {
  let unblock;
  beforeEach(() => {
    unblock = blockWebStorage();
  });
  afterEach(() => unblock());

  test('localStorage : valeur de repli ou `false`, jamais d’exception', () => {
    expect(safeLocalStorageGetItem('k', 'repli')).toBe('repli');
    expect(safeLocalStorageSetItem('k', 'v')).toBe(false);
    expect(safeLocalStorageRemoveItem('k')).toBe(false);
    expect(safeLocalStorageReadJson('k', [])).toEqual([]);
    expect(safeLocalStorageWriteJson('k', { a: 1 })).toBe(false);
  });

  test('sessionStorage : même contrat', () => {
    expect(safeSessionStorageGetItem('k', 'repli')).toBe('repli');
    expect(safeSessionStorageSetItem('k', 'v')).toBe(false);
    expect(safeSessionStorageRemoveItem('k')).toBe(false);
  });
});

test('browserStorage — stockage disponible : lecture et écriture inchangées', () => {
  expect(safeSessionStorageSetItem('k', 'v')).toBe(true);
  expect(safeSessionStorageGetItem('k')).toBe('v');
  expect(safeSessionStorageRemoveItem('k')).toBe(true);
  expect(safeSessionStorageGetItem('k', 'repli')).toBe('repli');
});
