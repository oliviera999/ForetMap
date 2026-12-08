const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « interface joueurs », lot textes-1 (DEC-116) — le texte d'une page se lit en
// Markdown dans « Les pages de la caravane » : italique et gras, jamais d'astérisque.
// Une page trouvée par les Gnomes, lue par une ou un élève Licorne à la veillée (aucun tour
// ouvert), à 1 280 × 800. Capture : docs/captures/gl-interface/textes-1/.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURE = 'docs/captures/gl-interface/textes-1/carnet-classe-page-1280x800.png';
const TEXTE_MD = 'Sous le sable, le fennec *écoute*. Ses grandes oreilles le gardent **au frais**.';

test.describe('GL — le texte des pages en Markdown (lot textes-1)', () => {
  test('« Les pages de la caravane » : une page ouverte, sans astérisque', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();

    const equipeDe = (type) => ctx.teams.find((t) => t.type === type);
    const zone = await db.queryOne(
      `SELECT z.id, z.feuillet_code, f.texte
         FROM gl_chasse_zones z JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code
        WHERE z.chapter_id = ? AND z.actif = 1 ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    expect(zone, 'une zone de chasse au plateau 1').toBeTruthy();
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
       VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
      [gameId, Number(zone.id), Number(equipeDe('gnome').id)],
    );
    await db.execute('UPDATE gl_lore_feuillets SET texte = ? WHERE feuillet_code = ?', [
      TEXTE_MD,
      zone.feuillet_code,
    ]);

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await page.setExtraHTTPHeaders(GL);
      await servirPlateau(page);
      const eleve = ctx.players.find((p) => Number(p.teamId) === Number(equipeDe('unicorn').id));
      await mountGlSession(page, {
        token: eleve.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleve.pseudo,
          userId: String(eleve.id),
          teamId: Number(eleve.teamId),
        },
        tab: 'carnet',
      });
      await page.getByRole('tab', { name: /Les pages de la caravane/ }).click();
      await page.getByRole('button', { name: 'Lire' }).first().click();
      const ouverte = page.getByTestId('gl-carnet-page-ouverte');
      await expect(ouverte).toBeVisible({ timeout: 20_000 });
      const texte = ouverte.locator('.gl-page-texte');
      await expect(texte.locator('em')).toHaveText('écoute');
      await expect(texte.locator('strong')).toHaveText('au frais');
      await expect(texte).not.toContainText('*');
      await page.waitForTimeout(400);
      await page.screenshot({ path: CAPTURE });
    } finally {
      await context.close();
      await db.execute('UPDATE gl_lore_feuillets SET texte = ? WHERE feuillet_code = ?', [
        zone.texte,
        zone.feuillet_code,
      ]);
    }
  });
});
