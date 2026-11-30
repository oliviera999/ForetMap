import { describe, test, expect } from 'vitest';

import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import {
  filterGlSubTabs,
  filterGlTabs,
  resolveGlTabDestination,
} from '../../src/gl/utils/glAppShellHelpers.js';

/**
 * Lot ecrans-8, étape 3, règle 5 — un geste fermé est absent, pas grisé, **y compris un
 * sous-onglet vide** : un forum sans aucun message ne se montre pas à un élève (le prof le
 * garde : c'est lui qui y écrit le premier) ; « Mon journal » suit son module ; les tutoriels ne
 * sont plus un sous-onglet d'élève.
 */

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));

describe('sous-onglets vides', () => {
  test('forum sans message : absent pour un élève, et son identifiant se replie', () => {
    const options = { vitalityEnabled: true, forumVide: true };
    expect(filterGlSubTabs('caravane', allModules, options).map((t) => t.id)).toEqual([
      'market',
      'my-journal',
    ]);
    const tabs = filterGlTabs({ modules: allModules, ...options, showStaffAdminUi: false });
    expect(resolveGlTabDestination('forum', { tabs, modules: allModules, options })).toBe('market');
  });

  test('forum sans message et rien d’autre : « La caravane » elle-même est absente', () => {
    const modules = { ...allModules, marketEnabled: false, playerJournalEnabled: false };
    const tabs = filterGlTabs({ modules, vitalityEnabled: true, forumVide: true });
    expect(tabs.map((t) => t.id)).not.toContain('caravane');
    expect(
      resolveGlTabDestination('forum', { tabs, modules, options: { forumVide: true } }),
    ).toBeNull();
  });

  test('« Mon journal » tant que son module est éteint, et les tutoriels : absents', () => {
    const modules = { ...allModules, playerJournalEnabled: false };
    const ids = filterGlSubTabs('caravane', modules, { vitalityEnabled: true }).map((t) => t.id);
    expect(ids).not.toContain('my-journal');
    for (const hub of ['carnet', 'nature', 'caravane', 'monde-gl']) {
      expect(filterGlSubTabs(hub, allModules, { vitalityEnabled: true, chasse: true })).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: 'tutorials' })]),
      );
    }
  });
});
