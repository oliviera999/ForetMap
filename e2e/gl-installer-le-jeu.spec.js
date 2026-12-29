const { test, expect } = require('@playwright/test');
const { execute } = require('../database');
const { seedGlScenario, mountGlSession } = require('./fixtures/gl.fixture');

/**
 * Installer le jeu : aucune invitation tant qu'une partie est en cours ou en pause ; « Mon
 * profil » garde la proposition. L'évènement du navigateur est simulé (Chromium de test n'en
 * envoie pas).
 */
test('partie en pause : pas d’invitation, mais « Mon profil » propose d’installer', async ({
  page,
}) => {
  const seeded = await seedGlScenario('installer');
  await execute("UPDATE gl_games SET status = 'paused' WHERE id = ?", [seeded.gameId]);
  await page.setViewportSize({ width: 390, height: 844 });
  await mountGlSession(page, {
    token: seeded.playerToken,
    auth: {
      userType: 'gl_player',
      roleSlug: 'gl_player',
      displayName: seeded.playerPseudo,
      userId: String(seeded.playerId),
      teamId: seeded.teamId,
    },
    tab: 'seuil',
  });
  await expect(page.locator('#gl-main-content')).toBeVisible();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => {
      window.demandes = (window.demandes || 0) + 1;
    };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(event);
  });

  await page.getByTestId('gl-topbar-compte-bouton').click();
  await page.getByRole('button', { name: 'Mon profil' }).click();
  const profil = page.getByRole('dialog', { name: 'Mon profil GL' });
  const installer = profil.getByRole('button', { name: 'Installer' });
  await installer.scrollIntoViewIfNeeded();
  await expect(profil.getByRole('heading', { name: 'Installer le jeu' })).toBeVisible();
  await expect(page.getByTestId('gl-install-invite')).toHaveCount(0);
  if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });

  await installer.click();
  await expect(installer).toHaveCount(0);
  expect(await page.evaluate(() => window.demandes)).toBe(1);
  await profil.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByTestId('gl-install-invite')).toHaveCount(0);
});
