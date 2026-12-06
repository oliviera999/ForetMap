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

// Les confirmations passent par `window.confirm` (repli natif) ; on garde en plus leurs options
// (`danger`, `confirmLabel`) pour vérifier le libellé du bouton rouge (audit G&L du 03/12, C29).
const confirmOpts = [];
vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({
    confirm: async (opts) => {
      confirmOpts.push(opts);
      return window.confirm(String(opts?.message ?? ''));
    },
    prompt: async () => null,
    notify: () => {},
  }),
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
    confirmOpts.length = 0;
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

  describe('chemin modifié pendant une partie (audit G&L du 03/12, C29)', () => {
    const MARKERS = [
      { id: 8, label: 'Départ A', x_pct: 10, y_pct: 20, order_index: 0, event_type: 'start' },
      { id: 9, label: 'Camp B', x_pct: 60, y_pct: 70, order_index: 1, event_type: 'question' },
    ];
    const PARTIES = [{ gameId: 7, gameName: 'Partie X', gameStatus: 'live' }];

    function cheminEnJeu(changement) {
      const err = new Error('Une partie en cours utilise ce chemin.');
      err.status = 409;
      err.code = 'CHEMIN_EN_JEU';
      err.body = { error: err.message, code: 'CHEMIN_EN_JEU', changement, parties: PARTIES };
      return err;
    }

    /** Toute écriture sans `?confirm=1` répond 409 `CHEMIN_EN_JEU` (changement donné par méthode). */
    function mountEnJeu(changements) {
      apiGlMock.mockImplementation(async (url, method) => {
        if (String(url).includes('/api/gl/kingdom-map/zones')) return { zones: [] };
        if (changements[method]) {
          if (String(url).endsWith('?confirm=1')) return { ok: true };
          throw cheminEnJeu(changements[method]);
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
          markers={MARKERS}
          zoneMusicEnabled={false}
          onReload={onReload}
          onError={onError}
          onInfo={onInfo}
        />,
      );
      return { onReload, onInfo, onError };
    }

    const calls = (method) => apiGlMock.mock.calls.filter(([, m]) => m === method);

    async function settle() {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    }

    test('duplication du camp : confirmation nommée, puis `?confirm=1`', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { onInfo, onError } = mountEnJeu({ POST: 'camp_ajoute' });
      await waitFor(() =>
        expect(screen.getAllByRole('button', { name: /^Dupliquer$/ })).toHaveLength(2),
      );
      fireEvent.click(screen.getAllByRole('button', { name: /^Dupliquer$/ })[1]);

      await waitFor(() => expect(calls('POST')).toHaveLength(2));
      expect(calls('POST').map(([url]) => url)).toEqual([
        '/api/gl/chapters/admin/42/markers',
        '/api/gl/chapters/admin/42/markers?confirm=1',
      ]);
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(confirmSpy.mock.calls[0][0]).toMatch(/^Une partie en cours utilise ce chemin : /);
      expect(confirmOpts.at(-1)).toMatchObject({
        danger: true,
        confirmLabel: 'Modifier quand même',
      });
      await waitFor(() => expect(onInfo).toHaveBeenCalledWith('Repère dupliqué'));
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('duplication refusée : un seul appel, aucune erreur', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { onInfo, onError } = mountEnJeu({ POST: 'insertion' });
      await waitFor(() =>
        expect(screen.getAllByRole('button', { name: /^Dupliquer$/ })).toHaveLength(2),
      );
      fireEvent.click(screen.getAllByRole('button', { name: /^Dupliquer$/ })[0]);
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
      expect(confirmSpy.mock.calls[0][0]).toBe(
        'Une partie utilise ce chapitre : les équipes plus loin changeront de numéro de case. Modifier quand même ?',
      );
      await settle();
      expect(calls('POST')).toHaveLength(1);
      expect(onInfo).not.toHaveBeenCalledWith('Repère dupliqué');
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('suppression du camp : seconde confirmation, puis `?confirm=1`', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { onInfo, onError } = mountEnJeu({ DELETE: 'camp_supprime' });
      await waitFor(() => expect(screen.getByRole('button', { name: /Camp B/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /Camp B/ }));
      await waitFor(() => expect(screen.getByRole('button', { name: /^Supprimer$/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /^Supprimer$/ }));

      await waitFor(() => expect(calls('DELETE')).toHaveLength(2));
      expect(calls('DELETE')[1][0]).toBe('/api/gl/chapters/admin/markers/9?confirm=1');
      expect(confirmSpy).toHaveBeenCalledTimes(2);
      expect(confirmSpy.mock.calls[1][0]).toMatch(/^Une partie en cours utilise ce chemin : /);
      expect(confirmOpts.at(-1)).toMatchObject({
        danger: true,
        confirmLabel: 'Supprimer quand même',
      });
      await waitFor(() => expect(onInfo).toHaveBeenCalledWith('Repère supprimé'));
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('suppression refusée : un seul appel, aucune erreur', async () => {
      const confirmSpy = vi
        .spyOn(window, 'confirm')
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false);
      const { onInfo, onError } = mountEnJeu({ DELETE: 'suppression' });
      await waitFor(() => expect(screen.getByRole('button', { name: /Départ A/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /Départ A/ }));
      await waitFor(() => expect(screen.getByRole('button', { name: /^Supprimer$/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /^Supprimer$/ }));
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(2));
      await settle();
      expect(calls('DELETE')).toHaveLength(1);
      expect(onInfo).not.toHaveBeenCalledWith('Repère supprimé');
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('case occupée qui est aussi le camp : un seul message réunit les deux avis', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      apiGlMock.mockImplementation(async (url, method) => {
        if (String(url).includes('/api/gl/kingdom-map/zones')) return { zones: [] };
        if (method === 'DELETE') {
          if (String(url).endsWith('?confirm=1')) return { ok: true };
          const err = new Error('Une équipe est sur cette case : elle repartira du départ.');
          err.status = 409;
          err.code = 'REPERE_OCCUPE';
          err.body = {
            code: 'REPERE_OCCUPE',
            equipes: [{ teamId: 3, teamName: 'Gnomes A', gameId: 7, gameName: 'Partie X' }],
            changement: 'camp_supprime',
            parties: PARTIES,
          };
          throw err;
        }
        return { items: [] };
      });
      render(
        <GLChapterMapStudio
          chapterId={42}
          chapterSlug="foret-magique"
          chapterTitle="Forêt magique"
          mapImageUrl="/maps/map-foret.svg"
          markers={MARKERS}
          zoneMusicEnabled={false}
          onReload={vi.fn()}
          onError={vi.fn()}
          onInfo={vi.fn()}
        />,
      );
      await waitFor(() => expect(screen.getByRole('button', { name: /Camp B/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /Camp B/ }));
      await waitFor(() => expect(screen.getByRole('button', { name: /^Supprimer$/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /^Supprimer$/ }));
      await waitFor(() => expect(calls('DELETE')).toHaveLength(2));
      expect(confirmSpy).toHaveBeenCalledTimes(2);
      expect(confirmSpy.mock.calls[1][0]).toMatch(
        /^Une équipe est sur cette case \(Gnomes A, partie Partie X\) : elle repartira du départ\. Une partie en cours utilise ce chemin : .* Supprimer quand même \?$/,
      );
      confirmSpy.mockRestore();
    });

    test('enregistrement d’un ordre changé (PUT) : confirmation, puis `?confirm=1`', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { onError } = mountEnJeu({ PUT: 'ordre' });
      await waitFor(() => expect(screen.getByRole('button', { name: /Départ A/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /Départ A/ }));
      fireEvent.change(screen.getByLabelText('Ordre'), { target: { value: '5' } });
      await waitFor(() => expect(calls('PUT')).toHaveLength(2), { timeout: 3000 });
      expect(calls('PUT').map(([url]) => url)).toEqual([
        '/api/gl/chapters/admin/markers/8',
        '/api/gl/chapters/admin/markers/8?confirm=1',
      ]);
      expect(calls('PUT')[1][2].orderIndex).toBe(5);
      expect(confirmSpy.mock.calls[0][0]).toMatch(/l’ordre des cases changera/);
      expect(confirmOpts.at(-1)).toMatchObject({
        danger: true,
        confirmLabel: 'Modifier quand même',
      });
      expect(onError).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });

    test('ordre changé refusé : pas d’erreur, l’ordre revient à celui du repère', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { onError } = mountEnJeu({ PUT: 'ordre' });
      await waitFor(() => expect(screen.getByRole('button', { name: /Départ A/ })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /Départ A/ }));
      fireEvent.change(screen.getByLabelText('Ordre'), { target: { value: '5' } });
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1), { timeout: 3000 });
      await waitFor(() => expect(screen.getByLabelText('Ordre')).toHaveValue(0));
      await settle();
      expect(calls('PUT')).toHaveLength(1);
      expect(onError).not.toHaveBeenCalled();
      expect(document.querySelector('.gl-error')).toBeNull();
      confirmSpy.mockRestore();
    });

    test('création d’un repère (POST) refusée : pas d’erreur, rien de créé', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { onError, onInfo } = mountEnJeu({ POST: 'camp_ajoute' });
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /Ajouter un repère/ })).toBeTruthy(),
      );
      fireEvent.click(screen.getByRole('button', { name: /Ajouter un repère/ }));
      fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Après le camp' } });
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1), { timeout: 3000 });
      await settle();
      expect(calls('POST')).toHaveLength(1);
      expect(onInfo).not.toHaveBeenCalledWith('Repère ajouté');
      expect(onError).not.toHaveBeenCalled();
      expect(document.querySelector('.gl-error')).toBeNull();
      confirmSpy.mockRestore();
    });
  });
});
