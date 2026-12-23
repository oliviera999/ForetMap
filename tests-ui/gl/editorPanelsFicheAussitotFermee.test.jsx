import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

/**
 * Cause des échecs intermittents de « changer de biome (de catégorie) … la ferme sans POST
 * (E15) » : la ligne de base de `useDebouncedAutoSave` n'était reposée qu'après la peinture. Un
 * geste arrivé entre l'affichage de la fiche et cet instant la comparait à la fiche précédente et
 * l'enregistrait sans que rien ait été saisi.
 *
 * Ici la course est provoquée à chaque fois : un `MutationObserver` s'exécute en microtâche,
 * juste après l'écriture du DOM, donc avant les effets différés de React (une tâche plus tard).
 */
const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGlMock(...args) }));

import { GLSpeciesEditorPanel } from '../../src/gl/components/admin/GLSpeciesEditorPanel.jsx';
import { GLSpellsEditorPanel } from '../../src/gl/components/admin/GLSpellsEditorPanel.jsx';

const PANNEAUX = [
  {
    nom: 'espèces',
    Panneau: GLSpeciesEditorPanel,
    code: 'SP0001',
    filtre: 'Biome du catalogue',
    autre: 'savane',
    reponses: {
      '/api/gl/biomes': [
        { slug: 'sahara', nom: 'Sahara' },
        { slug: 'savane', nom: 'Savane' },
      ],
      '/api/gl/admin/species?biomeSlug=sahara&statut=all': {
        items: [{ species_code: 'SP0001', nom_commun: 'Fennec', type: 'faune' }],
      },
      '/api/gl/admin/species/SP0001': {
        species: {
          species_code: 'SP0001',
          biome_slug: 'sahara',
          type: 'faune',
          nom_commun: 'Fennec',
          statut: 'actif',
        },
      },
    },
    ligne: 'Fennec',
  },
  {
    nom: 'sorts',
    Panneau: GLSpellsEditorPanel,
    code: 'SL001',
    filtre: 'Catégorie',
    autre: 'mouvement',
    reponses: {
      '/api/gl/spell-categories': [
        { slug: 'vie', nom: 'Vie' },
        { slug: 'mouvement', nom: 'Mouvement' },
      ],
      '/api/gl/admin/spells?categorySlug=vie&statutFilter=all': {
        items: [{ spell_code: 'SL001', category_slug: 'vie', nom: 'Éclosion', tenir_v2: 0 }],
      },
      '/api/gl/admin/spells/SL001': {
        spell: { spell_code: 'SL001', category_slug: 'vie', nom: 'Éclosion', tenir_v2: 0 },
      },
    },
    ligne: 'Éclosion',
  },
];

let observer = null;
const actEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
beforeEach(() => apiGlMock.mockReset());
afterEach(() => {
  observer?.disconnect();
  globalThis.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
});

const champCode = (code) =>
  [...document.querySelectorAll('input')].find((input) => input.value === code);

describe('fiche refermée dès qu’elle paraît : rien n’est enregistré (E15)', () => {
  test.each(PANNEAUX)('$nom', async ({ Panneau, code, filtre, autre, reponses, ligne }) => {
    apiGlMock.mockImplementation(async (path) => reponses[path] ?? { items: [] });
    render(<Panneau />);
    await waitFor(() => expect(screen.getByText(ligne)).toBeInTheDocument());

    // Hors `act`, React diffère ses effets comme dans un navigateur.
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    const change = new Promise((resolve) => {
      observer = new MutationObserver(() => {
        if (!champCode(code)) return;
        observer.disconnect();
        const [select] = screen.getAllByLabelText(filtre);
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(
          select,
          autre,
        );
        select.dispatchEvent(new Event('change', { bubbles: true }));
        resolve();
      });
      observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    screen.getByText(ligne).click();
    await change;
    await waitFor(() => expect(champCode(code)).toBeUndefined());

    expect(apiGlMock.mock.calls.filter(([, method]) => /^(POST|PUT)$/.test(method))).toEqual([]);
  });
});
