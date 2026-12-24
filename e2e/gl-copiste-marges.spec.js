const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');

// Chantier G&L « décisions », lot contenu-6 — les marges du copiste, de bout en bout.
//
// 1. La caravane tient une page de Sélène : dans « Mon sac », la ligne « Une note au crayon est
//    apparue dans les marges. » et le bloc « Les marges du copiste », avec « Le café ».
// 2. Trois pages tenues : trois notes, les quatre autres en lignes pointillées.
// 3. Le prof clôt le chapitre : rien de plus ne reparaît (rien ne s'ouvre seul).
// 4. Console, « Marges du copiste » : le mode grand texte, puis « Ouvrir l'enveloppe « baobab » »
//    (confirmation) : tout le premier monde et l'enveloppe, aussi sur le compte de l'élève.
//
// Captures : docs/captures/gl-decisions/contenu-6/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-decisions/contenu-6';
const INTERDITS = /monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;

async function ouvrir(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  return { context, page };
}

test.describe('GL — les marges du copiste', () => {
  test.describe.configure({ retries: 1 });

  test('une note par page tenue ; l’enveloppe du monde s’ouvre par le prof, au camp', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const stamp = Date.now();
    const ctx = await createTenirGame({ plateau: 1, playerCount: 4, stamp });
    await importExempleChasse(db, { game: ctx.game });
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    for (const cle of ['modules.voyageur_enabled', 'modules.lore_carnet_enabled']) {
      const pose = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(pose.ok()).toBeTruthy();
    }

    // Trois zones de la partie : les deux du jeu d'exemple, et une troisième pour ce scénario.
    await db.execute(
      `INSERT INTO gl_chasse_zones
         (chapter_id, zone_key, plateau, feuillet_code, titre_prive, indice, ordre, actif)
       VALUES (?, ?, 1, 'tenir-ex-p1-f1', 'Zone e2e du copiste', 'Près du gué', 90, 1)`,
      [ctx.chapter.id, `cz-e2e-cop-${stamp}`.slice(0, 48)],
    );
    const retirerLaZone = () =>
      db.execute('DELETE FROM gl_chasse_zones WHERE zone_key = ?', [
        `cz-e2e-cop-${stamp}`.slice(0, 48),
      ]);
    const zones = (
      await db.queryAll('SELECT id FROM gl_chasse_zones WHERE chapter_id = ? ORDER BY ordre, id', [
        ctx.chapter.id,
      ])
    ).map((z) => Number(z.id));
    expect(zones.length).toBeGreaterThanOrEqual(3);
    const tenir = async (combien) => {
      for (const zoneId of zones.slice(0, combien)) {
        await db.execute(
          `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, tenue_at, updated_at)
           VALUES (?, ?, 'tenue', NOW(), NOW())
           ON DUPLICATE KEY UPDATE etat = 'tenue', tenue_at = COALESCE(tenue_at, NOW())`,
          [ctx.game.id, zoneId],
        );
      }
    };

    const eleve = ctx.players[0];
    const sac = await ouvrir(browser, { width: 1024, height: 900 });
    const entrerDansLeSac = () =>
      mountGlSession(sac.page, {
        token: eleve.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleve.pseudo,
          userId: String(eleve.id),
          teamId: eleve.teamId,
        },
        tab: 'seuil',
      });
    const bloc = sac.page.getByTestId('gl-copiste-marges');
    const ligne = sac.page.getByTestId('gl-copiste-nouvelle-note');

    // --- Aucune page tenue : ni bloc, ni ligne ----------------------------------------------
    await entrerDansLeSac();
    await expect(sac.page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    await expect(sac.page.getByRole('heading', { name: 'Mon expédition' })).toBeVisible();
    await expect(bloc).toHaveCount(0);
    await expect(ligne).toHaveCount(0);

    // --- Une page tenue : « Le café » -------------------------------------------------------
    await tenir(1);
    await sac.page.reload();
    await expect(bloc).toBeVisible();
    await expect(ligne).toHaveText('Une note au crayon est apparue dans les marges.');
    await expect(bloc.getByRole('heading', { name: 'Les marges du copiste' })).toBeVisible();
    await expect(bloc).toContainText('Pages de Sélène tenues par la caravane : 1');
    await expect(bloc).toContainText('Notes du copiste : 1 / 41');
    await expect(bloc.getByRole('heading', { name: 'Le premier monde' })).toBeVisible();
    await expect(bloc.locator('.gl-copiste-marges__note-titre')).toHaveText(['Le café']);
    await expect(bloc).toContainText('pardon pour la tache sur le mot de la boîte.');
    await expect(bloc.locator('.gl-copiste-marges__note--eteinte')).toHaveCount(6);
    // La ligne ne se redit pas à la visite suivante.
    await sac.page.reload();
    await expect(bloc).toBeVisible();
    await expect(ligne).toHaveCount(0);

    // --- Trois pages tenues : trois notes ---------------------------------------------------
    await tenir(3);
    await sac.page.reload();
    await expect(bloc).toContainText('Notes du copiste : 3 / 41');
    await expect(ligne).toBeVisible();
    await expect(bloc.locator('.gl-copiste-marges__note-titre')).toHaveText([
      'Le café',
      'Comment on entre',
      'Les tropiques',
    ]);
    await expect(bloc.locator('.gl-copiste-marges__note--eteinte')).toHaveCount(4);
    await expect(bloc.locator('.gl-copiste-marges__enveloppe')).toHaveCount(0);
    await expect(bloc).not.toContainText(INTERDITS);
    await bloc.scrollIntoViewIfNeeded();
    await sac.page.waitForTimeout(400);
    await bloc.screenshot({ path: `${CAPTURES}/mon-sac-bloc-trois-notes.png` });
    await sac.page.evaluate(() => window.scrollTo(0, 0));
    await sac.page.screenshot({ path: `${CAPTURES}/mon-sac-ligne-nouvelle-note.png` });

    // --- La console du prof : la ligne d'aide, puis la clôture du chapitre ------------------
    const console_ = await ouvrir(browser, { width: 1600, height: 1000 });
    const page = console_.page;
    await mountGlSession(page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    const rangee = page.locator('tr', { hasText: ctx.game.name });
    await rangee.getByRole('button', { name: 'Ouvrir' }).click();
    await expect(page.getByTestId('gl-tour-screen')).toBeVisible();
    const clore = page.getByRole('button', { name: 'Clore le chapitre' });
    const aide = page.getByText(
      "Au camp : « Menu », « Parties », « Marges du copiste », puis ouvrez l'enveloppe du monde.",
    );
    await expect(aide).toBeVisible();
    await clore.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await clore
      .locator('xpath=..')
      .screenshot({ path: `${CAPTURES}/console-aide-apres-clore-le-chapitre.png` });
    await clore.click();
    await page.locator('.app-dialog--confirm').getByRole('button', { name: 'Clore' }).click();
    await expect
      .poll(
        async () =>
          (await db.queryOne('SELECT status FROM gl_games WHERE id = ?', [ctx.game.id])).status,
        { timeout: 30_000 },
      )
      .toBe('ended');

    // Clore la partie n'ouvre rien : toujours trois notes, aucune enveloppe.
    await sac.page.reload();
    await expect(bloc).toContainText('Notes du copiste : 3 / 41');
    await expect(bloc.locator('.gl-copiste-marges__enveloppe')).toHaveCount(0);

    // --- « Marges du copiste » : le grand texte, puis l'enveloppe ---------------------------
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    await page.getByRole('tab', { name: 'Parties' }).click();
    await page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Marges du copiste' })
      .click();
    const fenetre = page.getByRole('dialog', { name: 'Les marges du copiste' });
    const grand = fenetre.getByTestId('gl-copiste-marges');
    await expect(grand).toBeVisible();
    await expect(grand).toHaveClass(/gl-copiste-marges--grand-texte/);
    await expect(grand).toContainText('Notes du copiste : 3 / 41');
    // Les notes éteintes restent des lignes pointillées : l'écran peut être projeté.
    await expect(grand.locator('.gl-copiste-marges__note--eteinte')).toHaveCount(4);
    await expect(fenetre.getByRole('button', { name: 'Ouvrir le double fond' })).toHaveCount(0);
    const boutonEnveloppe = fenetre.getByRole('button', { name: "Ouvrir l'enveloppe « baobab »" });
    await expect(boutonEnveloppe).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-grand-texte-bouton-enveloppe.png` });

    await boutonEnveloppe.click();
    const confirmation = page.locator('.app-dialog--confirm');
    await expect(confirmation).toContainText('Les élèves la verront aussi sur leur compte.');
    await confirmation.getByRole('button', { name: 'Ouvrir' }).click();
    const enveloppeProf = fenetre.getByTestId('gl-copiste-cop-env-1');
    await expect(enveloppeProf).toBeVisible();
    await expect(grand).toContainText('Notes du copiste : 7 / 41');
    await expect(grand.locator('.gl-copiste-marges__note--eteinte')).toHaveCount(0);
    await expect(fenetre.getByRole('button', { name: /Ouvrir l'enveloppe/ })).toHaveCount(0);
    await enveloppeProf.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-grand-texte-enveloppe-ouverte.png` });

    // --- Aussi sur le compte de l'élève -----------------------------------------------------
    await sac.page.reload();
    await expect(bloc).toContainText('Notes du copiste : 7 / 41');
    await expect(ligne).toBeVisible();
    const enveloppe = bloc.getByTestId('gl-copiste-cop-env-1');
    await expect(enveloppe).toContainText('Enveloppe « baobab »');
    await expect(enveloppe.locator('em')).toHaveText(
      "une copie à trous de « Les formes de Sélène », d'une autre écriture",
    );
    await expect(enveloppe.locator('.gl-copiste-marges__trou')).toHaveCount(4);
    await expect(bloc.locator('.gl-copiste-marges__monde')).toHaveCount(1);
    await expect(bloc).not.toContainText('Le deuxième monde');
    await expect(bloc).not.toContainText('double fond');
    await enveloppe.scrollIntoViewIfNeeded();
    await sac.page.waitForTimeout(400);
    await enveloppe.screenshot({ path: `${CAPTURES}/mon-sac-enveloppe-ouverte.png` });

    await console_.context.close();
    await sac.context.close();
    // La zone ajoutée pour ce scénario ne reste pas dans le chapitre d'exemple.
    await retirerLaZone();
  });
});
