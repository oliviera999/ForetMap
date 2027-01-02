const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateauPeint } = require('./fixtures/gl-plateau.fixture');

// La carte de l'écran d'équipe, sur la vraie peinture du monde 1 :
// 1. elle couvre tout son cadre, aux cinq formats d'écran ;
// 2. un jet de dés la fait grandir jusqu'aux quatre coins de l'écran, puis la rend, sans jamais la
//    remonter ; un écran rechargé en plein mouvement revient normal ;
// 3. la fouille se joue en grand : ses indices et sa sortie à côté de la carte, jamais dessus, et sur
//    tablette toute la zone de jeu visible ;
// 4. un toucher ou le bouton l'ouvrent ; « Fermer » et Échap la referment, le focus au bouton.

const GL = { 'X-Foretmap-Product': 'gl' };
const FORMATS = [
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1366, 768],
];
/** Au moins 768 px de large et 600 de haut : la carte visée se montre tout entière. */
const TABLETTES = [
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1366, 768],
];
/** Les douze premières cases du monde 1, à leur place de production. */
const CASES = [
  [14.53, 80.87],
  [20.91, 80.55],
  [25.47, 77.66],
  [28.66, 70.27],
  [30.66, 62.09],
  [28.38, 54.86],
  [25.83, 47.8],
  [25.01, 39.29],
  [26.74, 31.74],
  [30.02, 25.48],
  [34.63, 20.92],
  [39.23, 18.02],
];
const PLATEAU = '[data-testid="gl-tenir-plateau"]';

/** Une partie au tour de jeu, l'écran d'un élève ouvert sur « Le chemin ». */
async function ouvrir({
  browser,
  request,
  viewport = { width: 1024, height: 768 },
  options,
  surface = 'tablette',
  role = 'eleve',
  /** Nombre d'indices servis à l'écran ; `null` : ceux du jeu d'essai (deux). */
  indices = null,
}) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
  await importExempleChasse(db, { game: ctx.game });
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const jeu = `/api/gl/games/${ctx.game.id}`;
  const appeler = async (methode, url, data) => {
    const res = await request[methode](url, { headers: prof, data });
    expect(res.ok(), `${url} : ${await res.text()}`).toBeTruthy();
  };
  for (const cle of ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']) {
    await appeler('put', `/api/gl/admin/settings/${cle}`, { value: true });
  }
  await appeler('put', `${jeu}/tenir/profil`, {
    profil: 'complet',
    overrides: { surface, des_mode: 'serveur' },
  });
  await appeler('post', `${jeu}/tenir/tour/ouvrir`, {});
  await appeler('post', `${jeu}/tenir/tour/phase`, { phase: 'jeu' });

  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    extraHTTPHeaders: GL,
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await servirPlateauPeint(page, 1);
  if (indices) {
    await page.route(/\/api\/gl\/games\/\d+\/chasse(\?.*)?$/, async (route) => {
      const res = await route.fetch();
      const corps = await res.json();
      const [modele] = corps.pages;
      corps.pages = Array.from({ length: indices }, (_, i) => ({
        ...modele,
        zoneKey: `indice-${i}`,
        etat: 'endormie',
        indice: `Indice ${i + 1} : là où l'eau dort sous les grandes feuilles, cherchez le dessin du vieux saule penché.`,
      }));
      await route.fulfill({ response: res, json: corps });
    });
  }
  // Les jeux d'essai posent une image de repli et des cases en ligne : ici, la peinture et ses cases.
  await page.route(`**${jeu}`, async (route) => {
    const res = await route.fetch();
    const corps = await res.json();
    if (corps.game) corps.game.map_image_url = null;
    const places = new Map();
    for (const [i, m] of (corps.markers || []).entries()) {
      [m.x_pct, m.y_pct] = CASES[i % CASES.length];
      places.set(Number(m.id), CASES[i % CASES.length]);
    }
    for (const t of corps.teams || []) {
      const place = places.get(Number(t.position_marker_id));
      if (place) [t.position_x_pct, t.position_y_pct] = place;
    }
    await route.fulfill({ response: res, json: corps });
  });
  if (role === 'prof') {
    await mountGlSession(page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'Prof e2e' },
      tab: 'mj',
    });
    return { ctx, context, page };
  }
  const [joueur] = ctx.players;
  await mountGlSession(page, {
    token: joueur.token,
    auth: {
      userType: 'gl_player',
      roleSlug: 'gl_player',
      userId: String(joueur.id),
      teamId: joueur.teamId,
      displayName: joueur.pseudo,
      permissions: ['gl.read', 'gl.action.request'],
    },
    tab: 'maps',
  });
  await expect(page.locator(`${PLATEAU} .gl-board-marker`).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect
    .poll(() => page.locator('.gl-board-image').evaluate((i) => i.naturalWidth > 1000))
    .toBe(true);
  return { ctx, context, page };
}

