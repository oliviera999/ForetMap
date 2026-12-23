const { expect } = require('@playwright/test');

/** La feuille de lecture (`GLPageFeuille`), par-dessus l'écran. */
const feuilleDeLecture = (page) => page.getByTestId('gl-page-feuille');

/** Déroule la page jusqu'au bout. */
async function toutDerouler(page) {
  const suite = feuilleDeLecture(page).getByRole('button', { name: 'Dérouler la suite' });
  while (await suite.count()) {
    await suite.click();
    await page.waitForTimeout(250);
  }
}

/** Dénoue la ficelle si la page arrive en rouleau, puis déroule tout. Rend la feuille. */
async function lirePageEntiere(page) {
  const feuille = feuilleDeLecture(page);
  const rouleau = feuille.getByTestId('gl-page-rouleau');
  const encre = feuille.getByTestId('gl-page-encre');
  await expect(rouleau.or(encre)).toBeVisible({ timeout: 20_000 });
  if (await rouleau.count()) await rouleau.click();
  await expect(encre).toBeVisible();
  await toutDerouler(page);
  return feuille;
}

module.exports = { feuilleDeLecture, lirePageEntiere, toutDerouler };
