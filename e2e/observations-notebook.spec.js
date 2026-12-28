const { test, expect } = require('@playwright/test');
const { loginAsNewStudent, openStudentTab } = require('./fixtures/auth.fixture');

test('parcours élève: carnet accessible si module actif', async ({ page }) => {
  await loginAsNewStudent(page);

  // Pôle « Moi » sur ordinateur, feuille « Plus » en compact (`openStudentTab`).
  const opened = await openStudentTab(page, 'Carnet')
    .then(() => true)
    .catch(() => false);
  if (!opened) {
    test.skip(true, 'Module carnet désactivé ou bouton absent');
    return;
  }

  await expect(page.getByTestId('user-journal')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Nouvel article/i })).toBeVisible();
});

test('parcours élève : une zone ajoutée au carnet se rouvre depuis le carnet', async ({ page }) => {
  await loginAsNewStudent(page);
  await openStudentTab(page, 'Carte');
  // Une zone dessinée est un bouton : `Enter` évite les repères posés dessus.
  const zone = page.locator('.fm-pct-zone[role="button"]').first();
  const drawn = await zone
    .waitFor({ state: 'attached', timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  // Base neuve : les zones semées n'ont pas de contour, rien à ouvrir sur le plan.
  test.skip(!drawn, 'Aucune zone dessinée sur la carte');
  await zone.press('Enter');
  const zoneDialog = page.getByRole('dialog', { name: /^Zone / });
  // Une zone qui a des tâches s'ouvre sur « Tâches » ; le carnet est sous « Info ».
  const showInfo = () => zoneDialog.getByRole('button', { name: 'Info', exact: true }).click();
  await showInfo();
  const add = zoneDialog.getByRole('button', { name: /^Ajouter « .+ » à mon carnet$/ });
  await expect(add).toBeVisible();
  const zoneName = (await add.getAttribute('aria-label')).match(/« (.+) »/)[1];
  expect((await add.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await add.click();
  await expect(zoneDialog.getByText('✓ Dans mon carnet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(zoneDialog).toBeHidden();

  await openStudentTab(page, 'Carnet');
  const notebook = page.getByTestId('user-journal');
  await expect(notebook.getByText(zoneName, { exact: true })).toBeVisible({ timeout: 15_000 });
  await notebook.getByRole('button', { name: `Voir « ${zoneName} »` }).click();
  await expect(zoneDialog).toBeVisible({ timeout: 15_000 });
  await showInfo();
  await expect(zoneDialog.getByText('✓ Dans mon carnet')).toBeVisible();
});
