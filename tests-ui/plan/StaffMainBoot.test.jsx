// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { blockWebStorage } from '../helpers/blockWebStorage.js';

/**
 * Démarrage de l'entrée Staff (`src/staff/main.jsx`), module réel et application montée.
 *
 * Retour Google en échec + stockage bloqué : l'écriture du message pour l'écran d'entrée
 * levait au chargement du module, avant `createRoot` — page blanche (audit du 20/12/2026, B20).
 */

vi.mock('../../src/shared/fonts/planFonts.js', () => ({}));
vi.mock('../../src/shared/pwa/registerServiceWorker.js', () => ({
  registerServiceWorker: vi.fn(),
}));
vi.mock('../../src/plan/planApi.js', () => ({
  fetchPlanContent: vi.fn(async () => {
    throw Object.assign(new Error('Connexion requise'), {
      status: 401,
      body: { auth_required: true, code_available: false },
    });
  }),
  fetchPlanShellSettings: vi.fn(async () => ({})),
  reportPlanUsage: vi.fn(),
  submitPlaceSuggestion: vi.fn(),
  submitPlanAccessCode: vi.fn(),
  submitPlanLogout: vi.fn(),
}));

let unblock = () => {};

beforeEach(() => {
  vi.resetModules();
  window.sessionStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  window.history.replaceState({}, '', '/#oauth_error=oauth_email_not_allowed');
});

afterEach(() => {
  unblock();
  unblock = () => {};
  document.body.innerHTML = '';
});

test('stockage bloqué au retour Google : l’écran de connexion s’affiche quand même', async () => {
  unblock = blockWebStorage();
  await act(async () => {
    await import('../../src/staff/main.jsx');
  });
  expect(await screen.findByRole('button', { name: /Se connecter avec Google/ })).toBeTruthy();
});

test('stockage disponible : le message de l’échec Google arrive à l’écran d’entrée', async () => {
  await act(async () => {
    await import('../../src/staff/main.jsx');
  });
  expect(await screen.findByRole('button', { name: /Se connecter avec Google/ })).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toMatch(/domaine autorisé/);
});
