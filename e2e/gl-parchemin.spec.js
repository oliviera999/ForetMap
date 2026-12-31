const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { passerLeRecit } = require('./fixtures/gl-recit.fixture');

// Le parchemin (docs/GL_TABLE_DE_JEU.md, § 13) : une fouille qui trouve laisse d'abord jouer
// l'oiseau, puis la question se déroule, l'énoncé avant les réponses ; la carte de fin de tour se
// déroule aussi. Un toucher montre la suite, un écran rechargé ne rejoue rien.

const GL = { 'X-Foretmap-Product': 'gl' };
/** Au milieu de la zone d'exemple cz-p1-01. */
const ZONE = { x: 0.35, y: 0.3 };

async function preparer(page) {
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    localStorage.setItem('gl_intro_seen', '1');
    // Ce que l'écran montre, image par image : l'oiseau, la question, le dépliage.
    window.__scene = [];
    const relever = () => {
      const question = document.querySelector('[data-testid="gl-tenir-question"]');
      const carte = document.querySelector('[data-testid="gl-projection-accroche"]');
      window.__scene.push({
        t: performance.now(),
        oiseau: document.querySelector('[data-testid="gl-kraa"]')?.dataset.phase || '',
        rouleau: Boolean(document.querySelector('[data-testid="gl-rouleau-trouve"]')),
        question: Boolean(question),
        carte: Boolean(carte),
        baguette: Boolean(document.querySelector('.gl-parchemin__rouleau')),
      });
      requestAnimationFrame(relever);
    };
    requestAnimationFrame(relever);
  });
  await servirPlateau(page);
  await passerLeRecit(page);
}

