import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';
import { GLChasseZonesEditorPanel } from '../../src/gl/components/GLChasseZonesEditorPanel.jsx';

// Audit du 01/12/2026, C22 : « Revenir au contour du fichier » pour une zone retracée à l'écran.
// Audit du 02/12/2026, E34 et N3 : « Revenir au contour du fichier » et « Effacer » demandent
// une confirmation (refus → aucun appel) et disent leur réussite.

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
    vi.restoreAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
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

describe('GLChasseZonesEditorPanel — confirmation avant d’effacer un tracé (E34, N3)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    vi.restoreAllMocks();
    apiGlMock.mockImplementation(async (_path, method) => {
      if (method) return zone({ modifieEcran: false });
      return { items: [zone({ modifieEcran: true })] };
    });
  });

  test('« Revenir au contour du fichier » refusé : aucun appel', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir au contour du fichier' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    expect(confirmSpy.mock.calls[0][0]).toContain(
      'Le contour tracé à la main sera remplacé par celui du catalogue.',
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(apiGlMock.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(0);
  });

  test('« Revenir au contour du fichier » accepté : appel et message de réussite', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir au contour du fichier' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/admin/chasse-zones/cz-p1-01/revenir-fichier',
        'POST',
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Contour du fichier rétabli pour cz-p1-01.',
    );
  });

  test('« Effacer » refusé : aucun appel', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Effacer' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(apiGlMock.mock.calls.filter(([, method]) => method === 'PUT')).toHaveLength(0);
  });

  test('« Effacer » accepté : contour vidé et message de réussite', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<GLChasseZonesEditorPanel plateauNumber={1} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Effacer' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/admin/chasse-zones/cz-p1-01/polygone',
        'PUT',
        {
          polygone: null,
        },
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Contour de cz-p1-01 effacé.');
  });
});

/** E40 (audit G&L du 03/12) : le bouton rouge dit ce qu'il fait, pas « Supprimer ». */
describe('GLChasseZonesEditorPanel — libellé du bouton de confirmation (E40)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    vi.restoreAllMocks();
    apiGlMock.mockImplementation(async (_path, method) => {
      if (method) return zone({ modifieEcran: false });
      return { items: [zone({ modifieEcran: true })] };
    });
  });

  test('« Revenir au contour du fichier » : le bouton dit « Revenir au fichier »', async () => {
    render(
      <AppDialogsProvider>
        <GLChasseZonesEditorPanel plateauNumber={1} />
      </AppDialogsProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir au contour du fichier' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Revenir au fichier' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });
});