/** De combien (px) l'image s'arrête avant chaque bord de son cadre ; 0 ou moins : elle le couvre. */
const manques = (page) =>
  page.evaluate(() => {
    const cadre = document.querySelector('.gl-board').getBoundingClientRect();
    const image = document.querySelector('.gl-board-image').getBoundingClientRect();
    return Math.max(
      image.left - cadre.left,
      image.top - cadre.top,
      cadre.right - image.right,
      cadre.bottom - image.bottom,
    );
  });

/** De même pour la peinture utile, sans sa bordure de pierre ni sa plaque de titre (monde 1). */
const pierreVisible = (page) =>
  page.evaluate(() => {
    const cadre = document.querySelector('.gl-board').getBoundingClientRect();
    const image = document.querySelector('.gl-board-image').getBoundingClientRect();
    return Math.max(
      image.left + 0.044 * image.width - cadre.left,
      image.top + 0.102 * image.height - cadre.top,
      cadre.right - (image.left + 0.944 * image.width),
      cadre.bottom - (image.top + 0.904 * image.height),
    );
  });

/** De combien (px) la zone utile du monde 1 dépasse de son cadre ; 0 ou moins : tout y tient. */
const horsCadre = (page) =>
  page.evaluate(() => {
    const cadre = document.querySelector('.gl-board').getBoundingClientRect();
    const image = document.querySelector('.gl-board-image').getBoundingClientRect();
    return Math.max(
      cadre.left - (image.left + 0.044 * image.width),
      cadre.top - (image.top + 0.102 * image.height),
      image.left + 0.944 * image.width - cadre.right,
      image.top + 0.904 * image.height - cadre.bottom,
    );
  });

/** La surface commune (px²) de deux éléments ; 0 : ils ne se recoupent pas. */
const recoupement = (page, un, autre) =>
  page.evaluate(
    ([a, b]) => {
      const r = document.querySelector(a).getBoundingClientRect();
      const s = document.querySelector(b).getBoundingClientRect();
      const l = Math.min(r.right, s.right) - Math.max(r.left, s.left);
      const h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
      return l > 0.5 && h > 0.5 ? l * h : 0;
    },
    [un, autre],
  );
const BARRE = '[data-testid="gl-grand-plateau-barre"]';
const FERMER = '[data-testid="gl-grand-plateau-bouton"]';

/** La barre est à côté de la carte : ni elle sous la barre, ni « Fermer » sur elle. */
async function barreACote(page, taille) {
  await expect
    .poll(() => recoupement(page, BARRE, '.gl-board'), { message: `barre et carte, ${taille}` })
    .toBe(0);
  await expect
    .poll(() => recoupement(page, FERMER, BARRE), { message: `Fermer et barre, ${taille}` })
    .toBe(0);
  const fermer = await page.locator(FERMER).boundingBox();
  expect(Math.min(fermer.width, fermer.height), `Fermer, ${taille}`).toBeGreaterThanOrEqual(44);
}

/** Ce qui se trouve vraiment aux quatre coins de l'écran est le plateau. */
const auxQuatreCoins = (page) =>
  page.evaluate(
    (sel) =>
      [
        [4, 4],
        [innerWidth - 4, 4],
        [4, innerHeight - 4],
        [innerWidth - 4, innerHeight - 4],
      ].every(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(sel))),
    PLATEAU,
  );
const marquer = (page) =>
  page.evaluate(() => {
    document.querySelector('.gl-board-image').__memeNoeud = true;
  });
