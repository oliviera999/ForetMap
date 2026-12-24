const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier « projection », lot cartes-1 — les cartes en papier visibles dans l'app.
//
// 1. Le rôle illustré (DEC-156) : sur l'écran d'équipe (compte d'un élève, le même écran que la
//    tablette), la carte Job du rôle à gauche de la plaque ; sur la projection pilotée, la carte
//    et le nom du rôle au-dessus du geste ; en lecture seule, l'équipe active porte la carte du
//    geste qui l'attend.
// 2. Le bilan en cartes (DEC-157) : un toucher grise une carte ; l'enregistrement garde les
//    mêmes numéros.
// 3. Le moment Lumière (DEC-158) : après le bilan, 6 s à la projection, puis la carte de fin.
//
// Les images viennent du semis de `data/gl/medias-table/` au démarrage du serveur.
// Captures : docs/captures/gl-projection/cartes-1/*.png (1024 × 768, 1280 × 800, 1920 × 1080).

const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-projection/cartes-1';
const TAILLES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const nomTaille = (t) => `${t.width}x${t.height}`;
const peupleDe = (type) => (type === 'gnome' ? 'gnome' : 'licorne');

async function ouvrir(browser, viewport = TAILLES[0]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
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
  await servirPlateau(page);
  return { context, page };
}

/** Recharge la page jusqu'à ce que l'attente passe (temps réel ou semis des images en retard). */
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

