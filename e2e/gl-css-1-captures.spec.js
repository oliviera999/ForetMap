const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « projection », lot css-1 (`DEC-146`) : `gl-tenir.css` et `gl-table.css` quittent
// l'écran de connexion pour les morceaux chargés à la demande. Rien ne doit changer à l'écran.
// Ce relevé capture cinq écrans (connexion, tablette d'équipe par le lien de classe, projection,
// console du prof, « Mon sac ») en 1280 × 800 puis 1920 × 1080, et relève le style calculé de
// chaque élément, pour comparer un build « avant » et un build « après ».
// Hors suite : `GL_CSS1_PHASE=avant|apres npx playwright test e2e/gl-css-1-captures.spec.js`.

const PHASE = process.env.GL_CSS1_PHASE || '';
const CAPTURES = path.join('docs/captures/gl-projection/css-1', PHASE || 'x');
const STYLES = process.env.GL_CSS1_STYLES || '';
const GL = { 'X-Foretmap-Product': 'gl' };
const FORMATS = [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];

/** Style calculé de chaque élément, indexé par son chemin dans le DOM (hors mesures de mise en page). */
async function relever(page) {
  return page.evaluate(() => {
    const ignores = new Set([
      'width',
      'height',
      'inline-size',
      'block-size',
      'perspective-origin',
      'transform-origin',
      'cursor',
    ]);
    const chemin = (el) => {
      const parts = [];
      let n = el;
      while (n && n.nodeType === 1 && n !== document.documentElement) {
        const parent = n.parentElement;
        const i = parent ? Array.prototype.indexOf.call(parent.children, n) : 0;
        parts.unshift(
          `${n.tagName.toLowerCase()}${n.className && typeof n.className === 'string' ? `.${n.className.trim().split(/\s+/).join('.')}` : ''}:${i}`,
        );
        n = parent;
      }
      return parts.join('>');
    };
    const out = {};
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const cs = getComputedStyle(el);
      const style = {};
      for (let k = 0; k < cs.length; k += 1) {
        const prop = cs[k];
        if (ignores.has(prop)) continue;
        style[prop] = cs.getPropertyValue(prop);
      }
      out[chemin(el)] = style;
    }
    return out;
  });
}

async function capturer(page, nom, attendre) {
  for (const format of FORMATS) {
    await page.setViewportSize(format);
    if (attendre) await attendre();
    await page.waitForTimeout(600);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.png`),
      animations: 'disabled',
    });
    if (STYLES) {
      const fichier = path.join(STYLES, `${PHASE}-${nom}-${format.width}x${format.height}.json`);
      fs.writeFileSync(fichier, JSON.stringify(await relever(page)));
    }
  }
}

async function nouvellePage(browser) {
  const context = await browser.newContext({ viewport: FORMATS[0], deviceScaleFactor: 1 });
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

test.describe('G&L — css-1 : écrans identiques avant / après', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_CSS1_PHASE)');

  test('cinq écrans, deux formats', async ({ browser, request }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(CAPTURES, { recursive: true });
    if (STYLES) fs.mkdirSync(STYLES, { recursive: true });

    // --- Une partie « Tenir à deux », un tour en jeu ------------------------------------------
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (p) => `/api/gl/games/${gameId}${p}`;
    const poster = async (p, data = {}) => {
      const res = await request.post(api(p), { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    // Réglages posés avant tout relevé, pour que les deux passes voient la même chose.
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.voyageur_enabled',
      'modules.table_de_jeu_enabled',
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

    // --- Connexion ---------------------------------------------------------------------------
    const connexion = await nouvellePage(browser);
    await connexion.page.goto('/');
    await expect(connexion.page.locator('main.gl-auth')).toHaveClass(/gl-table/);
    await expect(connexion.page.locator('.gl-auth-card')).toBeVisible();
    await capturer(connexion.page, 'connexion');
    await connexion.context.close();

    // --- Tablette d'équipe par le lien de classe ---------------------------------------------
    const lienRes = await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof });
    expect(lienRes.ok(), await lienRes.text()).toBeTruthy();
    const lien = await lienRes.json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const team = ctx.teams[0];
    const tablette = await nouvellePage(browser);
    await tablette.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await expect(tablette.page.getByTestId('gl-class-link')).toBeVisible({ timeout: 20_000 });
    await expect(tablette.page.getByTestId(`gl-class-link-team-${team.id}`)).toBeVisible();
    await capturer(tablette.page, 'lien-de-classe-choix');
    await tablette.page.getByTestId(`gl-class-link-team-${team.id}`).click();
    await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
    const tout = await request.post(api('/tenir/sessions/accepter-tout'), {
      headers: prof,
      data: {},
    });
    expect(tout.ok(), await tout.text()).toBeTruthy();
    await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });

    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    for (const [i, equipe] of ctx.teams.entries()) {
      await poster('/tenir/lancer', {
        mode: 'libre',
        teamId: equipe.id,
        cases: 2 + i * 2,
        motif: 'css-1 (e2e)',
      });
    }
    await tablette.page.reload();
    await expect(tablette.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
    await expect(tablette.page.getByTestId('gl-tenir-plateau')).toBeVisible();
    await capturer(tablette.page, 'tablette-equipe');
    await tablette.context.close();

    // --- Projection en lecture seule ---------------------------------------------------------
    const jetonProjection = await poster('/projection-token');
    const projection = await nouvellePage(browser);
    await projection.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    await expect(projection.page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
    await expect(projection.page.getByTestId('gl-projection-tour')).toBeVisible();
    await capturer(projection.page, 'projection');
    await projection.context.close();

    // --- Console du prof, sur « Jouer le tour » ----------------------------------------------
    const console_ = await nouvellePage(browser);
    await mountGlSession(console_.page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await console_.page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    await expect(console_.page.getByTestId('gl-tour-screen')).toBeVisible();
    await capturer(console_.page, 'console-prof');
    await console_.context.close();

    // --- « Mon sac » d'un élève ---------------------------------------------------------------
    const eleve = ctx.players[0];
    const sac = await nouvellePage(browser);
    await mountGlSession(sac.page, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: Number(eleve.teamId),
      },
      tab: 'seuil',
    });
    // Pendant un tour en jeu, l'élève arrive sur « Le chemin » : il touche « Mon sac ».
    await expect(sac.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
    await sac.page.getByRole('tab', { name: 'Mon sac' }).click();
    await expect(sac.page.getByTestId('gl-seuil')).toBeVisible({ timeout: 30_000 });
    await capturer(sac.page, 'mon-sac', () =>
      expect(sac.page.getByTestId('gl-seuil')).toBeVisible(),
    );
    await sac.context.close();
  });
});
