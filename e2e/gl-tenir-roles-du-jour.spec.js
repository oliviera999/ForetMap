const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const {
  createGlPlayer,
  assignPlayerToGameTeam,
  signTokens,
} = require('../tests/helpers/glFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { passerLeRecit } = require('./fixtures/gl-recit.fixture');

// Chantier « projection », lot roles-1 (DEC-159) — les rôles du jour, distribués par l'app.
//
// 1. À l'ouverture du tour, la projection montre « Les rôles du jour » : une colonne par équipe,
//    chaque rôle avec la carte Job, le nom du rôle et le prénom ; jusqu'au passage en jeu.
// 2. La console : une ligne repliable par équipe, « Échanger » en deux touchers.
// 3. La tablette (compte d'un élève, même écran d'équipe) : la plaque dit le prénom de qui porte
//    le rôle du geste ; un élève qui n'est pas Gestionnaire lance quand même les dés ; « Mon sac »
//    dit « Aujourd'hui, tu es … ».
// 4. Projection pilotée : un toucher ferme le moment, le geste du prof redevient touchable.
//
// Captures : docs/captures/gl-projection/roles-1/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-projection/roles-1';
const PROJECTION = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
const nomTaille = (t) => `${t.width}x${t.height}`;
const PRENOMS = [
  'Inès',
  'Malo',
  'Lou',
  'Sam',
  'Zoé',
  'Noé',
  'Léa',
  'Tom',
  'Ana',
  'Hugo',
  'Mia',
  'Yanis',
  'Jade',
  'Éli',
  'Rose',
  'Adam',
  'Lina',
  'Paul',
];
const INTERDITS = /faux|raté|perdu|doit|oubli|monstre|ennemi|attaque|classement|·/i;

async function ouvrir(browser, viewport = PROJECTION[0]) {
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
  await passerLeRecit(page);
  return { context, page };
}

/** Recharge la page jusqu'à ce que l'attente passe (temps réel ou images en retard). */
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

/** 16 élèves (4 par équipe), un cinquième aux deux premières équipes, des prénoms lisibles. */
async function preparerPartie(request, { surface }) {
  const stamp = Date.now();
  const ctx = await createTenirGame({ stamp, plateau: 1, playerCount: 16 });
  for (const [i, team] of ctx.teams.slice(0, 2).entries()) {
    const pseudo = `cinquieme-${i}-${stamp}`;
    const player = await createGlPlayer({
      classId: ctx.cls.id,
      pseudo,
      firstName: 'X',
      lastName: `Nomdefamille${i}`,
    });
    await assignPlayerToGameTeam({ gameId: ctx.game.id, teamId: team.id, playerId: player.id });
    const tokens = await signTokens({ playerId: player.id, playerPseudo: pseudo, teamId: team.id });
    ctx.players.push({
      id: Number(player.id),
      pseudo,
      teamId: Number(team.id),
      token: tokens.playerToken,
    });
  }
  for (const [i, p] of ctx.players.entries()) {
    await db.execute('UPDATE gl_players SET first_name = ? WHERE id = ?', [PRENOMS[i], p.id]);
    p.prenom = PRENOMS[i];
  }
  const gameId = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const api = (path) => `/api/gl/games/${gameId}${path}`;
  const poster = async (path, data = {}) => {
    const res = await request.post(api(path), { headers: prof, data });
    expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const lireLeTour = async () => (await request.get(api('/tenir/tour'), { headers: prof })).json();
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
  return { ctx, gameId, prof, api, poster, lireLeTour };
}

test.describe('GL — roles-1 : les rôles du jour, distribués par l’app', () => {
  test('ouverture : le moment à la projection ; échange à la console ; plaque, sac et aucun geste refusé', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const { ctx, poster, lireLeTour } = await preparerPartie(request, { surface: 'tablette' });

    // La projection, en lecture seule, ouverte avant le tour.
    const jeton = await poster('/projection-token');
    const lien = jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`;
    const ecran = await ouvrir(browser);
    await ecran.page.goto(lien);
    await expect(ecran.page.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });

    // --- 1. Le tour s'ouvre : « Les rôles du jour » ---------------------------------------------
    await poster('/tenir/tour/ouvrir');
    const moment = ecran.page.getByTestId('gl-projection-roles');
    await attendre(ecran.page, (timeout) => expect(moment).toBeVisible({ timeout }));
    await expect(moment).toContainText('Les rôles du jour');
    await expect(moment).toHaveAttribute('role', 'status');
    await expect(ecran.page.getByTestId('gl-projection-roles-equipe')).toHaveCount(4);
    for (const t of ctx.teams) await expect(moment).toContainText(t.name);
    // Les prénoms, jamais un nom de famille.
    for (const p of ctx.players) await expect(moment).toContainText(p.prenom);
    await expect(moment).not.toContainText('Nomdefamille');
    await expect(moment).not.toContainText(INTERDITS);
    // Une équipe de cinq a son Opératrice ou Opérateur ; une de quatre, non.
    const cinq = moment.locator(`[data-team-id="${ctx.teams[0].id}"]`);
    const quatre = moment.locator(`[data-team-id="${ctx.teams[3].id}"]`);
    await expect(cinq).toContainText('Opératrice ou Opérateur');
    await expect(quatre).not.toContainText('Opératrice ou Opérateur');
    for (const taille of PROJECTION) {
      await ecran.page.setViewportSize(taille);
      await ecran.page.waitForTimeout(500);
      const nom = nomTaille(taille);
      // Tout se lit, rien ne défile ni ne sort de l'écran.
      const scene = await ecran.page.locator('.gl-projection-roles__scene').evaluate((el) => ({
        s: el.scrollHeight,
        c: el.clientHeight,
        bas: el.getBoundingClientRect().bottom,
      }));
      expect(scene.s, `${nom} : la scène ne coupe rien`).toBeLessThanOrEqual(scene.c + 1);
      expect(scene.bas, `${nom} : la scène tient dans l'écran`).toBeLessThanOrEqual(taille.height);
      const colonnes = await ecran.page
        .getByTestId('gl-projection-roles-equipe')
        .evaluateAll(
          (els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size,
        );
      // En 4:3, deux équipes par rangée ; en paysage, une seule rangée.
      expect(colonnes, `${nom} : rangées`).toBe(taille.width / taille.height <= 4 / 3 ? 2 : 1);
      await ecran.page.screenshot({ path: `${CAPTURES}/projection-roles-${nom}.png` });
    }

    // --- 2. La console : « Échanger » en deux touchers ------------------------------------------
    const console_ = await ouvrir(browser, { width: 1280, height: 800 });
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
    const roles = console_.page.getByTestId('gl-tour-roles-du-jour');
    await expect(roles).toBeVisible({ timeout: 30_000 });
    const equipe = ctx.teams[0];
    // Un seul volet pour les quatre équipes.
    await roles.locator('summary').click();
    const ligne = roles.locator(`section[data-team-id="${equipe.id}"]`);
    const avant = (await lireLeTour()).teams.find((t) => t.id === Number(equipe.id)).rolesDuJour;
    const [a, b] = [avant[0].playerId, avant[1].playerId];
    const echanger = (id) =>
      ligne.locator(`li[data-player-id="${id}"]`).getByTestId('gl-tour-roles-echanger');
    const boite = await echanger(a).boundingBox();
    expect(boite.height).toBeGreaterThanOrEqual(32);
    await echanger(a).click();
    await expect(echanger(a)).toHaveAttribute('aria-pressed', 'true');
    await ligne.screenshot({ path: `${CAPTURES}/console-echanger-1280x800.png` });
    await echanger(b).click();
    await expect
      .poll(
        async () =>
          (await lireLeTour()).teams
            .find((t) => t.id === Number(equipe.id))
            .rolesDuJour.find((l) => l.role === avant[0].role).playerId,
        { timeout: 20_000 },
      )
      .toBe(b);
    // La projection se relit sur l'évènement : le prénom de b porte le rôle de a.
    const prenomB = ctx.players.find((p) => p.id === b).prenom;
    await attendre(ecran.page, (timeout) =>
      expect(
        moment.locator(`[data-team-id="${equipe.id}"] [data-roles^="${avant[0].role}"]`),
      ).toContainText(prenomB, { timeout }),
    );

    // --- 3. En jeu : le moment s'en va ; la plaque dit le prénom ; aucun geste refusé ------------
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await expect(moment).toHaveCount(0, { timeout: 30_000 });
    const tour = await lireLeTour();
    const lignes = tour.teams.find((t) => t.id === Number(ctx.teams[3].id)).rolesDuJour;
    const gestionnaire = lignes.find((l) => l.role === 'gestionnaire');
    const eleve = ctx.players.find(
      (p) =>
        Number(p.teamId) === Number(ctx.teams[3].id) &&
        !lignes.some((l) => l.playerId === p.id && l.role === 'gestionnaire'),
    );
    const compte = await ouvrir(browser, { width: 1024, height: 768 });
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
    const plaque = compte.page.getByTestId('gl-tenir-plaque-role');
    await attendre(compte.page, (timeout) =>
      expect(plaque).toHaveText(new RegExp(`^Gestionnaire, à toi\\s: ${gestionnaire.prenom}$`), {
        timeout,
      }),
    );
    for (const taille of [
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      await compte.page.setViewportSize(taille);
      await compte.page.waitForTimeout(400);
      await compte.page.screenshot({
        path: `${CAPTURES}/tablette-plaque-${nomTaille(taille)}.png`,
      });
    }
    await compte.page.setViewportSize({ width: 1024, height: 768 });
    // Le tiroir « L'équipe » liste les rôles du jour.
    await compte.page.getByTestId('gl-tenir-tiroir-bouton').click();
    const tiroir = compte.page.getByTestId('gl-tenir-tiroir-roles');
    await expect(tiroir).toBeVisible();
    await expect(tiroir).toContainText(gestionnaire.prenom);
    await compte.page.screenshot({ path: `${CAPTURES}/tablette-tiroir-1024x768.png` });
    await compte.page.getByTestId('gl-tenir-tiroir-fermer').click();
    // Rien n'est contrôlé : un élève qui n'est pas Gestionnaire lance les dés.
    await compte.page.getByRole('button', { name: 'Lancer les dés' }).click();
    await expect
      .poll(
        async () =>
          (await lireLeTour()).teams.find((t) => t.id === Number(ctx.teams[3].id))
            .hasRolledDiceThisRound,
        { timeout: 20_000 },
      )
      .toBe(true);
    // « Mon sac » : « Aujourd'hui, tu es … ».
    await compte.page.getByRole('tab', { name: 'Mon sac' }).click();
    const sac = compte.page.getByTestId('gl-seuil-role-du-jour');
    await attendre(compte.page, (timeout) => expect(sac).toBeVisible({ timeout }));
    await expect(sac).toHaveText(/^Aujourd’hui, tu es .+\.$/);
    for (const taille of [
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]) {
      await compte.page.setViewportSize(taille);
      await compte.page.waitForTimeout(400);
      await compte.page.screenshot({ path: `${CAPTURES}/sac-role-${nomTaille(taille)}.png` });
    }
    await compte.context.close();
    await console_.context.close();
    await ecran.context.close();
  });

  test('projection pilotée : un toucher ferme le moment, le geste du prof redevient touchable', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const { ctx, poster, lireLeTour } = await preparerPartie(request, { surface: 'tableau' });
    const jeton = await poster('/projection-token');
    const lien = jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`;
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
    await passerLeRecit(page);
    await page.goto(lien);
    await expect(page.getByTestId('gl-projection-interrupteur')).toBeVisible({ timeout: 30_000 });
    await poster('/tenir/tour/ouvrir');
    const moment = page.getByTestId('gl-projection-roles');
    await attendre(page, (timeout) => expect(moment).toBeVisible({ timeout }));
    await expect(moment).toHaveAttribute('role', 'button');
    // Pendant la donne, un toucher pose les cartes sans fermer ; le suivant ferme.
    await expect(moment).not.toHaveClass(/is-donne/);
    await page.screenshot({ path: `${CAPTURES}/pilotee-roles-1024x768.png` });
    await moment.click();
    await expect(moment).toHaveCount(0);
    const jouer = page
      .getByTestId('gl-projection-geste-prof')
      .getByRole('button', { name: 'À vous de jouer' });
    await expect(jouer).toBeVisible({ timeout: 30_000 });
    // Le geste se touche : rien ne le couvre plus.
    await jouer.click({ trial: true });
    expect((await lireLeTour()).round.phase).toBe('ouverture');

    // En jeu, la commande pilotée dit le prénom de qui porte le rôle.
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const tour = await lireLeTour();
    const active = tour.teams.find((t) => t.id === Number(tour.round.equipeActiveId));
    const gestionnaire = active.rolesDuJour.find((l) => l.role === 'gestionnaire');
    const role = page.getByTestId('gl-projection-commande-role');
    await attendre(page, (timeout) =>
      expect(role).toHaveText(new RegExp(`^Gestionnaire\\s*${gestionnaire.prenom}$`), { timeout }),
    );
    for (const taille of PROJECTION) {
      await page.setViewportSize(taille);
      await page.waitForTimeout(500);
      const nom = nomTaille(taille);
      const commande = page.getByTestId('gl-projection-commande');
      const boite = await commande.evaluate((el) => ({ s: el.scrollHeight, c: el.clientHeight }));
      expect(boite.s, `${nom} : la commande ne coupe rien`).toBeLessThanOrEqual(boite.c + 1);
      const cote = await page
        .getByTestId('gl-projection-cote')
        .evaluate((el) => ({ s: el.scrollHeight, c: el.clientHeight }));
      expect(cote.s, `${nom} : la colonne ne défile pas`).toBeLessThanOrEqual(cote.c + 1);
      await page.screenshot({ path: `${CAPTURES}/pilotee-commande-${nom}.png` });
    }
    await poste.context.close();
  });
});
