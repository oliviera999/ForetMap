import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { peutMenerAuCamp, useGLMarkerArrival } from '../../src/gl/hooks/useGLMarkerArrival.js';
import { GLMarkerEffectPopover } from '../../src/gl/components/GLMarkerEffectPopover.jsx';
import { texteArriveeCamp } from '../../src/gl/utils/glArriveeAuCamp.js';

/**
 * Lot J (audit du 03/12/2026, choix du prof du 02/12) — une case « avance de N » qui peut poser
 * l'équipe sur le camp d'une partie « Tenir » : le prof répond à « Compter comme arrivée au
 * camp ? » avant que la case soit présentée (`present-arrival`) ou appliquée (`apply-effects`).
 * L'écran ne connaît ni le Sentier ni les réglages du serveur : il demande dès que l'avance de
 * la case atteint le camp ; le serveur ne compte que si l'équipe y arrive vraiment.
 */

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

const caseAvance = (id, order, deltaMove) => ({
  id,
  label: `Case ${id}`,
  order_index: order,
  x_pct: 10 * order,
  y_pct: 20,
  event_type: 'behavior',
  description: 'Un vent porte la caravane.',
  event_config: {
    version: 2,
    effects: { neutral: { deltaPv: 0, deltaGems: 0, deltaMove, passTurn: false } },
  },
});
const pointSimple = (id, order) => ({
  id,
  label: `Case ${id}`,
  order_index: order,
  x_pct: 10 * order,
  y_pct: 20,
  event_type: 'point',
});

// Chemin : 1 départ, 2 « avance de 2 » (mène au camp), 3, 4 camp ; 5 « avance de 1 » hors chemin
// utile (posée en 0 pour le test « trop loin »).
const DEPART = pointSimple(1, 0);
const AVANCE_CAMP = caseAvance(2, 1, 2);
const ETAPE = pointSimple(3, 2);
const CAMP = pointSimple(4, 3);
const MARKERS = [DEPART, AVANCE_CAMP, ETAPE, CAMP];
const PRESENT = '/api/gl/games/42/markers/2/present-arrival';

describe('peutMenerAuCamp', () => {
  const chemin = MARKERS;
  test('avance qui atteint le camp → vrai ; trop courte, déjà au camp, sans avance → faux', () => {
    const equipe = (pos) => ({ id: 1, type: 'gnome', position_marker_id: pos });
    expect(peutMenerAuCamp({ marker: AVANCE_CAMP, team: equipe(2), sortedMarkers: chemin })).toBe(
      true,
    );
    expect(
      peutMenerAuCamp({ marker: caseAvance(9, 9, 1), team: equipe(2), sortedMarkers: chemin }),
    ).toBe(false);
    expect(peutMenerAuCamp({ marker: AVANCE_CAMP, team: equipe(4), sortedMarkers: chemin })).toBe(
      false,
    );
    expect(peutMenerAuCamp({ marker: ETAPE, team: equipe(3), sortedMarkers: chemin })).toBe(false);
    expect(peutMenerAuCamp({ marker: AVANCE_CAMP, team: null, sortedMarkers: chemin })).toBe(false);
  });
});

describe('useGLMarkerArrival — question du camp avant present-arrival (lot J)', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockImplementation(async (path, _m, body) =>
      path === PRESENT
        ? {
            markerId: 2,
            effectSummary: 'L’équipe avance de 2 cases.',
            ...(body?.compterArrivee ? { summary: { camp: true, premiereArrivee: true } } : {}),
          }
        : {},
    );
  });

  const monter = (options = {}) =>
    renderHook(() =>
      useGLMarkerArrival({
        teams: [{ id: 1, type: 'gnome', position_marker_id: 2 }],
        markers: MARKERS,
        gameId: 42,
        watchTeamId: 1,
        boardMovement: { isNumberedPath: true },
        demanderArriveeCamp: true,
        ...options,
      }),
    );
  const presenter = async (result, marker = AVANCE_CAMP) => {
    await act(async () => {
      await result.current.presentAtMarker(marker, { teamId: 1, force: true, skipFocus: true });
    });
  };
  const appelsPresent = () => vi.mocked(apiGL).mock.calls.filter(([p]) => p === PRESENT);

  test('la case peut mener au camp : la question d’abord, rien n’est envoyé', async () => {
    const { result } = monter();
    await presenter(result);
    expect(result.current.effectPopover?.questionCamp).toBe(true);
    expect(appelsPresent()).toHaveLength(0);
  });

  test('« Oui » : present-arrival part avec `compterArrivee: true`', async () => {
    const { result } = monter();
    await presenter(result);
    await act(async () => {
      await result.current.repondreArriveeCamp(true);
    });
    expect(appelsPresent()).toHaveLength(1);
    expect(appelsPresent()[0][2]).toMatchObject({ teamId: 1, compterArrivee: true });
    expect(result.current.effectPopover?.questionCamp).toBeUndefined();
    expect(result.current.effectPopover?.arrival?.summary?.camp).toBe(true);
  });

  test('« Non » : present-arrival part comme avant, sans `compterArrivee`', async () => {
    const { result } = monter();
    await presenter(result);
    await act(async () => {
      await result.current.repondreArriveeCamp(false);
    });
    expect(appelsPresent()).toHaveLength(1);
    expect(appelsPresent()[0][2]).toEqual({ teamId: 1 });
  });

  test('fermer pendant la question vaut « non » : la case est quand même présentée', async () => {
    const { result } = monter();
    await presenter(result);
    await act(async () => {
      result.current.closeEffectPopover();
    });
    await waitFor(() => expect(appelsPresent()).toHaveLength(1));
    expect(appelsPresent()[0][2]).toEqual({ teamId: 1 });
  });

  test('sans `demanderArriveeCamp` (jeu classique, élève) : aucune question', async () => {
    const { result } = monter({ demanderArriveeCamp: false });
    await presenter(result);
    expect(result.current.effectPopover?.questionCamp).toBeUndefined();
    expect(appelsPresent()).toHaveLength(1);
    expect(appelsPresent()[0][2]).toEqual({ teamId: 1 });
  });

  test('avance trop courte pour le camp : aucune question', async () => {
    const { result } = monter({ teams: [{ id: 1, type: 'gnome', position_marker_id: 1 }] });
    await presenter(result);
    expect(result.current.effectPopover?.questionCamp).toBeUndefined();
    expect(appelsPresent()).toHaveLength(1);
  });
});

