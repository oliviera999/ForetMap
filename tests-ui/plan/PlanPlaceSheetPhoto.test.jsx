import { describe, expect, test } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { PlanPlaceSheet } from '../../src/plan/components/PlanPlaceSheet.jsx';

/** O11 (audit du 20/12/2026) — la photo d'un lieu s'ouvre en grand, sans quitter la fiche. */

const PHOTO = {
  id: 7,
  image_url: '/uploads/zones/cdi/7.jpg',
  thumb_url: '/uploads/zones/cdi/7.thumb.jpg',
  caption: '',
};

function renderSheet(photo) {
  const place = {
    id: 'cdi',
    kind: 'zone',
    name: '📚 CDI',
    category_ids: [],
    map_lead_photo: photo,
  };
  return render(<PlanPlaceSheet place={place} onClose={() => {}} categories={[]} />);
}

describe('PlanPlaceSheet — photo du lieu', () => {
  test('la vignette ouvre l’original en grand ; fermer rend la fiche', async () => {
    renderSheet(PHOTO);
    const thumb = screen.getByRole('button', { name: 'Agrandir la photo de CDI' });
    expect(thumb.querySelector('img').getAttribute('src')).toContain('7.thumb.jpg');

    fireEvent.click(thumb);
    const viewer = await screen.findByRole('dialog', { name: 'Aperçu : Photo de CDI' });
    expect(within(viewer).getByRole('img').getAttribute('src')).toBe(PHOTO.image_url);

    fireEvent.click(within(viewer).getByRole('button', { name: "Fermer l'aperçu" }));
    expect(screen.queryByRole('dialog', { name: /Aperçu/ })).toBeNull();
    expect(screen.getByTestId('plan-place-sheet')).toBeTruthy();
  });

  test('la légende nomme le bouton et la visionneuse', async () => {
    renderSheet({ ...PHOTO, caption: 'La salle de lecture' });
    fireEvent.click(
      screen.getByRole('button', { name: 'Agrandir la photo : La salle de lecture' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Aperçu : La salle de lecture' }),
    ).toBeTruthy();
  });

  test('Échap ferme la visionneuse, pas la fiche', async () => {
    let closed = 0;
    const place = { id: 'cdi', kind: 'zone', name: 'CDI', category_ids: [], map_lead_photo: PHOTO };
    render(<PlanPlaceSheet place={place} onClose={() => (closed += 1)} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Agrandir la photo de CDI' }));
    await screen.findByRole('dialog', { name: /Aperçu/ });
    // La visionneuse est dans la page un instant avant d'écouter le clavier ; elle prend le focus
    // dans le même effet que cette écoute.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: "Fermer l'aperçu" })),
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Aperçu/ })).toBeNull();
    expect(closed).toBe(0);
  });

  test('un lieu sans photo n’a pas de bouton', () => {
    renderSheet(null);
    expect(screen.queryByRole('button', { name: /Agrandir/ })).toBeNull();
  });
});
