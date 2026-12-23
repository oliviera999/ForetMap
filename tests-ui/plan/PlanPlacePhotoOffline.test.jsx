import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

// Code de la visionneuse introuvable : plan consulté hors connexion, ou version remplacée.
vi.mock('../../src/shared/components/ImageLightbox.jsx', () => {
  throw new Error('réseau coupé');
});

const { PlanPlacePhoto } = await import('../../src/plan/components/PlanPlacePhoto.jsx');

test('visionneuse non téléchargée : la fiche le dit et garde la photo', async () => {
  render(<PlanPlacePhoto photo={{ image_url: '/uploads/zones/cdi/7.jpg' }} placeName="CDI" />);
  fireEvent.click(screen.getByRole('button', { name: 'Agrandir la photo de CDI' }));
  expect((await screen.findByRole('status')).textContent).toContain('vérifiez la connexion');
  expect(screen.getByRole('button', { name: 'Agrandir la photo de CDI' })).toBeTruthy();
});
