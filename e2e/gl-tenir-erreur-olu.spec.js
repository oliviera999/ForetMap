const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « décisions », lot ecrans-2, étape 1 (décision 15 du 23/11) — l'erreur du jour
// d'Olu se voit côté élèves : en grand sur la projection, dans la bulle d'Olu de la tablette.
// La correction n'arrive qu'après que le prof a désigné l'équipe qui l'a trouvée (« Qui a trouvé
// l'erreur d'Olu ? », console : la route qu'appelle son bouton). À 1024 × 768, le plateau reste
// en haut de l'écran ; à 1920 × 1080, la projection ne défile pas.
// Captures : docs/captures/gl-decisions/ecrans-2/olu-*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/ecrans-2';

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

/** Le plateau et la bulle d'Olu de la tablette, et la page défile-t-elle ? */
async function mesuresTablette(page) {
  return page.evaluate(() => {
    const boite = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, bas: r.bottom };
    };
    return {
      vue: { w: window.innerWidth, h: window.innerHeight },
      page: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
      plateau: boite('[data-testid="gl-tenir-plateau"]'),
      bulle: boite('[data-testid="gl-olu-bulle"]'),
    };
  });
}

test.describe('GL — l’erreur du jour d’Olu, visible des élèves', () => {
  test('marche 2 : la phrase en projection et sur la tablette, la correction après le geste du prof', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({
      stamp: Date.now(),
      plateau: 1,
      playerCount: 8,
      overrides: { escalier: true, escalier_pas: 2 },
    });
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
    for (const [cle, value] of [
      ['gameplay.tenir_enabled', true],
      ['gameplay.tenir_olu_erreur_du_jour', true],
    ]) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: {
        profil: 'complet',
        overrides: { surface: 'tablette', des_mode: 'serveur', escalier: true },
      },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    expect((await profil.json()).settings.escalier_pas).toBe(2);

    // --- Une tablette rejoint les Gnomes ; le prof ouvre le tour -----------------------------
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const tablette = await ouvrir(browser, TABLETTE);
    const page = tablette.page;
    await servirPlateau(page);
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    const acceptee = await request.post(api('/tenir/sessions/accepter-tout'), {
      headers: prof,
      data: {},
    });
    expect(acceptee.ok(), await acceptee.text()).toBeTruthy();
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // L'erreur du jour est tirée à l'ouverture ; sa correction n'est pas servie aux élèves.
    const tour = await (await request.get(api('/tenir/tour'), { headers: prof })).json();
    const erreur = tour.round?.oluErreur;
    expect(erreur?.texte, 'une erreur du jour est tirée à la marche 2').toBeTruthy();
    expect(erreur.correction ?? null).toBeNull();
    const ligne = await db.queryOne('SELECT correction FROM gl_tenir_olu_lignes WHERE id = ?', [
      erreur.id,
    ]);
    const correction = String(ligne?.correction || '');
    expect(correction, 'la ligne tirée a une correction').toBeTruthy();

    // --- La tablette : la phrase dans la bulle d'Olu, le plateau en haut ---------------------
    const equipe = page.getByTestId('gl-tenir-equipe');
    await expect(equipe).toBeVisible();
    const bulle = page.getByTestId('gl-olu-bulle');
    // La ligne « première fois » de la marche 2 passe d'abord ; la phrase suit.
    await expect(async () => {
      if (!(await bulle.isVisible())) await page.reload();
      // Les lignes « première fois » passent d'abord (9 s chacune) ; la phrase suit.
      await expect(bulle).toHaveAttribute('data-moment', 'erreur', { timeout: 30_000 });
      await expect(bulle).toContainText(erreur.texte, { timeout: 1_000 });
    }).toPass({ timeout: 90_000 });
    await expect(equipe).not.toContainText(correction);
    await expect(equipe).not.toContainText(INTERDITS);
    const m = await mesuresTablette(page);
    expect(m.page.h, 'la page ne défile pas').toBeLessThanOrEqual(m.vue.h);
    expect(m.plateau.y, 'le plateau reste en haut de l’écran').toBeLessThan(120);
    expect(m.plateau.w / m.vue.w).toBeGreaterThan(0.55);
    expect(m.bulle.bas, 'la bulle d’Olu est à l’écran').toBeLessThanOrEqual(m.vue.h);
    await page.screenshot({ path: `${CAPTURES}/olu-tablette-avant-correction-1024x768.png` });

    // --- La projection : le bloc fixe, sans la correction, sans défilement --------------------
    const jetonProjection = await poster('/projection-token');
    const ecran = await ouvrir(browser, TABLEAU);
    await servirPlateau(ecran.page);
    await ecran.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    const bloc = ecran.page.getByTestId('gl-projection-olu');
    await expect(bloc).toBeVisible({ timeout: 30_000 });
    await expect(ecran.page.getByTestId('gl-projection-olu-phrase')).toHaveText(
      `Olu : « ${erreur.texte} »`,
    );
    await expect(bloc).toContainText("Une bêtise s'est glissée. Qui la trouve ?");
    await expect(bloc).not.toContainText(correction);
    await expect(bloc).not.toContainText(INTERDITS);
    const sansDefiler = () =>
      ecran.page.evaluate(() => ({
        page: document.documentElement.scrollHeight,
        vue: window.innerHeight,
        bloc: document.querySelector('[data-testid="gl-projection-olu"]').getBoundingClientRect()
          .bottom,
      }));
    let p = await sansDefiler();
    expect(p.page, 'la projection ne défile pas').toBeLessThanOrEqual(p.vue);
    expect(p.bloc).toBeLessThanOrEqual(p.vue);
    await ecran.page.screenshot({
      path: `${CAPTURES}/olu-projection-avant-correction-1920x1080.png`,
    });

    // --- Le prof désigne l'équipe qui a trouvé : la correction paraît des deux côtés ---------
    await poster('/tenir/tour/olu-corrige', { teamId: licornes.id });
    const trouvee = ecran.page.getByTestId('gl-projection-olu-correction');
    await expect(trouvee).toBeVisible({ timeout: 30_000 });
    await expect(trouvee).toContainText(`${licornes.name} a trouvé !`);
    await expect(trouvee.locator('em')).toHaveText(correction);
    p = await sansDefiler();
    expect(p.page).toBeLessThanOrEqual(p.vue);
    await ecran.page.screenshot({
      path: `${CAPTURES}/olu-projection-apres-correction-1920x1080.png`,
    });

    await expect(async () => {
      if (!(await bulle.isVisible())) await page.reload();
      await expect(bulle).toContainText(`${licornes.name} a trouvé : ${correction}`, {
        timeout: 15_000,
      });
    }).toPass({ timeout: 60_000 });
    await expect(equipe).not.toContainText(INTERDITS);
    expect((await mesuresTablette(page)).plateau.y).toBeLessThan(120);
    await page.screenshot({ path: `${CAPTURES}/olu-tablette-apres-correction-1024x768.png` });

    // --- Le souffle : le bloc et la ligne s'effacent -------------------------------------------
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [2] });
    await expect(bloc).toHaveCount(0, { timeout: 30_000 });
    const phase = page.getByTestId('gl-tenir-phase');
    await expect(async () => {
      if (!/Le voile avance/.test((await phase.textContent()) || '')) await page.reload();
      await expect(phase).toHaveText(/Le voile avance/, { timeout: 8_000 });
    }).toPass({ timeout: 60_000 });
    await expect(equipe).not.toContainText(correction);
    await expect(equipe).not.toContainText(erreur.texte);

    await ecran.context.close();
    await tablette.context.close();
  });
});
