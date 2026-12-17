const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « projection », lot allege-2 (`DEC-155`) : la tablette charge à la demande ce qui
// ne sert pas au premier écran. Rien ne doit changer à l'écran. Ce relevé capture la tablette
// d'équipe (premier écran, fouille, question de zone, question de case), « Mon sac », le Marché,
// la projection et la console du prof, pour comparer un build « avant » et un build « après » ;
// il mesure aussi, sur un réseau bridé (Wi-Fi faible), le JS reçu et le temps jusqu'au plateau,
// et le délai d'apparition de la question de case.
// Hors suite : `GL_ALLEGE2_PHASE=avant|apres npx playwright test e2e/gl-allege-2-captures.spec.js`.

const PHASE = process.env.GL_ALLEGE2_PHASE || '';
const CAPTURES = path.join('docs/captures/gl-projection/allege-2', PHASE || 'x');
const MESURES = process.env.GL_ALLEGE2_MESURES || '';
const GL = { 'X-Foretmap-Product': 'gl' };
const TABLETTE = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
];
const PROJECTION = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
const TELEPHONE = { width: 390, height: 844 };
/** Wi-Fi faible : 4 Mbit/s descendants, 60 ms de latence. */
const RESEAU_BRIDE = {
  offline: false,
  latency: 60,
  downloadThroughput: (4 * 1024 * 1024) / 8,
  uploadThroughput: (2 * 1024 * 1024) / 8,
};

const mesures = {};

