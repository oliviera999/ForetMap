const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const {
  createTenirGame,
  ensureFeuillet,
  importExempleChasse,
} = require('../tests/helpers/glTenirFixtures');
const { runImports } = require('../scripts/gl-import-tenir');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « pages », lot recit-1 (DEC-167, DEC-170, DEC-186) : le récit en planches à la
// projection (d'abord 1024 × 768 et 1280 × 800), la phrase gardée, la légende des jetons, la ligne
// du camp, et « Le récit » d'un compte.
//
// Aucune scène n'est versionnée : on en sert d'essai (1536 × 1024, un liseré au bord pour voir
// qu'elles ne sont pas rognées). Le texte des deux pages est celui du corpus.
// Captures : docs/captures/gl-pages/recit-1/apres/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-pages/recit-1/apres';
const TAILLES = [
  [1024, 768],
  [1280, 800],
  [1280, 720],
  [1920, 1080],
];
const CORPUS = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json'),
    'utf8',
  ),
).tables.gl_lore_feuillets;
const PLANCHES = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'recit-planches.json'), 'utf8'),
).planches;

const SCENE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024" viewBox="0 0 1536 1024">
  <defs><linearGradient id="c" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e9a45c"/><stop offset="1" stop-color="#f6dfae"/></linearGradient></defs>
  <rect width="1536" height="1024" fill="url(#c)"/>
  <circle cx="1130" cy="330" r="120" fill="#fbe9bd"/>
  <path d="M0 620 C 300 560 620 660 900 600 S 1380 560 1536 610 V1024 H0Z" fill="#c79a4b"/>
  <path d="M0 780 C 400 700 800 830 1536 740 V1024 H0Z" fill="#8c6a34"/>
  <path d="M330 760 V500 M330 560 L240 480 M330 540 L430 470" stroke="#4b3418" stroke-width="26" fill="none"/>
  <ellipse cx="330" cy="450" rx="250" ry="62" fill="#5e6b2c"/>
  <rect x="6" y="6" width="1524" height="1012" fill="none" stroke="#c0392b" stroke-width="12"/>
