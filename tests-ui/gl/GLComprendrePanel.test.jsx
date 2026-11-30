import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));
vi.mock('../../src/gl/components/GLWorldView.jsx', () => ({
  GLWorldView: () => <div data-testid="page-monde" />,
}));
vi.mock('../../src/gl/components/GLRulesView.jsx', () => ({
  GLRulesView: () => <div data-testid="page-regles" />,
}));
vi.mock('../../src/gl/components/GLLoreGlossaryView.jsx', () => ({
  GLLoreGlossaryView: () => <div data-testid="page-lexique" />,
}));
const tourMock = { hasTour: vi.fn(() => true), startTour: vi.fn() };
vi.mock('../../src/gl/context/GLTourContext.jsx', () => ({
  useGLTour: () => tourMock,
}));

import {
  GLComprendrePages,
  GLComprendrePanel,
} from '../../src/gl/components/GLComprendrePanel.jsx';
import { GLHelpDock } from '../../src/gl/components/GLHelpDock.jsx';
import { invalidateGlNarratorCache } from '../../src/gl/hooks/useGlNarrator.js';
import { invalidateGlHelpConfigCache } from '../../src/gl/hooks/useGlHelpContent.js';
import { GL_MODULE_DEFAULTS } from '../../src/gl/constants/modules.js';
import { filterGlSubTabs } from '../../src/gl/utils/glAppShellHelpers.js';
import { GL_RELAUNCH_STEP } from '../../src/gl/constants/glDiscoveryTour.js';

const allModules = Object.fromEntries(Object.keys(GL_MODULE_DEFAULTS).map((k) => [k, true]));
const pages = filterGlSubTabs('monde-gl', allModules);

const HELP = {
  entries: {
    'tab:maps': { title: 'Le chemin', body: 'Zoome et clique un repère.' },
  },
};

function entrees() {
  return within(screen.getByTestId('gl-comprendre-entrees'))
    .getAllByRole('button')
    .map((b) => b.textContent);
}

