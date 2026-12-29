import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

const reloadKiosk = vi.hoisted(() => vi.fn());
vi.mock('../src/shared/kiosk/reloadKiosk.js', () => ({ reloadKiosk }));
const apiMock = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock('../src/services/api', async (importOriginal) => ({
  ...(await importOriginal()),
  api: apiMock,
}));

import { useBorneVisite } from '../src/hooks/useBorneVisite.js';
import { KioskAttractScreen } from '../src/shared/kiosk/KioskAttractScreen.jsx';
import { UnauthenticatedShell } from '../src/components/app/UnauthenticatedShell.jsx';
import {
  BORNE_VISITE_KEYS,
  BORNE_VISITE_PREFIXES,
  effacerTracesVisite,
} from '../src/utils/borneVisite.js';
import { VISIT_SEEN_QUEUE_STORAGE_KEY } from '../src/utils/visitSeenQueueOwner.js';

const SESSION = JSON.stringify({ token: 'x.y.z', user: { id: 7, userType: 'teacher' } });

function monter(props = {}) {
  const ouvrirVisite = vi.fn();
  const rendu = renderHook((p) => useBorneVisite(p), {
    initialProps: {
      connecte: false,
      showPublicVisit: false,
      ouvrirVisite,
      publicSettings: {},
      publicSettingsReady: true,
      ...props,
    },
  });
  const changer = (suite) =>
    rendu.rerender({
      connecte: false,
      showPublicVisit: false,
      ouvrirVisite,
      publicSettings: {},
      publicSettingsReady: true,
      ...props,
      ...suite,
    });
  return { ...rendu, changer, ouvrirVisite };
}

beforeEach(() => {
  reloadKiosk.mockReset();
  apiMock.mockReset();
  apiMock.mockResolvedValue({ ok: true });
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('effacerTracesVisite', () => {
  test('efface les traces du visiteur, garde tout ce qui est à un compte', () => {
    for (const cle of BORNE_VISITE_KEYS) window.localStorage.setItem(cle, '1');
    window.localStorage.setItem('foretmap_visit_mascot_pct_v1:foret', '{"xp":1,"yp":2}');
    window.localStorage.setItem('foretmap:visit:route-resume:foret', '{}');
    const garde = {
      foretmap_task_done_queue: '[{"user_id":"7"}]',
      foretmap_journal_draft_queue: '[]',
      'foretmap:map:route-resume:foret': '{}',
      foretmap_active_tab: 'map',
    };
    for (const [cle, valeur] of Object.entries(garde)) window.localStorage.setItem(cle, valeur);
    const vu = (owner) => ({ owner, target_type: 'zone', target_id: 'z1', seen: true });
    window.localStorage.setItem(
      VISIT_SEEN_QUEUE_STORAGE_KEY,
      JSON.stringify([vu('anonymous'), vu('student:7')]),
    );

    effacerTracesVisite();

    expect(JSON.parse(window.localStorage.getItem(VISIT_SEEN_QUEUE_STORAGE_KEY))).toEqual([
      vu('student:7'),
    ]);
    window.localStorage.removeItem(VISIT_SEEN_QUEUE_STORAGE_KEY);
    expect({ ...window.localStorage }).toEqual(garde);
  });

  test('chaque clé listée existe encore ailleurs dans le code', () => {
    const lire = (dossier) =>
      readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
        const chemin = path.join(dossier, entree.name);
        if (entree.isDirectory()) return entree.name === 'gl' ? [] : lire(chemin);
        return /\.jsx?$/.test(entree.name) && entree.name !== 'borneVisite.js'
          ? [readFileSync(chemin, 'utf8')]
          : [];
      });
    const source = lire(path.resolve(__dirname, '../src')).join('\n');
    for (const cle of BORNE_VISITE_KEYS) expect(source, cle).toContain(cle);
    expect(BORNE_VISITE_PREFIXES[0]).toContain('foretmap_visit_mascot_pct_v1');
    expect(source).toContain("'foretmap_visit_mascot_pct_v1'");
    expect(source).toContain('foretmap:${String(surface');
  });
});

