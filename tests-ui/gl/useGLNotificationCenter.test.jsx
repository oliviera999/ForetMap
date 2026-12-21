import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useEffect } from 'react';
import { useGLNotificationCenter } from '../../src/gl/hooks/useGLNotificationCenter.js';

// Constat B4 de l'audit du 20/12/2026 : une narration du MJ faisait boucler le rendu (l'objet
// rendu par le hook changeait à chaque rendu et l'id de chaque `push` était aléatoire), puis
// remplissait le centre de 50 copies persistées dans `gl_notifications`.

let renders = 0;
let latest = null;

/** Même branchement que `GLAppShell` : un effet pousse la narration courante. */
function NarrationHarness({ narrationToast }) {
  renders += 1;
  const notifications = useGLNotificationCenter();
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
    expect(JSON.parse(localStorage.getItem('gl_notifications'))).toHaveLength(1);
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
