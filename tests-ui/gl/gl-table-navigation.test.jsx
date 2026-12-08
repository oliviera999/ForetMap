import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import {
  GL_CARAVANE_SUB_TABS,
  GL_CARNET_SUB_TABS,
  GL_COMPRENDRE_LABEL,
  GL_COMPRENDRE_SUB_TABS,
  GL_MOBILE_PRIMARY_TAB_IDS,
  GL_NATURE_SUB_TABS,
  GL_PLAYER_TABS,
} from '../../src/gl/constants/app-runtime.js';
import { GL_DISCOVERY_TOURS, GL_RELAUNCH_STEP } from '../../src/gl/constants/glDiscoveryTour.js';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlTabs } from '../../src/gl/utils/glAppShellHelpers.js';
import { GLBottomNav } from '../../src/gl/components/GLMobileNav.jsx';
import { GL_BOTTOM_NAV_MAX_TABS } from '../../src/gl/components/GLTopBar.jsx';

/**
 * La table de jeu II (lot ecrans-8) — la navigation d'un élève : cinq onglets, « Comprendre le
 * jeu ». Au téléphone, les cinq onglets dans la barre du bas, sans « Plus » (`DEC-111`, lot
 * compte-1). Garde-fous des textes nouveaux.
 */

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
const POINT_MEDIAN = /[·•]\p{L}/u;

describe('table de jeu — navigation d’un élève', () => {
  const libelles = [
    ...GL_PLAYER_TABS,
    ...GL_CARNET_SUB_TABS,
    ...GL_NATURE_SUB_TABS,
    ...GL_CARAVANE_SUB_TABS,
    ...GL_COMPRENDRE_SUB_TABS,
  ].map((tab) => tab.label);
  const entrees = [GL_COMPRENDRE_LABEL, 'Revoir l’intro', 'Refaire la visite d’Olu'];

  test('aucun libellé nouveau ne porte un mot interdit, un emoji ni un point médian', () => {
    for (const texte of [...libelles, ...entrees]) {
      expect(findForbiddenString(texte), texte).toBeNull();
      expect(texte, texte).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(texte, texte).not.toMatch(POINT_MEDIAN);
    }
  });

  test('les bulles d’Olu retouchées (le « ? » devenu « Comprendre le jeu ») passent le filtre', () => {
    const bulles = [
      GL_RELAUNCH_STEP.body,
      ...GL_DISCOVERY_TOURS.welcome.steps.flatMap((step) => [step.body, step.bodyTeacher]),
    ].filter(Boolean);
    expect(bulles.some((texte) => texte.includes('« Comprendre le jeu »'))).toBe(true);
    for (const texte of bulles) {
      expect(findForbiddenString(texte), texte).toBeNull();
      expect(texte).not.toContain('« ? »');
    }
  });

  test('téléphone : les cinq onglets en bas, sans « Plus » (DEC-111)', () => {
    const tabs = filterGlTabs({
      modules: allModules,
      vitalityEnabled: true,
      chasse: true,
      showStaffAdminUi: false,
    });
    expect(tabs.length).toBeLessThanOrEqual(GL_BOTTOM_NAV_MAX_TABS);
    render(
      <GLBottomNav
        primaryTabs={tabs}
        activeTab="nature"
        onTabChange={() => {}}
        tabIdPrefix="gl-tab"
        panelIdPrefix="gl-tabpanel"
        peint
      />,
    );
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Mon sac',
      'Le chemin',
      'Le carnet',
      'La nature',
      'La caravane',
    ]);
    expect(screen.queryByRole('button', { name: /Plus d'onglets/ })).toBeNull();
    expect(screen.getByRole('tab', { name: 'La nature' })).toHaveAttribute('aria-selected', 'true');
  });

  test('staff (plus de cinq onglets) : trois épinglés et « Plus »', () => {
    const tabs = filterGlTabs({
      modules: allModules,
      vitalityEnabled: true,
      chasse: true,
      showStaffAdminUi: true,
    });
    expect(tabs.length).toBeGreaterThan(GL_BOTTOM_NAV_MAX_TABS);
    const epingles = tabs.filter((tab) => GL_MOBILE_PRIMARY_TAB_IDS.includes(tab.id));
    render(
      <GLBottomNav
        primaryTabs={epingles}
        overflowCount={tabs.length - epingles.length}
        activeTab="mj"
        onTabChange={() => {}}
        onOpenDrawer={() => {}}
        tabIdPrefix="gl-tab"
        panelIdPrefix="gl-tabpanel"
        moreActive
      />,
    );
    expect(screen.getByRole('button', { name: /Plus d'onglets/ })).toHaveClass('is-active');
  });
});