/** Une partie au tour 1, en jeu : l'équipe active a joué ses dés, il lui reste à fouiller. */
async function monter(request, surface) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  const id = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const appeler = async (methode, url, data = {}) => {
    const res = await request[methode](url, { headers: prof, data });
    expect(res.ok(), `${url} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const poster = (chemin, data) => appeler('post', `/api/gl/games/${id}${chemin}`, data);
  for (const [cle, value] of [
    ['gameplay.tenir_enabled', true],
    ['modules.table_de_jeu_enabled', true],
    ['gameplay.tenir_delai_debat_secondes', 0],
  ]) {
    await appeler('put', `/api/gl/admin/settings/${cle}`, { value });
  }
  await appeler('put', `/api/gl/games/${id}/tenir/profil`, {
    profil: 'complet',
    overrides: {
      surface,
      des_mode: 'physique',
      peripeties: false,
      vent: false,
      chapardeur: false,
    },
  });
  // 1 + 1 depuis la case 1 : l'Étape, une case sans question.
  await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
    ctx.markers[1].id,
    id,
  ]);
  await poster('/tenir/tour/ouvrir');
  await poster('/tenir/tour/phase', { phase: 'jeu' });
  const tour = await (
    await request.get(`/api/gl/games/${id}/tenir/tour`, { headers: prof })
  ).json();
  const equipe = Number(tour.round.equipeActiveId) || Number(ctx.teams[0].id);
  await poster('/tenir/lancer', { mode: 'physique', teamId: equipe, faces: [1, 1] });
  return { ctx, prof, poster, equipe };
}

async function toucherLaZone(page, plateau) {
  const image = await plateau.locator('.gl-board-fit-layer img').first().boundingBox();
  await page.evaluate(() => {
    window.__scene = [];
  });
  await page.mouse.click(image.x + image.width * ZONE.x, image.y + image.height * ZONE.y);
}

/** L'oiseau a volé et creusé, le rouleau est sorti, et rien de cela sous une question. */
async function verifierLOrdre(page) {
  const releve = await page.evaluate(() => window.__scene);
  const quand = (vrai) => releve.find(vrai)?.t;
  const vol = quand((i) => i.oiseau === 'vol');
  const pose = quand((i) => i.oiseau === 'pose');
  const rouleau = quand((i) => i.rouleau);
  const question = quand((i) => i.question);
  expect(vol).toBeLessThan(pose);
  expect(pose).toBeLessThan(rouleau);
  expect(rouleau).toBeLessThan(question);
  expect(question - vol).toBeGreaterThan(1500);
  expect(releve.some((i) => i.question && i.rouleau)).toBe(false);
}

const baguette = (page) => page.locator('.gl-parchemin__rouleau');

test('tablette : l’oiseau d’abord, puis la question se déroule ; rechargée, rien ne se rejoue', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { ctx, prof, poster, equipe } = await monter(request, 'tablette');
  const lien = await (
    await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
  ).json();
  const context = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await preparer(page);
  const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
  await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
  await page.getByTestId(`gl-class-link-team-${equipe}`).click();
  await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
  await poster('/tenir/sessions/accepter-tout');
  const fouiller = page.locator('[data-geste="fouiller"]').first();
  await expect(fouiller).toBeVisible({ timeout: 30_000 });
  await fouiller.click();
  await page.waitForTimeout(900);
  await toucherLaZone(page, page.getByTestId('gl-tenir-plateau'));

  await expect(page.getByTestId('gl-tenir-trouvaille')).toHaveText('Une page dort ici.');
  const question = page.getByTestId('gl-tenir-question');
  await expect(question).toHaveClass(/is-en-depliage/);
  // Roulée, elle ne montre pas encore sa dernière réponse ; dépliée, tout se touche.
  await expect(baguette(page)).toHaveCount(1);
  // Un doigt posé là où « Fermer » se cache encore : il déplie tout, il ne ferme pas la question.
  const cache = await question.getByRole('button', { name: 'Fermer' }).boundingBox();
  await page.touchscreen.tap(cache.x + cache.width / 2, cache.y + cache.height / 2);
  await expect(question).not.toHaveClass(/is-en-depliage/, { timeout: 500 });
  await verifierLOrdre(page);
  await page.waitForTimeout(300);
  await expect(question).toBeVisible();
  await expect(baguette(page)).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/corbeau|kraa/i);

  // Rechargée : l'oiseau est déjà posé, rien ne se rejoue.
  await page.reload();
  await expect(page.getByTestId('gl-kraa')).toHaveAttribute('data-phase', 'perche', {
    timeout: 30_000,
  });
  await page.waitForTimeout(1_500);
  const releve = await page.evaluate(() => window.__scene);
  expect(releve.some((i) => i.rouleau || i.baguette || i.oiseau === 'vol')).toBe(false);
  await context.close();
});

test('tableau : la même scène, un toucher la passe ; la carte de fin de tour se déroule, puis se renroule', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { ctx, poster } = await monter(request, 'tableau');
  const jeton = await poster('/projection-token');
  const lien = jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const mj = await context.newPage();
  await preparer(mj);
  await mountGlSession(mj, {
    token: ctx.adminToken,
    auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
    tab: 'mj',
  });
  await expect(mj.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
  const page = await context.newPage();
  await preparer(page);
  await page.goto(lien);
  const commande = page.getByTestId('gl-projection-commande');
  const plateau = page.getByTestId('gl-projection-board');
  const fouiller = commande.locator('[data-geste="fouiller"]');
  await expect(fouiller).toBeVisible({ timeout: 30_000 });
  await fouiller.click();
  await expect(plateau).toHaveAttribute('data-armee', 'fouille');
  // Le temps d'un double appui : le plateau armé ne fouille qu'ensuite.
  await page.waitForTimeout(1_100);
  await toucherLaZone(page, plateau);

  // L'oiseau vole sur un plateau net ; un toucher ouvre la question, un second la déplie.
  await expect(commande).toHaveAttribute('data-geste', 'trouvaille');
  await expect(plateau).not.toHaveClass(/is-question-ouverte/);
  await page.waitForTimeout(700);
  await page.mouse.click(5, 700);
  const question = commande.getByTestId('gl-tenir-question');
  await expect(question).toBeVisible({ timeout: 500 });
  await page.mouse.click(5, 700);
  await expect(question).not.toHaveClass(/is-en-depliage/, { timeout: 500 });
  await question.getByRole('button', { name: 'Fermer' }).click();
  await expect(question).toHaveCount(0);

  // La fin du tour : le plateau s'efface, la carte se déroule.
  await poster('/tenir/tour/phase', { phase: 'souffle', dort: true });
  await expect(page.getByTestId('gl-projection-geste-prof')).toContainText('Clore le tour', {
    timeout: 20_000,
  });
  await page.evaluate(() => {
    window.__scene = [];
  });
  await poster('/tenir/tour/phase', { phase: 'clos' });
  const carte = page.getByTestId('gl-projection-accroche');
  await expect(carte).toBeVisible({ timeout: 20_000 });
  await expect(baguette(page)).toHaveCount(0, { timeout: 5_000 });
  expect(await page.evaluate(() => window.__scene.some((i) => i.carte && i.baguette))).toBe(true);
  await page.getByRole('button', { name: 'Voir le plateau' }).click();
  await expect(carte).toHaveCount(0);
  await expect(plateau).toBeVisible();

  // Rechargée après la clôture : la carte est là, sans scène.
  await page.reload();
  await expect(carte).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__scene.some((i) => i.baguette))).toBe(false);
  await context.close();
});
