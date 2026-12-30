const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');

// B1, audit du 30/12/2026 : sur la fiche d'une espèce, « Revenir au jeu » reste dans l'écran, en
// haut de la fiche comme en la faisant défiler, même quand la phrase « 1 question avant de
// valider… » est là. Seule une vraie mise en page le montre.

const GL = { 'X-Foretmap-Product': 'gl' };
const PHRASE =
  '1 question avant de valider. Si tu te trompes, tu pourras réessayer dans 10 minutes.';
const TAILLES = [
  [360, 640],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1366, 768],
];

test('fiche d’espèce : « Revenir au jeu » est toujours dans l’écran', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
  const reglage = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: { Authorization: `Bearer ${ctx.adminToken}`, ...GL },
    data: { value: true },
  });
  expect(reglage.ok(), await reglage.text()).toBeTruthy();
  const code = `E2EFB${String(Date.now()).slice(-6)}`;
  await db.execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, groupe, nom_commun, nom_scientifique,
        role_ecologique, statut)
     VALUES (?, 'jungle_afc', 'faune', 'Mammifères', 'Okapi du bouton', 'Okapia johnstoni', ?, 'actif')`,
    [code, 'Il broute les feuilles des arbres de la forêt. '.repeat(4)],
  );
  const eleve = ctx.players[0];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    await page.setExtraHTTPHeaders(GL);
    await page.addInitScript(() => localStorage.setItem('gl_intro_seen', '1'));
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
    await page.locator('.gl-species-tile', { hasText: 'Okapi du bouton' }).first().click();
    const fiche = page.getByRole('dialog').filter({ hasText: 'Okapi du bouton' });
    const revenir = fiche.getByRole('button', { name: 'Revenir au jeu' });
    await expect(revenir).toBeVisible();
    // Aucune question n'est rattachée à cette espèce d'essai : la phrase est posée ici, telle que
    // `LearningAcknowledgeButton` la rend, à côté de « J'ai lu ».
    await page.locator('.gl-learning-ack__btn').evaluate((bouton, texte) => {
      const p = document.createElement('p');
      p.className = 'learning-gating-warning';
      p.textContent = texte;
      bouton.after(p);
    }, PHRASE);

    // La fiche grandit en s'ouvrant : mesurer avant la fin lirait un bouton trop petit.
    await fiche.evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))),
    );

    for (const [width, height] of TAILLES) {
      await page.setViewportSize({ width, height });
      for (const y of [0, 10_000]) {
        const lu = await revenir.evaluate((bouton, haut) => {
          // Tout ce qui défile autour de la fiche, et dans la fiche.
          const panneau = bouton.closest('.gl-species-detail-modal__body');
          const zones = [panneau.querySelector('.gl-species-detail-modal__scroll'), panneau];
          for (let p = panneau.parentElement; p; p = p.parentElement) zones.push(p);
          zones.forEach((z) => z && (z.scrollTop = haut));
          const r = bouton.getBoundingClientRect();
          const dessus = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return {
            dedans: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
            touchable: bouton.contains(dessus),
            hauteur: Math.round(r.height),
            deborde: panneau.scrollWidth - panneau.clientWidth,
          };
        }, y);
        const ou = `${width} × ${height}, défilé de ${y}`;
        expect(lu, ou).toMatchObject({ dedans: true, touchable: true });
        expect(lu.hauteur, ou).toBeGreaterThanOrEqual(44);
        expect(lu.deborde, ou).toBeLessThanOrEqual(1);
      }
    }
  } finally {
    await context.close();
    await db.execute('DELETE FROM gl_species WHERE species_code = ?', [code]).catch(() => {});
  }
});