describe('useBorneVisite', () => {
  test('sans le paramètre : inactif, rien n’est effacé', () => {
    window.localStorage.setItem('foretmap_active_map', 'n3');
    const { result } = monter();
    expect(result.current.active).toBe(false);
    expect(window.localStorage.getItem('foretmap_active_map')).toBe('n3');
  });

  test('session sur l’appareil : inactif, rien n’est effacé, aucun rechargement', () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/?kiosque=1');
    window.localStorage.setItem('foretmap_session', SESSION);
    window.localStorage.setItem('foretmap_active_map', 'n3');
    const { result } = monter({ showPublicVisit: true });
    expect(result.current.active).toBe(false);
    expect(window.localStorage.getItem('foretmap_active_map')).toBe('n3');
    act(() => vi.advanceTimersByTime(3_600_000));
    expect(reloadKiosk).not.toHaveBeenCalled();
  });

  test('départ : le serveur oublie le visiteur précédent, puis la visite s’ouvre', async () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    window.localStorage.setItem('foretmap_active_map', 'n3');
    const { result, ouvrirVisite } = monter();
    expect(result.current.active).toBe(true);
    expect(window.localStorage.getItem('foretmap_active_map')).toBeNull();
    await act(() => result.current.demarrer());
    expect(apiMock).toHaveBeenCalledWith('/api/visit/progress/new-visitor', 'POST');
    expect(ouvrirVisite).toHaveBeenCalledTimes(1);
  });

  test('sans réseau : la visite s’ouvre quand même', async () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    apiMock.mockRejectedValue(new Error('réseau'));
    const { result, ouvrirVisite } = monter();
    await act(() => result.current.demarrer());
    expect(ouvrirVisite).toHaveBeenCalledTimes(1);
  });

  test('inactivité pendant la visite : retour à l’accueil', () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/?kiosque=1&inactivite=30');
    const { changer } = monter();
    changer({ showPublicVisit: true });
    act(() => vi.advanceTimersByTime(29_000));
    expect(reloadKiosk).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(reloadKiosk).toHaveBeenCalledTimes(1);
  });

  test('compte connecté entre-temps dans un autre onglet : pas de rechargement', () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/?kiosque=1&inactivite=30');
    const { changer } = monter();
    changer({ showPublicVisit: true });
    window.localStorage.setItem('foretmap_session', SESSION);
    act(() => vi.advanceTimersByTime(60_000));
    expect(reloadKiosk).not.toHaveBeenCalled();
  });

  test('« Quitter la visite » : même remise à zéro', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    const { changer } = monter();
    changer({ showPublicVisit: true });
    changer({ showPublicVisit: false });
    expect(reloadKiosk).toHaveBeenCalledTimes(1);
  });
});

describe('UnauthenticatedShell en mode borne', () => {
  const props = {
    publicSettings: {},
    toast: null,
    onToastDone: () => {},
    showPublicVisit: false,
    visitInitialMapId: 'foret',
    guestVisitNeedsMascotChoice: false,
    onGuestBackToAuth: () => {},
    onGuestMascotChoiceDone: () => {},
    onLogin: () => {},
    onVisitGuest: () => {},
    appVersion: '1.0.0',
    footerVersionPrefix: 'Version',
    isN3Affiliated: false,
  };

  test('écran d’attente à la place de la connexion', async () => {
    const demarrer = vi.fn();
    render(
      <UnauthenticatedShell
        {...props}
        borne={{
          active: true,
          fermee: false,
          depart: false,
          demarrer,
          Attente: KioskAttractScreen,
        }}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Touche l’écran pour commencer/ }));
    expect(demarrer).toHaveBeenCalledTimes(1);
    expect(document.querySelector('input')).toBeNull();
  });

  test('visite fermée : un message, pas de formulaire de connexion', async () => {
    render(
      <UnauthenticatedShell
        {...props}
        borne={{
          active: true,
          fermee: true,
          depart: false,
          demarrer: () => {},
          Attente: KioskAttractScreen,
        }}
      />,
    );
    await waitFor(() => expect(screen.getByText(/La visite est fermée/)).toBeTruthy());
    expect(document.querySelector('input')).toBeNull();
  });
});
