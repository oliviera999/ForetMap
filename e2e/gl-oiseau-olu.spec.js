const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// L'oiseau témoin garde le même personnage du départ à l'arrivée (jamais un dessin de repli), et
// ses pattes se posent sur le point fouillé ; le médaillon d'Olu revient seul quand l'index de la
// médiathèque a manqué au chargement. Le pack et le médaillon sont des dessins servis par le test.

const GL = { 'X-Foretmap-Product': 'gl' };
const ETATS = ['idle', 'running', 'idle_side', 'search', 'happy_jump', 'dig'];
const images = (etat) => Array.from({ length: 8 }, (_, i) => `/e2e-oiseau/kv_${etat}_0${i}.png`);
const PACK = {
  id: 'srv-e2e-oiseau',
  label: 'Pack témoin',
  source: 'foretmap',
  renderer: 'sprite_cut',
  fallbackSilhouette: 'tanBird',
  spriteCut: {
    frameWidth: 256,
    frameHeight: 256,
    pixelated: false,
    displayScale: 1,
    stateFrames: Object.fromEntries(ETATS.map((e) => [e, { srcs: images(e), fps: 8 }])),
  },
};
const dessin = (couleur) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><circle cx="128" cy="128" r="110" fill="${couleur}"/></svg>`;

test('projection : l’oiseau vole sans dessin de repli, le médaillon d’Olu revient seul', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const appeler = async (methode, url, data = {}) => {
    const res = await request[methode](url, { headers: prof, data });
    expect(res.ok(), `${url} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const partie = `/api/gl/games/${ctx.game.id}`;
  for (const cle of ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']) {
    await appeler('put', `/api/gl/admin/settings/${cle}`, { value: true });
  }
  await appeler('put', `${partie}/tenir/profil`, {
    profil: 'complet',
    overrides: { surface: 'tableau', des_mode: 'serveur' },
  });
  await appeler('post', `${partie}/tenir/tour/ouvrir`);
  await appeler('post', `${partie}/tenir/tour/phase`, { phase: 'jeu' });
  const jeton = await appeler('post', `${partie}/projection-token`);
  const equipe = ctx.teams.find((t) => t.type === 'gnome');
  // Une sonde à jouer ce tour, comme après une bonne réponse de case.
  await db.execute(
    `INSERT INTO gl_game_tenir_effets
       (game_id, round_number, kind, team_id, payload_json, created_at)
     VALUES (?, 1, 'sonde', ?, '{}', NOW())`,
    [ctx.game.id, equipe.id],
  );

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    extraHTTPHeaders: GL,
  });
  const page = await context.newPage();
  await servirPlateau(page);
  await page.route('**/api/gl/mascots/affichage', (r) =>
    r.fulfill({ json: { mascots: [], temoin: PACK } }),
  );
  await page.route('**/e2e-oiseau/*', (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: dessin('#223') }),
  );
  await page.route('**/uploads/e2e-olu.svg', (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: dessin('#c60') }),
  );
  let demandes = 0;
  await page.route('**/uploads/media-library/_keys.json', (r) => {
    demandes += 1;
    if (demandes === 1) return r.fulfill({ status: 503, body: '' });
    return r.fulfill({ json: { olu_portrait: { relativePath: 'e2e-olu.svg' } } });
  });
  // La bêtise du jour, pour qu'Olu parle dès l'ouverture.
  await page.route(/\/tenir\/tour(\?.*)?$/, async (r) => {
    const reponse = await r.fetch();
    const json = await reponse.json();
    if (json.round) {
      json.round.oluErreur = { id: 1, texte: 'Les champignons sont des plantes.' };
    }
    await r.fulfill({ response: reponse, json });
  });
  await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);

  // --- Le médaillon : absent de l'index au premier essai, peint au second, sans recharger.
  const medaillon = page.getByTestId('gl-olu-medaillon');
  await expect(medaillon.locator('img[src$="/uploads/e2e-olu.svg"]')).toBeVisible({
    timeout: 20_000,
  });
  await expect(medaillon).not.toHaveAttribute('data-repli', 'true');
  expect((await medaillon.boundingBox()).width).toBeGreaterThan(60);

  // --- L'oiseau : chaque image du vol montre le personnage du pack, et rien d'autre.
  await expect(page.getByTestId('gl-kraa-coulisse')).toHaveCount(1);
  await page.evaluate(() => {
    window.__vol = [];
    const relever = () => {
      const o = document.querySelector('[data-testid="gl-kraa"]');
      if (o) {
        window.__vol.push({
          phase: o.dataset.phase,
          sens: o.dataset.sens,
          personnage: Boolean(o.querySelector('img')?.naturalWidth),
          repli: [...o.querySelectorAll('svg')].some((s) => s.getBoundingClientRect().width > 0),
        });
      }
      requestAnimationFrame(relever);
    };
    relever();
  });
  const oiseau = page.getByTestId('gl-kraa');
  const plateau = page.locator('.gl-board-fit-layer').first();
  for (const { x, y, sonde, sens } of [
    { x: 0.7, y: 0.6, sonde: false, sens: 'droite' },
    { x: 0.25, y: 0.75, sonde: true, sens: 'gauche' },
  ]) {
    await page.evaluate(() => {
      window.__vol = [];
    });
    await appeler('post', `${partie}/chasse/fouiller`, { teamId: equipe.id, x, y, sonde });
    await expect(oiseau).toHaveAttribute('data-phase', 'vol', { timeout: 15_000 });
    await expect(oiseau).toHaveAttribute('data-phase', 'perche', { timeout: 10_000 });
    const releve = (await page.evaluate(() => window.__vol)).filter((i) => i.phase === 'vol');
    expect(releve.length).toBeGreaterThan(3);
    expect(releve.every((i) => i.personnage && !i.repli && i.sens === sens)).toBe(true);
    // Posé : ses pattes sur le point fouillé.
    const [o, p] = [await oiseau.boundingBox(), await plateau.boundingBox()];
    expect(Math.abs(o.x + o.width / 2 - (p.x + x * p.width))).toBeLessThan(4);
    expect(Math.abs(o.y + o.height * 0.96 - (p.y + y * p.height))).toBeLessThan(4);
  }

  // --- Une fouille au ras du haut : il se pose plus bas, sa tête ne sort pas de la carte.
  await appeler('post', `${partie}/chasse/fouiller`, { teamId: equipe.id, x: 0.5, y: 0.12 });
  await expect(oiseau).toHaveAttribute('data-phase', 'vol', { timeout: 15_000 });
  await expect(oiseau).toHaveAttribute('data-phase', 'perche', { timeout: 10_000 });
  const cadre = await page.locator('.gl-board').first().boundingBox();
  const enHaut = await oiseau.boundingBox();
  expect(enHaut.y).toBeGreaterThanOrEqual(cadre.y - 1);
  await expect(page.locator('body')).not.toContainText(/corbeau|kraa/i);
  await context.close();
});
