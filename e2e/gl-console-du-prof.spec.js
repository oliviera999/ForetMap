const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Corrections visuelles, étape 14 — la console du prof.
//   1. Un tour entier joué depuis « Jouer le tour », en 1 366 × 768, sans jamais passer par l'API :
//      ouvrir, faire l'appel, passer en jeu, jouer chaque équipe, le voile, clore, rouvrir.
//   2. Le bandeau tient sur une ligne et reste en haut ; le geste principal de l'équipe active est
//      visible sans défiler.
//   3. « Administrer » : une entrée, quatre sous-onglets, leurs identifiants d'avant.

const GL = { 'X-Foretmap-Product': 'gl' };
const POSTE = { width: 1366, height: 768 };

async function ouvrirConsole(browser, ctx, tab = 'mj') {
  const context = await browser.newContext({ viewport: POSTE });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await servirPlateau(page);
  await mountGlSession(page, {
    token: ctx.adminToken,
    auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'Prof e2e' },
    tab,
  });
  return { context, page };
}

/** Le bas d'un élément est-il dans la fenêtre, la page tout en haut ? */
async function visibleSansDefiler(page, cible) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const boite = await cible.boundingBox();
  expect(boite.y).toBeGreaterThanOrEqual(0);
  expect(boite.y + boite.height).toBeLessThanOrEqual(POSTE.height);
}

