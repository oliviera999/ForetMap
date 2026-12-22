import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GLTenirEcranEquipe } from '../../src/gl/components/tenir/GLTenirEcranEquipe.jsx';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';
import {
  GL_TABLE_IMAGES,
  imageDeLaTable,
  peupleDeLEquipe,
  tableDeJeuActive,
  variablesDeLaTable,
  plateauDeLaTable,
  GL_TABLE_BOIS_PORTRAIT,
} from '../../src/gl/utils/glTableDeJeu.js';
import { GL_ASSET_PLACEHOLDER_URL } from '../../src/gl/assets/index.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
}));

/**
 * Lot ecrans-7, étape 1 — l'interrupteur « Table de jeu » (`modules.table_de_jeu_enabled`).
 * Coupé : aucune classe `.gl-table` dans le rendu de l'écran d'équipe, l'affichage d'avant.
 * Allumé : la classe est là ; sans image dans la médiathèque (`img()` rend le substitut), aucune
 * variable d'image n'est posée — la feuille prend ses replis.
 */

const gameState = {
  game: { id: 7, status: 'live' },
  teams: [
    { id: 2, name: 'Licornes A', type: 'unicorn' },
    { id: 3, name: 'Gnomes A', type: 'gnome' },
  ],
  roster: [{ playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 }],
};
const tenir = {
  enabled: true,
  surface: 'tablette',
  settings: { des_count: 2, des_mode_effectif: 'serveur' },
  round: { number: 1, phase: 'jeu' },
  permissions: { lancer: true },
};

function ecran(props = {}) {
  return (
    <GLTenirEcranEquipe
      gameState={gameState}
      tenir={tenir}
      teamId={2}
      onReloadGame={vi.fn()}
      board={<div data-testid="plateau-recu" />}
      {...props}
    />
  );
}

describe('La table de jeu — interrupteur et replis', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    window.sessionStorage.clear();
    apiGlMock.mockImplementation(async (path) => {
      if (String(path).endsWith('/tenir/tour')) return { round: { number: 1, phase: 'jeu' } };
      if (String(path).endsWith('/tenir/olu')) return { lignes: [], moments: {} };
      return {};
    });
  });

  test('interrupteur coupé : aucune classe .gl-table dans l’écran d’équipe', async () => {
    const { container } = render(ecran({ modules: { tableDeJeuEnabled: false } }));
    const racine = await screen.findByTestId('gl-tenir-equipe');
    expect(racine).not.toHaveClass('gl-table');
    expect(container.querySelector('.gl-table')).toBeNull();
    expect(racine.getAttribute('style')).toBeNull();
  });

  test('interrupteur allumé : la classe est là, en replis quand img() rend le substitut', async () => {
    render(ecran({ modules: { tableDeJeuEnabled: true } }));
    const racine = await screen.findByTestId('gl-tenir-equipe');
    expect(racine).toHaveClass('gl-table');
    // Aucune image dans la médiathèque de test : aucune variable d'image, la feuille prend ses
    // replis (dégradé brun, chêne, argent, verre).
    await waitFor(() => expect(racine.getAttribute('style') || '').not.toMatch(/--gl-/));
  });

  test('modules absents : la table est allumée, comme les autres modules', async () => {
    render(ecran());
    expect(await screen.findByTestId('gl-tenir-equipe')).toHaveClass('gl-table');
  });

  test('poste du prof (console) : jamais la table — la console reste l’outil ForêtMap', async () => {
    render(ecran({ modules: { tableDeJeuEnabled: true }, agirPourEquipe: true }));
    expect(await screen.findByTestId('gl-tenir-equipe')).not.toHaveClass('gl-table');
  });
});

