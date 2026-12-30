import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useVisitLinkEntry } from '../src/hooks/useVisitLinkEntry.jsx';
import { guestVisitUrl, loginPageUrl } from '../src/utils/accessLinks.js';

function monter(props) {
  const ouvrirVisite = vi.fn();
  const rendu = renderHook((p) => useVisitLinkEntry(p), {
    initialProps: {
      connecte: false,
      ouvrirVisite,
      publicSettings: {},
      publicSettingsReady: true,
      ...props,
    },
  });
  return { ouvrirVisite, ...rendu };
}

beforeEach(() => window.history.replaceState(null, '', '/?visite=1&a=b'));
afterEach(() => window.history.replaceState(null, '', '/'));

describe('adresses de la feuille', () => {
  test('connexion et Visite', () => {
    expect(loginPageUrl('https://exemple.test')).toBe('https://exemple.test/');
    expect(guestVisitUrl('https://exemple.test')).toBe('https://exemple.test/?visite=1');
  });
});

describe('useVisitLinkEntry', () => {
  test('attend les réglages, puis ouvre la Visite une seule fois', () => {
    const { result, rerender, ouvrirVisite } = monter({ publicSettingsReady: false });
    expect(result.current.active).toBe(true);
    expect(ouvrirVisite).not.toHaveBeenCalled();
    const pret = { connecte: false, ouvrirVisite, publicSettings: {}, publicSettingsReady: true };
    rerender(pret);
    rerender({ ...pret, publicSettings: { auth: {} } });
    expect(ouvrirVisite).toHaveBeenCalledTimes(1);
    expect(result.current.active).toBe(false);
    expect(window.location.search).toBe('?a=b');
  });

  test.each([
    ['accès sans compte fermé', { publicSettings: { auth: { allow_guest_visit: false } } }],
    ['module Visite éteint', { publicSettings: { modules: { visit_enabled: false } } }],
    ['compte connecté', { connecte: true }],
  ])('%s : la Visite ne s’ouvre pas, l’écran habituel s’affiche', (_cas, props) => {
    const { result, ouvrirVisite } = monter(props);
    expect(ouvrirVisite).not.toHaveBeenCalled();
    expect(result.current.active).toBe(false);
  });
});
