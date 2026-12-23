import { describe, test, expect, vi } from 'vitest';
import { importerAvecReprise, REPRISES_DU_MORCEAU } from '../../src/shared/importerAvecReprise.js';

// Une seule implémentation pour G&L (`lazyAvecReprise`), ForêtMap (`lazyScreen`) et les plans
// (audit du 20/12/2026, O2).
describe('importerAvecReprise', () => {
  test('un chargement qui pend est abandonné, puis retenté', async () => {
    const charger = vi
      .fn()
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue({ default: 'module' });
    const module = await importerAvecReprise(charger, {
      attendre: () => Promise.resolve(),
      delaiMaxMs: 20,
    });
    expect(module.default).toBe('module');
    expect(charger).toHaveBeenCalledTimes(2);
  });

  test('les pauses entre deux tentatives suivent la liste', async () => {
    const attendre = vi.fn().mockResolvedValue();
    const charger = vi.fn().mockRejectedValue(new Error('non'));
    await expect(
      importerAvecReprise(charger, { attendre, pauses: [10, 30], delaiMaxMs: 0 }),
    ).rejects.toThrow('non');
    expect(charger).toHaveBeenCalledTimes(1 + REPRISES_DU_MORCEAU);
    expect(attendre.mock.calls.map((c) => c[0])).toEqual([10, 30]);
  });

  test('`reprendre` coupe court : la première erreur remonte sans attendre', async () => {
    const attendre = vi.fn().mockResolvedValue();
    const charger = vi.fn().mockRejectedValue(new Error('hors ligne'));
    await expect(
      importerAvecReprise(charger, { attendre, reprendre: () => false }),
    ).rejects.toThrow('hors ligne');
    expect(charger).toHaveBeenCalledTimes(1);
    expect(attendre).not.toHaveBeenCalled();
  });
});