async function preparerPartie(request, { surface }) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  const gameId = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const api = (path) => `/api/gl/games/${gameId}${path}`;
  const poster = async (path, data = {}) => {
    const res = await request.post(api(path), { headers: prof, data });
    expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const reglage = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: prof,
    data: { value: true },
  });
  expect(reglage.ok(), await reglage.text()).toBeTruthy();
  const profil = await request.put(api('/tenir/profil'), {
    headers: prof,
    data: { profil: 'complet', overrides: { surface, des_mode: 'serveur' } },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();
  return { ctx, gameId, prof, api, poster };
}

test.describe('GL — cartes-1 : les cartes en papier dans l’app', () => {
  test('écran d’équipe : la carte Job du rôle ; bilan en cartes ; moment Lumière puis carte de fin', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const { ctx, gameId, prof, api, poster } = await preparerPartie(request, {
      surface: 'tablette',
    });
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // --- 1. L'écran d'équipe d'un élève : la carte Job du Gestionnaire, à côté de la plaque ---
    const eleve = ctx.players[0];
    const equipeEleve = ctx.teams.find((t) => Number(t.id) === Number(eleve.teamId));
    const compte = await ouvrir(browser);
    await mountGlSession(compte.page, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: Number(eleve.teamId),
      },
      tab: 'maps',
    });
    const carteRole = compte.page.getByTestId('gl-tenir-carte-role');
    await attendre(compte.page, (timeout) => expect(carteRole).toBeVisible({ timeout }));
    await expect(carteRole).toHaveAttribute(
      'data-carte',
      `GL_carte_job_${peupleDe(equipeEleve.type)}_gestionnaire`,
    );
    await expect(carteRole).toHaveAttribute('alt', 'Gestionnaire');
    await expect(compte.page.getByTestId('gl-tenir-plaque-role')).toContainText('Gestionnaire');
    // La vignette est à gauche de la plaque, à sa hauteur.
    const [bv, bp] = await Promise.all([
      carteRole.boundingBox(),
      compte.page.getByTestId('gl-tenir-plaque-role').boundingBox(),
    ]);
    expect(bv.x + bv.width).toBeLessThanOrEqual(bp.x + 1);
    expect(bv.height).toBeGreaterThan(30);
    for (const taille of [TAILLES[0], { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      await compte.page.setViewportSize(taille);
      await compte.page.waitForTimeout(400);
      await compte.page.screenshot({ path: `${CAPTURES}/tablette-role-${nomTaille(taille)}.png` });
    }
    await compte.context.close();

    // --- La projection, en lecture seule, ouverte avant le bilan (première lecture vue) -------
    const jeton = await poster('/projection-token');
    const ecran = await ouvrir(browser);
    await ecran.page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    await expect(ecran.page.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });

    // --- 2. Le bilan en cartes, à la console ---------------------------------------------------
    await poster('/tenir/tour/phase', { phase: 'souffle', dort: true });
    const console_ = await ouvrir(browser, TAILLES[0]);
    await mountGlSession(console_.page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(console_.page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    await console_.page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    const bilan = console_.page.getByTestId('gl-team-spirit');
    await expect(bilan).toBeVisible({ timeout: 30_000 });
    await attendre(console_.page, (timeout) =>
      expect(bilan.getByTestId('gl-team-spirit-vignette')).toHaveCount(ctx.teams.length * 6, {
        timeout,
      }),
    );
    const [premiere] = ctx.teams;
    const carte3 = bilan.getByRole('button', { name: `Carte 3 retirée — ${premiere.name}` });
    const b3 = await carte3.boundingBox();
    expect(b3.width).toBeGreaterThanOrEqual(44);
    expect(b3.height).toBeGreaterThanOrEqual(44);
    await carte3.click();
    await expect(carte3).toHaveAttribute('aria-pressed', 'true');
    const style = await carte3
      .getByTestId('gl-team-spirit-vignette')
      .evaluate((el) => getComputedStyle(el).filter);
    expect(style).toContain('grayscale');
    await expect(console_.page.getByTestId(`gl-team-spirit-total-${premiere.id}`)).toContainText(
      '5 / 6',
    );
    await bilan.scrollIntoViewIfNeeded();
    await bilan.screenshot({ path: `${CAPTURES}/bilan-cartes-1024x768.png` });
    await bilan.getByRole('button', { name: 'Enregistrer le bilan' }).click();
    await expect
      .poll(
        async () =>
          (
            await db.queryAll(
              'SELECT team_id, cartes_gardees, cartes_json FROM gl_game_team_spirit WHERE game_id = ? ORDER BY team_id',
              [gameId],
            )
          ).map((r) => [Number(r.team_id), Number(r.cartes_gardees), JSON.parse(r.cartes_json)]),
        { timeout: 20_000 },
      )
      .toEqual(
        ctx.teams.map((t) => [Number(t.id), t === premiere ? 5 : 6, t === premiere ? [3] : []]),
      );

    // --- 3. Le moment Lumière, à la projection --------------------------------------------------
    const total = ctx.teams.length * 6 - 1;
    const tour = await (await request.get(api('/tenir/tour'), { headers: prof })).json();
    const jauge = tour.lumiere?.active === true;
    const moment = ecran.page.getByTestId('gl-projection-lumiere-moment');
    await expect(moment).toBeVisible({ timeout: 20_000 });
    await expect(moment).toHaveAttribute('data-cartes', String(total));
    await expect(ecran.page.getByTestId('gl-projection-lumiere-texte')).toHaveText(
      jauge
        ? `La caravane garde ${total} cartes : la Lumière grandit.`
        : `La caravane garde ${total} cartes.`,
    );
    await expect(ecran.page.getByTestId('gl-projection-lumiere-vignette')).toHaveCount(12);
    // Jamais le nom ni le compte d'une équipe.
    for (const t of ctx.teams) await expect(moment).not.toContainText(t.name);
    await expect(moment).not.toContainText(INTERDITS);
    await ecran.page.waitForTimeout(3_000);
    for (const taille of TAILLES) {
      await ecran.page.setViewportSize(taille);
      await ecran.page.waitForTimeout(250);
      await ecran.page.screenshot({ path: `${CAPTURES}/lumiere-${nomTaille(taille)}.png` });
    }
    await expect(moment).toHaveCount(0, { timeout: 10_000 });

    // Un second enregistrement du même bilan ne rejoue pas le moment.
    await bilan.getByRole('button', { name: 'Enregistrer le bilan' }).click();
    await ecran.page.waitForTimeout(4_000);
    await expect(moment).toHaveCount(0);
    const evts = await db.queryAll(
      "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'lumiere_bilan'",
      [gameId],
    );
    expect(evts).toHaveLength(1);

    // Puis la carte de fin.
    await poster('/tenir/tour/phase', { phase: 'clos' });
    await expect(ecran.page.getByText('À la prochaine séance').first()).toBeVisible({
      timeout: 30_000,
    });
    await ecran.page.setViewportSize(TAILLES[0]);
    await ecran.page.waitForTimeout(400);
    await ecran.page.screenshot({ path: `${CAPTURES}/fin-apres-lumiere-1024x768.png` });
    await ecran.context.close();
    await console_.context.close();
  });

  test('projection pilotée : la carte Job au-dessus du geste ; lecture seule : l’équipe active la porte en petit', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const { ctx, poster } = await preparerPartie(request, { surface: 'tableau' });
    const ouvert = await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const active = ctx.teams.find((t) => Number(t.id) === Number(ouvert.ordre[0]));
    const cle = `GL_carte_job_${peupleDe(active.type)}_gestionnaire`;
    const jeton = await poster('/projection-token');
    const lien = jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`;

    // Le poste du prof : la console, puis la projection dans le même navigateur.
    const poste = await ouvrir(browser);
    await mountGlSession(poste.page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(poste.page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    const page = await poste.context.newPage();
    page.setDefaultTimeout(20_000);
    await page.setExtraHTTPHeaders(GL);
    await servirPlateau(page);
    await page.goto(lien);
    const commande = page.getByTestId('gl-projection-commande');
    await expect(commande).toHaveAttribute('data-geste', 'lancer', { timeout: 30_000 });
    const role = commande.getByTestId('gl-projection-commande-role');
    await expect(role).toContainText('Gestionnaire');
    await expect(role).not.toContainText('à toi');
    const vignette = commande.getByTestId('gl-projection-carte-role');
    await attendre(page, (timeout) => expect(vignette).toBeVisible({ timeout }));
    await expect(vignette).toHaveAttribute('data-carte', cle);
    for (const taille of [...TAILLES, { width: 1280, height: 720 }]) {
      await page.setViewportSize(taille);
      await page.waitForTimeout(500);
      const nom = nomTaille(taille);
      // Le nom du rôle est au-dessus du geste ; la carte au-dessus (paysage haut, et 4:3 où les
      // gestes sont côte à côte) ou à gauche (paysage peu haut) ; le geste se voit en entier ; la
      // colonne ne défile pas.
      const [bn, bv, bg] = await Promise.all([
        role.locator('.gl-projection-commande__role-nom').boundingBox(),
        vignette.boundingBox(),
        commande.getByRole('button', { name: 'Lancer les dés' }).boundingBox(),
      ]);
      expect(bn.y + bn.height, `${nom} : le nom au-dessus du geste`).toBeLessThanOrEqual(bg.y + 1);
      if (taille.width / taille.height >= 1.5 && taille.height <= 760) {
        expect(bv.x + bv.width, `${nom} : la carte à gauche du geste`).toBeLessThanOrEqual(
          bg.x + 1,
        );
      } else {
        expect(bv.y + bv.height, `${nom} : la carte au-dessus du geste`).toBeLessThanOrEqual(
          bg.y + 1,
        );
      }
      expect(bg.y + bg.height, `${nom} : le geste se voit en entier`).toBeLessThanOrEqual(
        taille.height,
      );
      const boite = await commande.evaluate((el) => ({ s: el.scrollHeight, c: el.clientHeight }));
      expect(boite.s, `${nom} : la commande ne coupe rien`).toBeLessThanOrEqual(boite.c + 1);
      const cote = await page
        .getByTestId('gl-projection-cote')
        .evaluate((el) => ({ s: el.scrollHeight, c: el.clientHeight }));
      expect(cote.s, `${nom} : la colonne ne défile pas`).toBeLessThanOrEqual(cote.c + 1);
      await page.screenshot({ path: `${CAPTURES}/pilotee-role-${nom}.png` });
    }

    // Un autre navigateur : lecture seule ; l'équipe active porte la petite carte.
    const lecture = await ouvrir(browser);
    await lecture.page.goto(lien);
    await expect(lecture.page.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });
    await expect(lecture.page.getByTestId('gl-projection-commande')).toHaveCount(0);
    const petite = lecture.page.locator(
      `.gl-projection__team[data-team-id="${active.id}"] [data-testid="gl-projection-team-carte-role"]`,
    );
    await attendre(lecture.page, (timeout) => expect(petite).toBeVisible({ timeout }));
    await expect(petite).toHaveAttribute('data-carte', cle);
    await expect(lecture.page.getByTestId('gl-projection-team-carte-role')).toHaveCount(1);
    for (const taille of TAILLES) {
      await lecture.page.setViewportSize(taille);
      await lecture.page.waitForTimeout(400);
      await lecture.page.screenshot({
        path: `${CAPTURES}/lecture-seule-role-${nomTaille(taille)}.png`,
      });
    }
    await lecture.context.close();
    await poste.context.close();
  });
});
