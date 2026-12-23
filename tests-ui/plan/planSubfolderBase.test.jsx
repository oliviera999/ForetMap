// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * Application servie dans un sous-dossier (`https://domaine.tld/foretmap/`) : une adresse
 * absolue sans la base vise la racine du domaine (audit du 20/12/2026, B20).
 */

vi.mock('../../src/shared/appBase.js', () => ({
  API: '/foretmap',
  withAppBase: (path) => (/^https?:\/\//.test(path) ? path : `/foretmap${path}`),
}));

const { StaffMfaGate } = await import('../../src/plan/StaffMfaGate.jsx');
const { PlanTopBar } = await import('../../src/plan/components/PlanTopBar.jsx');
const { ENOV_PLAN_VARIANT } = await import('../../src/plan/utils/planVariants.js');

afterEach(() => {
  vi.unstubAllGlobals();
});

test('StaffMfaGate : le code du second facteur part sous la base de l’application', async () => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ authToken: 'jeton-apres-code' }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  render(
    <StaffMfaGate challenge={{ type: 'mfa', mfaToken: 'mfa-staff', stage: 'verify' }}>
      <p>Plan ouvert</p>
    </StaffMfaGate>,
  );
  fireEvent.change(screen.getByLabelText('Code à 6 chiffres'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
  expect(await screen.findByText('Plan ouvert')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('/foretmap/api/auth/totp/verify');
});

test('PlanTopBar : le logo du label est lu sous la base de l’application', () => {
  render(
    <PlanTopBar
      title="Plan"
      query=""
      onQueryChange={() => {}}
      labelLogo={ENOV_PLAN_VARIANT.labelLogo}
    />,
  );
  expect(screen.getByTestId('plan-label-logo').getAttribute('src')).toBe(
    '/foretmap/enov/logo-enov.png',
  );
});