const memeNoeud = (page) =>
  page.evaluate(() => document.querySelector('.gl-board-image').__memeNoeud === true);

test('la carte couvre tout son cadre, aux cinq formats, au repos comme en grand', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({ browser, request });
  const plateau = page.locator(PLATEAU);
  for (const [width, height] of FORMATS) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => manques(page), { message: `${width}×${height}` }).toBeLessThan(1);
    await expect
      .poll(() => pierreVisible(page), { message: `pierre, ${width}×${height}` })
      .toBeLessThan(5);
    // Le pion de l'équipe et son nom sont dans le cadre.
    const dedans = () =>
      page.evaluate(() => {
        const c = document.querySelector('.gl-board').getBoundingClientRect();
        // Un seul fanion porte un nom : celui de l'équipe suivie.
        const nom = [...document.querySelectorAll('[data-gl-board-mascot] .gl-fanion')].find((f) =>
          f.textContent.trim(),
        );
        const boites = nom ? [nom.closest('[data-gl-board-mascot]'), nom] : [];
        return (
          boites.length === 2 &&
          boites.every((el) => {
            const b = el.getBoundingClientRect();
            return b.left >= c.left - 1 && b.right <= c.right + 1 && b.top >= c.top - 1;
          })
        );
      });
    await expect.poll(dedans, { message: `pion et nom, ${width}×${height}` }).toBe(true);
    await page.getByTestId('gl-grand-plateau-bouton').click();
    await expect(plateau).toHaveClass(/is-grand/);
    await expect.poll(() => auxQuatreCoins(page)).toBe(true);
    await expect.poll(dedans, { message: `en grand, ${width}×${height}` }).toBe(true);
    if (width > height) await expect.poll(() => manques(page)).toBeLessThan(1);
    await page.getByRole('button', { name: 'Fermer la grande carte' }).click();
    await expect(plateau).not.toHaveClass(/is-grand/);
  }
  await context.close();
});

test('un jet agrandit la carte puis la rend ; rechargé en route, l’écran revient normal', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({ browser, request });
  const plateau = page.locator(PLATEAU);
  const repos = await plateau.boundingBox();
  await marquer(page);
  await page.locator('[data-geste="lancer"]').first().click();
  await expect(plateau).toHaveClass(/is-grand/, { timeout: 15_000 });
  await expect.poll(() => auxQuatreCoins(page)).toBe(true);
  expect(await memeNoeud(page), 'le plateau n’est pas remonté').toBe(true);
  await expect(plateau).not.toHaveClass(/is-grand/, { timeout: 20_000 });
  expect(await memeNoeud(page)).toBe(true);
  const apres = await plateau.boundingBox();
  expect(Math.abs(apres.width - repos.width)).toBeLessThan(2);
  await expect.poll(() => manques(page)).toBeLessThan(1);
  await context.close();

  const suite = await ouvrir({ browser, request });
  await suite.page.locator('[data-geste="lancer"]').first().click();
  await expect(suite.page.locator(PLATEAU)).toHaveClass(/is-grand/, { timeout: 15_000 });
  await suite.page.reload();
  await expect(suite.page.locator(PLATEAU)).toBeVisible({ timeout: 30_000 });
  await expect(suite.page.locator(PLATEAU)).not.toHaveClass(/is-grand/, { timeout: 15_000 });
  await expect(suite.page.getByTestId('gl-tenir-moment')).toBeVisible();
  await suite.context.close();
});

