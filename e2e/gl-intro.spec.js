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

  // `DEC-201` : les phrases de Sélène sont dans son écriture du papier. Trait fin, donc grande
  // échelle : on vérifie que la plus longue tient, du téléphone au vidéoprojecteur.
  test('Sélène écrit de sa main ; sa phrase la plus longue tient à l’écran', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    // Mouvement réduit : la phrase est là d'un coup, sans attendre la frappe.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/gl/intro/index.html', { waitUntil: 'networkidle' });
    const police = (cible) => cible.evaluate((e) => getComputedStyle(e).fontFamily);
    expect(await police(page.locator('#opening .o-cred'))).toMatch(/^"La Belle Aurore"/);
    await page.locator('#open-btn').click();
    await expect(page.locator('.scene.active')).toHaveCount(1);
    // SCENES et `go` sont ceux de la page. `erase` : la phrase s'efface d'elle-même.
    const rang = await page.evaluate(() => {
      /* global SCENES, go */
      const deSelene = SCENES.map((s, i) => ({ ...s, i })).filter(
        (s) => s.voice === 'selene' && !s.finale,
      );
      const longue = deSelene.sort((a, b) => b.text.length - a.text.length)[0];
      SCENES[longue.i].erase = false;
      SCENES[longue.i].hold = 60_000;
      go(longue.i);
      return longue.i;
    });
    const scene = page.locator('.scene').nth(rang);
    const phrase = scene.locator('.line');
    await expect(phrase.locator('.ch.show').first()).toBeVisible();
    expect(await police(phrase)).toMatch(/^"La Belle Aurore"/);
    expect(
      await page.evaluate(() =>
        document.fonts.ready.then(() => document.fonts.check("20px 'La Belle Aurore'", 'éœ—’')),
      ),
    ).toBe(true);
    for (const [width, height] of [
      [375, 667],
      [1024, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      const m = await phrase.evaluate((el) => {
        const lettres = [...el.querySelectorAll('.ch')].map((c) => c.getBoundingClientRect());
        return {
          gauche: Math.min(...lettres.map((r) => r.left)),
          droite: Math.max(...lettres.map((r) => r.right)),
          haut: el.getBoundingClientRect().top,
          bas: Math.max(...lettres.map((r) => r.bottom)),
        };
      });
      const surtitre = await scene.locator('.kicker').boundingBox();
      const ecran = `${width} × ${height}`;
      expect(m.gauche, ecran).toBeGreaterThanOrEqual(0);
      expect(m.droite, ecran).toBeLessThanOrEqual(width);
      expect(surtitre.y, `${ecran} : le surtitre`).toBeGreaterThanOrEqual(0);
      expect(m.haut, `${ecran} : sous son surtitre`).toBeGreaterThanOrEqual(
        surtitre.y + surtitre.height,
      );
      expect(m.bas, ecran).toBeLessThanOrEqual(height);
    }
  });

  test('API intro publique renvoie 9 scènes et leurs images quand le module est actif', async ({
    request,
  }) => {
    const res = await request.get('/api/gl/content/intro');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    if (body.enabled === false) {
      test.skip(true, 'Module intro désactivé sur cette instance');
      return;
    }
    expect(body.scenes?.length).toBe(9);
    // Une image vient de la médiathèque si sa clé y est semée (`data/gl/medias-mondes/`), sinon du
    // secours `/gl/intro/` : ce qui compte est qu'elle soit servie, pas d'où elle vient.
    for (const { id } of body.scenes) {
      const url = body.images?.[id];
      expect(url, `l'image de la scène « ${id} »`).toMatch(
        /^\/(uploads\/media-library|gl\/intro)\//,
      );
      const image = await request.get(url);
      expect(image.status(), url).toBe(200);
      expect(image.headers()['content-type'], url).toMatch(/^image\//);
    }
  });
});
