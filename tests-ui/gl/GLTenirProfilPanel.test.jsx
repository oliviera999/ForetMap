import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

import { GLTenirProfilPanel } from '../../src/gl/components/mj/GLTenirProfilPanel.jsx';

// Décision 25 (« S2 », 23/11) : deux surfaces proposées, Tablettes et Tableau. Une partie déjà en
// `hybride` (le moteur l'accepte toujours) voit sa valeur, désactivée, sans pouvoir la choisir.
const tenir = (surface) => ({
  enabled: true,
  profil: 'complet',
  surface,
  settings: { des_mode_effectif: 'serveur', overrides: {} },
  escalier: null,
});

function surfaceSelect() {
  return screen.getByLabelText('Surface');
}

describe('GLTenirProfilPanel — surfaces', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ ok: true });
  });

  test('le sélecteur ne propose que tableau et tablette', () => {
    render(<GLTenirProfilPanel gameId={7} tenir={tenir('tableau')} />);
    const options = [...surfaceSelect().querySelectorAll('option')];
    expect(options.map((o) => o.value).sort()).toEqual(['tableau', 'tablette']);
    expect(screen.getByText('Tablettes (les équipes jouent en même temps)')).toBeInTheDocument();
    expect(
      screen.getByText('Tableau (une équipe à la fois, le prof porte les gestes)'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Hybride/)).toBeNull();
  });

  test('partie à `hybride` → option désactivée affichée, changement vers tablette possible', async () => {
    const onChanged = vi.fn();
    render(<GLTenirProfilPanel gameId={7} tenir={tenir('hybride')} onChanged={onChanged} />);
    const select = surfaceSelect();
    expect(select.value).toBe('hybride');
    const ancienne = screen.getByRole('option', { name: 'Hybride (ancienne valeur)' });
    expect(ancienne.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'tablette' } });
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/profil', 'PUT', {
        overrides: { surface: 'tablette' },
      }),
    );
  });
});
