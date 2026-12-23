import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlSession: () => null,
  saveGlSession: () => {},
  clearGlSession: () => {},
}));
vi.mock('../../src/gl/hooks/useGLSession.js', () => ({
  useGLSession: () => ({ auth: { userType: 'gl_player' }, token: 't' }),
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
    img: (cle) => (cle.startsWith('recit_') ? `/m/${cle}.webp` : reel.GL_ASSET_PLACEHOLDER_URL),
  };
});

import { GLHistoryView, RECIT_PAS_COMMENCE } from '../../src/gl/components/GLHistoryView.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/** « Le récit » d'un compte en « Tenir à deux » (lot recit-1, DEC-108, DEC-170). */

const PLANCHES = {
  ouverture: {
    moment: 'ouverture',
    nom: 'Ouverture',
    planches: [
      { code: 'o1', scene: 'recit_01-chap1_savane', texte: 'D’abord la jungle.' },
      {
        code: 'o2',
        page: { feuilletCode: 'ep-IV-01', titre: 'L’arrivée', texte: 'Un *scarabée*.' },
      },
    ],
  },
  route: {
    moment: 'route',
    nom: 'En route',
    planches: [{ code: 'r1', scene: 'recit_01-chap1_point-d-eau', texte: 'L’eau manque.' }],
  },
  camp: {
    moment: 'camp',
    nom: 'Au camp',
    planches: [{ code: 'c1', scene: 'recit_01-chap1_nuit', texte: 'Au camp, on lit.' }],
  },
};
const LONG = 'Le long récit du chapitre.';
const etat = (tenir = true, game = {}) => ({
  game: { id: 9, status: 'live', chapter_plateau_number: 1, story_markdown: LONG, ...game },
  tenir: { enabled: tenir },
});
let recit;

beforeEach(() => {
  recit = { enPlanches: true, moments: [PLANCHES.ouverture] };
  apiGlMock.mockReset();
  apiGlMock.mockImplementation(async (path) => (path.endsWith('/tenir/recit') ? recit : {}));
});

describe('GLHistoryView en planches', () => {
  test.each([
    [1, ['Ouverture']],
    [2, ['Ouverture', 'En route']],
    [3, ['Ouverture', 'En route', 'Au camp']],
  ])('%i moment(s) ouvert(s) : image et texte, rien des moments fermés', async (n, noms) => {
    recit = { enPlanches: true, moments: Object.values(PLANCHES).slice(0, n) };
    const { container } = render(<GLHistoryView gameState={etat()} />);
    await screen.findByTestId('gl-recit-liste');
    expect(screen.getAllByRole('heading', { level: 3 }).map((titre) => titre.textContent)).toEqual(
      noms,
    );
    expect(screen.getAllByTestId('gl-recit-liste-scene')).toHaveLength(n);
    await waitFor(() => expect(container.querySelectorAll('figure img')).toHaveLength(n));
    expect(container.querySelector('em').textContent).toBe('scarabée');
    // Le long récit et « J'ai lu » n'y sont plus.
    expect(container.textContent).not.toContain(LONG);
    expect(screen.queryByRole('button')).toBe(null);
    if (n < 3) expect(container.textContent).not.toContain('Au camp');
    expect(findForbiddenString(container.textContent)).toBeFalsy();
  });

  test('avant le premier tour : une phrase, rien d’annoncé', async () => {
    recit = { enPlanches: true, moments: [] };
    render(<GLHistoryView gameState={etat()} />);
    expect(await screen.findByText(RECIT_PAS_COMMENCE)).toBeTruthy();
    expect(findForbiddenString(RECIT_PAS_COMMENCE)).toBeFalsy();
  });

  test('un tour qui passe relit le récit ; une relecture en échec garde les planches', async () => {
    const { rerender } = render(<GLHistoryView gameState={etat()} />);
    await screen.findByText('D’abord la jungle.');
    recit = { enPlanches: true, moments: [PLANCHES.ouverture, PLANCHES.route] };
    rerender(<GLHistoryView gameState={etat(true, { current_round_number: 3 })} />);
    await screen.findByText('L’eau manque.');
    apiGlMock.mockRejectedValue(new Error('coupure'));
    rerender(<GLHistoryView gameState={etat(true, { current_round_number: 4 })} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledTimes(3));
    expect(screen.getByText('L’eau manque.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBe(null);
  });

  test('première lecture en échec : l’erreur, jamais le long récit', async () => {
    apiGlMock.mockRejectedValue(new Error('Serveur injoignable'));
    const { container } = render(<GLHistoryView gameState={etat()} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Serveur injoignable');
    expect(container.textContent).not.toContain(LONG);
  });

  test('monde sans planche, ou jeu classique : le récit long', async () => {
    recit = { enPlanches: false, moments: [] };
    const { unmount } = render(<GLHistoryView gameState={etat()} />);
    expect(await screen.findByText(LONG)).toBeTruthy();
    unmount();
    apiGlMock.mockClear();
    render(<GLHistoryView gameState={etat(false)} />);
    expect(await screen.findByText(LONG)).toBeTruthy();
    expect(apiGlMock.mock.calls.some(([p]) => String(p).endsWith('/tenir/recit'))).toBe(false);
  });
});