async function capturer(page, nom, formats) {
  for (const format of formats) {
    await page.setViewportSize(format);
    await page.waitForTimeout(600);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.png`),
      animations: 'disabled',
    });
  }
}

async function nouvellePage(browser, viewport = TABLETTE[0]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible */
    }
  });
  await servirPlateau(page);
  return { context, page };
}

/** Recharge la page jusqu'à ce que l'attente passe (le temps réel peut tarder sous charge). */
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

test.describe('G&L — allege-2 : écrans identiques avant / après, tablette plus légère', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_ALLEGE2_PHASE)');

  test('tablette, Mon sac, Marché, projection, console', async ({ browser, request }) => {
    test.setTimeout(420_000);
    fs.mkdirSync(CAPTURES, { recursive: true });

    // --- Une partie « Tenir à deux » -----------------------------------------------------------
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (p) => `/api/gl/games/${gameId}${p}`;
    const poster = async (p, data = {}) => {
      const res = await request.post(api(p), { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.voyageur_enabled',
      'modules.table_de_jeu_enabled',
    ]) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');

    // --- Tablette d'équipe par le lien de classe ---------------------------------------------
    const lienRes = await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof });
    expect(lienRes.ok(), await lienRes.text()).toBeTruthy();
    const lien = await lienRes.json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await nouvellePage(browser);
    const page = tablette.page;
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // Mesure sur réseau bridé, cache vidé : JS reçu et temps jusqu'au plateau.
    const cdp = await tablette.context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', RESEAU_BRIDE);
    const recu = { js: 0, fichiers: 0 };
    const tailles = new Map();
    const departs = new Map();
    let plateauVu = false;
    const apresLePlateau = [];
    cdp.on('Network.requestWillBeSent', (e) => {
      departs.set(e.requestId, { t: e.timestamp, apres: plateauVu });
    });
    cdp.on('Network.responseReceived', (e) => {
      if (/\.js(\?|$)/.test(e.response.url)) tailles.set(e.requestId, e.response.url);
    });
    cdp.on('Network.loadingFinished', (e) => {
      if (tailles.has(e.requestId)) {
        recu.js += e.encodedDataLength;
        recu.fichiers += 1;
        const depart = departs.get(e.requestId);
        if (depart?.apres) {
          // Un morceau préchargé au repos : combien de temps une ouverture « à froid » l'attendrait.
          apresLePlateau.push({
            fichier: tailles.get(e.requestId).split('/').pop(),
            ko: Math.round(e.encodedDataLength / 102.4) / 10,
            ms: Math.round((e.timestamp - depart.t) * 1000),
          });
        }
      }
    });
    const debut = Date.now();
    await page.reload();
    await expect(page.getByTestId('gl-tenir-plateau')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 90_000 });
    mesures.plateauMs = Date.now() - debut;
    plateauVu = true;
    mesures.jsRecuAvantPlateauKo = Math.round(recu.js / 102.4) / 10;
    mesures.jsFichiersAvantPlateau = recu.fichiers;
    // Le préchargement au repos : ce qui arrive ensuite, sans bloquer l'écran.
    await page.waitForTimeout(8_000);
    mesures.jsRecuApresRepos8sKo = Math.round(recu.js / 102.4) / 10;
    mesures.morceauxPrechargesAuRepos = apresLePlateau;
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });

    const moment = page.getByTestId('gl-tenir-moment');
    const plateau = page.getByTestId('gl-tenir-plateau');
    await attendre(page, (timeout) =>
      expect(moment).toHaveAttribute('data-etat', 'geste', { timeout }),
    );
    await capturer(page, 'tablette-premier-ecran', TABLETTE);

    // --- La fouille, puis la question de zone (cz-p1-01, au point 0,35 ; 0,30) ----------------
    await page.setViewportSize(TABLETTE[0]);
    await page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]').click();
    await expect(plateau).toHaveClass(/is-fouille/);
    await capturer(page, 'tablette-fouille', TABLETTE);
    await page.setViewportSize(TABLETTE[0]);
    const image = await plateau.locator('.gl-board-fit-layer img').first().boundingBox();
    await page.mouse.click(image.x + image.width * 0.35, image.y + image.height * 0.3);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await capturer(page, 'tablette-question-zone', TABLETTE);
    await page.setViewportSize(TABLETTE[0]);
    const carte = page.getByTestId('gl-tenir-question');
    await carte.locator('input[type="radio"]').first().check();
    await carte.locator('.gl-tenir-question__actions button').first().click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    if ((await moment.getAttribute('data-etat')) === 'retour') {
      await page.getByTestId('gl-tenir-continuer').click();
    }

    // --- La question de case : la fenêtre du plateau, à l'arrivée sur la case ------------------
    const tour = await (await request.get(api('/tenir/tour'), { headers: prof })).json();
    const aVenir = tour.teams.find((t) => t.id === Number(gnomes.id))?.casesAVenir || [];
    const rang = aVenir.findIndex((c) => ['question', 'quiz'].includes(c.eventType));
    expect(rang, 'une case question dans les six cases à venir').toBeGreaterThanOrEqual(0);
    const lance = Date.now();
    await poster('/tenir/lancer', {
      mode: 'libre',
      teamId: gnomes.id,
      cases: rang + 1,
      motif: 'allege-2 (e2e)',
    });
    const fenetre = page.locator('.gl-qcm-popover');
    await expect(async () => {
      if (!(await fenetre.isVisible())) {
        const repondre = page.locator('[data-geste="repondre"]');
        if (await repondre.isVisible()) await repondre.click();
      }
      await expect(
        page.locator('.gl-qcm-popover, [data-testid="gl-tenir-question"]').first(),
      ).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 60_000 });
    mesures.questionCaseMs = Date.now() - lance;
    mesures.questionCaseFenetre = await fenetre.isVisible();
    await capturer(page, 'tablette-question-case', TABLETTE);
    await tablette.context.close();

    // --- Projection en lecture seule ---------------------------------------------------------
    const jetonProjection = await poster('/projection-token');
    const projection = await nouvellePage(browser, PROJECTION[0]);
    await projection.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    await expect(projection.page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
    await expect(projection.page.getByTestId('gl-projection-tour')).toBeVisible();
    await capturer(projection.page, 'projection', PROJECTION);
    await projection.context.close();

    // --- Console du prof, sur « Jouer le tour » ----------------------------------------------
    const console_ = await nouvellePage(browser, TABLETTE[1]);
    await mountGlSession(console_.page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await console_.page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    await expect(console_.page.getByTestId('gl-tour-screen')).toBeVisible();
    await capturer(console_.page, 'console-prof', [TABLETTE[1]]);
    await console_.context.close();

    // --- « Mon sac » et le Marché d'un élève ---------------------------------------------------
    const eleve = ctx.players[0];
    const sac = await nouvellePage(browser);
    await mountGlSession(sac.page, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: Number(eleve.teamId),
      },
      tab: 'seuil',
    });
    await expect(sac.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
    await sac.page.getByRole('tab', { name: 'Mon sac' }).click();
    await expect(sac.page.getByTestId('gl-seuil')).toBeVisible({ timeout: 30_000 });
    await capturer(sac.page, 'mon-sac', [TABLETTE[0], TELEPHONE]);
    await sac.page.setViewportSize(TABLETTE[0]);
    await sac.page.getByRole('tab', { name: /La caravane/i }).click();
    await sac.page.getByRole('tab', { name: 'Le Marché' }).click();
    await expect(sac.page.getByRole('button', { name: 'Le Comptoir' })).toBeVisible({
      timeout: 30_000,
    });
    await capturer(sac.page, 'marche', [TABLETTE[0], TELEPHONE]);
    await sac.context.close();

    if (MESURES) {
      fs.mkdirSync(MESURES, { recursive: true });
      fs.writeFileSync(path.join(MESURES, `${PHASE}.json`), JSON.stringify(mesures, null, 2));
    }
    console.log(`[allege-2] ${PHASE} ${JSON.stringify(mesures)}`);
  });
});
