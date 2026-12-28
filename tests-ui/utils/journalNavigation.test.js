import { describe, expect, test, vi } from 'vitest';
import { openJournalItem } from '../../src/utils/journalNavigation.js';
import { importTargetNav } from '../../src/utils/fmJournalMeta.js';

const makeNav = () => ({ navigateTab: vi.fn(), openTarget: vi.fn(), openIdKey: vi.fn() });

describe('ouvrir la fiche d’un élément du carnet', () => {
  test('zone : fiche du lieu, sur sa carte', () => {
    const nav = makeNav();
    openJournalItem(importTargetNav('zone', 'mare', { available: true, mapId: 'foret' }), nav);
    expect(nav.openTarget).toHaveBeenCalledWith({
      type: 'place',
      kind: 'zone',
      id: 'mare',
      mapId: 'foret',
    });
    expect(nav.navigateTab).not.toHaveBeenCalled();
  });

  test('clé : ouverte dans son onglet', () => {
    const nav = makeNav();
    openJournalItem(importTargetNav('id_key', '7', { available: true }), nav);
    expect(nav.openIdKey).toHaveBeenCalledWith('7');
  });

  test('espèce : son onglet, comme avant ; rien sans cible', () => {
    const nav = makeNav();
    openJournalItem(importTargetNav('plant', '12'), nav);
    expect(nav.navigateTab).toHaveBeenCalledWith('plants');
    openJournalItem(null, nav);
    expect(nav.navigateTab).toHaveBeenCalledTimes(1);
  });

  test('élément devenu inaccessible : aucune cible', () => {
    expect(importTargetNav('zone', 'mare', { available: false })).toBeNull();
  });
});
