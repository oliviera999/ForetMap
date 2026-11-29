const { test, expect } = require('@playwright/test');

test.describe('Gnomes & Licornes — intro cinématique', () => {
  test('invité : intro visible puis passer mène au formulaire de connexion', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    await page.addInitScript(() => {
      localStorage.removeItem('gl_intro_seen');
      localStorage.removeItem('gl_session');
    });
    await page.goto('/');

    await expect(page.getByTestId('gl-intro-overlay')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('gl-intro-skip').click();
    await expect(page.getByTestId('gl-intro-overlay')).toBeHidden();
    await expect(page.getByRole('heading', { name: /Gnomes/i }).first()).toBeVisible();
    await expect(page.getByLabel(/Ton pseudo/i)).toBeVisible();
  });

  // Lot contenu-6 : les scènes sont construites avant que la configuration n'arrive. La page
  // remet alors la voix et le surtitre de chacune d'après elle (sans cela, l'intro à deux voix
  // gardait le surtitre « celui qui recopie » et la voix du copiste).
  test('la page d’intro suit la configuration servie : voix, surtitres, crédit', async ({
    page,
    request,
  }) => {
    const res = await request.get('/api/gl/content/intro');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    if (body.enabled === false) {
      test.skip(true, 'Module intro désactivé sur cette instance');
      return;
    }
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    await page.goto('/gl/intro/index.html');
    await expect
      .poll(() => page.locator('.scene .kicker').allTextContents())
      .toEqual(body.scenes.map((scene) => scene.kicker));
    for (const [i, scene] of body.scenes.entries()) {
      await expect(page.locator('.scene').nth(i)).toHaveClass(
        new RegExp(`voice-${scene.voice}\\b`),
      );
    }
    await expect(page.locator('#opening .o-cred')).toHaveText(body.opening.credit);
    const voix = new Set(body.scenes.map((scene) => scene.voice));
    for (const autre of ['copiste', 'selene', 'passeur'].filter((v) => !voix.has(v))) {
      await expect(page.locator(`.scene.voice-${autre}`)).toHaveCount(0);
    }
  });

  test('API intro publique renvoie 9 scènes quand le module est actif', async ({ request }) => {
    const res = await request.get('/api/gl/content/intro');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    if (body.enabled === false) {
      test.skip(true, 'Module intro désactivé sur cette instance');
      return;
    }
    expect(body.scenes?.length).toBe(9);
    expect(body.images?.boite).toContain('/gl/intro/');
  });
});
