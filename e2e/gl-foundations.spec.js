const { test, expect } = require('@playwright/test');
const { seedGlScenario, mountGlSession } = require('./fixtures/gl.fixture');

test.describe('Gnomes & Licornes foundations', () => {
  test('API GL de base répond', async ({ request }) => {
    const health = await request.get('/api/health');
    expect(health.ok()).toBeTruthy();
    const glChapters = await request.get('/api/gl/chapters');
    expect([200, 401]).toContain(glChapters.status());
  });

  test('config GL expose les drapeaux modules', async ({ request }) => {
    const config = await request.get('/api/gl/auth/config');
    expect(config.ok()).toBeTruthy();
    const body = await config.json();
    expect(typeof body?.modules?.journalEnabled).toBe('boolean');
    expect(typeof body?.modules?.playerJournalEnabled).toBe('boolean');
    expect(typeof body?.modules?.mascotPacksEnabled).toBe('boolean');
    expect(typeof body?.modules?.introEnabled).toBe('boolean');
  });

  test('navigation GL affiche icones et cloche notifications', async ({ request, page }) => {
    const seeded = await seedGlScenario('foundations-ui');

    const enableNotifications = await request.put(
      '/api/gl/admin/settings/modules.notifications_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableNotifications.ok()).toBeTruthy();

    await mountGlSession(page, {
      token: seeded.adminToken,
      auth: {
        userType: 'gl_admin',
        roleSlug: 'gl_admin',
        displayName: 'MJ foundations-ui',
      },
      tab: 'maps',
    });

    await expect(page.getByRole('tab', { name: 'Le chemin' })).toBeVisible();
    // Lot ecrans-8 : le prof a la Console du prof d'abord, puis les cinq onglets ; « Le monde G&L »
    // a quitté la barre — le bouton « Comprendre le jeu » du dock y mène.
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Le carnet' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Le monde G&L' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Comprendre le jeu' })).toBeVisible();
    await expect(page.locator('.gl-notifications-bell')).toBeVisible();
  });
});
