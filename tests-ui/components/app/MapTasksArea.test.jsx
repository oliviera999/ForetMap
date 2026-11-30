import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';

import { MapTasksArea } from '../../../src/components/app/MapTasksArea.jsx';

const probes = vi.hoisted(() => ({ map: [], tasks: [] }));
vi.mock('../../../src/components/map-views', () => ({
  MapView: (props) => {
    probes.map.push(props);
    return <div data-testid="map-view" />;
  },
}));
vi.mock('../../../src/components/tasks-views', () => ({
  TasksView: (props) => {
    probes.tasks.push(props);
    return <div data-testid="tasks-view" />;
  },
}));

const baseProps = {
  isTeacher: false,
  student: { id: 'S1' },
  maps: [{ id: 'm1' }],
  onMapChange: vi.fn(),
  useSplitMapTasks: false,
  tab: 'map',
  tutorialsModuleEnabled: true,
  canAccessSoloMapTasks: true,
  canSelfAssignTasks: true,
  canViewOtherUsersIdentity: true,
  onZoneUpdate: vi.fn(),
  onRefresh: vi.fn(),
  onForceLogout: vi.fn(),
  onLocationTasksFocus: vi.fn(),
  onNavigateToTasksForLocation: vi.fn(),
  onTaskFormOverlayOpenChange: vi.fn(),
  mapLocationFocus: null,
  onMapLocationFocusChange: vi.fn(),
  onOpenPlantCatalogPreview: vi.fn(),
};

describe('MapTasksArea', () => {
  beforeEach(() => {
    probes.map.length = 0;
    probes.tasks.length = 0;
  });

  test('vue scindée : région carte + tâches, MapView embedded, pas de vue solo', async () => {
    render(<MapTasksArea {...baseProps} useSplitMapTasks tab="maptasks" />);
    expect(
      screen.getByRole('region', { name: 'Vue carte, tâches et tutoriels' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('map-view')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('tasks-view')).toBeInTheDocument());
    expect(probes.map[0].embedded).toBe(true);
    expect(probes.map[0].onNavigateToTasksForLocation).toBeUndefined();
  });

  test('vue scindée : carte immédiate, tâches seulement après rAF (splitTasksReady)', async () => {
    let rafCb = null;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCb = cb;
      return 42;
    });
    try {
      render(<MapTasksArea {...baseProps} useSplitMapTasks tab="maptasks" />);
      await waitFor(() => expect(screen.getByTestId('map-view')).toBeInTheDocument());
      expect(screen.queryByTestId('tasks-view')).toBeNull();
      expect(typeof rafCb).toBe('function');
      await act(async () => {
        rafCb(0);
      });
      await waitFor(() => expect(screen.getByTestId('tasks-view')).toBeInTheDocument());
    } finally {
      rafSpy.mockRestore();
    }
  });

  test('vue scindée sans module tutoriels : aria-label court', () => {
    render(
      <MapTasksArea
        {...baseProps}
        useSplitMapTasks
        tab="maptasks"
        tutorialsModuleEnabled={false}
      />,
    );
    expect(screen.getByRole('region', { name: 'Vue carte et tâches' })).toBeInTheDocument();
  });

  test('asymétrie prof préservée : MapView du split sans canSelfAssignTasks, TasksView avec', async () => {
    render(
      <MapTasksArea
        {...baseProps}
        isTeacher
        useSplitMapTasks
        tab="maptasks"
        splitMapCanSelfAssignTasks={undefined}
        canSelfAssignTasks
        hasPermission={() => true}
        hasPermissionInRole={() => true}
      />,
    );
    await waitFor(() => expect(probes.map[0]).toBeTruthy());
    await waitFor(() => expect(probes.tasks[0]).toBeTruthy());
    expect(probes.map[0].canSelfAssignTasks).toBeUndefined();
    expect(probes.tasks[0].canSelfAssignTasks).toBe(true);
    expect(probes.tasks[0].hasPermission).toEqual(expect.any(Function));
  });

  test('onglet carte seul : MapView non embedded avec navigation vers les tâches', async () => {
    render(<MapTasksArea {...baseProps} tab="map" />);
    await waitFor(() => expect(screen.getByTestId('map-view')).toBeInTheDocument());
    expect(screen.queryByTestId('tasks-view')).toBeNull();
    expect(probes.map[0].embedded).toBeUndefined();
    expect(probes.map[0].onNavigateToTasksForLocation).toBe(baseProps.onNavigateToTasksForLocation);
  });

  test('onglet carte seul : le panneau porte la classe qui relaie la hauteur (flex)', async () => {
    render(<MapTasksArea {...baseProps} tab="map" />);
    await waitFor(() => expect(screen.getByTestId('map-view')).toBeInTheDocument());
    const panel = screen.getByTestId('map-view').parentElement;
    expect(panel).toHaveClass('map-tasks-panel', 'map-tasks-panel--map');
    expect(panel?.hidden).toBe(false);
  });

  test('onglet tâches seul : TasksView câblé avec les props élève', async () => {
    render(<MapTasksArea {...baseProps} tab="tasks" canEnrollOnTasks={false} canSelfAssignTasks />);
    expect(screen.queryByTestId('map-view')).toBeNull();
    await waitFor(() => expect(probes.tasks[0]).toBeTruthy());
    expect(probes.tasks[0]).toMatchObject({
      isTeacher: false,
      canEnrollOnTasks: false,
      canSelfAssignTasks: true,
      canViewOtherUsersIdentity: true,
    });
    expect(probes.tasks[0].hasPermission).toBeUndefined();
  });

  test('keep-alive mobile : la carte reste montée (masquée) après passage aux tâches', async () => {
    const { rerender } = render(<MapTasksArea {...baseProps} tab="map" />);
    await waitFor(() => expect(screen.getByTestId('map-view')).toBeInTheDocument());
    rerender(<MapTasksArea {...baseProps} tab="tasks" />);
    await waitFor(() => expect(screen.getByTestId('tasks-view')).toBeInTheDocument());
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
    const mapWrap = screen.getByTestId('map-view').parentElement;
    expect(mapWrap?.hidden).toBe(true);
  });

  test('gating élève : canAccessSoloMapTasks=false bloque carte et tâches hors split', () => {
    const { rerender } = render(
      <MapTasksArea {...baseProps} tab="map" canAccessSoloMapTasks={false} />,
    );
    expect(screen.queryByTestId('map-view')).toBeNull();
    rerender(<MapTasksArea {...baseProps} tab="tasks" canAccessSoloMapTasks={false} />);
    expect(screen.queryByTestId('tasks-view')).toBeNull();
  });
});