test('la fouille se joue en grand, indices et sortie à côté de la carte', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({
    browser,
    request,
    viewport: { width: 390, height: 844 },
  });
  const plateau = page.locator(PLATEAU);
  const barre = page.getByTestId('gl-grand-plateau-barre');
  await page.locator('[data-geste="fouiller"]').first().click();
  await expect(plateau).toHaveClass(/is-grand/);
  for (const [width, height] of [...FORMATS, [1280, 800]]) {
    const taille = `${width}×${height}`;
    await page.setViewportSize({ width, height });
    await expect(barre).toContainText('2 fouilles');
    await barreACote(page, taille);
    await expect(barre.getByRole('listitem').first()).toBeInViewport();
    const sortie = barre.getByRole('button', { name: 'Arrêter de fouiller' });
    await expect(sortie).toBeInViewport({ ratio: 1 });
    expect((await sortie.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  for (const [width, height] of TABLETTES) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => horsCadre(page), { message: `zone entière, ${width}×${height}` })
      .toBeLessThanOrEqual(1);
    await barreACote(page, `${width}×${height}`);
    // La carte est entière et à sa place : aucun bouton de cadrage n'a rien à y faire.
    await expect(page.locator('.gl-board-zoom-controls')).toHaveCount(0);
  }
  await barre.getByRole('button', { name: 'Arrêter de fouiller' }).click();
  await expect(plateau).not.toHaveClass(/is-grand/);
  await expect(page.locator('[data-geste="fouiller"]').first()).toBeVisible();
  // La visée finie, la carte remplit de nouveau son cadre.
  await expect.poll(() => manques(page), { message: 'vue remplie' }).toBeLessThanOrEqual(0.5);
  // « Fermer » rend l'écran normal : la fouille reste armée, la zone de jeu y tient aussi.
  await page.locator('[data-geste="fouiller"]').first().click();
  await expect(plateau).toHaveClass(/is-grand/);
  await page.getByRole('button', { name: 'Fermer la grande carte' }).click();
  await expect(plateau).not.toHaveClass(/is-grand/);
  await expect
    .poll(() => horsCadre(page), { message: 'écran normal, fouille armée' })
    .toBeLessThanOrEqual(1);
  // Rouverte à la main, la carte reste en grand quand la fouille s'arrête : la barre s'en va.
  await page.getByRole('button', { name: 'Agrandir la carte' }).click();
  await expect(plateau).toHaveClass(/is-grand/);
  await barreACote(page, 'rouverte à la main');
  await barre.getByRole('button', { name: 'Arrêter de fouiller' }).click();
  await expect(barre).toHaveCount(0);
  await expect(plateau).toHaveClass(/is-grand/);
  await expect.poll(() => manques(page), { message: 'remplie en grand' }).toBeLessThanOrEqual(0.5);
  await context.close();
});

test('avec huit indices, la liste défile et « Arrêter de fouiller » reste à l’écran', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({ browser, request, indices: 8 });
  await page.locator('[data-geste="fouiller"]').first().click();
  await expect(page.locator(PLATEAU)).toHaveClass(/is-grand/);
  const barre = page.getByTestId('gl-grand-plateau-barre');
  await expect(barre.getByRole('listitem')).toHaveCount(8);
  await barreACote(page, '1024×768, huit indices');
  const liste = barre.getByRole('list');
  expect(await liste.evaluate((l) => l.scrollHeight > l.clientHeight + 1)).toBe(true);
  await liste.evaluate((l) => {
    l.scrollTop = l.scrollHeight;
  });
  await expect(barre.getByRole('listitem').last()).toBeInViewport();
  const sortie = barre.getByRole('button', { name: 'Arrêter de fouiller' });
  await expect(sortie).toBeInViewport({ ratio: 1 });
  await context.close();
});

test('un verdict : la carte reste en place le temps de le voir, puis revient remplie', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({ browser, request });
  const plateau = page.locator(PLATEAU);
  await page.locator('[data-geste="fouiller"]').first().click();
  await expect(plateau).toHaveClass(/is-grand/);
  await expect.poll(() => horsCadre(page)).toBeLessThanOrEqual(1);
  const cadre = await page.locator('.gl-board').boundingBox();
  const repondu = page.waitForResponse((r) => r.url().includes('/chasse/fouiller'));
  // Le bas du paysage, loin des zones d'exemple.
  await page.touchscreen.tap(cadre.x + cadre.width * 0.85, cadre.y + cadre.height * 0.85);
  await repondu;
  // Le verdict tombé, ni la carte ni la barre ne bougent avant la fermeture.
  await page.waitForTimeout(300);
  await expect(plateau).toHaveClass(/is-grand/);
  // Plus rien n'est attendu : la phrase et le bouton se sont effacés, les indices restent.
  const barre = page.getByTestId('gl-grand-plateau-barre');
  await expect(barre.locator('.gl-grand-plateau__tete')).toBeHidden();
  await expect(barre.getByRole('listitem').first()).toBeVisible();
  expect(
    Math.abs((await page.locator('.gl-board').boundingBox()).height - cadre.height),
  ).toBeLessThan(1);
  await expect.poll(() => horsCadre(page)).toBeLessThanOrEqual(1);
  await expect(plateau).not.toHaveClass(/is-grand/, { timeout: 15_000 });
  await expect.poll(() => manques(page)).toBeLessThanOrEqual(0.5);
  await context.close();
});