</svg>`;

async function servirScenes(page) {
  await servirPlateau(page);
  await page.route('**/uploads/media-library/_keys.json', async (route) => {
    const reponse = await route.fetch();
    const cles = await reponse.json().catch(() => ({}));
    for (const p of PLANCHES) {
      if (p.scene) cles[p.scene] = { relativePath: 'media-library/essai/scene.svg' };
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(cles) });
  });
  await page.route('**/uploads/media-library/essai/scene.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: SCENE_SVG }),
  );
}

async function semerPage(code) {
  await ensureFeuillet(code, 1, 'savane', { modeApparition: 'boite' });
  const ligne = CORPUS.rows.find((r) => r[0] === code);
  const lire = (champ) => ligne[CORPUS.columns.indexOf(champ)];
  await db.execute(
    'UPDATE gl_lore_feuillets SET titre = ?, incipit = ?, texte = ?, texte_accessible = ? WHERE feuillet_code = ?',
    [lire('titre'), lire('incipit'), lire('texte'), lire('texte_accessible'), code],
  );
}

async function capturer(page, nom, verifier = null) {
  for (const [width, height] of TAILLES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    if (verifier) await verifier(`${nom} ${width}×${height}`, { width, height });
    await page.screenshot({ path: `${CAPTURES}/${nom}-${width}x${height}.png` });
  }
  await page.setViewportSize({ width: 1024, height: 768 });
}

/** Une boîte tient dans l'écran. */
function dansLEcran(boite, ecran, quoi) {
  expect(boite, quoi).toBeTruthy();
  expect(boite.x, quoi).toBeGreaterThanOrEqual(-1);
  expect(boite.y, quoi).toBeGreaterThanOrEqual(-1);
  expect(boite.x + boite.width, quoi).toBeLessThanOrEqual(ecran.width + 1);
  expect(boite.y + boite.height, quoi).toBeLessThanOrEqual(ecran.height + 1);
}

test.describe('G&L — le récit en planches', () => {
  test('ouverture, « Montrer », phrase gardée, clôture, camp, « Le récit » du compte', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(CAPTURES, { recursive: true });
    for (const code of ['ep-IV-01', 'ep-IV-08']) await semerPage(code);
    // La base d'essai n'a les deux pages qu'à partir d'ici : le catalogue se relit.
    const [rapport] = await runImports(db, {
      fichier: 'recit-planches',
      dossier: path.join(__dirname, '..', 'data', 'gl', 'tenir'),
    });
    expect(rapport.errors).toEqual([]);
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
    const lireTour = async () => (await request.get(api('/tenir/tour'), { headers: prof })).json();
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

    // --- La projection, sans compte du prof ---------------------------------------------------
    const ouvrirProjection = async () => {
      const { token, url } = await poster('/projection-token');
      const contexte = await browser.newContext({ viewport: { width: 1024, height: 768 } });
      const page = await contexte.newPage();
      page.setDefaultTimeout(20_000);
      await page.setExtraHTTPHeaders(GL);
      await servirScenes(page);
      await page.goto(url || `/?projection=${encodeURIComponent(token)}`);
      await expect(page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
      return page;
    };
    const page = await ouvrirProjection();
    await poster('/tenir/tour/ouvrir');
    const recit = page.getByTestId('gl-recit');
    await expect(recit).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('gl-moment-fort')).toHaveCount(0);
    const suite = page.getByTestId('gl-recit-suite');
    const passer = page.getByTestId('gl-recit-passer');
    await expect(page.getByTestId('gl-recit-scene')).toHaveAttribute('data-image', 'oui');
    await capturer(page, 'projection-planche', async (quoi, ecran) => {
      const image = await page.locator('.gl-recit__image img').boundingBox();
      const texte = await page.locator('.gl-recit__texte').boundingBox();
      for (const [nom, cible] of Object.entries({ suite, passer })) {
        const boite = await cible.boundingBox();
        dansLEcran(boite, ecran, `${quoi} : ${nom}`);
        expect(boite.height, `${quoi} : ${nom}`).toBeGreaterThanOrEqual(48);
      }
      dansLEcran(image, ecran, `${quoi} : image`);
      dansLEcran(texte, ecran, `${quoi} : texte`);
      expect(texte.y, `${quoi} : le texte sous l'image`).toBeGreaterThanOrEqual(
        image.y + image.height,
      );
      // L'image reste la plus grande chose de l'écran.
      expect(image.height, quoi).toBeGreaterThan(ecran.height * 0.6);
    });
    await suite.click();
    await page.waitForTimeout(450);
    await page.keyboard.press('Space');
    await page.waitForTimeout(450);
    await page.keyboard.press('ArrowRight');
    const feuille = page.getByTestId('gl-recit-page');
    await expect(feuille).toContainText("L'arrivée");
    await capturer(page, 'projection-page', async (quoi, ecran) => {
      const mesure = await page.locator('.gl-recit__page-texte').evaluate((el) => ({
        deborde: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
        taille: parseFloat(getComputedStyle(el).fontSize),
      }));
      expect(mesure.deborde, `${quoi} : la page tient`).toBe(false);
      expect(mesure.taille, `${quoi} : lisible du fond`).toBeGreaterThanOrEqual(20);
      dansLEcran(await feuille.boundingBox(), ecran, quoi);
      dansLEcran(await suite.boundingBox(), ecran, quoi);
    });
    await suite.click();
    await expect(recit).toHaveCount(0);
    // Ensuite seulement, « Tour 1 ».
    await expect(page.getByTestId('gl-moment-fort')).toContainText('Tour 1');
    // Sans compte, rien n'est écrit ; l'appareil, lui, ne rejoue pas.
    expect((await lireTour()).recit).toEqual([{ moment: 'ouverture', montre: false, demandes: 0 }]);
    await page.reload();
    await expect(page.getByTestId('gl-projection-tour')).toContainText('Tour 1');
    await page.waitForTimeout(2_000);
    await expect(recit).toHaveCount(0);

    // --- La projection pilotée écrit ; « Montrer » rejoue partout ------------------------------
    const console_ = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const poste = await console_.newPage();
    poste.setDefaultTimeout(20_000);
    await servirScenes(poste);
    await mountGlSession(poste, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ Tenir' },
    });
    const jeton = await poster('/projection-token');
    const pilotee = await console_.newPage();
    pilotee.setDefaultTimeout(20_000);
    await pilotee.setExtraHTTPHeaders(GL);
    await servirScenes(pilotee);
    await pilotee.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    await expect(pilotee.getByTestId('gl-recit')).toBeVisible({ timeout: 30_000 });
    for (let i = 0; i < 4; i += 1) {
      await pilotee.getByTestId('gl-recit-suite').click();
      await pilotee.waitForTimeout(450);
    }
    await expect(pilotee.getByTestId('gl-recit')).toHaveCount(0);
    await expect(async () => {
      expect((await lireTour()).recit[0].montre).toBe(true);
    }).toPass({ timeout: 15_000 });
    await expect(page.getByTestId('gl-projection')).toBeVisible();
    await poster('/tenir/recit/ouverture/montrer');
    await expect(pilotee.getByTestId('gl-recit')).toBeVisible({ timeout: 30_000 });
    await pilotee.getByTestId('gl-recit-passer').click();
    await expect(pilotee.getByTestId('gl-recit')).toHaveCount(0);
    await console_.close();

    // --- Une phrase gardée par deux élèves, puis le tour 2 -------------------------------------
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await poster('/tenir/tour/phase', { phase: 'souffle' });
    await poster('/tenir/tour/phase', { phase: 'clos' });
    // Fin de tour : les jetons et leur légende, sur la carte.
    const suivante = await ouvrirProjection();
    await expect(suivante.getByTestId('gl-projection-legende')).toBeVisible({ timeout: 30_000 });
    await capturer(suivante, 'projection-cloture', async (quoi, ecran) => {
      dansLEcran(await suivante.getByTestId('gl-projection-legende').boundingBox(), ecran, quoi);
      dansLEcran(
        await suivante.getByTestId('gl-projection-voir-plateau').boundingBox(),
        ecran,
        quoi,
      );
    });
    for (const eleve of ctx.players.slice(0, 2)) {
      await db.execute(
        `INSERT INTO gl_player_feuillet_phrases (player_id, feuillet_code, game_id, phrase_index, phrase_texte)
         VALUES (?, 'ep-IV-01', ?, 4, 'Partout, des fils.')`,
        [eleve.id, gameId],
      );
    }
    await poster('/tenir/tour/ouvrir');
    await expect(suivante.getByTestId('gl-phrase-gardee')).toContainText('« Partout, des fils. »', {
      timeout: 30_000,
    });
    await capturer(suivante, 'projection-phrase-gardee');
    await suivante.getByTestId('gl-recit-suite').click();
    await expect(suivante.getByTestId('gl-moment-fort')).toContainText('Tour 2');

    // --- Le camp : une page offerte ------------------------------------------------------------
    await db.execute(
      `INSERT INTO gl_game_feuillet_states (game_id, team_id, feuillet_code, status, discovered_source, offerte_at, offerte_par_team_id, created_at, updated_at)
       VALUES (?, ?, 'ep-IV-08', 'discovered', 'espece', NOW(), ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE offerte_at = NOW(), offerte_par_team_id = VALUES(offerte_par_team_id)`,
      [gameId, ctx.teams[0].id, ctx.teams[0].id],
    );
    await poster('/end');
    const camp = await ouvrirProjection();
    await expect(camp.getByTestId('gl-recit')).toBeVisible({ timeout: 30_000 });
    await camp.getByTestId('gl-recit-passer').click();
    await expect(camp.getByTestId('gl-projection-pages-offertes')).toHaveText(
      `Pages offertes à la caravane : « Allez », par ${ctx.teams[0].name}.`,
      { timeout: 30_000 },
    );
    await capturer(camp, 'projection-camp', async (quoi, ecran) => {
      dansLEcran(await camp.getByTestId('gl-projection-pages-offertes').boundingBox(), ecran, quoi);
    });

    // --- « Le récit » d'un compte ---------------------------------------------------------------
    const eleve = ctx.players[0];
    const maison = await (await browser.newContext()).newPage();
    maison.setDefaultTimeout(20_000);
    await servirScenes(maison);
    await maison.setViewportSize({ width: 1280, height: 800 });
    await mountGlSession(maison, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: eleve.teamId,
      },
      tab: 'history',
    });
    const liste = maison.getByTestId('gl-recit-liste');
    await expect(liste).toBeVisible({ timeout: 30_000 });
    await expect(liste.locator('section')).toHaveCount(3);
    await expect(maison.getByRole('button', { name: /J['’]ai lu/ })).toHaveCount(0);
    for (const [largeur, hauteur] of [
      [1280, 800],
      [1024, 768],
      [390, 844],
    ]) {
      await maison.setViewportSize({ width: largeur, height: hauteur });
      await maison.waitForTimeout(400);
      const debord = await maison.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(debord, `${largeur} : rien ne dépasse`).toBeLessThanOrEqual(0);
      await liste.scrollIntoViewIfNeeded();
      await maison.screenshot({
        path: `${CAPTURES}/compte-recit-${largeur}x${hauteur}.png`,
        fullPage: largeur !== 1024,
      });
    }
  });
});
