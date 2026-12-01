import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

vi.mock('../../src/gl/hooks/useGLZoneMusic.js', () => ({
  useGLZoneMusic: () => ({ previewUrl: vi.fn(), stopAll: vi.fn() }),
}));

// Renvoie directement les coordonnées client comme pourcentages image, pour
// piloter le glisser-déposer depuis les tests (jsdom n'a pas de layout réel).
vi.mock('../../src/gl/hooks/useGlPctMapGestures.js', () => ({
  useGlPctMapGestures: () => ({
    containerRef: { current: null },
    imageRef: { current: null },
    toImagePct: (clientX, clientY) => ({ x: clientX, y: clientY }),
  }),
}));

vi.mock('../../src/gl/components/GLPctMapCanvas.jsx', () => ({
  GLPctMapCanvas: ({ children, onMapClick }) => (
    <div
      data-testid="map-canvas"
      role="button"
      tabIndex={0}
      onClick={(e) => onMapClick?.({ x: 50, y: 50 }, e)}
      onKeyDown={() => {}}
    >
      {children}
    </div>
  ),
}));

// Expose une poignée de glisser-déposer par repère sans interférer avec les
// requêtes par nom de bouton des autres tests (libellé technique distinct).
vi.mock('../../src/gl/components/GLBoardMarkers.jsx', () => ({
  GLBoardMarkers: ({ markers = [], onMarkerPointerDown }) => (
    <div data-testid="board-markers">
      {markers.map((marker) => (
        <button
          key={marker.id}
          type="button"
          aria-label={`drag-marker-${marker.id}`}
          onPointerDown={(event) => onMarkerPointerDown?.(event, marker)}
        />
      ))}
    </div>
  ),
}));

function dispatchPointerEvent(type, clientX, clientY) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.clientX = clientX;
  event.clientY = clientY;
  window.dispatchEvent(event);
}

vi.mock('../../src/gl/components/GLMarkerEventEditor.jsx', () => ({
  GLMarkerEventEditor: () => null,
}));

vi.mock('../../src/gl/components/GLMarkerAppearanceEditor.jsx', () => ({
  GLMarkerAppearanceEditor: () => null,
  EMPTY_APPEARANCE_FORM: {},
  appearanceFormFromMarker: () => ({}),
  appearanceDefaultsForEventType: () => null,
  appearanceToPayload: () => ({}),
}));

import { GLChapterMapStudio } from '../../src/gl/components/GLChapterMapStudio.jsx';

