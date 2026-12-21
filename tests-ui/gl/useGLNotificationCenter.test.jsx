import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useEffect } from 'react';
import {
  __resetGlNotificationLegacyPurgeForTests,
  glNotificationAccountKey,
  useGLNotificationCenter,
} from '../../src/gl/hooks/useGLNotificationCenter.js';

// Constat B4 de l'audit du 20/12/2026 : une narration du MJ faisait boucler le rendu (l'objet
// rendu par le hook changeait à chaque rendu et l'id de chaque `push` était aléatoire), puis
// remplissait le centre de 50 copies persistées dans `gl_notifications`.

let renders = 0;
let latest = null;

/** Même branchement que `GLAppShell` : un effet pousse la narration courante. */
function NarrationHarness({ narrationToast }) {
  renders += 1;
  const notifications = useGLNotificationCenter('gl_player:1');
  latest = notifications;
  const pushNotification = notifications.push;
  useEffect(() => {
    if (narrationToast && renders < 100) {
      pushNotification({
        id: narrationToast.ts != null ? `narration-${narrationToast.ts}` : undefined,
        category: 'narration',
        title: 'Narration du prof',
        body: narrationToast.text,
        ts: narrationToast.ts,
      });
    }
  }, [narrationToast, pushNotification]);
  return null;
}

/** Ancien branchement de `GLAppShell` (l'objet entier en dépendance), avec un id déterministe. */
function ObjectDepHarness({ narrationToast }) {
  renders += 1;
  const notifications = useGLNotificationCenter();
  latest = notifications;
  useEffect(() => {
    if (narrationToast && renders < 100) {
      notifications.push({
        id: `narration-${narrationToast.ts}`,
        category: 'narration',
        title: 'Narration du prof',
        body: narrationToast.text,
        ts: narrationToast.ts,
      });
    }
  }, [narrationToast, notifications]);
  return null;
}

const seen = [];
/** Relève l'objet rendu à chaque rendu, pour vérifier son identité. */
function IdentityHarness() {
  seen.push(useGLNotificationCenter());
  return null;
}

describe('useGLNotificationCenter', () => {
  let errorSpy;
  beforeEach(() => {
    localStorage.clear();
    renders = 0;
    latest = null;
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
  });

  test('une narration produit une seule entrée, sans boucle de rendu', async () => {
    const { rerender } = render(<NarrationHarness narrationToast={null} />);
    renders = 0;
    const toast = { text: 'Le vent tourne.', ts: 1734700000000 };
    await act(async () => {
      rerender(<NarrationHarness narrationToast={toast} />);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(renders).toBeLessThan(5);
    expect(latest.items).toHaveLength(1);
    expect(latest.items[0]).toMatchObject({
      id: `narration-${toast.ts}`,
      category: 'narration',
      body: 'Le vent tourne.',
    });
    expect(JSON.parse(localStorage.getItem('gl_notifications:gl_player:1'))).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  test('la même narration poussée deux fois (même ts) reste une seule entrée', async () => {
    const toast = { text: 'Pluie fine.', ts: 42 };
    const { rerender } = render(<NarrationHarness narrationToast={toast} />);
    await act(async () => {
      rerender(<NarrationHarness narrationToast={{ ...toast }} />);
    });
    expect(latest.items).toHaveLength(1);
  });

  test("avec l'objet entier en dépendance, la même narration ne boucle pas non plus", async () => {
    const toast = { text: 'Brume.', ts: 7 };
    render(<ObjectDepHarness narrationToast={toast} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(renders).toBeLessThan(5);
    expect(latest.items).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  test("l'objet rendu garde son identité d'un rendu à l'autre tant que rien ne change", () => {
    seen.length = 0;
    const { rerender } = render(<IdentityHarness />);
    rerender(<IdentityHarness />);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(seen.at(-1)).toBe(seen[0]);
    expect(seen.at(-1).push).toBe(seen[0].push);
  });
});

/** Shell réduit : le centre suit le compte connecté, comme dans `GLAppShell`. */
function AccountHarness({ auth }) {
  latest = useGLNotificationCenter(glNotificationAccountKey(auth));
  return null;
}

// Tablette de classe partagée (décision du mainteneur : « par compte ») : la clé
// `gl_notifications` était commune à tous les comptes de l'appareil.
describe('useGLNotificationCenter — par compte', () => {
  const eleveA = { userType: 'gl_player', userId: '11' };
  const eleveB = { userType: 'gl_player', userId: '12' };

  beforeEach(() => {
    localStorage.clear();
    latest = null;
    __resetGlNotificationLegacyPurgeForTests();
  });

  test('identité : joueur et MJ par compte, rien pour un invité ou sans compte', () => {
    expect(glNotificationAccountKey(eleveA)).toBe('gl_player:11');
    expect(glNotificationAccountKey({ userType: 'gl_admin', userId: 3 })).toBe('gl_admin:3');
    expect(glNotificationAccountKey({ userType: 'gl_guest', userId: 'guest-x' })).toBeNull();
    expect(glNotificationAccountKey(null)).toBeNull();
  });

  test("l'élève B ne voit pas les notifications de l'élève A (même shell, même stockage)", async () => {
    const { rerender } = render(<AccountHarness auth={eleveA} />);
    await act(async () => {
      latest.push({ id: 'n1', category: 'narration', title: 'Narration', body: 'Pour A', ts: 1 });
    });
    expect(latest.items).toHaveLength(1);

    // A se déconnecte (shell monté, aucun compte), puis B se connecte.
    await act(async () => {
      rerender(<AccountHarness auth={null} />);
    });
    expect(latest.items).toHaveLength(0);
    await act(async () => {
      rerender(<AccountHarness auth={eleveB} />);
    });
    expect(latest.items).toHaveLength(0);
    expect(latest.unreadCount).toBe(0);
    expect(localStorage.getItem('gl_notifications:gl_player:12')).not.toContain('Pour A');

    // A revient : il retrouve les siennes.
    await act(async () => {
      rerender(<AccountHarness auth={eleveA} />);
    });
    expect(latest.items.map((n) => n.body)).toEqual(['Pour A']);
  });

  test('un nouveau montage pour B (rechargement) ne lit pas les notifications de A', async () => {
    const first = render(<AccountHarness auth={eleveA} />);
    await act(async () => {
      latest.push({ id: 'n1', category: 'narration', title: 'Narration', body: 'Pour A', ts: 1 });
    });
    first.unmount();
    render(<AccountHarness auth={eleveB} />);
    expect(latest.items).toHaveLength(0);
  });

  test("l'ancienne clé commune est supprimée sans être attribuée à un compte", async () => {
    localStorage.setItem(
      'gl_notifications',
      JSON.stringify([{ id: 'old', category: 'narration', title: 'T', body: 'Ancien', ts: 1 }]),
    );
    render(<AccountHarness auth={eleveB} />);
    expect(latest.items).toHaveLength(0);
    expect(localStorage.getItem('gl_notifications')).toBeNull();
  });

  test('session invitée : rien n’est écrit sur l’appareil', async () => {
    render(<AccountHarness auth={{ userType: 'gl_guest', userId: 'guest-1' }} />);
    await act(async () => {
      latest.push({ id: 'n1', category: 'narration', title: 'T', body: 'Invité', ts: 1 });
    });
    expect(latest.items).toHaveLength(1);
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('gl_notifications'));
    expect(keys).toEqual([]);
  });
});
