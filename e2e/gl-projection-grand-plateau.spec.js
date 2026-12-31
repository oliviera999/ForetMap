const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createPartieReelle, supprimerChapitreReel } = require('../tests/helpers/glContenuReel');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { passerLeRecit } = require('./fixtures/gl-recit.fixture');

// Le plateau de la projection en grand (30/12/2026), sur la peinture et les indices de prod.
//
// 1. Fixé d'un clic, rendu d'un second clic, d'Échap ou du bouton du bandeau ; un rechargement
//    n'en garde rien.
// 2. D'office pendant le déplacement et la fouille de l'équipe active, puis rendu ; le plateau
//    n'est jamais remonté ; la fouille garde les indices, le sablier et ses boutons entiers ;
//    lire une page rend la mise en page normale.
// 3. Mouvement réduit : la même chose, sans animation.

const GL = { 'X-Foretmap-Product': 'gl' };
/** Part de l'écran que le cadre du plateau couvre au moins, à chaque taille. */
const PARTS = {
  '1920x1080': { repos: 0.57, grand: 0.88, fouille: 0.79 },
  '1366x768': { repos: 0.52, grand: 0.88, fouille: 0.78 },
  '1280x800': { repos: 0.45, grand: 0.79, fouille: 0.79 },
  '1024x768': { repos: 0.38, grand: 0.65, fouille: 0.65 },
};
const TAILLES = Object.keys(PARTS).map((t) => {
  const [width, height] = t.split('x').map(Number);
  return { nom: t, width, height };
});

test.afterAll(supprimerChapitreReel);

/** La médiathèque servie porte la peinture du plateau 1, comme en prod. */
async function servirLaPeinture(page) {
  const chemin = 'media-library/image/e2e/plateau-1.webp';
  await page.route('**/uploads/media-library/_keys.json', (route) =>
    route.fulfill({
      json: { 'plateau-1_tropiques-africains': { relativePath: chemin, app: 'gl' } },
    }),
  );
  await page.route(`**/uploads/${chemin}`, (route) =>
    route.fulfill({
      path: path.join(__dirname, '../data/gl/medias-mondes/GL_plateau-1_tropiques-africains.webp'),
      contentType: 'image/webp',
    }),
  );
}

/** Une partie au tableau, phase de jeu, et sa projection pilotée par le navigateur du prof. */
async function ouvrir(browser, request, options = {}) {
  const ctx = await createPartieReelle({});
  const id = Number(ctx.game.id);
  await db.execute('UPDATE gl_chapters SET map_image_url = NULL WHERE id = ?', [ctx.chapter.id]);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const envoyer = async (methode, url, data = {}) => {
    const corps = methode === 'get' ? {} : { data };
    const res = await request[methode](url, { headers: prof, ...corps });
    expect(res.ok(), await res.text()).toBeTruthy();
    return res.json();
  };
  await envoyer('put', '/api/gl/admin/settings/gameplay.tenir_enabled', { value: true });
  await envoyer('put', `/api/gl/games/${id}/tenir/profil`, {
    profil: 'complet',
    overrides: { surface: 'tableau', des_mode: 'serveur' },
  });
  await envoyer('post', `/api/gl/games/${id}/tenir/tour/ouvrir`);
  await envoyer('post', `/api/gl/games/${id}/tenir/tour/phase`, { phase: 'jeu' });
  const jeton = await envoyer('post', `/api/gl/games/${id}/projection-token`);

  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    ...options,
  });
  const console_ = await context.newPage();
  await console_.setExtraHTTPHeaders(GL);
  await passerLeRecit(console_);
  await mountGlSession(console_, {
    token: ctx.adminToken,
    auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ' },
    tab: 'mj',
  });
  const page = await context.newPage();
  await page.setExtraHTTPHeaders(GL);
  await passerLeRecit(page);
  await servirLaPeinture(page);
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
  await expect(page.getByRole('button', { name: 'Lancer les dés' })).toBeVisible({
    timeout: 40_000,
  });
  // La peinture lue, le cadre a pris sa forme : large de deux fois sa hauteur.
  await expect
    .poll(() =>
      page.locator('.gl-projection__board').evaluate((b) => b.clientWidth / b.clientHeight),
    )
    .toBeGreaterThan(1.9);
  /** Un double un : la case d'arrivée n'interrompt pas le tour par une question. */
  const lancer = async () => {
    const tour = await envoyer('get', `/api/gl/games/${id}/tenir/tour`);
    await envoyer('post', `/api/gl/games/${id}/tenir/lancer`, {
      mode: 'physique',
      teamId: tour.round.equipeActiveId,
      faces: [1, 1],
    });
  };
  return { context, page, erreurs, lancer };
}

const racine = (page) => page.locator('.gl-projection');
const cadre = (page) => page.locator('.gl-projection__board');
const enGrand = (page, raison) =>
  expect(racine(page)).toHaveAttribute('data-grand', raison, { timeout: 15_000 });
const auRepos = (page, timeout = 15_000) =>
  expect(racine(page)).not.toHaveAttribute('data-grand', /./, { timeout });
/** L'animation finie : la boîte du cadre ne bouge plus. */
const pose = (page) =>
  expect.poll(() => cadre(page).evaluate((b) => b.getAnimations().length)).toBe(0);
const part = (page) =>
  cadre(page).evaluate((b) => (b.offsetWidth * b.offsetHeight) / (innerWidth * innerHeight));

