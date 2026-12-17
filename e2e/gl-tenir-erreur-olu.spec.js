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
//
// Chantier G&L « interface joueurs », lot tablette-3 (DEC-107) : sur la tablette, la bêtise du jour
// s'affiche dans une bulle à part, sous « La bêtise du jour », et se tait pendant une question de
// zone ; au souffle, la ligne d'Olu du voile arrive avec sa phase, sans attendre la file.
// Captures : docs/captures/gl-interface/tablette-3/{betise-du-jour,question-sans-betise,
// voile-avance-olu}.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/ecrans-2';
const CAPTURES_LOT = 'docs/captures/gl-interface/tablette-3';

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
    // DEC-107 : une bulle à part, sous son étiquette. Avant que le catalogue d'Olu soit lu, la
    // bulle peut montrer la phrase un instant ; les lignes « première fois » du jeu passent
    // ensuite (9 s chacune), puis la bêtise revient.
    await expect(page.getByTestId('gl-olu-betise-titre')).toHaveText('La bêtise du jour', {
      timeout: 45_000,
    });
    await expect(page.getByTestId('gl-olu-betise-texte')).toHaveText(erreur.texte);
    await page.screenshot({ path: `${CAPTURES}/olu-tablette-avant-correction-1024x768.png` });

    // --- DEC-107 : une question de zone ouverte, la bêtise se tait ---------------------------
    // Fouiller au centre de la zone d'exemple cz-p1-01 (0,35 ; 0,30) : sa question s'ouvre.
    const moment = page.getByTestId('gl-tenir-moment');
    const plateau = page.getByTestId('gl-tenir-plateau');
    await page.locator('[data-geste="fouiller"]').first().click();
    await expect(plateau).toHaveClass(/is-fouille/);
    await expect(equipe).not.toContainText(erreur.texte);
    const image = await plateau.locator('.gl-board-fit-layer img').first().boundingBox();
    await page.mouse.click(image.x + image.width * 0.35, image.y + image.height * 0.3);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await expect(equipe).not.toContainText(erreur.texte);
    await expect(equipe).not.toContainText('La bêtise du jour');
    // Olu se tait : sa tête seule, sans texte.
    await expect(page.getByTestId('gl-olu-repliee')).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURES_LOT}/question-sans-betise-1024x768.png` });
    const carte = page.getByTestId('gl-tenir-question');
    await carte.locator('input[type="radio"]').first().check();
    await carte.locator('.gl-tenir-question__actions button').first().click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    if ((await moment.getAttribute('data-etat')) === 'retour') {
      await page.getByTestId('gl-tenir-continuer').click();
    }
    // La question close, la bêtise revient (après la ligne de la réponse, le temps d'être lue).
    await expect(page.getByTestId('gl-olu-betise-texte')).toHaveText(erreur.texte, {
      timeout: 30_000,
    });

    // --- La projection : la bulle unique d'Olu, sous le plateau (lot projection-4, DEC-139) ---
    const jetonProjection = await poster('/projection-token');
    const ecran = await ouvrir(browser, TABLEAU);
    await servirPlateau(ecran.page);
    await ecran.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    const bloc = ecran.page.getByTestId('gl-projection-olu-bulle');
    await expect(bloc).toBeVisible({ timeout: 30_000 });
    await expect(bloc.getByTestId('gl-olu-betise-texte')).toHaveText(erreur.texte, {
      timeout: 30_000,
    });
    await expect(bloc.getByTestId('gl-olu-betise-titre')).toHaveText('La bêtise du jour');
    await expect(bloc).not.toContainText(correction);
    await expect(bloc).not.toContainText(INTERDITS);
    // Un seul Olu à l'écran.
    await expect(ecran.page.locator('[data-testid="gl-olu-bulle"]')).toHaveCount(1);
    await expect(ecran.page.getByTestId('gl-projection-olu')).toHaveCount(0);
    const sansDefiler = () =>
      ecran.page.evaluate(() => ({
        page: document.documentElement.scrollHeight,
        vue: window.innerHeight,
        bloc: document
          .querySelector('[data-testid="gl-projection-olu-bulle"]')
          .getBoundingClientRect().bottom,
      }));
    let p = await sansDefiler();
    expect(p.page, 'la projection ne défile pas').toBeLessThanOrEqual(p.vue);
    expect(p.bloc).toBeLessThanOrEqual(p.vue);
    await ecran.page.screenshot({
      path: `${CAPTURES}/olu-projection-avant-correction-1920x1080.png`,
    });

    // --- Le prof désigne l'équipe qui a trouvé : la correction paraît des deux côtés ---------
    await poster('/tenir/tour/olu-corrige', { teamId: licornes.id });
    const trouvee = ecran.page.getByTestId('gl-olu-betise-trouvee');
    await expect(trouvee).toBeVisible({ timeout: 30_000 });
    await expect(trouvee).toHaveText(`${licornes.name} a trouvé : ${correction}`);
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
    // DEC-107 : la phrase reste, la ligne de l'équipe la suit, sous « La bêtise du jour ».
    await expect(page.getByTestId('gl-olu-betise-texte')).toHaveText(erreur.texte);
    await page.screenshot({ path: `${CAPTURES}/olu-tablette-apres-correction-1024x768.png` });
    await page.screenshot({ path: `${CAPTURES_LOT}/betise-du-jour-1024x768.png` });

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

  // DEC-107, étape 3 (captures 32 et 34 de l'audit : « Voici le dé gris… » n'arrivait qu'à
  // « Tour terminé », derrière la file des lignes du jeu) : la ligne du souffle arrive avec lui.
  test('au souffle, la ligne d’Olu du voile remplace aussitôt celle du jeu', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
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
    await expect(page.getByTestId('gl-tenir-equipe')).toBeVisible();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // Le jeu : ses lignes « première fois » (chercher, puis le rôle) prennent la bulle, une à une.
    const bulle = page.getByTestId('gl-olu-bulle');
    const phase = page.getByTestId('gl-tenir-phase');
    await expect(phase).toHaveText(/À vous de jouer/, { timeout: 30_000 });
    await expect(bulle).toHaveAttribute('data-moment', 'premiere_fois', { timeout: 30_000 });

    // Le souffle : la ligne du dé gris passe tout de suite, sans attendre la fin de la file.
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [4] });
    await expect(phase).toHaveText(/Le voile avance/, { timeout: 15_000 });
    await expect(bulle).toContainText('Voici le dé gris', { timeout: 5_000 });
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    await page.screenshot({ path: `${CAPTURES_LOT}/voile-avance-olu-1024x768.png` });

    await tablette.context.close();
  });
});
