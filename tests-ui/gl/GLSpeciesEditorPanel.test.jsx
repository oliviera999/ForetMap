import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLSpeciesEditorPanel } from '../../src/gl/components/admin/GLSpeciesEditorPanel.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

describe('GLSpeciesEditorPanel', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/biomes') {
        return [{ slug: 'sahara', nom: 'Sahara' }];
      }
      if (String(path).startsWith('/api/gl/admin/species?')) {
        return { biome: { slug: 'sahara', nom: 'Sahara' }, items: [], total: 0 };
      }
      if (path === '/api/gl/admin/species/next-code') return { species_code: 'SP9999' };
      if (method === 'POST') {
        return {
          ok: true,
          created: true,
          species: {
            species_code: 'SP9999',
            biome_slug: 'sahara',
            type: 'faune',
            nom_commun: 'Test',
            statut: 'actif',
          },
        };
      }
      return {};
    });
  });

  test('affiche le formulaire biodiversité et enregistre une espèce automatiquement', async () => {
    render(<GLSpeciesEditorPanel />);

    await waitFor(() => {
      expect(screen.getByText('Saisie manuelle — biodiversité (espèces)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '+ Nouvelle espèce' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('SP9999')).toBeInTheDocument();
    });

    const nomInput = screen.getByLabelText(/Nom commun/i);
    fireEvent.change(nomInput, { target: { value: 'Fennec test' } });

    await waitFor(
      () => {
        expect(apiGlMock).toHaveBeenCalledWith(
          '/api/gl/admin/species',
          'POST',
          expect.objectContaining({
            nom_commun: 'Fennec test',
          }),
        );
      },
      { timeout: 3000 },
    );
  });

  test('changer de biome avec une fiche ouverte la ferme sans POST (E15)', async () => {
    apiGlMock.mockImplementation(async (path, method = 'GET') => {
      if (path === '/api/gl/biomes') {
        return [
          { slug: 'sahara', nom: 'Sahara' },
          { slug: 'savane', nom: 'Savane' },
        ];
      }
      if (String(path).startsWith('/api/gl/admin/species?biomeSlug=sahara')) {
        return { items: [{ species_code: 'SP0001', nom_commun: 'Fennec', type: 'faune' }] };
      }
      if (String(path).startsWith('/api/gl/admin/species?')) return { items: [] };
      if (path === '/api/gl/admin/species/SP0001' && method === 'GET') {
        return {
          species: {
            species_code: 'SP0001',
            biome_slug: 'sahara',
            type: 'faune',
            nom_commun: 'Fennec',
            statut: 'actif',
          },
        };
      }
      if (method === 'POST') throw new Error('Cette espèce existe déjà');
      return {};
    });

    render(<GLSpeciesEditorPanel />);
    await waitFor(() => expect(screen.getByText('Fennec')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Fennec'));
    await waitFor(() => expect(screen.getByDisplayValue('SP0001')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Biome du catalogue'), {
      target: { value: 'savane' },
    });

    await waitFor(() => expect(screen.queryByDisplayValue('SP0001')).not.toBeInTheDocument());
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(apiGlMock.mock.calls.filter(([, m]) => m === 'POST' || m === 'PUT')).toHaveLength(0);
  });

  test('biome changé pendant l’enregistrement : aucun PUT avec le nouveau biome (E23)', async () => {
    let releasePut;
    const fennec = {
      species_code: 'SP0001',
      biome_slug: 'sahara',
      type: 'faune',
      nom_commun: 'Fennec',
      statut: 'actif',
    };
    apiGlMock.mockImplementation(async (path, method = 'GET', body) => {
      if (path === '/api/gl/biomes') {
        return [
          { slug: 'sahara', nom: 'Sahara' },
          { slug: 'savane', nom: 'Savane' },
        ];
      }
      if (String(path).startsWith('/api/gl/admin/species?biomeSlug=sahara')) {
        return { items: [{ species_code: 'SP0001', nom_commun: 'Fennec', type: 'faune' }] };
      }
      if (String(path).startsWith('/api/gl/admin/species?')) return { items: [] };
      if (path === '/api/gl/admin/species/next-code') return { species_code: 'SP0002' };
      if (path === '/api/gl/admin/species/SP0001' && method === 'GET') return { species: fennec };
      if (path === '/api/gl/admin/species/SP0001' && method === 'PUT') {
        return new Promise((resolve) => {
          releasePut = () => resolve({ ok: true, species: { ...fennec, ...body } });
        });
      }
      if (method === 'POST') {
        return { ok: true, species: { ...body, species_code: body.species_code || 'SP0002' } };
      }
      return {};
    });
    const writes = () => apiGlMock.mock.calls.filter(([, m]) => m === 'POST' || m === 'PUT');

    render(<GLSpeciesEditorPanel />);
    await waitFor(() => expect(screen.getByText('Fennec')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Fennec'));
    await waitFor(() => expect(screen.getByDisplayValue('SP0001')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Nom commun/i), {
      target: { value: 'Fennec du désert' },
    });
    await waitFor(() => expect(writes()).toHaveLength(1), { timeout: 3000 });

    fireEvent.change(screen.getByLabelText('Biome du catalogue'), {
      target: { value: 'savane' },
    });
    await waitFor(() => expect(screen.queryByDisplayValue('SP0001')).not.toBeInTheDocument());
    releasePut();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByDisplayValue('SP0001')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Biome du catalogue')).toHaveValue('savane');

    // Une frappe dans le formulaire vierge ne touche pas SP0001.
    fireEvent.change(screen.getByLabelText(/Nom commun/i), { target: { value: 'Lion' } });
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(
      writes().some(
        ([path, , body]) => path === '/api/gl/admin/species/SP0001' && body.biome_slug === 'savane',
      ),
    ).toBe(false);
  });
});