async function auxQuatreTailles(page, etat) {
  for (const { nom, width, height } of TAILLES) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => part(page), { message: `${nom}, ${etat} : part de l'écran` })
      .toBeGreaterThanOrEqual(PARTS[nom][etat]);
    const deborde = () =>
      page.evaluate(() => {
        const visible = (e) => e.getClientRects().length > 0;
        const dehors = (e) => {
          const r = e.getBoundingClientRect();
          return (
            r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1
          );
        };
        return [
          ...document.querySelectorAll(
            '.gl-projection__board, .gl-projection__banner, .gl-projection__pilotage button',
          ),
        ]
          .filter((e) => visible(e) && dehors(e))
          .map((e) => e.className);
      });
    await expect
      .poll(deborde, { message: `${nom}, ${etat} : tout tient dans l'écran` })
      .toEqual([]);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

test('un clic agrandit le plateau, un second le rend ; Échap et le bouton aussi', async ({
  browser,
  request,
}) => {
  test.setTimeout(150_000);
  const { context, page, erreurs } = await ouvrir(browser, request);
  await cadre(page).evaluate((b) => {
    b.querySelector('.gl-board-image').dataset.temoin = 'oui';
  });
  await auxQuatreTailles(page, 'repos');
  await cadre(page).click({ position: { x: 500, y: 60 } });
  await enGrand(page, 'fixe');
  await auxQuatreTailles(page, 'grand');
  // Les gestes de l'équipe restent là.
  await expect(page.getByRole('button', { name: 'Lancer les dés' })).toBeVisible();
  await pose(page);
  await cadre(page).click({ position: { x: 500, y: 60 } });
  await auRepos(page);

  await page.getByRole('button', { name: 'Agrandir la carte' }).click();
  await enGrand(page, 'fixe');
  await page.keyboard.press('Escape');
  await auRepos(page);
  // Le plateau n'a jamais été démonté.
  await expect(page.locator('.gl-board-image')).toHaveAttribute('data-temoin', 'oui');

  await page.getByRole('button', { name: 'Agrandir la carte' }).click();
  await enGrand(page, 'fixe');
  expect(erreurs).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Lancer les dés' })).toBeVisible({
    timeout: 40_000,
  });
  await auRepos(page);
  // WebKit nomme ainsi une requête du temps réel que le rechargement vient de couper.
  expect(erreurs.filter((e) => !/socket\.io.*access control checks/s.test(e))).toEqual([]);
  await context.close();
});

test('le déplacement et la fouille se jouent en grand, puis le plateau revient', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const { context, page, erreurs, lancer } = await ouvrir(browser, request);
  await cadre(page).evaluate((b) => {
    b.querySelector('.gl-board-image').dataset.temoin = 'oui';
  });
  await lancer();
  await enGrand(page, 'deplacement');
  const fouiller = page.locator('button[data-geste="fouiller"]');
  await expect(fouiller).toBeVisible({ timeout: 30_000 });

  // Aucun geste retenu : la fouille s'arme pendant que le plateau est encore en grand.
  await fouiller.click();
  await enGrand(page, 'fouille');
  await expect(page.getByRole('button', { name: 'Arrêter de fouiller' })).toBeVisible();
  await expect(page.locator('.gl-projection__banner .gl-tour-sablier')).toBeVisible();
  await expect(page.locator('.gl-projection__indices li').first()).toBeVisible();
  await auxQuatreTailles(page, 'fouille');
  for (const { nom, width, height } of TAILLES) {
    await page.setViewportSize({ width, height });
    const coupe = () =>
      page.evaluate(() =>
        ['.gl-projection__indices', '.gl-projection__banner']
          .map((s) => document.querySelector(s))
          .filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className),
      );
    await expect.poll(coupe, { message: `${nom} : indices et bandeau entiers` }).toEqual([]);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await pose(page);

  // Le temps d'un double appui : le plateau armé ne fouille qu'ensuite.
  await page.waitForTimeout(1_100);
  // Le toucher part au serveur ; il fouille, il ne réduit pas.
  const boite = await cadre(page).boundingBox();
  const [reponse] = await Promise.all([
    page.waitForResponse(
      (r) => /\/chasse\/fouiller$/.test(r.url()) && r.request().method() === 'POST',
    ),
    page.mouse.click(boite.x + boite.width * 0.58, boite.y + boite.height * 0.1),
  ]);
  expect(reponse.ok(), await reponse.text()).toBeTruthy();
  await enGrand(page, 'fouille');
  await auRepos(page, 20_000);

  // Fixé d'un clic, puis une page à lire : la question rend la mise en page normale.
  await cadre(page).click({ position: { x: 500, y: 60 } });
  await enGrand(page, 'fixe');
  await page.locator('button[data-geste="lire"]').click();
  await page.getByTestId('gl-projection-page-a-lire').first().click();
  await auRepos(page);
  await expect(page.locator('.gl-board-image')).toHaveAttribute('data-temoin', 'oui');
  expect(erreurs).toEqual([]);
  await context.close();
});

test('mouvement réduit : le même grand plateau, sans animation', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const { context, page } = await ouvrir(browser, request, { reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__passages = 0;
    const animer = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.classList.contains('gl-projection__board')) window.__passages += 1;
      return animer.apply(this, args);
    };
  });
  await cadre(page).click({ position: { x: 500, y: 60 } });
  await enGrand(page, 'fixe');
  await expect.poll(() => part(page)).toBeGreaterThanOrEqual(PARTS['1366x768'].grand);
  await page.keyboard.press('Escape');
  await auRepos(page);
  expect(await page.evaluate(() => window.__passages)).toBe(0);
  await context.close();
});
