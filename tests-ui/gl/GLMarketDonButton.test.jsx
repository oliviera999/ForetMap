// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

/**
 * S24 (audit G&L du 01/12/2026, lot E, garde-fou 6 « bourses privées ») : le don ne rend plus
 * aucun chiffre. Quand une partie seulement passe, le donneur lit un avis sans nombre ; le refus
 * d'un receveur plein est générique. Le hook réel `useGLMarketPlace` porte l'avis (`notice`),
 * le bouton « Don » le lit.
 */

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

const { useGLMarketPlace } = await import('../../src/gl/hooks/useGLMarketPlace.js');
const { GLMarketDonButton } = await import('../../src/gl/components/GLMarketPlacePanels.jsx');

const AVIS = 'Une partie de ton don n’a pas pu passer : elle te reste.';

function Harness() {
  const place = useGLMarketPlace({ enabled: true });
  return (
    <div>
      <GLMarketDonButton mate={{ id: 7 }} place={place} heartsTradable={false} ownFeuillets={[]} />
      <GLMarketDonButton mate={{ id: 8 }} place={place} heartsTradable={false} ownFeuillets={[]} />
      {place.error ? <p data-testid="erreur">{place.error}</p> : null}
    </div>
  );
}

function donReponse(body) {
  apiGLMock.mockImplementation(async (url, method) => {
    if (url === '/api/gl/market/dons' && method === 'POST') {
      if (body instanceof Error) throw body;
      return body;
    }
    if (url === '/api/gl/market/parures') return { catalogue: [], portees: [] };
    return { items: [] };
  });
}

/** Laisse finir le chargement initial de la place (annonces, parures) avant le geste. */
async function chargee() {
  await act(() => new Promise((r) => setTimeout(r, 0)));
}

async function donnerTrois(index = 0) {
  await chargee();
  fireEvent.click(screen.getAllByRole('button', { name: 'Don' })[index]);
  fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Donner' }));
}

describe('GLMarketDonButton — S24', () => {
  beforeEach(() => apiGLMock.mockReset());

  test('don partiel : avis sans aucun chiffre, sous le bouton du receveur seulement', async () => {
    donReponse({ ok: true, partiel: true });
    render(<Harness />);
    await donnerTrois(0);
    const avis = await screen.findByRole('status');
    expect(avis.textContent).toBe(AVIS);
    expect(avis.textContent).not.toMatch(/\d/);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(apiGLMock).toHaveBeenCalledWith('/api/gl/market/dons', 'POST', {
      receveurId: 7,
      gemmes: 3,
    });
    // Le formulaire se referme : le bouton « Don » est de nouveau là, pour les deux camarades.
    expect(screen.getAllByRole('button', { name: 'Don' })).toHaveLength(2);
  });

  test('don entier : aucun avis', async () => {
    donReponse({ ok: true, partiel: false });
    render(<Harness />);
    await donnerTrois(0);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Don' })).toHaveLength(2));
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('l’avis s’efface au geste suivant', async () => {
    donReponse({ ok: true, partiel: true });
    render(<Harness />);
    await donnerTrois(0);
    await screen.findByRole('status');
    donReponse({ ok: true, partiel: false });
    await donnerTrois(1);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  test('receveur plein : refus générique, sans chiffre', async () => {
    const err = Object.assign(new Error('Ce don ne peut pas passer pour l’instant.'), {
      status: 409,
    });
    donReponse(err);
    render(<Harness />);
    await donnerTrois(0);
    const erreur = await screen.findByTestId('erreur');
    expect(erreur.textContent).toBe('Ce don ne peut pas passer pour l’instant.');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
