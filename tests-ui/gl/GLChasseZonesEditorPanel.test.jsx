import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { GLChasseZonesEditorPanel } from '../../src/gl/components/GLChasseZonesEditorPanel.jsx';

// Audit du 01/12/2026, C22 : « Revenir au contour du fichier » pour une zone retracée à l'écran.

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

vi.mock('../../src/gl/hooks/useGlPctMapGestures.js', () => ({
  useGlPctMapGestures: () => ({ containerRef: { current: null }, imageRef: { current: null } }),
}));

vi.mock('../../src/gl/components/GLPctMapCanvas.jsx', () => ({
  GLPctMapCanvas: ({ children }) => <div data-testid="map-canvas">{children}</div>,
}));

vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  useGlAssetsReady: () => false,
}));

const zone = (overrides) => ({
  zoneKey: 'cz-p1-01',
  feuilletCode: 'ren-jungle-01',
  titrePrive: 'Zone 1',
  polygone: [
    [0.1, 0.1],
    [0.2, 0.1],
    [0.2, 0.2],
  ],
  geometriePrete: true,
  rangCase: 3,
  modifieEcran: false,
  ...overrides,
});

describe('GLChasseZonesEditorPanel — revenir au contour du fichier (C22)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('le bouton n’apparaît que pour une zone modifiée à l’écran', async () => {
    apiGlMock.mockResolvedValue({
      items: [zone(), zone({ zoneKey: 'cz-p1-02', modifieEcran: true })],
    });
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    await waitFor(() => expect(screen.getByText('cz-p1-02')).toBeInTheDocument());
    const boutons = screen.getAllByRole('button', { name: 'Revenir au contour du fichier' });
    expect(boutons).toHaveLength(1);
    expect(screen.getByText(/modifiée à l’écran/)).toBeInTheDocument();
  });

  test('un clic appelle la route, puis recharge la liste', async () => {
    let marquee = true;
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST') {
        marquee = false;
        return zone({ zoneKey: 'cz-p1-02' });
      }
      return { items: [zone({ zoneKey: 'cz-p1-02', modifieEcran: marquee })] };
    });
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    const bouton = await screen.findByRole('button', { name: 'Revenir au contour du fichier' });
    fireEvent.click(bouton);
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/admin/chasse-zones/cz-p1-02/revenir-fichier',
        'POST',
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Revenir au contour du fichier' }),
      ).not.toBeInTheDocument(),
    );
  });

  test('un refus du serveur s’affiche', async () => {
    apiGlMock.mockImplementation(async (_path, method) => {
      if (method === 'POST') throw new Error('Contour du fichier introuvable ou invalide');
      return { items: [zone({ modifieEcran: true })] };
    });
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir au contour du fichier' }));
    expect(
      await screen.findByText('Contour du fichier introuvable ou invalide'),
    ).toBeInTheDocument();
  });
});