describe('GLChapterMapStudio', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (url) => {
      if (String(url).includes('/api/gl/kingdom-map/zones')) {
        return {
          zones: [
            {
              id: 1,
              label: 'Zone test',
              color: '#22c55e',
              points: [
                { x: 10, y: 10 },
                { x: 20, y: 10 },
                { x: 15, y: 20 },
              ],
            },
          ],
        };
      }
      return { items: [] };
    });
  });

  test('affiche les toolbars repères et zones après chargement', async () => {
    render(
      <GLChapterMapStudio
        chapterId={42}
        chapterSlug="foret-magique"
        chapterTitle="Forêt magique"
        mapImageUrl="/maps/map-foret.svg"
        markers={[]}
        zoneMusicEnabled={false}
        onReload={vi.fn()}
        onError={vi.fn()}
        onInfo={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Dessiner une zone/i })).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Ajouter un repère/i })).toBeTruthy();
    expect(screen.getByText('Zone test')).toBeTruthy();
  });

  test('déplace un repère sélectionné au clic sur la carte', async () => {
    const onReload = vi.fn();
    const onInfo = vi.fn();
    render(
      <GLChapterMapStudio
        chapterId={42}
        chapterSlug="foret-magique"
        chapterTitle="Forêt magique"
        mapImageUrl="/maps/map-foret.svg"
        markers={[{ id: 9, label: 'Repère test', x_pct: 10, y_pct: 20, order_index: 0 }]}
        zoneMusicEnabled={false}
        onReload={onReload}
        onError={vi.fn()}
        onInfo={onInfo}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Repère test/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Repère test/i }));
    fireEvent.click(screen.getByTestId('map-canvas'));

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/chapters/admin/markers/9',
        'PUT',
        expect.objectContaining({ xPct: 50, yPct: 50 }),
      );
    });
    expect(onInfo).toHaveBeenCalledWith('Position du repère mise à jour');
  });

  test('enregistre la position finale du glisser-déposer (pas une position intermédiaire)', async () => {
    const onReload = vi.fn();
    render(
      <GLChapterMapStudio
        chapterId={42}
        chapterSlug="foret-magique"
        chapterTitle="Forêt magique"
        mapImageUrl="/maps/map-foret.svg"
        markers={[{ id: 9, label: 'Repère test', x_pct: 10, y_pct: 20, order_index: 0 }]}
        zoneMusicEnabled={false}
        onReload={onReload}
        onError={vi.fn()}
        onInfo={vi.fn()}
      />,
    );

    const handle = await screen.findByLabelText('drag-marker-9');

    // Amorce du glisser : sélection + dragState (re-render committé séparément).
    fireEvent.pointerDown(handle);

    // Plusieurs déplacements puis le relâchement dans le même lot : les setState
    // des `pointermove` ne sont pas encore committés quand `pointerup` s'exécute.
    // Le PUT doit néanmoins porter la position finale (70/80), via la ref.
    await act(async () => {
      dispatchPointerEvent('pointermove', 30, 30);
      dispatchPointerEvent('pointermove', 70, 80);
      dispatchPointerEvent('pointerup', 70, 80);
    });

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/chapters/admin/markers/9', 'PUT', {
        xPct: 70,
        yPct: 80,
      });
    });
    // Aucune persistance d'une position périmée (10/20 = position de départ).
    expect(apiGlMock).not.toHaveBeenCalledWith(
      '/api/gl/chapters/admin/markers/9',
      'PUT',
      expect.objectContaining({ xPct: 10, yPct: 20 }),
    );
  });

  test('affiche les numéros de parcours dans la liste des repères', async () => {
    render(
      <GLChapterMapStudio
        chapterId={42}
        chapterSlug="foret-magique"
        chapterTitle="Forêt magique"
        mapImageUrl="/maps/map-foret.svg"
        markers={[
          { id: 9, label: 'Repère B', x_pct: 10, y_pct: 20, order_index: 1 },
          { id: 8, label: 'Repère A', x_pct: 30, y_pct: 40, order_index: 0 },
        ]}
        zoneMusicEnabled={false}
        onReload={vi.fn()}
        onError={vi.fn()}
        onInfo={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Repère A/i })).toBeTruthy();
    });

    const numbers = document.querySelectorAll('.gl-markers-list__path-number');
    expect(numbers).toHaveLength(2);
    expect(numbers[0]?.textContent).toBe('1');
    expect(numbers[1]?.textContent).toBe('2');
    expect(
      screen.getByText('Repère A').closest('button')?.querySelector('.gl-markers-list__path-number')
        ?.textContent,
    ).toBe('1');
    expect(
      screen.getByText('Repère B').closest('button')?.querySelector('.gl-markers-list__path-number')
        ?.textContent,
    ).toBe('2');
  });

  test('duplique un repère depuis la liste', async () => {
    const onReload = vi.fn();
    const onInfo = vi.fn();
    render(
      <GLChapterMapStudio
        chapterId={42}
        chapterSlug="foret-magique"
        chapterTitle="Forêt magique"
        mapImageUrl="/maps/map-foret.svg"
        markers={[
          {
            id: 9,
            label: 'Repère test',
            x_pct: 10,
            y_pct: 20,
            order_index: 0,
            event_type: 'question',
            event_config: { version: 1 },
          },
        ]}
        zoneMusicEnabled={false}
        onReload={onReload}
        onError={vi.fn()}
        onInfo={onInfo}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Dupliquer$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /^Dupliquer$/i })[0]);

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/chapters/admin/42/markers',
        'POST',
        expect.objectContaining({
          label: 'Repère test (copie)',
          xPct: 13,
          yPct: 23,
        }),
      );
    });
    expect(onInfo).toHaveBeenCalledWith('Repère dupliqué');
  });

  describe('supprimer un repère occupé (audit G&L du 02/12, C26, contrat du lot E)', () => {
    const MARKER = { id: 9, label: 'Repère test', x_pct: 10, y_pct: 20, order_index: 0 };

    function occupe(equipes) {
      const err = new Error('Une équipe est sur cette case : elle repartira du départ.');
      err.status = 409;
      err.code = 'REPERE_OCCUPE';
      err.body = { error: err.message, code: 'REPERE_OCCUPE', equipes };
      return err;
    }

    function mountWithDelete(equipes) {
      apiGlMock.mockImplementation(async (url, method) => {
        if (String(url).includes('/api/gl/kingdom-map/zones')) return { zones: [] };
        if (method === 'DELETE') {
          if (String(url).endsWith('?confirm=1')) return { ok: true };
          throw occupe(equipes);
        }
        return { items: [] };
      });
      const onReload = vi.fn();
      const onInfo = vi.fn();
      const onError = vi.fn();
      render(
        <GLChapterMapStudio
          chapterId={42}
          chapterSlug="foret-magique"
          chapterTitle="Forêt magique"
          mapImageUrl="/maps/map-foret.svg"
          markers={[MARKER]}
          zoneMusicEnabled={false}
          onReload={onReload}
          onError={onError}
          onInfo={onInfo}
        />,
      );
      return { onReload, onInfo, onError };
    }

    async function clickDelete() {
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Repère test/i })).toBeTruthy();
      });
      fireEvent.click(screen.getByRole('button', { name: /Repère test/i }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /^Supprimer$/ })).toBeTruthy();
      });
      fireEvent.click(screen.getByRole('button', { name: /^Supprimer$/ }));
    }

    const deletes = () => apiGlMock.mock.calls.filter(([, method]) => method === 'DELETE');

    test('409 REPERE_OCCUPE → seconde confirmation → `?confirm=1`', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { onInfo, onReload, onError } = mountWithDelete([
        { teamId: 3, teamName: 'Gnomes A', gameId: 7, gameName: 'Partie X', gameStatus: 'live' },
      ]);
      await clickDelete();

      await waitFor(() => expect(deletes()).toHaveLength(2));
      expect(deletes().map(([url]) => url)).toEqual([
        '/api/gl/chapters/admin/markers/9',
        '/api/gl/chapters/admin/markers/9?confirm=1',
      ]);
      expect(confirmSpy).toHaveBeenCalledTimes(2);
      expect(confirmSpy.mock.calls[0][0]).toBe('Supprimer ce repère ?');
      expect(confirmSpy.mock.calls[1][0]).toBe(
        'Une équipe est sur cette case (Gnomes A, partie Partie X) : elle repartira du départ. Supprimer quand même ?',
      );
      await waitFor(() => expect(onInfo).toHaveBeenCalledWith('Repère supprimé'));
      expect(onReload).toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('plusieurs équipes : message au pluriel', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      mountWithDelete([
        { teamId: 3, teamName: 'Gnomes A', gameId: 7, gameName: 'Partie X', gameStatus: 'live' },
        {
          teamId: 4,
          teamName: 'Licornes B',
          gameId: 8,
          gameName: 'Partie Y',
          gameStatus: 'paused',
        },
      ]);
      await clickDelete();

      await waitFor(() => expect(deletes()).toHaveLength(2));
      expect(confirmSpy.mock.calls[1][0]).toBe(
        'Des équipes sont sur cette case (Gnomes A, partie Partie X ; Licornes B, partie Partie Y) : elles repartiront du départ. Supprimer quand même ?',
      );
      confirmSpy.mockRestore();
    });

    test('seconde confirmation refusée : aucun second appel', async () => {
      const confirmSpy = vi
        .spyOn(window, 'confirm')
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false);
      const { onInfo, onError } = mountWithDelete([
        { teamId: 3, teamName: 'Gnomes A', gameId: 7, gameName: 'Partie X', gameStatus: 'live' },
      ]);
      await clickDelete();

      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(2));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(deletes()).toHaveLength(1);
      expect(onInfo).not.toHaveBeenCalledWith('Repère supprimé');
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });
  });
});
