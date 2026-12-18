import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within, renderHook, cleanup } from '@testing-library/react';
import { GLTenirEcranEquipe } from '../../src/gl/components/tenir/GLTenirEcranEquipe.jsx';
import { GLTopBar } from '../../src/gl/components/GLTopBar.jsx';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';
import { GL_TABLE_CLASSE_CORPS, useGlTableSurLeCorps } from '../../src/gl/utils/glTableDeJeu.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
}));

/**
 * Chantier G&L « projection », lot charte-1 (`DEC-161`, `DEC-162`) : un seul habillage pour les
 * écrans d'élève, la table de jeu.
 * - `body.gl-body--table` tant qu'un écran d'élève est sur la table : les feuilles ouvertes en
 *   portail y lisent la matière ;
 * - sur « Le chemin » du compte, le bandeau de l'équipe se loge dans celui du compte : un seul ;
 * - un bouton a trois rangs (or, contour de laiton, lien) ; la console du prof garde le site.
 */

const racine = resolve(__dirname, '../..');
const lire = (chemin) => readFileSync(resolve(racine, chemin), 'utf8');

const gameState = {
  game: { id: 7, status: 'live' },
  teams: [{ id: 2, name: 'Licornes A', type: 'unicorn' }],
  roster: [{ playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 }],
};
const tenir = {
  enabled: true,
  surface: 'tablette',
  settings: { des_count: 2, des_mode_effectif: 'serveur' },
  round: { number: 1, phase: 'jeu' },
  permissions: { lancer: true, fouiller: true, jeter: true },
};

function ecran(props = {}) {
  return (
    <GLTenirEcranEquipe
      gameState={gameState}
      tenir={tenir}
      teamId={2}
      onReloadGame={vi.fn()}
      onJeter={vi.fn()}
      board={<div data-testid="plateau-recu" />}
      {...props}
    />
  );
}

