const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « décisions », lot ecrans-2 :
// - étape 2 — l'équipe que le vent de la caravane a posée lit « Porté par le vent : la case ne
//   joue pas. » sur sa tablette, et la classe le lit sur sa pastille en projection, jusqu'à son
//   jet ;
// Captures : docs/captures/gl-decisions/ecrans-2/vent-*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/ecrans-2';
const VENT = 'Porté par le vent : la case ne joue pas.';

async function ouvrir(browser, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera */
    }
  });
  return { context, page };
}

/** Une partie « Tenir » sur tablette, une tablette chez les Gnomes A, acceptée par le prof. */
async function preparer({ browser, request }) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  const gameId = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const api = (path) => `/api/gl/games/${gameId}${path}`;
  const poster = async (path, data = {}) => {
    const res = await request.post(api(path), { headers: prof, data });
    expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  // Le serveur e2e tourne dans un autre processus : écrire par sa route périme son cache.
  const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: prof,
    data: { value: true },
  });
  expect(leve.ok(), await leve.text()).toBeTruthy();
  const profil = await request.put(api('/tenir/profil'), {
    headers: prof,
    data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();

  const lien = await (
    await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
  ).json();
  const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
  const gnomes = ctx.teams.find((t) => t.type === 'gnome');
  const tablette = await ouvrir(browser, TABLETTE);
  await servirPlateau(tablette.page);
  await tablette.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
  await tablette.page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
  await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
  const acceptee = await request.post(api('/tenir/sessions/accepter-tout'), {
    headers: prof,
    data: {},
  });
  expect(acceptee.ok(), await acceptee.text()).toBeTruthy();
  await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible();
  return { ctx, gameId, prof, api, poster, gnomes, tablette };
}

/** Recharge la page jusqu'à ce que l'attente passe (le temps réel peut tarder sous charge). */
async function attendre(page, verif, timeout = 60_000) {
  await expect(async () => {
    try {
      await verif(8_000);
    } catch (err) {
      await page.reload();
      throw err;
    }
  }).toPass({ timeout });
}

test.describe('GL — lot ecrans-2 : le vent de la caravane', () => {
  test('tour 2 : l’équipe poussée par le vent le lit sur sa tablette et sur sa pastille, jusqu’à son jet', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const { ctx, poster, gnomes, tablette, prof, api } = await preparer({ browser, request });
    const page = tablette.page;

    // Tour 1 : les trois autres équipes avancent, les Gnomes A restent seuls derniers.
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    for (const [i, equipe] of ctx.teams.filter((t) => t.id !== gnomes.id).entries()) {
      await poster('/tenir/lancer', {
        mode: 'libre',
        teamId: equipe.id,
        cases: 4 + i,
        motif: 'vent (e2e)',
      });
    }
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [1] });
    await poster('/tenir/tour/phase', { phase: 'clos' });

    // Tour 2 : le vent pousse les Gnomes A.
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const tour = await (await request.get(api('/tenir/tour'), { headers: prof })).json();
    expect(tour.round.ventTeamId, 'le vent a posé les Gnomes A').toBe(Number(gnomes.id));

    const ligne = page.getByTestId('gl-tenir-vent');
    await attendre(page, (timeout) => expect(ligne).toHaveText(VENT, { timeout }));
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    await page.screenshot({ path: `${CAPTURES}/vent-tablette-1024x768.png` });

    const jetonProjection = await poster('/projection-token');
    const ecran = await ouvrir(browser, TABLEAU);
    await servirPlateau(ecran.page);
    await ecran.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    const pastille = ecran.page.locator(`.gl-projection__team[data-team-id="${gnomes.id}"]`);
    await expect(pastille).toContainText(VENT, { timeout: 30_000 });
    await expect(ecran.page.locator('.gl-projection__team', { hasText: VENT })).toHaveCount(1);
    await ecran.page.screenshot({ path: `${CAPTURES}/vent-projection-1920x1080.png` });

    // Le jet de l'équipe : la phrase part des deux côtés.
    await poster('/tenir/lancer', {
      mode: 'libre',
      teamId: gnomes.id,
      cases: 1,
      motif: 'vent (e2e)',
    });
    await attendre(page, (timeout) => expect(ligne).toHaveCount(0, { timeout }));
    await attendre(ecran.page, (timeout) => expect(pastille).not.toContainText(VENT, { timeout }));

    await ecran.context.close();
    await tablette.context.close();
  });
});
