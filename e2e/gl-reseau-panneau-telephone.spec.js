const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Relecture des garde-fous du 29/12/2026 : sur téléphone, toucher une espèce du graphe ouvre son
// petit panneau dans l'écran, au-dessus de la barre du bas, et ses boutons se touchent.

const ESPECES = [
  ['E2ERPT1', 'flore', 'Arbres', 'Fromager du test', 'Ceiba testensis'],
  ['E2ERPT2', 'faune', 'Mammifères', 'Okapi du test', 'Okapia testensis'],
];
const CODES = ESPECES.map((e) => e[0]);

async function retirer() {
  await db.execute(
    `DELETE i FROM gl_species_interactions i JOIN gl_species s
        ON s.id IN (i.from_species_id, i.to_species_id) WHERE s.species_code IN (?, ?)`,
    CODES,
  );
  await db.execute('DELETE FROM gl_species WHERE species_code IN (?, ?)', CODES);
}

for (const mouvement of ['no-preference', 'reduce']) {
  test(`téléphone : le panneau d'une espèce du graphe reste à l'écran (${mouvement})`, async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const ctx = await createTenirGame({ plateau: 1, playerCount: 2, stamp: Date.now() });
    await retirer();
    for (const e of ESPECES) {
      await db.execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, groupe, nom_commun, nom_scientifique, statut)
         VALUES (?, 'jungle_afc', ?, ?, ?, ?, 'actif')`,
        e,
      );
    }
    await db.execute(
      `INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type)
       SELECT a.id, b.id, 'herbivorie' FROM gl_species a JOIN gl_species b ON b.species_code = ?
        WHERE a.species_code = ?`,
      [CODES[1], CODES[0]],
    );
    const eleve = ctx.players[0];
    const context = await browser.newContext({
      viewport: { width: 390, height: 740 },
      hasTouch: true,
      reducedMotion: mouvement,
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
      await servirPlateau(page);
      await mountGlSession(page, {
        token: eleve.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleve.pseudo,
          userId: String(eleve.id),
          teamId: Number(eleve.teamId),
        },
        tab: 'nature',
      });
      await page
        .getByRole('tablist', { name: 'La nature' })
        .getByRole('tab', { name: 'Les espèces' })
        .click();
      await page.getByRole('tab', { name: 'Réseau' }).click();
      await page.getByLabel('Biome').selectOption('jungle_afc');
      const noeud = page.getByRole('button', { name: /^Okapi du test/ }).last();
      await noeud.scrollIntoViewIfNeeded();
      await noeud.click();
      const panneau = page.locator('.pedago-foodweb__node-panel');
      await expect(panneau).toBeVisible();
      await page.waitForTimeout(400);
      const barre = await page.locator('.gl-bottom-nav').boundingBox();
      const cadre = await panneau.boundingBox();
      expect(cadre.y).toBeGreaterThanOrEqual(0);
      expect(cadre.x).toBeGreaterThanOrEqual(0);
      expect(cadre.x + cadre.width).toBeLessThanOrEqual(390);
      expect(cadre.y + cadre.height).toBeLessThanOrEqual((barre?.y ?? 740) + 1);
      // Un vrai geste : si la barre du bas couvrait le bouton, il échouerait.
      await panneau.getByRole('button', { name: 'Ajouter à la sélection' }).tap({ timeout: 5000 });
    } finally {
      await context.close();
      await retirer();
    }
  });
}