describe('charte-1 — un seul habillage pour l’élève', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    apiGlMock.mockImplementation(async (path) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 1, phase: 'jeu' } };
      if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
      return {};
    });
  });
  afterEach(() => {
    cleanup();
    document.body.classList.remove(GL_TABLE_CLASSE_CORPS);
  });

  test('body porte la table tant qu’un écran d’élève y est, compté', () => {
    const premier = renderHook(({ actif }) => useGlTableSurLeCorps(actif), {
      initialProps: { actif: true },
    });
    const second = renderHook(() => useGlTableSurLeCorps(true));
    expect(document.body).toHaveClass(GL_TABLE_CLASSE_CORPS);
    // L'écran d'équipe se démonte : le compte est encore là, la table reste.
    second.unmount();
    expect(document.body).toHaveClass(GL_TABLE_CLASSE_CORPS);
    premier.rerender({ actif: false });
    expect(document.body).not.toHaveClass(GL_TABLE_CLASSE_CORPS);
  });

  test('éteinte (prof, invité, table coupée) : body ne porte rien', () => {
    renderHook(() => useGlTableSurLeCorps(false));
    expect(document.body).not.toHaveClass(GL_TABLE_CLASSE_CORPS);
  });

  test('l’écran d’équipe sur la table pose la classe de body ; au poste du prof, non', async () => {
    const { unmount } = render(ecran());
    await screen.findByTestId('gl-tenir-bandeau');
    expect(document.body).toHaveClass(GL_TABLE_CLASSE_CORPS);
    unmount();
    expect(document.body).not.toHaveClass(GL_TABLE_CLASSE_CORPS);
    render(ecran({ agirPourEquipe: true }));
    await screen.findByTestId('gl-tenir-equipe');
    expect(document.body).not.toHaveClass(GL_TABLE_CLASSE_CORPS);
  });

  test('« Le chemin » : le bandeau de l’équipe se loge dans l’élément donné, un seul bandeau', async () => {
    const emplacement = document.createElement('div');
    emplacement.className = 'gl-topbar__bandeau';
    document.body.appendChild(emplacement);
    render(ecran({ emplacementBandeau: emplacement }));
    const ecranEquipe = await screen.findByTestId('gl-tenir-equipe');
    expect(screen.getAllByTestId('gl-tenir-bandeau')).toHaveLength(1);
    expect(within(emplacement).getByTestId('gl-tenir-bandeau')).toHaveTextContent('Licornes A');
    expect(within(ecranEquipe).queryByTestId('gl-tenir-bandeau')).toBeNull();
    // Le tiroir « L'équipe » s'ouvre toujours depuis le bandeau logé.
    expect(within(emplacement).getByRole('button', { name: /L’équipe/ })).toBeInTheDocument();
    emplacement.remove();
  });

  test('sans emplacement (tablette d’équipe) : le bandeau reste à sa place', async () => {
    render(ecran());
    const ecranEquipe = await screen.findByTestId('gl-tenir-equipe');
    expect(within(ecranEquipe).getByTestId('gl-tenir-bandeau')).toBeInTheDocument();
  });

  test('la barre du compte n’ouvre l’emplacement que quand on le lui demande', () => {
    const props = {
      title: 'Gnomes & Licornes',
      tabs: [{ id: 'maps', label: 'Le chemin' }],
      activeTab: 'maps',
      onTabChange: vi.fn(),
      auth: { userType: 'gl_player', displayName: 'joueur-a' },
      onLogout: vi.fn(),
      table: true,
    };
    const { container, rerender } = render(<GLTopBar {...props} />);
    expect(container.querySelector('.gl-topbar__bandeau')).toBeNull();
    const ref = vi.fn();
    rerender(<GLTopBar {...props} emplacementBandeau={ref} />);
    expect(container.querySelector('.gl-topbar__bandeau')).not.toBeNull();
    const emplacement = container.querySelector('.gl-topbar__bandeau');
    expect(ref).toHaveBeenCalledWith(emplacement);
    // Le bandeau logé est un `<header>` : dans une section, il ne fait pas un second « banner ».
    expect(emplacement.tagName).toBe('SECTION');
    expect(screen.getAllByRole('banner')).toHaveLength(1);
  });

  test('trois rangs de bouton sous la table, et la console garde le site', () => {
    const theme = lire('src/gl/styles/gl-theme.css');
    const debut = theme.indexOf("Un seul habillage pour l'élève");
    const fin = theme.indexOf("La table de jeu à l'écran de connexion");
    expect(debut).toBeGreaterThan(0);
    const charte = theme.slice(debut, fin);
    // Principal : l'or en relief, comme « Lancer les dés ».
    expect(charte).toMatch(/\.gl-btn--primary[\s\S]*?background: var\(--gl-laiton\)/);
    // Secondaire : contour de laiton ; discret : un lien.
    expect(charte).toMatch(/\.gl-btn--secondary \{[^}]*border-color: var\(--gl-laiton-bord\)/);
    expect(charte).toMatch(/\.gl-btn--ghost \{[^}]*text-decoration: underline/);
    // Tout est sous la table ou le compte d'un élève : rien ne touche la console du prof.
    for (const regle of charte.match(/^[^\s/*@}][^{]*\{/gm) || []) {
      expect(regle).toMatch(/gl-table|gl-body--table/);
    }
  });

  test('les filtres sont des plaques ; la feuille est un parchemin (feuille chargée à la demande)', () => {
    const charte = lire('src/gl/styles/gl-charte.css');
    expect(charte).toMatch(/\.gl-subtabs[\s\S]*?background: var\(--gl-parchemin\)/);
    expect(charte).toMatch(/button\.is-active \{[^}]*background: var\(--gl-laiton\)/);
    expect(charte).toMatch(/\.gl-body--table :is\(\.fm-modal-panel/);
    // Le shell connecté n'en paie pas le poids : aucune feuille du premier écran ne l'importe.
    expect(lire('src/gl/components/app/GLAppShell.jsx')).not.toContain('gl-charte.css');
    expect(lire('src/gl/main.jsx')).not.toContain('gl-charte.css');
    expect(lire('src/gl/components/GLSousOnglets.jsx')).toContain('gl-charte.css');
  });
});