test('un toucher ou le bouton ouvrent la carte ; « Fermer » et Échap la referment', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir({
    browser,
    request,
    options: { reducedMotion: 'reduce' },
  });
  const plateau = page.locator(PLATEAU);
  const bouton = page.getByTestId('gl-grand-plateau-bouton');
  const boite = await bouton.boundingBox();
  expect(Math.min(boite.width, boite.height)).toBeGreaterThanOrEqual(44);
  await bouton.focus();
  await page.keyboard.press('Enter');
  await expect(plateau).toHaveClass(/is-grand/);
  await expect(page.getByRole('dialog', { name: 'La carte en grand' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(plateau).not.toHaveClass(/is-grand/);
  await expect(bouton).toBeFocused();
  // Un toucher seul sur le paysage, loin des cases.
  const cadre = await page.locator('.gl-board').boundingBox();
  await page.touchscreen.tap(cadre.x + cadre.width * 0.2, cadre.y + cadre.height * 0.3);
  await expect(plateau).toHaveClass(/is-grand/);
  await page.getByRole('button', { name: 'Fermer la grande carte' }).click();
  await expect(plateau).not.toHaveClass(/is-grand/);
  await context.close();
});

test('console du prof : dans le bloc « Équipe active », la carte en grand couvre l’écran', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { ctx, context, page } = await ouvrir({
    browser,
    request,
    viewport: { width: 1366, height: 768 },
    surface: 'tableau',
    role: 'prof',
  });
  await page
    .locator('tr', { hasText: ctx.game.name })
    .getByRole('button', { name: 'Ouvrir' })
    .click();
  const bloc = page.getByTestId('gl-tour-equipe-active');
  await expect(bloc.locator('.gl-board-marker').first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => manques(page)).toBeLessThan(1);
  // La souris reste sur le panneau, qui se soulève au survol : la carte n'y est pas retenue.
  await bloc.locator('[data-geste="lancer"]').first().click();
  const plateau = bloc.getByTestId('gl-tenir-plateau');
  await expect(plateau).toHaveClass(/is-grand/, { timeout: 15_000 });
  await expect.poll(() => auxQuatreCoins(page)).toBe(true);
  await expect(plateau).not.toHaveClass(/is-grand/, { timeout: 20_000 });
  await expect.poll(() => manques(page)).toBeLessThan(1);
  await context.close();
});

test('console du prof en 1920 × 1080 : la fouille laisse la carte entière et libre', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { ctx, context, page } = await ouvrir({
    browser,
    request,
    viewport: { width: 1920, height: 1080 },
    surface: 'tableau',
    role: 'prof',
  });
  await page
    .locator('tr', { hasText: ctx.game.name })
    .getByRole('button', { name: 'Ouvrir' })
    .click();
  const bloc = page.getByTestId('gl-tour-equipe-active');
  await expect(bloc.locator('.gl-board-marker').first()).toBeVisible({ timeout: 30_000 });
  await bloc.locator('[data-geste="fouiller"]').first().click();
  await expect(bloc.getByTestId('gl-tenir-plateau')).toHaveClass(/is-grand/);
  await barreACote(page, '1920×1080, console');
  await expect.poll(() => horsCadre(page)).toBeLessThanOrEqual(1);
  await bloc.getByRole('button', { name: 'Arrêter de fouiller' }).click();
  await expect(bloc.getByTestId('gl-tenir-plateau')).not.toHaveClass(/is-grand/);
  await expect.poll(() => manques(page)).toBeLessThanOrEqual(0.5);
  await context.close();
});
