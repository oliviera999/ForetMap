import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGlMock(...args) }));

import { GLSpeciesDetailModal } from '../../src/gl/components/GLSpeciesDetailModal.jsx';

const FENNEC = {
  species_code: 'SP0001',
  type: 'faune',
  nom_commun: 'Fennec',
  clade_id: 'carnivores',
};
const REDUIT = {
  collapsed: true,
  path: [
    { id: 'vivant', name: 'Êtres vivants', shared_attribute: 'Ils naissent et grandissent' },
    { id: 'metazoaires', name: 'Animaux', shared_attribute: 'Ils se nourrissent' },
    { id: 'mammiferes', name: 'Mammifères', shared_attribute: 'Poils ; lait de la mère' },
  ],
};
const COMPLET = { path: [...REDUIT.path, { id: 'carnivores', name: 'Carnivores' }] };
const fiche = (plus = {}) => (
  <GLSpeciesDetailModal species={FENNEC} onClose={() => {}} lectureSeule {...plus} />
);

describe('Groupes emboîtés sur la fiche d’espèce G&L', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (url) =>
      url.endsWith('?profile=complet') ? COMPLET : REDUIT,
    );
  });

  test('le caractère partagé se lit au clavier comme au toucher, même en lecture seule', async () => {
    const user = userEvent.setup();
    render(fiche());
    const animaux = await screen.findByRole('button', { name: 'Animaux' });
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/species/SP0001/clade-path');
    expect(animaux).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Ils se nourrissent/)).toBeNull();

    animaux.focus();
    await user.keyboard('{Enter}');
    expect(animaux).toHaveAttribute('aria-expanded', 'true');
    const zone = document.getElementById(animaux.getAttribute('aria-controls'));
    expect(zone).toHaveTextContent('Animaux : Ils se nourrissent');

    await user.click(screen.getByRole('button', { name: 'Mammifères' }));
    expect(zone).toHaveTextContent('Mammifères : Poils ; lait de la mère');
    expect(animaux).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Mammifères' }));
    expect(zone).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: 'Pour aller plus loin' })).toBeNull();
  });

  test('le staff déplie l’arbre complet', async () => {
    const user = userEvent.setup();
    render(fiche({ staff: true }));
    await user.click(await screen.findByRole('button', { name: 'Pour aller plus loin' }));
    expect(await screen.findByText('Carnivores')).toBeInTheDocument();
    expect(apiGlMock).toHaveBeenLastCalledWith('/api/gl/species/SP0001/clade-path?profile=complet');
  });

  test('une espèce sans groupe n’appelle rien et n’affiche rien', () => {
    render(fiche({ species: { ...FENNEC, clade_id: null } }));
    expect(apiGlMock).not.toHaveBeenCalled();
    expect(screen.queryByText('Ses groupes parmi les êtres vivants')).toBeNull();
  });

  test('une panne laisse la fiche entière, sans le fil', async () => {
    apiGlMock.mockRejectedValue(new Error('panne'));
    render(fiche());
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Fennec' })).toBeInTheDocument();
    expect(screen.queryByText('Ses groupes parmi les êtres vivants')).toBeNull();
  });
});
