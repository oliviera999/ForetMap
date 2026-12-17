const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

// Lot ecrans-8 (chantier G&L « décisions »), étape 4 — la connexion et la vitrine des parents
// passent à la table de jeu : fond bois, formulaire et contenu sur des cartes de parchemin,
// jamais de matière de peuple avant le miroir. Sans aucune image (les replis).
// Captures : docs/captures/gl-decisions/ecrans-8/connexion.png et vitrine-parents.png.

const DOSSIER = 'docs/captures/gl-decisions/ecrans-8';
const GL = { 'X-Foretmap-Product': 'gl' };

/** Contraste WCAG entre deux couleurs `rgb(r, g, b)` calculées. */
function contraste(a, b) {
  const lum = (css) => {
    const [r, g, bl] = css
      .match(/\d+(\.\d+)?/g)
      .slice(0, 3)
      .map(Number);
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

test.describe('G&L — connexion et vitrine sur la table de jeu (lot ecrans-8)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(DOSSIER, { recursive: true });
  });

  test('connexion : carte de parchemin sur le bois, formulaire au clavier, contraste AA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setExtraHTTPHeaders(GL);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('gl_intro_seen', '1');
      } catch (_) {
        /* stockage indisponible */
      }
    });
    await page.goto('/');
    const principal = page.locator('main.gl-auth');
    await expect(principal).toHaveClass(/gl-table/);
    await expect(page.locator('[data-peuple]')).toHaveCount(0);

    const identifiant = page.getByLabel(/identifiant|pseudo|e-?mail/i).first();
    const motDePasse = page.getByLabel('Mot de passe');
    await identifiant.focus();
    await page.keyboard.type('eleve-clavier');
    await page.keyboard.press('Tab');
    await page.keyboard.type('1234');
    await expect(motDePasse).toHaveValue('1234');

    // Le titre et l'étiquette du champ sont lisibles sur la carte (AA).
    const couleurs = await page.evaluate(() => {
      const carte = document.querySelector('.gl-auth-card');
      const etiquette = carte.querySelector('label');
      const titre = carte.querySelector('.gl-auth-title');
      return {
        fond: getComputedStyle(carte).backgroundColor,
        etiquette: getComputedStyle(etiquette).color,
        titre: getComputedStyle(titre).color,
      };
    });
    expect(contraste(couleurs.etiquette, couleurs.fond)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(couleurs.titre, couleurs.fond)).toBeGreaterThanOrEqual(3);
    await page.screenshot({ path: `${DOSSIER}/connexion.png` });

    // DEC-112 (lot compte-1) : une rangée de liens discrets sous « Franchir le miroir », chacun
    // de 44 px de haut, lisible (AA) ; « Revoir l'intro » sous la carte ; plus de version.
    const liens = page.getByTestId('gl-auth-liens').getByRole('button');
    await expect(liens.first()).toHaveText('J’ai le code de la classe');
    await expect(page.getByRole('button', { name: 'J’ai le code de la classe' })).toBeVisible();
    for (const hauteur of await liens.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    )) {
      expect(hauteur).toBeGreaterThanOrEqual(44);
    }
    const lien = await page.evaluate(() => {
      const el = document.querySelector('.gl-auth-lien');
      const carte = document.querySelector('.gl-auth-card');
      return {
        couleur: getComputedStyle(el).color,
        fond: getComputedStyle(carte).backgroundColor,
        souligne: getComputedStyle(el).textDecorationLine,
      };
    });
    expect(lien.souligne).toContain('underline');
    expect(contraste(lien.couleur, lien.fond)).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator('.gl-auth-card').getByText(/Revoir l.intro/)).toHaveCount(0);
    await expect(page.locator('.gl-auth-privacy').getByText(/Revoir l.intro/)).toBeVisible();
    await expect(page.getByText(/^Version /)).toHaveCount(0);
    await page.screenshot({ path: 'docs/captures/gl-interface/compte-1/connexion-1280x800.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'docs/captures/gl-interface/compte-1/connexion-390x844.png' });
  });

  test('vitrine des parents : table sans matière de peuple', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.setExtraHTTPHeaders(GL);
    await page.goto('/?demo=parents');
    const vitrine = page.getByTestId('gl-parents-demo');
    await expect(vitrine).toBeVisible({ timeout: 30_000 });
    await expect(vitrine).toHaveClass(/gl-table/);
    await expect(page.locator('[data-peuple]')).toHaveCount(0);
    // Leur barre garde ses entrées ; « Le monde G&L » montre les pages de « Comprendre le jeu ».
    await expect(page.getByRole('tab', { name: 'Pour les parents' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Le monde G&L' })).toBeVisible();
    // DEC-111 (lot compte-1) : la vitrine a sa propre mémoire de visite ; l'accueil d'Olu s'y
    // ouvre une fois et ne se ferme plus au premier changement d'onglet : on le referme.
    const visite = page.locator('.discovery-tour');
    await expect(visite).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(visite).toBeHidden();
    await page.screenshot({ path: `${DOSSIER}/vitrine-parents.png` });
    await page.getByRole('tab', { name: 'Le monde G&L' }).click();
    await expect(
      page
        .getByRole('tablist', { name: 'Comprendre le jeu' })
        .getByRole('tab', { name: 'Le monde' }),
    ).toHaveAttribute('aria-selected', 'true');
  });
});
