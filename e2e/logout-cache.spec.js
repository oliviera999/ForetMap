const { test, expect } = require('@playwright/test');
const { loginAsNewStudent } = require('./fixtures/auth.fixture');

/**
 * Lot A — à la déconnexion, les copies d'API cloisonnées (`__fm_sw_user`) quittent le
 * Cache Storage, et `POST /api/auth/logout` porte `Clear-Site-Data`. L'application reste
 * ouvrable hors ligne (écran de connexion).
 */

// Bloqué par défaut dans la config Playwright : c'est le service worker qui sert la coquille
// hors ligne, à la fin du scénario.
test.use({ serviceWorkers: 'allow' });

test.describe('Déconnexion : purge cache SW + Clear-Site-Data', () => {
  test('élève : plus de __fm_sw_user après déconnexion ; hors ligne = connexion', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Service worker + setOffline : scénario Chromium');
    let logoutClearSiteData = null;
    page.on('response', async (res) => {
      if (res.url().includes('/api/auth/logout') && res.request().method() === 'POST') {
        // `headers()` omet les en-têtes que Chromium tient pour sensibles, dont celui-ci.
        logoutClearSiteData = (await res.allHeaders())['clear-site-data'] || null;
      }
    });

    await loginAsNewStudent(page);
    await expect(page.locator('header')).toBeVisible();
    await page.waitForFunction(
      async () => {
        if (!('serviceWorker' in navigator)) return false;
        await navigator.serviceWorker.ready;
        return !!navigator.serviceWorker.controller;
      },
      null,
      { timeout: 30_000 },
    );

    // Ouvre les tâches pour que le SW mette éventuellement /api/tasks en cache.
    const tasksTab = page
      .getByRole('button', { name: /^Tâches$/i })
      .or(page.getByRole('tab', { name: /Tâches/i }));
    if (
      await tasksTab
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      await tasksTab.first().click();
      await page.waitForTimeout(1500);
    }

    // Force une entrée cloisonnée + une copie terrain si le SW n'a pas encore écrit (CI / timing).
    await page.evaluate(async () => {
      if (!('caches' in window)) return;
      const cache = await caches.open('e2e-logout-probe');
      await cache.put(
        'https://example.invalid/api/tasks?__fm_sw_user=e2eprobe',
        new Response('{}', { headers: { 'Content-Type': 'application/json' } }),
      );
      const terrain = await caches.open('e2e-logout-probe-terrain');
      await terrain.put(
        'https://example.invalid/uploads/maps/foret.jpg',
        new Response('x', { headers: { 'Content-Type': 'image/jpeg' } }),
      );
    });

    await page.getByRole('button', { name: /Déconnexion/ }).click();
    const dialog = page.getByRole('dialog');
    if (await dialog.isVisible().catch(() => false)) {
      await dialog.getByRole('button', { name: 'Se déconnecter' }).click();
    }

    await expect
      .poll(async () => page.evaluate(() => localStorage.getItem('foretmap_session')))
      .toBeNull();

    // La purge part sans bloquer la déconnexion : on lui laisse le temps de finir.
    const copiesRestantes = () =>
      page.evaluate(async () => {
        if (!('caches' in window)) return { userHits: [], terrainHits: [] };
        const userHits = [];
        const terrainHits = [];
        for (const name of await caches.keys()) {
          const cache = await caches.open(name);
          for (const req of await cache.keys()) {
            // Le contenu fait foi : une purge voisine peut rouvrir, donc recréer vide, un cache
            // terrain que la déconnexion vient de supprimer.
            if (/-terrain$/.test(name)) terrainHits.push(req.url);
            if (String(req.url).includes('__fm_sw_user')) userHits.push(req.url);
          }
        }
        return { userHits, terrainHits };
      });
    await expect.poll(copiesRestantes).toEqual({ userHits: [], terrainHits: [] });

    // La réponse de déconnexion peut arriver après l'effacement local : on l'attend.
    await expect.poll(() => logoutClearSiteData).toBeTruthy();
    expect(String(logoutClearSiteData)).toMatch(/cache/i);
    expect(String(logoutClearSiteData)).not.toMatch(/cookies/i);

    // Hors ligne : la coquille (précache) doit encore servir l'écran de connexion.
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await expect(page.getByRole('button', { name: /Connexion|Se connecter/i }).first()).toBeVisible(
      { timeout: 15000 },
    );
  });
});
