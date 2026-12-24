const { test, expect } = require('@playwright/test');
const { feuilleDeLecture } = require('./fixtures/gl-page.fixture');

test.describe('Gnomes & Licornes — Mode Découverte', () => {
  test('API invité et config guestModeEnabled', async ({ request }) => {
    const config = await request.get('/api/gl/auth/config');
    expect(config.ok()).toBeTruthy();
    const configBody = await config.json();
    expect(configBody?.guestModeEnabled).not.toBe(false);

    const guest = await request.post('/api/gl/auth/guest');
    expect(guest.ok()).toBeTruthy();
    const guestBody = await guest.json();
    expect(guestBody?.auth?.userType).toBe('gl_guest');
    expect(guestBody?.authToken).toBeTruthy();
  });

  test('parcours invité — onglets réduits et plateau découverte', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('gl_intro_seen', '1'));
    await page.reload();
    await page.getByTestId('gl-auth-plus').locator('summary').click();
    await page.getByRole('button', { name: 'Découvrir sans compte' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Mode découverte' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('tab', { name: 'Découverte' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Le monde G&L' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'La nature' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Glossaire' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Forum' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toHaveCount(0);

    await expect(page.getByRole('heading', { name: 'Découverte' })).toBeVisible();
    // La vitrine est un écran d'équipe « Tenir à deux » : bandeau, carte du moment, plateau.
    await expect(page.getByTestId('gl-tenir-bandeau')).toBeVisible();
    await expect(page.locator('[data-geste="lancer"]')).toBeVisible();
    await expect(page.getByTestId('gl-guest-demo-dice-fab')).toHaveCount(0);
  });

  // Corrections visuelles, étape 10 : une vignette de l'accueil ouvre son écran de la vitrine.
  for (const [carte, titre] of [
    ['Le monde', 'Le monde'],
    ['Les règles du jeu', 'Les règles'],
    ['Essaie un tour', 'Découverte'],
  ]) {
    test(`la vignette « ${carte} » de l'accueil`, async ({ page }) => {
      await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
      await page.addInitScript(() => localStorage.setItem('gl_intro_seen', '1'));
      const image = { imageUrl: '/gl/favicon-32.png' };
      const reponse = await page.request.get('/api/gl/auth/config', {
        headers: { 'X-Foretmap-Product': 'gl' },
      });
      const json = await reponse.json();
      await page.route('**/api/gl/auth/config', async (route) => {
        const slots = {
          card_world: { ...image, title: 'Un monde', tab: 'world' },
          card_rules: { ...image, title: 'Les règles du jeu', tab: 'rules' },
          card_spells: { ...image, title: 'Les sortilèges', tab: 'spells' },
        };
        await route.fulfill({ json: { ...json, brand: { ...json.brand, slots } } });
      });
      await page.goto('/');
      const bouton = page.getByRole('button', { name: carte, exact: true });
      await bouton.scrollIntoViewIfNeeded();
      expect((await bouton.boundingBox()).height).toBeGreaterThanOrEqual(44);
      // Au clavier : le bouton prend le focus, il se voit, Entrée ouvre l'écran.
      await page.keyboard.press('Tab');
      await bouton.focus();
      await expect(bouton).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('status').filter({ hasText: 'Mode découverte' })).toBeVisible({
        timeout: 30_000,
      });
      if (titre === 'Découverte') {
        await expect(page.getByTestId('gl-tenir-equipe')).toBeVisible({ timeout: 30_000 });
      } else {
        await expect(page.getByRole('tab', { name: titre, exact: true })).toHaveAttribute(
          'aria-selected',
          'true',
        );
        await expect(page.getByText('Un monde', { exact: true })).toHaveCount(0);
      }
    });
  }

  test('parcours invité — dés, fouille, pages et mur de fin', async ({ page }) => {
    test.setTimeout(180_000);
    // Centres des quatre pages du plateau 1 (`src/gl/data/zones_feuillets.json`), de 0 à 1.
    const CENTRES = [
      [0.17, 0.62],
      [0.33, 0.28],
      [0.55, 0.5],
      [0.74, 0.55],
    ];
    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    // Sans médiathèque (CI, base neuve), le plateau retombe sur une carte de repli : on sert une
    // image lisible de même format, pour que le toucher se traduise en coordonnées du plateau.
    await page.route('**/maps/map-foret.svg', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000"><rect width="1600" height="1000" fill="#7a5a3a"/></svg>',
      }),
    );
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('gl_intro_seen', '1'));
    await page.reload();
    await page.getByTestId('gl-auth-plus').locator('summary').click();
    await page.getByRole('button', { name: 'Découvrir sans compte' }).click();
    await expect(page.getByTestId('gl-tenir-equipe')).toBeVisible({ timeout: 30_000 });

    // Un jet : deux dés, la carte dit de combien l'équipe avance.
    await page.locator('[data-geste="lancer"]').click();
    await expect(page.getByTestId('gl-tenir-apres-jet')).toContainText(/Les dés font \d et \d/);

    const image = page.locator('.gl-tenir-ecran__plateau .gl-board-image').first();
    const wallTitle = page.locator('#gl-guest-demo-wall-title');
    for (const [x, y] of CENTRES) {
      // Fouilles du tour épuisées : on lance, le voile avance, le tour suivant s'ouvre seul.
      const fouiller = page.locator('[data-geste="fouiller"]');
      if (!(await fouiller.isVisible().catch(() => false))) {
        const lancer = page.locator('[data-geste="lancer"]');
        if (await lancer.isVisible().catch(() => false)) await lancer.click();
        await expect(fouiller).toBeVisible({ timeout: 15_000 });
      }
      await fouiller.click();
      const box = await image.boundingBox();
      const retour = page.getByTestId('gl-tenir-retour');
      // Une case du chemin peut recouvrir le centre de la page (elle prend le toucher) : on
      // touche alors un peu à côté, toujours dans le rayon où la vitrine trouve la page.
      for (const [dx, dy] of [
        [0, 0],
        [0.03, 0.03],
        [-0.03, 0.03],
        [0.03, -0.03],
      ]) {
        await page.mouse.click(box.x + box.width * (x + dx), box.y + box.height * (y + dy));
        if (await retour.isVisible({ timeout: 1_500 }).catch(() => false)) break;
      }
      await expect(retour).toContainText('Page trouvée');
      await page.getByTestId('gl-tenir-continuer').click();
      await page.locator('[data-geste="lire"]').click();
      const dialogue = feuilleDeLecture(page);
      await expect(dialogue).toBeVisible();
      await expect(dialogue).not.toContainText(/cœur|Coût/);
      await dialogue.getByRole('button', { name: 'Revenir au jeu' }).last().click();
      await expect(dialogue).toHaveCount(0);
    }

    await expect(wallTitle).toHaveText(/journal s.interrompt ici/i, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Créer un compte' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retour à la connexion' }).first()).toBeVisible();
  });
});
