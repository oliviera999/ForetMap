const { test, expect } = require('@playwright/test');

// Chantier G&L « pages », lot connexion-1 (`DEC-173`) : à l'arrivée, l'élève voit le pseudo, le
// mot de passe et « Franchir le miroir » sans défiler ; la bannière est un bandeau bas, les
// vignettes sont sous la carte. Images de marque factices, servies par le test.

const IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"/>';
const emplacement = (nom, title) => ({ imageUrl: `/uploads/gl_brand/${nom}.svg`, title });
const BRAND = {
  logoUrl: '/uploads/gl_brand/logo.svg',
  slots: {
    hero: emplacement('hero', 'Gnomes & Licornes'),
    card_world: emplacement('world', 'Un monde'),
    card_rules: emplacement('rules', 'Les règles du jeu'),
    card_spells: emplacement('spells', 'Les sortilèges'),
  },
};

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 866, height: 577 },
  { width: 390, height: 844 },
]) {
  test(`G&L — connexion sans défiler en ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    await page.addInitScript(() => localStorage.setItem('gl_intro_seen', '1'));
    await page.route('**/uploads/gl_brand/*.svg', (route) =>
      route.fulfill({ contentType: 'image/svg+xml', body: IMAGE }),
    );
    await page.route('**/api/gl/auth/config', async (route) => {
      const reponse = await route.fetch();
      const config = await reponse.json();
      await route.fulfill({
        response: reponse,
        json: { ...config, subtitle: 'Le livre de Sélène', brand: { ...config.brand, ...BRAND } },
      });
    });
    await page.goto('/');

    const bandeau = page.locator('.gl-auth-bandeau');
    const vignettes = page.locator('.gl-brand-hub__cards');
    const bouton = page.getByRole('button', { name: 'Franchir le miroir' });
    await expect(bandeau).toBeVisible();
    await expect(vignettes).toBeAttached();
    await expect(page.locator('h1 img.gl-auth-logo')).toBeVisible();

    for (const element of [
      page.getByLabel('Ton pseudo'),
      page.getByLabel('Mot de passe'),
      bouton,
    ]) {
      await expect(element).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    const boiteBandeau = await bandeau.boundingBox();
    expect(boiteBandeau.height).toBeLessThanOrEqual(viewport.height < 600 ? 90 : 140);
    // L'image remplit le bandeau d'un bord à l'autre, sauf sur un écran bas.
    if (viewport.height >= 600) {
      const image = await page.locator('.gl-auth-bandeau__image').boundingBox();
      expect(image.width).toBeCloseTo(boiteBandeau.width, 0);
    }
    const boiteBouton = await bouton.boundingBox();
    expect((await vignettes.boundingBox()).y).toBeGreaterThan(boiteBouton.y + boiteBouton.height);
  });
}