describe('GLComprendrePanel — « Comprendre le jeu » (lot ecrans-8)', () => {
  test('cinq entrées, mot pour mot, dans l’ordre', () => {
    render(
      <GLComprendrePanel
        open
        onClose={() => {}}
        pages={pages}
        onOuvrirPage={() => {}}
        onRevoirIntro={() => {}}
        onRefaireVisite={() => {}}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Comprendre le jeu' })).toBeInTheDocument();
    expect(entrees()).toEqual([
      'Le monde',
      'Les règles',
      'Le lexique du voyage',
      'Revoir l’intro',
      'Refaire la visite d’Olu',
    ]);
  });

  test('une entrée fermée est absente, pas grisée', () => {
    render(
      <GLComprendrePanel
        open
        onClose={() => {}}
        pages={filterGlSubTabs('monde-gl', { ...allModules, loreGlossaryEnabled: false })}
        onOuvrirPage={() => {}}
        onRevoirIntro={null}
        onRefaireVisite={null}
      />,
    );
    expect(entrees()).toEqual(['Le monde', 'Les règles']);
    expect(document.querySelector('button[disabled]')).toBeNull();
    // Sans aide pour l'écran : pas de bloc d'aide vide.
    expect(screen.queryByTestId('gl-comprendre-aide')).not.toBeInTheDocument();
  });

  test('une entrée ferme le panneau, puis fait son geste', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onOuvrirPage = vi.fn();
    const onRevoirIntro = vi.fn();
    render(
      <GLComprendrePanel
        open
        onClose={onClose}
        pages={pages}
        onOuvrirPage={onOuvrirPage}
        onRevoirIntro={onRevoirIntro}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Les règles' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOuvrirPage).toHaveBeenCalledWith('rules');
    await user.click(screen.getByRole('button', { name: 'Revoir l’intro' }));
    expect(onRevoirIntro).toHaveBeenCalledTimes(1);
  });

  test('fermé : rien dans la page', () => {
    render(<GLComprendrePanel open={false} onClose={() => {}} pages={pages} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('GLComprendrePages — le monde, les règles, le lexique du voyage', () => {
  test('trois pages sous le nom « Comprendre le jeu »', async () => {
    const user = userEvent.setup();
    const onSubTabChange = vi.fn();
    const { rerender } = render(
      <GLComprendrePages activeSubTab="world" onSubTabChange={onSubTabChange} subTabs={pages} />,
    );
    expect(screen.getByRole('tablist', { name: 'Comprendre le jeu' })).toBeInTheDocument();
    expect(screen.getByTestId('page-monde')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Les règles/ }));
    expect(onSubTabChange).toHaveBeenCalledWith('rules');

    rerender(
      <GLComprendrePages activeSubTab="rules" onSubTabChange={onSubTabChange} subTabs={pages} />,
    );
    expect(screen.getByTestId('page-regles')).toBeInTheDocument();
    rerender(
      <GLComprendrePages
        activeSubTab="lore-glossary"
        onSubTabChange={onSubTabChange}
        subTabs={pages}
      />,
    );
    expect(screen.getByTestId('page-lexique')).toBeInTheDocument();
    // Les tutoriels ont quitté ces pages (le prof en garde l'onglet).
    expect(screen.queryByRole('tab', { name: /Tutoriels/ })).not.toBeInTheDocument();
  });
});

describe('GLHelpDock — le bouton du dock', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    invalidateGlNarratorCache();
    invalidateGlHelpConfigCache();
    localStorage.clear();
    tourMock.hasTour.mockReturnValue(true);
    tourMock.startTour.mockReset();
    apiGLMock.mockImplementation((path) => {
      if (path === '/api/gl/content/narrator') return Promise.resolve({ enabled: false });
      if (path === '/api/gl/content/help') return Promise.resolve(HELP);
      return Promise.reject(new Error(`inattendu: ${path}`));
    });
  });

  test('le « ? » est devenu « Comprendre le jeu » : libellé seul, sans emoji, ancre gardée', () => {
    const { container } = render(<GLHelpDock tab="maps" tabLabel="Le chemin" pages={pages} />);
    const bouton = screen.getByRole('button', { name: 'Comprendre le jeu' });
    expect(bouton.textContent).toBe('Comprendre le jeu');
    expect(bouton.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    // Dernière bulle de chaque visite d'Olu : son ancre reste le bouton du dock.
    expect(container.querySelector(GL_RELAUNCH_STEP.target)).toBe(bouton);
  });

  test('il ouvre l’aide de l’écran, sous le nom de l’onglet, et les cinq entrées', async () => {
    const user = userEvent.setup();
    const onOuvrirPage = vi.fn();
    render(
      <GLHelpDock
        tab="maps"
        tabLabel="Le chemin"
        pages={pages}
        onOuvrirPage={onOuvrirPage}
        onRevoirIntro={() => {}}
      />,
    );
    const bouton = screen.getByRole('button', { name: 'Comprendre le jeu' });
    await screen.findByRole('button', { name: 'Comprendre le jeu' });
    await user.click(bouton);
    expect(await screen.findByText('Zoome et clique un repère.')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('gl-comprendre-aide')).getByRole('heading', { name: 'Le chemin' }),
    ).toBeInTheDocument();
    expect(entrees()).toHaveLength(5);

    await user.click(screen.getByRole('button', { name: 'Refaire la visite d’Olu' }));
    expect(tourMock.startTour).toHaveBeenCalledWith('maps', { force: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('écran sans visite ni intro : ces deux entrées sont absentes', async () => {
    const user = userEvent.setup();
    tourMock.hasTour.mockReturnValue(false);
    render(<GLHelpDock tab="pages-caravane" pages={pages} />);
    await user.click(screen.getByRole('button', { name: 'Comprendre le jeu' }));
    expect(entrees()).toEqual(['Le monde', 'Les règles', 'Le lexique du voyage']);
    expect(screen.queryByTestId('gl-comprendre-aide')).not.toBeInTheDocument();
  });

  test('« Mon journal » porte son aide dans la page : le panneau ne la redit pas', async () => {
    const user = userEvent.setup();
    apiGLMock.mockImplementation((path) => {
      if (path === '/api/gl/content/narrator') return Promise.resolve({ enabled: false });
      return Promise.resolve({ entries: { 'tab:my-journal': { title: 'Aide', body: 'Texte.' } } });
    });
    render(<GLHelpDock tab="my-journal" aideDeLOnglet={false} pages={pages} />);
    await user.click(screen.getByRole('button', { name: 'Comprendre le jeu' }));
    expect(screen.queryByText('Texte.')).not.toBeInTheDocument();
  });
});
