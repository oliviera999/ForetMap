import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';

const apiMock = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/api', () => ({ api: (...args) => apiMock(...args) }));
const qrMock = vi.hoisted(() => vi.fn(async () => 'data:image/png;base64,AA=='));
vi.mock('../../src/shared/qrCodeImage.js', () => ({ qrCodeDataUrl: qrMock }));

import { AccessSheetDialog } from '../../src/components/groups/AccessSheetDialog.jsx';

const GROUP = { id: 'groupe-secret-42', name: '5e Fictive', slug: '5e-fictive' };
const mount = () => render(<AccessSheetDialog group={GROUP} onClose={vi.fn()} />);
const qrUrls = () => qrMock.mock.calls.map(([url]) => url);

beforeEach(() => {
  qrMock.mockClear();
  apiMock.mockReset();
  apiMock.mockResolvedValue({ settings: {} });
});
afterEach(() => cleanup());

describe('AccessSheetDialog', () => {
  test('deux QR codes et leurs adresses en clair ; le groupe n’est que sur la feuille', async () => {
    mount();
    await screen.findByRole('button', { name: 'Imprimer' });
    const origin = window.location.origin;
    expect(qrUrls()).toEqual([`${origin}/`, `${origin}/?visite=1`]);
    for (const url of qrUrls()) expect(url).not.toMatch(/groupe-secret-42|fictive/i);

    const sheet = screen.getByTestId('access-print-sheet');
    expect(sheet.parentElement).toBe(document.body);
    expect(within(sheet).getByText('5e Fictive')).toBeInTheDocument();
    expect(within(sheet).getByText(`${origin}/`)).toBeInTheDocument();
    expect(within(sheet).getByText(`${origin}/?visite=1`)).toBeInTheDocument();
    expect(sheet.querySelectorAll('img')).toHaveLength(2);
  });

  test.each([
    ['accès sans compte fermé', { ui: { auth: { allow_guest_visit: false } } }],
    ['module Visite éteint', { ui: { modules: { visit_enabled: false } } }],
  ])('%s : seul le QR de connexion est proposé, et la fenêtre le dit', async (_cas, settings) => {
    apiMock.mockResolvedValue({ settings });
    mount();
    await screen.findByRole('button', { name: 'Imprimer' });
    expect(qrUrls()).toEqual([`${window.location.origin}/`]);
    expect(screen.getByRole('status').textContent).toMatch(/Visite sans compte est fermée/);
  });

  test('QR impossibles à préparer : message, pas de feuille', async () => {
    qrMock.mockRejectedValueOnce(new Error('hors ligne'));
    mount();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('access-print-sheet')).toBeNull();
  });
});
