/**
 * Audit « Découvrir sans compte » du 14/12/2026 — correctifs d'accès côté écran :
 * - O4 : « Le lexique du voyage » absent d'une session invitée ;
 * - O5 : interrupteur « Découvrir sans compte » dans les Réglages plateforme ;
 * - M2 : vitrine / borne quand la découverte est fermée ;
 * - M3 : session invitée perdue sans « Quitter » → nouvelle entrée automatique.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, renderHook, screen, waitFor, fireEvent } from '@testing-library/react';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

vi.mock('../../src/services/api.js', () => ({
  withAppBase: (path) => path,
}));

const { GLAuthView } = await import('../../src/gl/components/GLAuthView.jsx');
const { GLSettingsView } = await import('../../src/gl/components/GLSettingsView.jsx');
const { filterGlSubTabs, resolveGlSubTab } =
  await import('../../src/gl/utils/glAppShellHelpers.js');
const { GL_MODULE_DEFAULTS } = await import('../../src/gl/constants/modules.js');
const { readGuestModeEnabledSetting, GUEST_MODE_TOGGLE } =
  await import('../../src/gl/utils/glSettingsForm.js');
const { useGlDemoAutoEntry, GL_DEMO_FERMEE_MESSAGE, GL_DEMO_RETRY_MS } =
  await import('../../src/gl/hooks/useGlDemoAutoEntry.js');

const GUEST_SESSION = {
  authToken: 'guest-tok',
  auth: { userType: 'gl_guest', userId: 'guest-1', permissions: ['gl.read'] },
};

describe('O4 — le lexique du voyage est absent d’une session invitée', () => {
  const modules = { ...GL_MODULE_DEFAULTS, loreGlossaryEnabled: true };

  test('invité : deux sous-onglets ; compte : trois', () => {
    expect(filterGlSubTabs('monde-gl', modules, { invite: true }).map((t) => t.id)).toEqual([
      'world',
      'rules',
    ]);
    expect(filterGlSubTabs('monde-gl', modules, {}).map((t) => t.id)).toEqual([
      'world',
      'rules',
      'lore-glossary',
    ]);
  });

  test('un lien vers le lexique ramène l’invité sur une page ouverte', () => {
    expect(resolveGlSubTab('monde-gl', 'lore-glossary', modules, { invite: true })).toBe('world');
  });
});

describe('O5 — interrupteur « Découvrir sans compte »', () => {
  test('lecture alignée sur le serveur : absent = allumé, seul `true` allume', () => {
    expect(readGuestModeEnabledSetting({})).toBe(true);
    expect(readGuestModeEnabledSetting({ 'platform.guest_mode_enabled': true })).toBe(true);
    expect(readGuestModeEnabledSetting({ 'platform.guest_mode_enabled': false })).toBe(false);
    // Chaînes enregistrées avant le validateur : le serveur les tient pour « coupé ».
    expect(readGuestModeEnabledSetting({ 'platform.guest_mode_enabled': 'true' })).toBe(false);
    expect(GUEST_MODE_TOGGLE.key).toBe('platform.guest_mode_enabled');
  });

  test('la vue des réglages l’affiche et enregistre un booléen', async () => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/admin/settings') {
        return Promise.resolve({ settings: { 'platform.title': 'G&L' } });
      }
      return Promise.resolve({ ok: true });
    });
    render(<GLSettingsView />);
    const box = await screen.findByRole('checkbox', { name: /Découvrir sans compte/ });
    await waitFor(() => expect(box.checked).toBe(true));
    fireEvent.click(box);
    await waitFor(() => {
      const put = apiGlMock.mock.calls.find(
        ([path, method]) =>
          method === 'PUT' && path === '/api/gl/admin/settings/platform.guest_mode_enabled',
      );
      expect(put?.[2]).toEqual({ value: false });
    });
  });
});

describe('GLAuthView — découverte', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('M2 : la phrase de l’appelant s’affiche au-dessus du formulaire', async () => {
    apiGlMock.mockResolvedValue({ title: 'G&L', guestModeEnabled: false });
    render(<GLAuthView onLogin={() => {}} notice={GL_DEMO_FERMEE_MESSAGE} />);
    expect(screen.getByTestId('gl-auth-notice').textContent).toBe(GL_DEMO_FERMEE_MESSAGE);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
  });

  test('« Découvrir sans compte » ouvre la session invitée', async () => {
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/auth/config') {
        return Promise.resolve({ title: 'G&L', guestModeEnabled: true });
      }
      if (path === '/api/gl/auth/guest') return Promise.resolve({ ok: true, ...GUEST_SESSION });
      return Promise.resolve(null);
    });
    const onLogin = vi.fn();
    render(<GLAuthView onLogin={onLogin} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Découvrir sans compte' }));
    await waitFor(() =>
      expect(onLogin).toHaveBeenCalledWith({
        authToken: GUEST_SESSION.authToken,
        auth: GUEST_SESSION.auth,
      }),
    );
  });

  test('D7 : visite finie toute seule — le dire, et en rouvrir une d’un geste', async () => {
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/auth/config') {
        return Promise.resolve({ title: 'G&L', guestModeEnabled: true });
      }
      if (path === '/api/gl/auth/guest') return Promise.resolve({ ok: true, ...GUEST_SESSION });
      return Promise.resolve(null);
    });
    const onLogin = vi.fn();
    render(<GLAuthView onLogin={onLogin} visiteFinie />);
    expect(screen.getByTestId('gl-auth-visite-finie')).toHaveTextContent(
      'Ta visite sans compte est finie.',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Rouvrir la visite' }));
    await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
  });

  test('D7 : découverte fermée entre-temps — la phrase reste, sans bouton', async () => {
    apiGlMock.mockResolvedValue({ title: 'G&L', guestModeEnabled: false });
    render(<GLAuthView onLogin={() => {}} visiteFinie />);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Rouvrir la visite' })).toBeNull(),
    );
    expect(screen.getByTestId('gl-auth-visite-finie')).toBeInTheDocument();
  });

  test('un refus s’affiche sans quitter l’écran', async () => {
    apiGlMock.mockImplementation((path) => {
      if (path === '/api/gl/auth/config') {
        return Promise.resolve({ title: 'G&L', guestModeEnabled: true });
      }
      const err = new Error('Mode découverte désactivé');
      err.status = 403;
      return Promise.reject(err);
    });
    const onLogin = vi.fn();
    render(<GLAuthView onLogin={onLogin} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Découvrir sans compte' }));
    expect(await screen.findByText(/Mode découverte désactivé/)).toBeTruthy();
    expect(onLogin).not.toHaveBeenCalled();
  });
});

describe('useGlDemoAutoEntry — entrée automatique des démos', () => {
  const PARENTS = { profile: 'parents', kiosk: false, idleSeconds: 120 };
  const BORNE = { profile: null, kiosk: true, idleSeconds: 120 };

  function monter(demoMode, sessionToken = null) {
    const updateSession = vi.fn();
    const setTab = vi.fn();
    const setError = vi.fn();
    const hook = renderHook(
      (props) => useGlDemoAutoEntry({ demoMode, updateSession, setTab, setError, ...props }),
      { initialProps: { sessionToken } },
    );
    return { ...hook, updateSession, setTab };
  }

  const appelsInvite = () =>
    apiGlMock.mock.calls.filter(([path]) => path === '/api/gl/auth/guest').length;

  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ ok: true, ...GUEST_SESSION });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('sans session : une session invitée s’ouvre seule', async () => {
    const { updateSession, setTab } = monter(PARENTS);
    await waitFor(() =>
      expect(updateSession).toHaveBeenCalledWith({
        token: GUEST_SESSION.authToken,
        auth: GUEST_SESSION.auth,
      }),
    );
    expect(setTab).toHaveBeenCalledWith('parents');
  });

  test('M3 : session perdue sans « Quitter » (jeton expiré) → nouvelle entrée', async () => {
    const { rerender, updateSession } = monter(BORNE);
    await waitFor(() => expect(updateSession).toHaveBeenCalledTimes(1));
    rerender({ sessionToken: 'guest-tok' });
    rerender({ sessionToken: null }); // 401 : apiGL a vidé la session
    await waitFor(() => expect(updateSession).toHaveBeenCalledTimes(2));
    expect(appelsInvite()).toBe(2);
  });

  test('après « Quitter la découverte », la démo n’insiste pas', async () => {
    const { rerender, result, updateSession } = monter(PARENTS);
    await waitFor(() => expect(updateSession).toHaveBeenCalledTimes(1));
    rerender({ sessionToken: 'guest-tok' });
    act(() => result.current.markGuestQuit());
    rerender({ sessionToken: null });
    await act(async () => {});
    expect(appelsInvite()).toBe(1);
    expect(result.current.guestQuit).toBe(true);
  });

  test('M2 : découverte fermée (403) → phrase ; la borne réessaie chaque minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const ferme = Object.assign(new Error('Mode découverte désactivé'), { status: 403 });
    apiGlMock.mockRejectedValueOnce(ferme);
    const { result, updateSession } = monter(BORNE);
    await waitFor(() => expect(result.current.demoNotice).toBe(GL_DEMO_FERMEE_MESSAGE));
    expect(updateSession).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(GL_DEMO_RETRY_MS);
    });
    await waitFor(() => expect(updateSession).toHaveBeenCalledTimes(1));
    expect(appelsInvite()).toBe(2);
    expect(result.current.demoNotice).toBe('');
  });

  test('aucune démo demandée : rien n’est appelé', async () => {
    monter({ profile: null, kiosk: false, idleSeconds: 0 });
    await act(async () => {});
    expect(appelsInvite()).toBe(0);
  });
});
