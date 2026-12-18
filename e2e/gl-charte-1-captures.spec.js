const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « projection », lot charte-1 (`DEC-161`, `DEC-162`) : un seul habillage pour tous
// les écrans d'élève, la table de jeu. Ce relevé capture, avant et après le lot, chaque écran
// d'élève (connexion, choix d'équipe, attente, tablette, compte : Mon sac, Le chemin, Le carnet,
// La nature, La caravane, « Comprendre le jeu »), et la projection, aux formats de la fiche.
// Hors suite : `GL_CHARTE1_PHASE=avant|apres npx playwright test e2e/gl-charte-1-captures.spec.js`.

const PHASE = process.env.GL_CHARTE1_PHASE || '';
const CAPTURES = path.join('docs/captures/gl-projection/charte-1', PHASE || 'x');
const GL = { 'X-Foretmap-Product': 'gl' };
const ELEVE = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const PROJECTION = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
];

async function capturer(page, nom, formats = ELEVE) {
  for (const format of formats) {
    await page.setViewportSize(format);
    await page.waitForTimeout(700);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.png`),
      animations: 'disabled',
    });
  }
  await page.setViewportSize(ELEVE[1]);
  await page.waitForTimeout(300);
}

async function nouvellePage(browser, viewport = ELEVE[1]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible */
    }
  });
  await servirPlateau(page);
  return { context, page };
}

function authDeLEleve(eleve) {
  return {
    userType: 'gl_player',
    roleSlug: 'gl_player',
    displayName: eleve.pseudo,
    userId: String(eleve.id),
    teamId: Number(eleve.teamId),
  };
}

/** Un onglet de la barre du compte, puis un sous-onglet s'il est donné. */
async function ouvrir(page, onglet, sousOnglet = null) {
  await page
    .getByRole('tablist', { name: 'Navigation Gnomes et Licornes' })
    .getByRole('tab', { name: onglet })
    .first()
    .click();
  if (sousOnglet) {
    await page
      .getByRole('tablist', { name: onglet })
      .getByRole('tab', { name: sousOnglet })
      .click();
  }
  await page.waitForTimeout(800);
}

test.describe('G&L — charte-1 : un seul habillage pour les écrans d’élève', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_CHARTE1_PHASE)');

  test('connexion, tablette, compte, projection', async ({ browser, request }) => {
    test.setTimeout(480_000);
    fs.mkdirSync(CAPTURES, { recursive: true });

    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (p) => `/api/gl/games/${gameId}${p}`;
    const poster = async (p, data = {}) => {
      const res = await request.post(api(p), { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.voyageur_enabled',
      'modules.table_de_jeu_enabled',
      'modules.player_journal_enabled',
      'modules.market_enabled',
    ]) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    // --- Connexion -----------------------------------------------------------------------------
    const connexion = await nouvellePage(browser);
    await connexion.page.goto('/');
    await expect(connexion.page.locator('.gl-auth')).toBeVisible({ timeout: 20_000 });
    await capturer(connexion.page, 'connexion');
    await connexion.context.close();

    // --- Compte d'un élève, hors tour (la veillée) ---------------------------------------------
    const eleve = ctx.players[0];
    const compte = await nouvellePage(browser);
    const page = compte.page;
    await mountGlSession(page, { token: eleve.token, auth: authDeLEleve(eleve), tab: 'seuil' });
    await expect(page.getByTestId('gl-seuil')).toBeVisible({ timeout: 30_000 });
    await capturer(page, 'compte-mon-sac');

    await ouvrir(page, 'Le carnet');
    await capturer(page, 'compte-carnet');
    await ouvrir(page, 'La nature', 'Les biomes');
    await capturer(page, 'compte-nature-biomes');
    await ouvrir(page, 'La nature', 'Les espèces');
    await capturer(page, 'compte-nature-especes');
    await ouvrir(page, 'La nature', 'Les mots');
    await capturer(page, 'compte-nature-mots');
    await ouvrir(page, 'La caravane');
    await capturer(page, 'compte-caravane');
    const journal = page
      .getByRole('tablist', { name: 'La caravane' })
      .getByRole('tab', { name: 'Mon journal' });
    if (await journal.count()) {
      await journal.click();
      await page.waitForTimeout(800);
      await capturer(page, 'compte-caravane-journal');
    }

    // « Comprendre le jeu » : la feuille, puis la page des règles.
    await page.getByRole('button', { name: 'Comprendre le jeu' }).first().click();
    const panneau = page.getByRole('dialog', { name: 'Comprendre le jeu' });
    await expect(panneau).toBeVisible();
    await capturer(page, 'compte-comprendre');
    await panneau.getByRole('button', { name: 'Les règles' }).click();
    await expect(panneau).toBeHidden();
    await page.waitForTimeout(800);
    await capturer(page, 'compte-regles');

    // --- Tablette d'équipe : choix d'équipe, attente, premier écran ----------------------------
    const lienRes = await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof });
    expect(lienRes.ok(), await lienRes.text()).toBeTruthy();
    const lien = await lienRes.json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const team = ctx.teams.find((t) => Number(t.id) !== Number(eleve.teamId)) || ctx.teams[1];
    const tablette = await nouvellePage(browser);
    await tablette.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await expect(tablette.page.getByTestId(`gl-class-link-team-${team.id}`)).toBeVisible({
      timeout: 20_000,
    });
    await capturer(tablette.page, 'tablette-choix-equipe');
    await tablette.page.getByTestId(`gl-class-link-team-${team.id}`).click();
    await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
    await capturer(tablette.page, 'tablette-attente');
    await poster('/tenir/sessions/accepter-tout');
    await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });

    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await tablette.page.reload();
    await expect(tablette.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
    await capturer(tablette.page, 'tablette-premier-ecran');
    await tablette.context.close();

    // --- Compte de l'élève pendant le tour : « Le chemin » --------------------------------------
    await page.reload();
    await expect(page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
    await capturer(page, 'compte-chemin-tour');
    await compte.context.close();

    // --- Projection en lecture seule ---------------------------------------------------------
    const jetonProjection = await poster('/projection-token');
    const projection = await nouvellePage(browser, PROJECTION[1]);
    await projection.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    await expect(projection.page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
    await capturer(projection.page, 'projection', PROJECTION);
    await projection.context.close();
  });
});
