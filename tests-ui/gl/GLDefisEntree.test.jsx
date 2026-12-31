import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'jeton',
}));

import {
  GLDefisEntree,
  scintillerPagesRevelees,
  SCINTILLEMENT_MS,
} from '../../src/gl/components/defis/GLDefisEntree.jsx';
import { resetGlTenirOluCache } from '../../src/gl/hooks/useGlTenirOlu.js';

describe('GLDefisEntree — la veillée en plein écran', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    resetGlTenirOluCache();
    apiGlMock.mockResolvedValue({
      actifs: true,
      mode: 'individuel',
      tourOuvert: false,
      types: [],
      defis: [],
      pages: { utilisees: 0, plafond: 2 },
      aReparer: [],
    });
  });

  test('rien n’est chargé avant l’appui ; la vue s’ouvre en dialogue, se ferme au bouton et à Échap', async () => {
    render(<GLDefisEntree gameId={7} />);
    const bouton = screen.getByTestId('gl-defis-entree-bouton');
    expect(apiGlMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('gl-defis-plein')).toBeNull();

    fireEvent.click(bouton);
    const vue = await waitFor(() => screen.getByTestId('gl-defis-plein'));
    expect(vue.getAttribute('role')).toBe('dialog');
    expect(vue.getAttribute('aria-modal')).toBe('true');
    // Hors du flux de la page : la vue prend tout l'écran, quelle que soit la colonne d'origine.
    expect(vue.parentElement).toBe(document.body);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/defis'));
    expect(document.activeElement).toBe(screen.getByTestId('gl-defis-fermer'));

    fireEvent.click(screen.getByTestId('gl-defis-fermer'));
    expect(screen.queryByTestId('gl-defis-plein')).toBeNull();
    expect(document.activeElement).toBe(bouton);

    fireEvent.click(bouton);
    await waitFor(() => screen.getByTestId('gl-defis-plein'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('gl-defis-plein')).toBeNull();
  });

  test('une page ouverte par-dessus : Échap ne quitte pas la veillée (DEC-183)', async () => {
    render(<GLDefisEntree gameId={7} />);
    fireEvent.click(screen.getByTestId('gl-defis-entree-bouton'));
    await waitFor(() => screen.getByTestId('gl-defis-plein'));
    const feuille = document.body.appendChild(document.createElement('div'));
    feuille.className = 'gl-page-feuille';
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('gl-defis-plein')).toBeInTheDocument();
    // Fermée, son image s'efface encore : Échap quitte déjà la veillée.
    const depart = document.body.appendChild(document.createElement('div'));
    depart.className = 'fm-depart';
    depart.appendChild(feuille);
    fireEvent.keyDown(document, { key: 'Escape' });
    depart.remove();
    expect(screen.queryByTestId('gl-defis-plein')).toBeNull();
  });

  test('sans partie, aucune entrée', () => {
    const { container } = render(<GLDefisEntree gameId={null} />);
    expect(container.firstChild).toBeNull();
  });

  test('« La veillée » : titre, sous-titre selon l’adresse, décor de la table, Olu ouvre la veillée', async () => {
    apiGlMock.mockImplementation(async (path) =>
      String(path).endsWith('/tenir/olu')
        ? {
            lignes: [
              {
                id: 'olu-105',
                moment: 'veillee',
                expression: 'joie',
                texte: 'La veillée commence. Un défi réussi, et une page se révèle sur le paysage.',
              },
            ],
            moments: {},
          }
        : {
            actifs: true,
            mode: 'equipe',
            tourOuvert: false,
            defiDuSoir: null,
            types: [],
            defis: [],
            pages: { utilisees: null, plafond: 2 },
            aReparer: [],
          },
    );
    render(<GLDefisEntree gameId={7} adresse="vous" label="La veillée" />);
    expect(screen.getByTestId('gl-defis-entree-bouton').textContent).toBe('La veillée');
    fireEvent.click(screen.getByTestId('gl-defis-entree-bouton'));
    const vue = await waitFor(() => screen.getByTestId('gl-defis-plein'));
    expect(vue.getAttribute('aria-label')).toBe('La veillée');
    expect(vue.querySelector('h2').textContent).toBe('La veillée');
    expect(screen.getByTestId('gl-veillee-sous-titre').textContent).toBe('Retissez la Trame');
    // La table de jeu habille la veillée.
    expect(vue.className).toContain('gl-table');
    await waitFor(() =>
      expect(screen.getByTestId('gl-olu-bulle').textContent).toContain('La veillée commence.'),
    );
  });

  test('sur le compte d’un élève : « Retisse la Trame » ; bouton par défaut « La veillée »', async () => {
    render(<GLDefisEntree gameId={7} />);
    expect(screen.getByTestId('gl-defis-entree-bouton').textContent).toBe('La veillée');
    fireEvent.click(screen.getByTestId('gl-defis-entree-bouton'));
    await waitFor(() => screen.getByTestId('gl-defis-plein'));
    expect(screen.getByTestId('gl-veillee-sous-titre').textContent).toBe('Retisse la Trame');
  });

  test('à la fermeture, la page révélée scintille sur le plateau, puis le contour revient', () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML =
        '<svg><circle class="gl-chasse-contour" data-zone-key="z1"></circle><circle class="gl-chasse-contour" data-zone-key="z2"></circle></svg>';
      expect(scintillerPagesRevelees(['z1', 'z1'])).toBe(1);
      const z1 = document.querySelector('[data-zone-key="z1"]');
      expect(z1.classList.contains('gl-veillee-scintille')).toBe(true);
      expect(
        document.querySelector('[data-zone-key="z2"]').classList.contains('gl-veillee-scintille'),
      ).toBe(false);
      vi.advanceTimersByTime(SCINTILLEMENT_MS + 10);
      expect(z1.classList.contains('gl-veillee-scintille')).toBe(false);
      expect(scintillerPagesRevelees([])).toBe(0);
    } finally {
      vi.useRealTimers();
      document.body.innerHTML = '';
    }
  });
});
