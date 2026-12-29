const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { pages: PAGES } = require('../data/gl/olu/album.json');

// L'album d'Olu (`DEC-198`, `DEC-199`), de bout en bout.
//
// 1. Pendant le tour : rien dans « Mon sac », rien à lire chez le prof.
// 2. Le prof clôt le chapitre : la page du monde arrive chez l'élève et dans la console. La classe
//    répond à Olu. Les marges du copiste n'ont pas bougé.
// 3. Quatrième monde, double fond ouvert : le prof colle la dernière page, l'élève la lit.
//
// Captures : docs/captures/gl-olu/*.png (390 px pour l'élève, 1 280 × 800 pour le prof).

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-olu';
const [P1, , , P4, P5] = PAGES;

async function ouvrir(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  return { context, page };
}

const ouvrirLeSac = (page, eleve) =>
  mountGlSession(page, {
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

const ouvrirLaConsole = async (page, ctx) => {
  await mountGlSession(page, {
    token: ctx.adminToken,
    auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
    tab: 'mj',
  });
  await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
};

/** Ouvre « L'album d'Olu » depuis la ligne d'une partie. */
const ouvrirLAlbum = async (page, ctx) => {
  await page.getByRole('tab', { name: 'Parties' }).click();
  await page
    .locator('tr', { hasText: ctx.game.name })
    .getByRole('button', { name: "L'album d'Olu" })
    .click();
  return page.getByRole('dialog', { name: "L'album d'Olu" });
};

// Le site rend ses images agrandissables (rôle bouton) : on les trouve par leur texte alternatif.
const portraitCharge = (image) =>
  expect.poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);

/** Le bloc entier, sans la barre d'onglets par-dessus : 390 px de large, une fenêtre plus haute. */
async function capturerLeBloc(page, nom) {
  await page.setViewportSize({ width: 390, height: 1600 });
  const bloc = page.getByTestId('gl-album-olu');
  await bloc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await bloc.screenshot({ path: `${CAPTURES}/${nom}.png` });
  await page.setViewportSize({ width: 390, height: 844 });
}

test.describe('GL — l’album d’Olu', () => {
  test.describe.configure({ retries: 1 });
  test.beforeAll(() => fs.mkdirSync(CAPTURES, { recursive: true }));

  test('la page du monde arrive à la clôture ; la classe répond à Olu', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const ctx = await createTenirGame({ plateau: 1, playerCount: 4, stamp: Date.now() });
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const eleve = ctx.players[0];
    const marges = async () => {
      const res = await request.get('/api/gl/copiste/marges', {
        headers: { Authorization: `Bearer ${eleve.token}`, ...GL },
      });
      expect(res.ok()).toBeTruthy();
      return res.json();
    };
    for (const cle of ['modules.voyageur_enabled', 'modules.lore_carnet_enabled']) {
      const pose = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(pose.ok()).toBeTruthy();
    }
    const margesAvant = await marges();

    // --- La partie est en cours : aucune page, nulle part -----------------------------------
    const sac = await ouvrir(browser, { width: 390, height: 844 });
    await ouvrirLeSac(sac.page, eleve);
    await expect(sac.page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    await expect(sac.page.getByTestId('gl-album-olu')).toHaveCount(0);

    const console_ = await ouvrir(browser, { width: 1280, height: 800 });
    const page = console_.page;
    await ouvrirLaConsole(page, ctx);
    let fenetre = await ouvrirLAlbum(page, ctx);
    await expect(fenetre).toContainText('Les pages arrivent au camp de chaque monde.');
    await expect(fenetre.getByTestId('gl-album-olu-pages')).toHaveCount(0);
    await fenetre.getByRole('button', { name: 'Fermer' }).click();

    // --- Le prof clôt le chapitre -----------------------------------------------------------
    await page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    await expect(page.getByTestId('gl-tour-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Clore le chapitre' }).click();
    await page.locator('.app-dialog--confirm').getByRole('button', { name: 'Clore' }).click();
    await expect
      .poll(
        async () =>
          (await db.queryOne('SELECT status FROM gl_games WHERE id = ?', [ctx.game.id])).status,
        { timeout: 30_000 },
      )
      .toBe('ended');

    // --- Chez l'élève : la ligne se déplie seule, une fois ----------------------------------
    await sac.page.reload();
    const ligne = sac.page.getByTestId('gl-album-olu-ligne');
    await expect(ligne).toHaveText("L'album d'Olu : 1 page");
    await expect(ligne).toHaveAttribute('aria-expanded', 'true');
    const bloc = sac.page.getByTestId('gl-album-olu');
    await expect(bloc).toContainText(P1.olu);
    await expect(bloc).not.toContainText(P1.classe);
    const portrait = bloc.getByAltText(P1.alt);
    await portrait.scrollIntoViewIfNeeded();
    await portraitCharge(portrait);
    await capturerLeBloc(sac.page, 'mon-sac-page-1');

    const repondre = bloc.getByRole('button', { name: 'Répondre à Olu' });
    await repondre.focus();
    await sac.page.keyboard.press('Enter');
    await expect(bloc).toContainText(P1.classe);
    await expect(bloc).toContainText(P1.suite);
    await capturerLeBloc(sac.page, 'mon-sac-page-1-repondu');
    const deborde = await sac.page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(deborde).toBeLessThanOrEqual(0);

    await sac.page.reload();
    await expect(ligne).toHaveAttribute('aria-expanded', 'false');
    await ligne.scrollIntoViewIfNeeded();
    await sac.page.waitForTimeout(300);
    await sac.page.screenshot({ path: `${CAPTURES}/mon-sac-ligne-repliee.png` });

    // --- Chez le prof, au vidéoprojecteur ---------------------------------------------------
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    fenetre = await ouvrirLAlbum(page, ctx);
    const grand = fenetre.getByTestId('gl-album-olu-pages');
    await expect(grand).toHaveClass(/gl-album-olu--grand-texte/);
    await expect(grand).toContainText(P1.olu);
    await portraitCharge(grand.getByAltText(P1.alt));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-page-1.png` });
    await grand.getByRole('button', { name: 'Répondre à Olu' }).click();
    await expect(grand.getByText(P1.suite)).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURES}/console-page-1-repondu.png` });

    // --- Les marges du copiste n'ont pas bougé ----------------------------------------------
    expect(await marges()).toEqual(margesAvant);

    await console_.context.close();
    await sac.context.close();
  });

  test('la dernière page : collée par le prof, lue par l’élève', async ({ browser, request }) => {
    test.setTimeout(180_000);
    const ctx = await createTenirGame({ plateau: 4, playerCount: 4, stamp: Date.now() });
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    await db.execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [ctx.game.id]);
    for (const quoi of ['enveloppe', 'double_fond']) {
      const ouverture = await request.post('/api/gl/copiste/ouvrir', {
        headers: prof,
        data: { gameId: ctx.game.id, quoi },
      });
      expect(ouverture.ok()).toBeTruthy();
    }

    const sac = await ouvrir(browser, { width: 390, height: 844 });
    await ouvrirLeSac(sac.page, ctx.players[0]);
    const derniere = sac.page.getByTestId('gl-album-olu-page-5');
    await expect(sac.page.getByTestId('gl-album-olu-ligne')).toHaveText("L'album d'Olu : 2 pages");
    await expect(derniere).toContainText(P5.olu);
    await expect(derniere).not.toContainText(P5.suite);

    const console_ = await ouvrir(browser, { width: 1280, height: 800 });
    const page = console_.page;
    await ouvrirLaConsole(page, ctx);
    const fenetre = await ouvrirLAlbum(page, ctx);
    // La page du monde d'abord, dépliée ; la dernière page repliée dessous.
    await expect(fenetre.getByText(P4.olu)).toBeVisible();
    await expect(fenetre.getByText(P5.olu)).toBeHidden();
    await portraitCharge(fenetre.getByAltText(P4.alt));
    const mot =
      'Un renard roux en papier, plié par toute la classe.\nSes oreilles sont les tiennes.';
    await fenetre.getByLabel('Ce que la classe montre à Olu').fill(mot);
    await fenetre.getByLabel(/^Signé/).fill('La 6e A');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-derniere-page-champs.png` });
    await fenetre.getByRole('button', { name: "Coller dans l'album" }).click();
    await expect(fenetre.getByText(P5.suite)).toBeVisible();
    await expect(fenetre.getByText(/^La 6e A, /)).toBeVisible();
    await fenetre.getByTestId('gl-album-olu-page-5').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-derniere-page.png` });

    await sac.page.reload();
    await sac.page.getByTestId('gl-album-olu-ligne').click();
    await expect(derniere).toContainText('Ses oreilles sont les tiennes.');
    await expect(derniere).toContainText('La 6e A, ');
    await expect(derniere).toContainText(P5.suite);
    await capturerLeBloc(sac.page, 'mon-sac-derniere-page');

    await console_.context.close();
    await sac.context.close();
  });
});
