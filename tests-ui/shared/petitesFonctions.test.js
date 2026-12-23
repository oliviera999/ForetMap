import { afterEach, describe, test, expect, vi } from 'vitest';
import { normalizeHexInput } from '../../src/shared/brand/hexColorInput.js';
import { canUseClipboard } from '../../src/shared/platform/clipboardText.js';
import { estimateDataUrlBytes } from '../../src/shared/platform/dataUrlBytes.js';
import { isLoreQcmCode } from '../../src/shared/qcm/loreQcmCode.js';

// Petites fonctions réunies (audit du 20/12/2026, E8).

describe('estimateDataUrlBytes', () => {
  test('0 pour un data URL vide ou sans payload', () => {
    expect(estimateDataUrlBytes('')).toBe(0);
    expect(estimateDataUrlBytes(null)).toBe(0);
    expect(estimateDataUrlBytes('data:image/png;base64,')).toBe(0);
  });

  test('décompte base64 avec padding (== / = / aucun)', () => {
    // 'a' → 'YQ==' (1 octet), 'ab' → 'YWI=' (2), 'abc' → 'YWJj' (3)
    expect(estimateDataUrlBytes('data:text/plain;base64,YQ==')).toBe(1);
    expect(estimateDataUrlBytes('data:text/plain;base64,YWI=')).toBe(2);
    expect(estimateDataUrlBytes('data:text/plain;base64,YWJj')).toBe(3);
  });
});

describe('canUseClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('vrai quand writeText existe', () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => {} } });
    expect(canUseClipboard()).toBe(true);
  });

  test('faux sans clipboard', () => {
    vi.stubGlobal('navigator', {});
    expect(canUseClipboard()).toBe(false);
  });
});

describe('isLoreQcmCode', () => {
  test('reconnaît LQCM suivi de chiffres, espaces et casse ignorés', () => {
    expect(isLoreQcmCode(' lqcm12 ')).toBe(true);
    for (const code of ['QCM12', 'LQCM', 'LQCM12a', '', null]) {
      expect(isLoreQcmCode(code)).toBe(false);
    }
  });
});

describe('normalizeHexInput', () => {
  test('ajoute le #, coupe à sept caractères, garde le vide', () => {
    expect(normalizeHexInput(' 013a40 ')).toBe('#013a40');
    expect(normalizeHexInput('#013a40ff')).toBe('#013a40');
    expect(normalizeHexInput(null)).toBe('');
  });
});