test.describe('GL — la console du prof', () => {
  test('un tour entier joué depuis la console, en 1 366 × 768', async ({ browser, request }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 16 });
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    const profil = await request.put(`/api/gl/games/${ctx.game.id}/tenir/profil`, {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tableau', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    const phase = async () =>
      (
        await db.queryOne(
          'SELECT phase FROM gl_game_rounds WHERE game_id = ? ORDER BY round_number DESC LIMIT 1',
          [ctx.game.id],
        )
      )?.phase ?? null;

    const { context, page } = await ouvrirConsole(browser, ctx);
    await page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    const bandeau = page.getByTestId('gl-tour-bandeau');
    await expect(bandeau).toContainText('aucun tour ouvert');
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toHaveCount(0);

    // 1. Ouvrir ; l'appel, sous la main : toucher un prénom, « Annuler ».
    await bandeau.getByRole('button', { name: 'Ouvrir le tour' }).click();
    await expect(bandeau).toContainText('Tour 1 · Le tour s’ouvre');
    const absences = page.getByTestId('gl-tour-absences');
    const premier = absences.getByTestId(`gl-tour-absent-${ctx.players[0].id}`);
    await visibleSansDefiler(page, premier);
    expect((await premier.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await premier.click();
    await expect(premier).toHaveAttribute('aria-pressed', 'true');
    const enBase = async () =>
      Number(
        (
          await db.queryOne(
            `SELECT COUNT(*) AS n FROM gl_game_round_absences a
               JOIN gl_game_rounds r ON r.game_id = a.game_id AND r.round_number = a.round_number
              WHERE a.game_id = ?`,
            [ctx.game.id],
          )
        ).n,
      );
    await expect.poll(enBase).toBe(1);
    await page.getByTestId('gl-tour-absence-annuler').click();
    await expect(premier).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(enBase).toBe(0);
    await page.getByTestId(`gl-tour-eleve-menu-${ctx.players[0].id}`).click();
    await expect(absences.getByRole('button', { name: 'Mot de passe oublié' })).toBeVisible();
    await expect(absences.getByRole('button', { name: 'Retrait' })).toBeVisible();
    await page.keyboard.press('Escape');

    // 2. En jeu : le geste principal de l'équipe active, sans défiler ; l'appel se replie.
    await bandeau.getByRole('button', { name: 'Passer en jeu' }).click();
    await expect(bandeau).toContainText('Tour 1 · À vous de jouer');
    await expect(absences).not.toHaveAttribute('open', '');
    const bloc = page.getByTestId('gl-tour-equipe-active');
    const gros = bloc.locator('.gl-tenir-moment__gros');
    await expect(gros).toHaveAttribute('data-geste', 'lancer', { timeout: 30_000 });
    await visibleSansDefiler(page, gros);
    expect((await bandeau.boundingBox()).height).toBeLessThanOrEqual(64);
    // Le bandeau dit le geste, avec les mots de la projection ; il reste en haut de l'écran.
    await expect(bandeau.getByTestId('gl-tour-geste-equipe')).toContainText('lancez les dés');
    await page.mouse.wheel(0, 700);
    await expect.poll(async () => Math.round((await bandeau.boundingBox()).y)).toBe(0);

    // 3. Chaque équipe, puis le voile : seuls les boutons de l'écran servent.
    const lances = new Set();
    const toucher = async (cible) => {
      if (!(await cible.isVisible().catch(() => false))) return false;
      if (!(await cible.isEnabled().catch(() => false))) return false;
      return cible.click({ timeout: 5_000 }).then(
        () => true,
        () => false,
      );
    };
    await expect(async () => {
      if ((await phase()) !== 'jeu') return;
      const equipe = await bloc.getAttribute('data-team-id', { timeout: 5_000 });
      const dialogue = page.locator('.app-dialog--prompt');
      if (await dialogue.isVisible().catch(() => false)) {
        await dialogue.locator('button').last().click();
      } else if (await toucher(bloc.locator('.gl-tenir-moment__gros[data-geste="lancer"]'))) {
        lances.add(equipe);
      } else {
        for (const cible of [
          bloc.getByTestId('gl-tenir-continuer'),
          bloc.getByRole('button', { name: 'Équipe suivante' }),
          bloc.getByRole('button', { name: 'Le voile avance' }),
          bloc.getByTestId('gl-tenir-passer-question'),
          bloc.getByTestId('gl-tenir-passer'),
          // Dernière équipe : « Passer » n'existe plus, le voile s'appelle plus bas.
          ...(lances.size === 4 ? [page.getByRole('button', { name: 'Le voile avance' })] : []),
        ]) {
          if (await toucher(cible)) break;
        }
      }
      expect(await phase()).not.toBe('jeu');
    }).toPass({ timeout: 150_000, intervals: [700] });
    expect(lances.size, 'chaque équipe a lancé ses dés').toBe(4);

    // 4. Clore, puis ouvrir le suivant : toujours au même endroit.
    await bandeau.getByRole('button', { name: 'Clore le tour' }).click();
    await expect.poll(phase).toBe('clos');
    await bandeau.getByRole('button', { name: 'Ouvrir le tour' }).click();
    await expect(bandeau).toContainText('Tour 2 · Le tour s’ouvre');

    // 5. Ce qui a quitté l'écran est dans « Menu ».
    await bandeau.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    for (const nom of ['Pause', 'Terminer', 'Actualiser', 'Quitter l’écran du tour']) {
      await expect(page.getByRole('button', { name: nom, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('tab', { name: 'Parties' })).toBeVisible();
    await page.getByRole('button', { name: 'Réduire le menu' }).click();
    await expect(page.getByRole('tab', { name: 'Parties' })).toHaveCount(0);
    await context.close();
  });

  test('« Administrer » : une entrée, quatre sous-onglets', async ({ browser }) => {
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
    const { context, page } = await ouvrirConsole(browser, ctx);
    const barre = page.getByRole('tablist', { name: 'Navigation du jeu' });
    await barre.getByRole('tab', { name: 'Administrer' }).click();
    const sous = page.getByRole('tablist', { name: 'Administrer' });
    await expect(sous.getByRole('tab')).toHaveText([
      /Contenus/,
      /Gestion utilisateurs/,
      /Gestion mascottes/,
      /Réglages plateforme/,
    ]);
    await sous.getByRole('tab', { name: 'Gestion utilisateurs' }).click();
    await expect(page.getByRole('heading', { name: 'Gestion utilisateurs' })).toBeVisible();
    await expect(barre.getByRole('tab', { name: 'Administrer' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // L'onglet retenu garde son identifiant d'avant : un ancien lien y mène toujours.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Gestion utilisateurs' })).toBeVisible();
    await context.close();
  });

  test('la barre tient sur deux rangées, et un rechargement rouvre la partie', async ({
    browser,
  }) => {
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
    const { context, page } = await ouvrirConsole(browser, ctx);
    const barre = page.getByRole('banner');
    await expect(page.getByRole('tab', { name: 'Administrer' })).toBeVisible();
    for (const width of [1366, 1024, 768]) {
      await page.setViewportSize({ width, height: 768 });
      const { height } = await barre.boundingBox();
      expect(height, `hauteur de la barre à ${width} px`).toBeLessThanOrEqual(130);
    }
    await page.setViewportSize(POSTE);

    await page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    const bandeau = page.getByTestId('gl-tour-bandeau');
    await expect(bandeau).toBeVisible();
    await page.reload();
    await expect(bandeau).toBeVisible();
    await context.close();
  });
});
