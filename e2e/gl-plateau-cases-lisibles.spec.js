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
  const image = boite(document.querySelector('.gl-board-fit-layer'));
  const fanion = document.querySelector('.gl-board-mascot__tissu--nom');
  const f = boite(fanion);
  return {
    nombre: cases.length,
    diametre: cases[0].d,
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

test('téléphone et tablette : cases séparées, nom d’équipe entier dans l’image', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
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
  const contexte = await browser.newContext({ viewport: ECRANS[0], hasTouch: true });
  const page = await contexte.newPage();
  await page.setExtraHTTPHeaders(GL);
  await servirPlateau(page);
  await page.route(`**/api/gl/games/${ctx.game.id}`, async (route) => {
    const reponse = await route.fetch();
    const corps = await reponse.json();
    corps.markers = (corps.markers || []).map((m, i) => ({
      ...m,
      x_pct: 12 + i * 4.6,
      y_pct: 45 + (i % 2) * 2,
    }));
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
  const verifier = async (nom) => {
    await expect
      .poll(async () => (await page.evaluate(mesurer)).recouvrement, { message: nom })
      .toBeLessThanOrEqual(RECOUVREMENT_MAX);
    const m = await page.evaluate(mesurer);
    expect(m.nombre, nom).toBeGreaterThan(5);
    expect(m.nom, nom).toBe(NOM);
    expect(m.dansLImage, `${nom} : le fanion reste dans l’image`).toBe(true);
    expect(m.touchersVoles, `${nom} : aucune case ne prend le toucher d’une autre`).toBe(0);
    return m;
  };
  for (const ecran of ECRANS) {
    await page.setViewportSize(ecran);
    await verifier(`${ecran.width} × ${ecran.height}`);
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
