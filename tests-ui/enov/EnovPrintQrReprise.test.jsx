import { expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';

// Audit du 20/12/2026, O2 : la bibliothèque du QR code arrive à la demande ; un premier
// téléchargement raté laissait la feuille sans QR code, sans rien dire.
const essais = vi.hoisted(() => ({ n: 0 }));
vi.mock('qrcode', () => {
  essais.n += 1;
  if (essais.n === 1) throw new TypeError('Failed to fetch dynamically imported module');
  return { default: { toString: async () => '<svg data-qr="1"></svg>' } };
});
const square = '[{"xp":10,"yp":10},{"xp":30,"yp":10},{"xp":30,"yp":30},{"xp":10,"yp":30}]';
vi.mock('../../src/plan/planApi.js', () => ({
  fetchPlanContent: vi.fn(async () => ({
    map: { id: 'lyautey', label: 'Lycée', map_image_url: '/maps/lyautey.jpg' },
    maps: [{ id: 'lyautey', label: 'Lycée' }],
    settings: { enov: { highlight_color: '#faba38' } },
    categories: [],
    zones: [{ id: 'z1', name: 'Fablab', points: square, category_ids: [], is_enov: true }],
    markers: [],
  })),
  reportPlanUsage: vi.fn(),
  submitPlanAccessCode: vi.fn(async () => ({ ok: true })),
}));

const { EnovPrintPage } = await import('../../src/enov/print/EnovPrintPage.jsx');

test('QR code : un premier téléchargement raté est retenté, la feuille a son QR code', async () => {
  const { container } = render(<EnovPrintPage />);
  await vi.waitFor(() => expect(container.querySelector('svg[data-qr]')).toBeTruthy(), {
    timeout: 4000,
  });
  expect(essais.n).toBe(2);
});
