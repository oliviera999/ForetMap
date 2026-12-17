import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GLRoleDuJourSac } from '../../src/gl/components/tenir/GLRoleDuJourSac.jsx';

describe('GLRoleDuJourSac — « Aujourd’hui, tu es… » dans « Mon sac » (lot roles-1)', () => {
  test('le rôle du jour de l’élève, au « tu »', async () => {
    const api = vi.fn(async () => ({ mesRoles: ['secretaire'] }));
    render(<GLRoleDuJourSac gameId={7} api={api} />);
    expect(await screen.findByTestId('gl-seuil-role-du-jour')).toHaveTextContent(
      'Aujourd’hui, tu es Secrétaire.',
    );
    expect(api).toHaveBeenCalledWith('/api/gl/games/7/tenir/roles-du-jour');
  });

  test('deux rôles ensemble, en formes doubles', async () => {
    const api = vi.fn(async () => ({ mesRoles: ['eclaireur', 'assistant'] }));
    render(<GLRoleDuJourSac gameId={7} api={api} />);
    expect(await screen.findByTestId('gl-seuil-role-du-jour')).toHaveTextContent(
      'Aujourd’hui, tu es Éclaireuse ou Éclaireur et Assistante ou Assistant.',
    );
  });

  test('sans rôle, lecture refusée ou pendant une question : rien', async () => {
    const vide = vi.fn(async () => ({ mesRoles: [] }));
    const { unmount } = render(<GLRoleDuJourSac gameId={7} api={vide} />);
    await waitFor(() => expect(vide).toHaveBeenCalled());
    expect(screen.queryByTestId('gl-seuil-role-du-jour')).toBeNull();
    unmount();
    const refus = vi.fn(async () => {
      throw new Error('403');
    });
    const r2 = render(<GLRoleDuJourSac gameId={7} api={refus} />);
    await waitFor(() => expect(refus).toHaveBeenCalled());
    expect(screen.queryByTestId('gl-seuil-role-du-jour')).toBeNull();
    r2.unmount();
    const api = vi.fn(async () => ({ mesRoles: ['secretaire'] }));
    render(<GLRoleDuJourSac gameId={7} api={api} cache />);
    await waitFor(() => expect(api).toHaveBeenCalled());
    expect(screen.queryByTestId('gl-seuil-role-du-jour')).toBeNull();
  });
});
