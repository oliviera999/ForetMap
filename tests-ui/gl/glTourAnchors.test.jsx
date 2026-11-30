import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { GLNatureView } from '../../src/gl/components/GLNatureView.jsx';
import { GLCarnetView } from '../../src/gl/components/GLCarnetView.jsx';
import { GLCaravaneView } from '../../src/gl/components/GLCaravaneView.jsx';
import { GLComprendrePages } from '../../src/gl/components/GLComprendrePanel.jsx';
import { GLHelpDock } from '../../src/gl/components/GLHelpDock.jsx';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlSubTabs } from '../../src/gl/utils/glAppShellHelpers.js';

// L'aide GL vient du réseau ; le bouton du dock n'en dépend plus pour exister.
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(async () => ({
    entries: { 'tab:maps': { title: 'Les cartes', body: 'La carte du chapitre en cours.' } },
  })),
}));
import {
  GL_DISCOVERY_TOURS,
  GL_HUB_STEPS,
  GL_RELAUNCH_STEP,
} from '../../src/gl/constants/glDiscoveryTour.js';
import {
  GL_CARNET_SUB_TAB_IDS,
  GL_CARAVANE_SUB_TAB_IDS,
  GL_COMPRENDRE_SUB_TAB_IDS,
  GL_NATURE_SUB_TAB_IDS,
} from '../../src/gl/constants/app-runtime.js';

/**
 * Les ancres `data-gl-tour` **rendues**, pas seulement écrites.
 *
 * `tests/gl-tour-corpus-olu.test.js` vérifie qu'une ancre citée par un parcours existe
 * quelque part dans `src/gl/` — c'est une garantie de texte. Elle ne dit pas que
 * l'élément arrive dans le DOM. Une étape dont la cible ne se peint jamais est écartée
 * en silence par le moteur : le parcours rétrécit sans que rien ne le signale.
 *
 * Lot ecrans-8 (cinq onglets) : seule « La nature » garde une étape d'orientation ; les
 * bulles de « L'aventure », « Le monde G&L » et « Les joueurs », devenues fausses, sont
 * retirées. Chaque barre de sous-onglets garde son ancre, pour les bulles à venir.
 */

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((key) => [key, true]));
const tout = { vitalityEnabled: true, chasse: true };

function anchorOf(step) {
  const match = /^\[data-gl-tour="([a-z0-9-]+)"\]$/.exec(step.target || '');
  if (!match) throw new Error(`l’étape « ${step.key} » ne vise pas une ancre data-gl-tour`);
  return match[0];
}

describe('ancres de visite guidée GL', () => {
  test('la barre de sous-onglets « La nature » porte son ancre', () => {
    const { container } = render(
      <GLNatureView
        activeSubTab="ecosystemes"
        onSubTabChange={() => {}}
        gameState={{ game: { id: 1 } }}
        onOpenGlossaryTerm={() => {}}
      />,
    );
    expect(container.querySelector(anchorOf(GL_HUB_STEPS.nature))).not.toBeNull();
  });

  test('les barres « Le carnet », « La caravane » et « Comprendre le jeu » portent une ancre', () => {
    const carnet = render(
      <GLCarnetView
        activeSubTab="pages-caravane"
        onSubTabChange={() => {}}
        subTabs={filterGlSubTabs('carnet', allModules, tout)}
      />,
    );
    expect(carnet.container.querySelector('[data-gl-tour="subnav-carnet"]')).not.toBeNull();
    carnet.unmount();

    const caravane = render(
      <GLCaravaneView
        activeSubTab="market"
        onSubTabChange={() => {}}
        subTabs={filterGlSubTabs('caravane', allModules, tout)}
        includeMarket={false}
      />,
    );
    expect(caravane.container.querySelector('[data-gl-tour="subnav-caravane"]')).not.toBeNull();
    caravane.unmount();

    const comprendre = render(
      <GLComprendrePages
        activeSubTab="lore-glossary"
        onSubTabChange={() => {}}
        subTabs={filterGlSubTabs('monde-gl', allModules, tout)}
      />,
    );
    expect(comprendre.container.querySelector('[data-gl-tour="subnav-comprendre"]')).not.toBeNull();
  });

  test('le bouton « Comprendre le jeu » reste atteignable par le sélecteur de la relance', () => {
    /*
     * `GL_RELAUNCH_STEP` vise `.gl-help-btn` — l'étape finale de **toutes** les visites
     * GL. Si la classe quittait le bouton du dock, la dernière bulle de chaque parcours
     * disparaîtrait en silence, sans qu'aucun test de contenu ne bronche.
     */
    const { container } = render(<GLHelpDock tab="maps" />);
    expect(screen.getByRole('button', { name: 'Comprendre le jeu' })).toBeInTheDocument();

    const anchor = container.querySelector(GL_RELAUNCH_STEP.target);
    expect(anchor, `cible « ${GL_RELAUNCH_STEP.target} » introuvable`).not.toBeNull();
    expect(anchor.tagName).toBe('BUTTON');
    // La bulle nomme le bouton tel qu'il s'affiche.
    expect(GL_RELAUNCH_STEP.body).toContain('« Comprendre le jeu »');
    expect(GL_RELAUNCH_STEP.body).not.toContain('« ? »');
  });

  test('l’étape d’orientation de « La nature » est partagée par ses trois sous-onglets', () => {
    // Une étape de hub recopiée au lieu d'être référencée divergerait à la première
    // réécriture : le studio n'en propose qu'une seule pour tout le groupe.
    for (const tab of GL_NATURE_SUB_TAB_IDS) {
      const first = GL_DISCOVERY_TOURS[tab]?.steps?.[0];
      expect(first, `parcours ${tab} : aucune étape`).toBeDefined();
      expect(first, `parcours ${tab} : n’ouvre pas sur l’étape « nature »`).toBe(
        GL_HUB_STEPS.nature,
      );
    }
  });

  test('aucune bulle de regroupement devenue fausse ne reste', () => {
    expect(Object.keys(GL_HUB_STEPS)).toEqual(['nature']);
    const autres = [
      ...GL_CARNET_SUB_TAB_IDS,
      ...GL_CARAVANE_SUB_TAB_IDS,
      ...GL_COMPRENDRE_SUB_TAB_IDS,
      'spells',
      'stats',
      'tutorials',
    ];
    for (const tab of autres) {
      for (const step of GL_DISCOVERY_TOURS[tab]?.steps || []) {
        expect(String(step.key), `parcours ${tab}`).not.toMatch(/^hub-/);
        for (const texte of [step.body, step.bodyTeacher].filter(Boolean)) {
          expect(texte, `parcours ${tab}`).not.toMatch(/L’aventure|Le monde G&L|Les joueurs/);
        }
      }
    }
  });
});
