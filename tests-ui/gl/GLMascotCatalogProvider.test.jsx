import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));
// Le moteur de rendu partagé avec ForêtMap n'est pas éprouvé ici : on note seulement qu'il est
// choisi (le pack), plutôt que l'avatar de repli G&L.
vi.mock('../../src/shared/mascot/VisitMapMascotRenderer.jsx', () => ({
  default: ({ mascotId }) => <div data-testid="pack-renderer" data-mascot-id={mascotId} />,
}));

const { GLMascotCatalogProvider } = await import('../../src/gl/context/GLMascotCatalogContext.jsx');
const { GLMascotRenderer } = await import('../../src/gl/components/GLMascotRenderer.jsx');

const PACK = {
  id: 'srv-gnome-mousse',
  label: 'Gnome mousse',
  type: 'gnome',
  renderer: 'sprite_cut',
  spriteCut: { stateFrames: { idle: { srcs: ['/uploads/p/idle_0.png'], fps: 8 } } },
};

function plateau(props, mascotId = PACK.id) {
  return render(
    <GLMascotCatalogProvider {...props}>
      <GLMascotRenderer mascotId={mascotId} boardMode fallbackType="gnome" size={48} />
    </GLMascotCatalogProvider>,
  );
}

/**
 * Bug du 30/11/2026 : la tablette d'équipe et la projection (sans compte) montaient le provider
 * sans catalogue — toutes les mascottes du plateau tombaient en avatar SVG de repli.
 */
describe('GLMascotCatalogProvider — tablette d’équipe et projection', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('sans compte, avec jeton : le catalogue de rendu, le pack animé sur le plateau', async () => {
    let livrer;
    apiGlMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          livrer = resolve;
        }),
    );
    const { container } = plateau({ token: null, temoinToken: 'jeton-tablette' });
    // Pendant le chargement : l'emplacement vide, ni le pack ni l'ancien dessin.
    const vide = container.querySelector('[data-renderer="gl-loading"]');
    expect(vide).toBeTruthy();
    expect(vide).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeNull();
    expect(screen.queryByTestId('pack-renderer')).toBeNull();
    await act(async () => {
      livrer({ mascots: [PACK], temoin: null });
    });
    await waitFor(() => expect(screen.getByTestId('pack-renderer')).toBeTruthy());
    expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeNull();
    expect(apiGlMock.mock.calls.map(([p]) => p)).toEqual(['/api/gl/mascots/affichage']);
  });

  test('après chargement, un id inconnu retombe sur le repli, sans erreur', async () => {
    apiGlMock.mockResolvedValue({ mascots: [PACK], temoin: null });
    const { container } = plateau({ token: null, temoinToken: 'jeton' }, 'srv-depublie');
    await waitFor(() =>
      expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeTruthy(),
    );
  });

  test('une erreur réseau termine le chargement : repli, jamais un emplacement vide figé', async () => {
    apiGlMock.mockRejectedValue(new Error('hors ligne'));
    const { container } = plateau({ token: null, temoinToken: 'jeton' });
    await waitFor(() =>
      expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeTruthy(),
    );
    expect(container.querySelector('[data-renderer="gl-loading"]')).toBeNull();
  });

  test('sans compte ni jeton : rien n’est demandé, repli immédiat (inchangé)', () => {
    const { container } = plateau({ token: null });
    expect(apiGlMock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeTruthy();
  });

  test('avec un compte : le catalogue de choix, comme avant', async () => {
    apiGlMock.mockResolvedValue({ mascots: [PACK], assignments: [], temoin: null });
    plateau({ token: 'compte' });
    await waitFor(() => expect(screen.getByTestId('pack-renderer')).toBeTruthy());
    expect(apiGlMock.mock.calls.map(([p]) => p)).toEqual(['/api/gl/mascots']);
  });

  // Audit du 14/12/2026 : la vitrine « Découvrir sans compte » montrait l'avatar de repli — le
  // shell monte le provider sans jeton pour un invité, rien n'était chargé.
  test('vitrine de découverte (`affichage`) : le catalogue de rendu, le pack animé', async () => {
    apiGlMock.mockResolvedValue({ mascots: [PACK], temoin: null });
    const { container } = plateau({ token: null, affichage: true });
    await waitFor(() => expect(screen.getByTestId('pack-renderer')).toBeTruthy());
    expect(container.querySelector('[data-renderer="gl-fallback"]')).toBeNull();
    expect(apiGlMock.mock.calls.map(([p]) => p)).toEqual(['/api/gl/mascots/affichage']);
  });
});