describe('GLMarkerEffectPopover — question du camp (lot J)', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  const base = {
    open: true,
    marker: AVANCE_CAMP,
    gameId: 42,
    teamId: 1,
    loading: false,
    error: '',
    onClose: vi.fn(),
    onApplied: vi.fn(),
  };

  test('présentation en attente : la question, et ses deux réponses', () => {
    const onRepondreCamp = vi.fn();
    render(
      <GLMarkerEffectPopover
        {...base}
        arrival={null}
        questionCamp
        onRepondreCamp={onRepondreCamp}
      />,
    );
    expect(screen.getByTestId('gl-camp-question').textContent).toMatch(
      /Compter comme arrivée au camp/,
    );
    expect(screen.getByTestId('gl-camp-question').textContent).toMatch(/un seul dé/);
    fireEvent.click(screen.getByRole('button', { name: 'Oui, compter l’arrivée' }));
    expect(onRepondreCamp).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Non, seulement déplacer' }));
    expect(onRepondreCamp).toHaveBeenLastCalledWith(false);
  });

  test('arrivée comptée : la fenêtre la dit', () => {
    render(
      <GLMarkerEffectPopover
        {...base}
        arrival={{
          effectSummary: 'L’équipe avance.',
          summary: { camp: true, premiereArrivee: false },
        }}
      />,
    );
    expect(screen.getByTestId('gl-camp-resultat').textContent).toBe('L’équipe arrive au camp.');
  });

  // Case posée par un sort (sans effet joué) : le prof peut l'appliquer ; elle peut mener au camp.
  const sansEffet = {
    sansEffet: true,
    effetPossible: 'L’équipe avance de 2 cases.',
    resolvedEffect: { deltaMove: 2 },
  };

  test('« Appliquer » d’une case qui peut mener au camp : question, puis « Oui » → `compterArrivee`', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      ok: true,
      summary: { camp: true, premiereArrivee: true },
    });
    const onClose = vi.fn();
    render(
      <GLMarkerEffectPopover
        {...base}
        onClose={onClose}
        arrival={sansEffet}
        canApplyEffects
        campPossible
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer les effets (MJ)' }));
    expect(apiGL).not.toHaveBeenCalled();
    expect(screen.getByTestId('gl-camp-question')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Oui, compter l’arrivée' }));
    await waitFor(() => expect(screen.getByTestId('gl-camp-resultat')).toBeTruthy());
    expect(apiGL).toHaveBeenCalledWith('/api/gl/games/42/markers/2/apply-effects', 'POST', {
      teamId: 1,
      reason: 'Case 2',
      compterArrivee: true,
    });
    expect(screen.getByTestId('gl-camp-resultat').textContent).toMatch(/la première/);
    expect(onClose).not.toHaveBeenCalled();
  });

  test('« Non, seulement appliquer » : apply-effects comme avant, la fenêtre se ferme', async () => {
    vi.mocked(apiGL).mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    render(
      <GLMarkerEffectPopover
        {...base}
        onClose={onClose}
        arrival={sansEffet}
        canApplyEffects
        campPossible
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer les effets (MJ)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Non, seulement appliquer' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(apiGL).toHaveBeenCalledWith('/api/gl/games/42/markers/2/apply-effects', 'POST', {
      teamId: 1,
      reason: 'Case 2',
    });
  });

  test('case qui ne mène pas au camp : « Appliquer » part directement', async () => {
    vi.mocked(apiGL).mockResolvedValue({ ok: true });
    render(<GLMarkerEffectPopover {...base} arrival={sansEffet} canApplyEffects />);
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer les effets (MJ)' }));
    await waitFor(() => expect(apiGL).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('gl-camp-question')).toBeNull();
  });

  test('texteArriveeCamp : les quatre issues', () => {
    expect(texteArriveeCamp({ camp: true, premiereArrivee: true }, 'Gnomes A')).toMatch(
      /Gnomes A arrive au camp la première/,
    );
    expect(texteArriveeCamp({ camp: true }, 'Gnomes A')).toBe('Gnomes A arrive au camp.');
    expect(texteArriveeCamp({ camp: false, dejaArrivee: true }, 'Gnomes A')).toMatch(
      /déjà comptée/,
    );
    expect(texteArriveeCamp({ camp: false }, 'Gnomes A')).toMatch(/aucune arrivée/);
  });
});
