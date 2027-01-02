const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Audit d'interface du 30/12/2026 (B3, B7) — le plateau d'un élève sur téléphone, sur tablette
// debout et couchée : deux cases voisines ne se recouvrent pas, chacune reçoit son toucher, le nom
// de l'équipe se lit en entier sur son fanion sans sortir de l'image. Les cases sont resserrées
// dans la réponse servie (4,6 % de la largeur, comme au monde 1), sans toucher à la base.

const GL = { 'X-Foretmap-Product': 'gl' };
const NOM = 'Les Lanternes de mousse';
/** L'image d'une pierre dépasse sa pierre de 6 % : 8 % d'image au plus, donc 2 % de pierre. */
const RECOUVREMENT_MAX = 0.08;
const ECRANS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];

function mesurer() {
  const boite = (el) => el.getBoundingClientRect();
  const cases = [...document.querySelectorAll('.gl-board-marker')].map((el) => {
    const r = boite(el);
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    return { el, x, y, d: r.width };
  });
  let recouvrement = 0;
  cases.forEach((a, i) =>
    cases.slice(i + 1).forEach((b) => {
      const ecart = Math.hypot(a.x - b.x, a.y - b.y);
      recouvrement = Math.max(recouvrement, 1 - ecart / ((a.d + b.d) / 2));
    }),
  );
  // L'écart médian entre cases voisines, à l'écran.
  const ecarts = cases
    .map((a) =>
      Math.min(...cases.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))),
    )
    .sort((a, b) => a - b);
  const image = boite(document.querySelector('.gl-board-fit-layer'));
  const fanion = document.querySelector('.gl-board-mascot__tissu--nom');
  const f = boite(fanion);
  return {
    nombre: cases.length,
    diametre: cases[0].d,
    partDeLEcart: cases[0].d / ecarts[Math.floor(ecarts.length / 2)],
    largeurDuPlateau: image.width,
    recouvrement,
    nom: fanion.textContent,
    dansLImage:
      f.left >= image.left - 1 &&
      f.right <= image.right + 1 &&
      f.top >= image.top - 1 &&
      f.bottom <= image.bottom + 1,
    // Les cases que rien d'autre ne couvre (pion, fanion) reçoivent leur propre toucher.
    touchersVoles: cases.filter(({ el, x, y }) => {
      const touche = document.elementFromPoint(x, y)?.closest('.gl-board-marker');
      return touche && touche !== el;
    }).length,
  };
}

/** Une partie « Tenir » table de jeu, et la page d'un joueur dont les cases sont replacées. */
async function ouvrirLePlateau({ browser, request, viewport, placer, reglagesCarte = null }) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
  const [joueur] = ctx.players;
  await db.execute('UPDATE gl_teams SET name = ? WHERE id = ?', [NOM, joueur.teamId]);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  for (const cle of ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']) {
    const res = await request.put(`/api/gl/admin/settings/${cle}`, {
      headers: prof,
      data: { value: true },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const contexte = await browser.newContext({ viewport, hasTouch: true });
  const page = await contexte.newPage();
  await page.setExtraHTTPHeaders(GL);
  await servirPlateau(page);
  if (reglagesCarte) {
    // Réglages de carte changés dans la réponse servie : rien n'est écrit en base.
    await page.route('**/api/settings/public', async (route) => {
      const reponse = await route.fetch();
      const corps = await reponse.json();
      corps.settings = { ...corps.settings, map: { ...corps.settings?.map, ...reglagesCarte } };
      await route.fulfill({ response: reponse, json: corps });
    });
  }
  await page.route(`**/api/gl/games/${ctx.game.id}`, async (route) => {
    const reponse = await route.fetch();
    const corps = await reponse.json();
    corps.markers = (corps.markers || []).map((m, i) => ({ ...m, ...placer(i) }));
    await route.fulfill({ response: reponse, json: corps });
  });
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
  await expect(page.locator('.gl-board-marker--grave').first()).toBeVisible({ timeout: 30_000 });
  return { contexte, page };
}

test('téléphone et tablette : cases séparées, nom d’équipe entier dans l’image', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { contexte, page } = await ouvrirLePlateau({
    browser,
    request,
    viewport: ECRANS[0],
    placer: (i) => ({ x_pct: 12 + i * 4.6, y_pct: 45 + (i % 2) * 2 }),
  });
  // `toPass` : après un redimensionnement, le pion et son fanion se replacent en un instant.
  const verifier = async (nom) => {
    let m;
    await expect(async () => {
      m = await page.evaluate(mesurer);
      expect(m.recouvrement, nom).toBeLessThanOrEqual(RECOUVREMENT_MAX);
      expect(m.nombre, nom).toBeGreaterThan(5);
      expect(m.nom, nom).toBe(NOM);
      expect(m.dansLImage, `${nom} : le fanion reste dans l’image`).toBe(true);
      expect(m.touchersVoles, `${nom} : aucune case ne prend le toucher d’une autre`).toBe(0);
    }).toPass({ timeout: 15_000 });
    return m;
  };
  let largeur = 0;
  for (const ecran of ECRANS) {
    await page.setViewportSize(ecran);
    // Le plateau se redimensionne après la fenêtre : mesurer avant, ce serait relire l'écran d'avant.
    await expect
      .poll(async () => (await page.evaluate(mesurer)).largeurDuPlateau, { timeout: 15_000 })
      .not.toBe(largeur);
    largeur = (await verifier(`${ecran.width} × ${ecran.height}`)).largeurDuPlateau;
  }

  // Le zoom agrandit l'écart et les cases ensemble.
  const avant = await page.evaluate(mesurer);
  await page.locator('.gl-board').hover({ position: { x: 60, y: 150 }, force: true });
  await page.mouse.wheel(0, -600);
  await expect
    .poll(async () => (await page.evaluate(mesurer)).diametre)
    .toBeGreaterThan(avant.diametre * 1.2);
  expect((await page.evaluate(mesurer)).recouvrement).toBeLessThanOrEqual(RECOUVREMENT_MAX);
  await contexte.close();
});

test('cases espacées et repères réglés petits : la case garde l’écart, pas la police', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { contexte, page } = await ouvrirLePlateau({
    browser,
    request,
    viewport: { width: 1920, height: 1080 },
    // Une grille large : l'écart entre deux cases dépasse de loin 2,6 fois la police des repères.
    placer: (i) => ({ x_pct: 8 + (i % 10) * 9, y_pct: 15 + Math.floor(i / 10) * 20 }),
    reglagesCarte: { overlay_emoji_size_percent: 50 },
  });
  // La pierre remplit l'écart (image 6 % plus large que lui).
  await expect.poll(async () => (await page.evaluate(mesurer)).partDeLEcart).toBeGreaterThan(0.98);
  const m = await page.evaluate(mesurer);
  expect(m.partDeLEcart).toBeLessThanOrEqual(1.09);
  expect(m.recouvrement).toBeLessThanOrEqual(RECOUVREMENT_MAX);
  await contexte.close();
});