describe('glTableDeJeu — fonctions pures', () => {
  test('tableDeJeuActive : défaut vrai, coupé seulement par `false`', () => {
    expect(tableDeJeuActive(null)).toBe(true);
    expect(tableDeJeuActive({})).toBe(true);
    expect(tableDeJeuActive({ tableDeJeuEnabled: true })).toBe(true);
    expect(tableDeJeuActive({ tableDeJeuEnabled: false })).toBe(false);
  });

  test('peupleDeLEquipe : gnome, licorne, sinon neutre', () => {
    expect(peupleDeLEquipe({ type: 'gnome' })).toBe('gnome');
    expect(peupleDeLEquipe({ type: 'unicorn' })).toBe('licorne');
    expect(peupleDeLEquipe({ type: 'chimere' })).toBe('neutre');
    expect(peupleDeLEquipe(null)).toBe('neutre');
  });

  test('variablesDeLaTable : une variable par image trouvée, rien pour le substitut', () => {
    expect(variablesDeLaTable(() => GL_ASSET_PLACEHOLDER_URL)).toEqual({});
    const trouvees = variablesDeLaTable((cle) =>
      cle === 'GL_table_bois' ? '/uploads/media-library/table_bois.webp' : GL_ASSET_PLACEHOLDER_URL,
    );
    expect(trouvees).toEqual({
      '--gl-table-bois-img': 'url("/uploads/media-library/table_bois.webp")',
    });
    expect(imageDeLaTable('GL_cadre_gnome', () => GL_ASSET_PLACEHOLDER_URL)).toBeNull();
    // Les clés de la médiathèque gardent leur forme `GL_…` (la clé réelle n'a pas le préfixe).
    expect(Object.values(GL_TABLE_IMAGES).every((cle) => cle.startsWith('GL_'))).toBe(true);
  });

  describe('une table par monde (lot fonds-1, DEC-173)', () => {
    const BOIS = '--gl-table-bois-img';
    const toutes = (cle) => `/uploads/${cle}.webp`;
    const sans = (prefixe) => (cle) =>
      cle.startsWith(prefixe) ? GL_ASSET_PLACEHOLDER_URL : toutes(cle);

    test('plateaux 1 à 4 : la table du monde, en largeur et en hauteur', () => {
      for (const plateau of [1, 2, 3, 4]) {
        const style = variablesDeLaTable(toutes, plateau);
        expect(style[BOIS]).toBe(`url("/uploads/GL_table_p${plateau}.webp")`);
        expect(style[GL_TABLE_BOIS_PORTRAIT]).toBe(
          `url("/uploads/GL_table_p${plateau}_portrait.webp")`,
        );
      }
    });

    test('sans plateau, ou hors des quatre : la table commune, sans image en hauteur', () => {
      for (const plateau of [undefined, 0, 5]) {
        const style = variablesDeLaTable(toutes, plateau);
        expect(style[BOIS]).toBe('url("/uploads/GL_table_bois.webp")');
        expect(style).not.toHaveProperty(GL_TABLE_BOIS_PORTRAIT);
      }
    });

    test('image du monde absente de la médiathèque : la table commune', () => {
      const style = variablesDeLaTable(sans('GL_table_p2'), 2);
      expect(style[BOIS]).toBe('url("/uploads/GL_table_bois.webp")');
      expect(style).not.toHaveProperty(GL_TABLE_BOIS_PORTRAIT);
    });

    test('partie pas encore lue : aucune image de table, les autres matières oui', () => {
      const style = variablesDeLaTable(toutes, plateauDeLaTable(undefined));
      expect(style).not.toHaveProperty(BOIS);
      expect(style).toHaveProperty('--gl-cadre-gnome-img');
    });

    test('plateauDeLaTable : le numéro du chapitre, 0 sans numéro, null sans partie', () => {
      expect(plateauDeLaTable({ chapter_plateau_number: '3' })).toBe(3);
      expect(plateauDeLaTable({ chapter_plateau_number: null })).toBe(0);
      expect(plateauDeLaTable(null)).toBeNull();
    });
  });
});
