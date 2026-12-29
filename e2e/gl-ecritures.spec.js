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
const { lirePageEntiere } = require('./fixtures/gl-page.fixture');

// G&L : l'écriture de Sélène et celle du copiste (`DEC-201` à `DEC-203`), de bout en bout. Le titre
// d'une page de Sélène est de sa main, sa signature vient au bas du texte ; les titres des notes du
// copiste sont de la sienne ; tout le reste se lit en Caudex.
//
// Textes : le corpus de prod versionné (`data/gl/sim`). Captures à la demande :
// `GL_ECRITURES_PHASE=avant|apres npx playwright test --project=chromium e2e/gl-ecritures.spec.js`
// (« avant » : sur un build d'avant le lot, sans les contrôles).

const PHASE = process.env.GL_ECRITURES_PHASE || '';
const CONTROLES = PHASE !== 'avant';
const CAPTURES = path.join('docs/captures/gl-ecritures', PHASE || 'x');
const GL = { 'X-Foretmap-Product': 'gl' };
const SELENE = /^"?La Belle Aurore/;
const COPISTE = /^"?Reenie Beanie/;
const COURTE = 'ep-IV-08';
const LONG_TITRE = 'ep-V-06';
const LONG_TEXTE = 'ep-I-oued-2';
const CORPUS = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'data', 'gl', 'sim', 'contenu-prod-2026-11-07.json'),
    'utf8',
  ),
).tables.gl_lore_feuillets;

/** Pages que ce parcours a créées : retirées à la fin, le corpus de la base reste ce qu'il était. */
const creees = new Set();

async function semerPage(code) {
  const deja = await db.queryOne('SELECT 1 AS oui FROM gl_lore_feuillets WHERE feuillet_code = ?', [
    code,
  ]);
  if (!deja) creees.add(code);
  await ensureFeuillet(code, 1, 'savane', { modeApparition: 'boite' });
  const ligne = CORPUS.rows.find((r) => r[0] === code);
  const lire = (champ) => ligne[CORPUS.columns.indexOf(champ)] ?? null;
  await db.execute(
    `UPDATE gl_lore_feuillets SET titre = ?, incipit = ?, texte = ?, texte_accessible = ?, signature = ?
      WHERE feuillet_code = ?`,
    [
      lire('titre'),
      lire('incipit'),
      lire('texte'),
      lire('texte_accessible'),
      lire('signature'),
      code,
    ],
  );
  return { titre: lire('titre') };
}

async function nouvellePage(browser, viewport) {
  const contexte = await browser.newContext({ viewport, deviceScaleFactor: PHASE ? 2 : 1 });
  const page = await contexte.newPage();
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
  return page;
}

async function capturer(cible, nom, { page = cible } = {}) {
  if (!PHASE) return;
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.waitForTimeout(500);
  await cible.screenshot({
    path: path.join(CAPTURES, `${nom}.jpg`),
    type: 'jpeg',
    quality: 80,
    animations: 'disabled',
  });
}

const police = (cible) => cible.evaluate((e) => getComputedStyle(e).fontFamily);

/** Les polices qui dessinent vraiment un élément (Chromium), lettres de secours comprises. */
async function dessineEn(page, selecteur) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: selecteur,
  });
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  await cdp.detach();
  return [...new Set(fonts.map((f) => f.familyName))].sort();
}

/** Le texte tient dans sa boîte : ni débordement, ni mot coupé. */
async function tient(cible) {
  const m = await cible.evaluate((e) => ({
    deborde: e.scrollWidth - e.clientWidth,
    lignes: Math.round(
      e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight),
    ),
    coupe: getComputedStyle(e).hyphens,
  }));
  expect(m.deborde).toBeLessThanOrEqual(0);
  return m;
}

const prof = (ctx) => ({ Authorization: `Bearer ${ctx.adminToken}`, ...GL });

async function regler(request, ctx, cles) {
  for (const cle of cles) {
    const res = await request.put(`/api/gl/admin/settings/${cle}`, {
      headers: prof(ctx),
      data: { value: true },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
}

async function profilTenir(request, ctx) {
  const res = await request.put(`/api/gl/games/${ctx.game.id}/tenir/profil`, {
    headers: prof(ctx),
    data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
}

const poster = (request, ctx) => async (chemin, data) => {
  const res = await request.post(`/api/gl/games/${ctx.game.id}${chemin}`, {
    headers: prof(ctx),
    data: data || {},
  });
  expect(res.ok(), `${chemin} : ${await res.text()}`).toBeTruthy();
  return res.json();
};

const authEleve = (eleve, gameId) => ({
  userType: 'gl_player',
  roleSlug: 'gl_player',
  displayName: eleve.pseudo,
  userId: String(eleve.id),
  teamId: Number(eleve.teamId),
  gameId,
});

test.describe('G&L — l’écriture de Sélène et celle du copiste', () => {
  test.beforeAll(() => {
    if (PHASE) fs.mkdirSync(CAPTURES, { recursive: true });
  });

  test.afterAll(async () => {
    for (const code of creees) {
      for (const table of [
        'gl_game_feuillet_states',
        'gl_player_feuillet_states',
        'gl_lore_feuillets',
      ]) {
        await db.execute(`DELETE FROM ${table} WHERE feuillet_code = ?`, [code]);
      }
    }
    creees.clear();
  });

  test('une page de Sélène sur le compte et sur la tablette : titre de sa main, signée au bas', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const courte = await semerPage(COURTE);
    const longue = await semerPage(LONG_TITRE);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const envoyer = poster(request, ctx);
    await regler(request, ctx, ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']);
    await profilTenir(request, ctx);
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(gnomes.id));
    for (const code of [COURTE, LONG_TITRE]) {
      await db.execute(
        `INSERT INTO gl_game_feuillet_states
           (game_id, team_id, feuillet_code, status, discovered_by_player_id, discovered_source,
            effacement_pct, discovered_at)
         VALUES (?, ?, ?, 'discovered', ?, 'espece', 0, NOW())`,
        [gameId, Number(gnomes.id), code, String(eleve.id)],
      );
    }

    // --- Le compte d'un élève, « Mes pages » --------------------------------------------------
    const compte = await nouvellePage(browser, { width: 1024, height: 768 });
    const demandees = [];
    compte.on('request', (r) => demandees.push(r.url()));
    await mountGlSession(compte, {
      token: eleve.token,
      auth: authEleve(eleve, gameId),
      tab: 'carnet',
    });
    await compte.getByRole('tab', { name: 'Mes pages' }).click();
    const ouvrir = (titre) =>
      compte.locator('.gl-mes-pages').getByRole('button', { name: titre }).first().click();
    await ouvrir(courte.titre);
    const feuille = await lirePageEntiere(compte);
    const titre = feuille.getByRole('heading', { name: courte.titre });
    const signature = feuille.getByTestId('gl-page-signature');
    if (CONTROLES) {
      expect(await police(titre)).toMatch(SELENE);
      await expect(signature).toHaveText('— S.');
      expect(await police(signature)).toMatch(SELENE);
      expect(await police(feuille.getByTestId('gl-page-encre'))).toMatch(/^"?Caudex/);
      expect(demandees.some((u) => /la-belle-aurore/.test(u))).toBe(true);
      expect(demandees.some((u) => /reenie-beanie/.test(u))).toBe(false);
    }
    await capturer(compte, 'page-courte-signee-1024x768');
    await feuille.getByRole('button', { name: 'Lire en plus simple' }).click();
    if (CONTROLES) {
      expect(await police(titre)).not.toMatch(SELENE);
      await expect(signature).toHaveCount(0);
    }
    await capturer(compte, 'page-plus-simple-1024x768');
    await feuille.getByRole('button', { name: 'La page de Sélène' }).click();
    await feuille.getByRole('button', { name: /^(Fermer|Plus tard)$/ }).click();

    // --- Le titre le plus long (96 signes), au téléphone ---------------------------------------
    await compte.setViewportSize({ width: 390, height: 844 });
    await ouvrir(longue.titre);
    await lirePageEntiere(compte);
    const long = feuille.getByRole('heading', { name: longue.titre });
    if (CONTROLES) {
      expect(await police(long)).toMatch(SELENE);
      expect((await tient(long)).lignes).toBeLessThanOrEqual(4);
      // Accents, cédille, apostrophe et tiret : aucune lettre de secours.
      expect(await dessineEn(compte, '.gl-page-feuille__tete h2')).toEqual(['La Belle Aurore']);
      await expect(signature).toHaveCount(0);
    }
    await long.scrollIntoViewIfNeeded();
    await capturer(compte, 'page-titre-long-390x844');
    await compte.context().close();

    // --- Police bloquée : la page se lit en Caudex, jamais dans la cursive du système ---------
    if (CONTROLES) {
      const sans = await nouvellePage(browser, { width: 390, height: 844 });
      await sans.route(/la-belle-aurore/, (r) => r.abort());
      await mountGlSession(sans, {
        token: eleve.token,
        auth: authEleve(eleve, gameId),
        tab: 'carnet',
      });
      await sans.getByRole('tab', { name: 'Mes pages' }).click();
      await sans
        .locator('.gl-mes-pages')
        .getByRole('button', { name: courte.titre })
        .first()
        .click();
      const repli = await lirePageEntiere(sans);
      await sans.evaluate(() => document.fonts.ready.then(() => true));
      expect(await dessineEn(sans, '.gl-page-feuille__tete h2')).toEqual(['Caudex']);
      expect(await dessineEn(sans, '[data-testid="gl-page-signature"]')).toEqual(['Caudex']);
      await tient(repli.getByRole('heading', { name: courte.titre }));
      await capturer(sans, 'page-police-bloquee-390x844');
      await sans.context().close();
    }

    // --- La tablette d'équipe, pendant un tour -------------------------------------------------
    const zone = await db.queryOne(
      `SELECT z.id, z.feuillet_code FROM gl_chasse_zones z
        WHERE z.chapter_id = ? AND z.actif = 1 ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    const avant = await db.queryOne(
      'SELECT titre, texte, signature FROM gl_lore_feuillets WHERE feuillet_code = ?',
      [zone.feuillet_code],
    );
    const poserPage = (p) =>
      db.execute(
        'UPDATE gl_lore_feuillets SET titre = ?, texte = ?, signature = ? WHERE feuillet_code = ?',
        [p.titre, p.texte, p.signature, zone.feuillet_code],
      );
    const corpus = CORPUS.rows.find((r) => r[0] === COURTE);
    const tablette = await nouvellePage(browser, { width: 1024, height: 768 });
    try {
      await poserPage({
        titre: courte.titre,
        texte: corpus[CORPUS.columns.indexOf('texte')],
        signature: '— S.',
      });
      await db.execute(
        `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
         VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
        [gameId, Number(zone.id), Number(gnomes.id)],
      );
      await envoyer('/tenir/tour/ouvrir');
      await envoyer('/tenir/tour/phase', { phase: 'jeu' });
      const lien = await (
        await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof(ctx) })
      ).json();
      const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
      await tablette.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await tablette.getByTestId(`gl-class-link-team-${licornes.id}`).click();
      await expect(tablette.getByTestId('gl-class-link-attente')).toBeVisible();
      await envoyer('/tenir/sessions/accepter-tout');
      await expect(tablette.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });
      await tablette.reload();
      await tablette.getByRole('button', { name: /^Lire/ }).first().click();
      const page = await lirePageEntiere(tablette);
      if (CONTROLES) {
        await expect(page.getByTestId('gl-page-signature')).toHaveText('— S.');
        expect(await police(page.getByRole('heading', { name: courte.titre }))).toMatch(SELENE);
      }
      await capturer(tablette, 'page-tablette-1024x768');
    } finally {
      await poserPage(avant);
      await tablette.context().close();
    }
  });

  test('écran de connexion, G&L comme ForêtMap : aucune des deux écritures ne se charge', async ({
    browser,
  }) => {
    test.skip(!CONTROLES);
    for (const produit of ['gl', 'foret']) {
      const page = await nouvellePage(browser, { width: 1024, height: 768 });
      await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': produit });
      const demandees = [];
      page.on('request', (r) => demandees.push(r.url()));
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('input[type="password"]').first()).toBeVisible();
      expect(demandees.length, produit).toBeGreaterThan(5);
      expect(demandees.filter((u) => /la-belle-aurore|reenie-beanie/.test(u))).toEqual([]);
      await page.context().close();
    }
  });

  test('« Allez », signée, projetée au camp : tout tient dans la feuille', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    for (const code of ['ep-IV-01', COURTE]) await semerPage(code);
    const [rapport] = await runImports(db, {
      fichier: 'recit-planches',
      dossier: path.join(__dirname, '..', 'data', 'gl', 'tenir'),
    });
    expect(rapport.errors).toEqual([]);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
    const envoyer = poster(request, ctx);
    await regler(request, ctx, ['gameplay.tenir_enabled']);
    await profilTenir(request, ctx);
    await envoyer('/tenir/tour/ouvrir');
    await envoyer('/tenir/tour/phase', { phase: 'jeu' });
    await envoyer('/end');
    const { token, url } = await envoyer('/projection-token');
    const ecran = await nouvellePage(browser, { width: 1024, height: 768 });
    await ecran.goto(url || `/?projection=${encodeURIComponent(token)}`);
    const feuille = ecran.getByTestId('gl-recit-page');
    const recit = ecran.getByTestId('gl-recit');
    await expect(recit).toBeVisible({ timeout: 30_000 });
    for (let i = 0; i < 6 && !(await feuille.getByText('Allez').count()); i += 1) {
      await ecran.getByTestId('gl-recit-suite').click();
      await ecran.waitForTimeout(450);
    }
    const titre = feuille.getByRole('heading', { name: 'Allez' });
    await expect(titre).toBeVisible();
    for (const [width, height] of [
      [1024, 768],
      [1280, 720],
      [1920, 1080],
    ]) {
      await ecran.setViewportSize({ width, height });
      await ecran.waitForTimeout(400);
      if (CONTROLES) {
        expect(await police(titre)).toMatch(SELENE);
        const signature = feuille.getByTestId('gl-page-signature');
        await expect(signature).toHaveText('— S.');
        const texte = feuille.locator('.gl-recit__page-texte');
        const deborde = await texte.evaluate((e) => e.scrollHeight - e.clientHeight);
        expect(deborde, `${width} : sans défilement`).toBeLessThanOrEqual(1);
        const [bas, sig, papier] = await Promise.all(
          [texte, signature, feuille].map((c) => c.boundingBox()),
        );
        expect(sig.y, `${width} : sous le texte`).toBeGreaterThanOrEqual(bas.y + bas.height - 1);
        expect(sig.y + sig.height).toBeLessThanOrEqual(papier.y + papier.height + 1);
      }
      await capturer(ecran, `projection-allez-${width}x${height}`);
    }
    await ecran.context().close();
  });

  test('la page du jour au tableau : le titre de sa main, le texte entier dans le parchemin', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    // Le titre le plus long du carnet, seule page de route du plateau le temps du test.
    const { titre } = await semerPage(LONG_TITRE);
    const actives = (
      await db.queryAll('SELECT ordre FROM gl_tenir_passeur_pages WHERE plateau = 1 AND actif = 1')
    ).map((r) => Number(r.ordre));
    await db.execute('UPDATE gl_tenir_passeur_pages SET actif = 0 WHERE plateau = 1');
    await db.execute(
      `INSERT INTO gl_tenir_passeur_pages (plateau, ordre, feuillet_code, ordre_voyage, titre, biome_slug, actif)
       VALUES (1, 125, ?, 995, ?, 'savane', 1)`,
      [LONG_TITRE, titre],
    );
    try {
      const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
      await importExempleChasse(db, { game: ctx.game });
      const envoyer = poster(request, ctx);
      await regler(request, ctx, ['gameplay.tenir_enabled']);
      await profilTenir(request, ctx);
      await envoyer('/tenir/tour/ouvrir');
      await envoyer('/tenir/tour/phase', { phase: 'jeu' });
      await envoyer('/tenir/tour/phase', { phase: 'souffle', dort: true });
      const { token, url } = await envoyer('/projection-token');
      const ecran = await nouvellePage(browser, { width: 1024, height: 768 });
      const adresse = url || `/?projection=${encodeURIComponent(token)}`;
      const regarder = async (carte, titreVu, nom) => {
        for (const [width, height] of [
          [1024, 768],
          [1280, 720],
          [1280, 800],
          [1920, 1080],
        ]) {
          await ecran.setViewportSize({ width, height });
          await ecran.evaluate(() => document.fonts.ready.then(() => true));
          await ecran.waitForTimeout(400);
          // Le corps de la carte ne défile pas : ce qui déborde est coupé.
          const coupe = await carte
            .locator('.gl-projection__carte-corps')
            .evaluate((el) => el.scrollHeight - el.clientHeight);
          if (CONTROLES) {
            expect(await police(titreVu)).toMatch(SELENE);
            await tient(titreVu);
            expect(coupe, `${nom}, ${width} × ${height}`).toBeLessThanOrEqual(1);
          }
          await capturer(ecran, `${nom}-${width}x${height}`);
        }
      };

      await ecran.goto(adresse);
      await ecran.getByRole('button', { name: 'La page du jour' }).click();
      const page = ecran.getByTestId('gl-projection-page');
      await regarder(page, page.getByRole('heading', { level: 2 }), 'projection-page-du-jour');

      await envoyer('/tenir/tour/phase', { phase: 'clos' });
      await ecran.goto(adresse);
      const cloture = ecran.getByTestId('gl-projection-accroche');
      await expect(cloture).toBeVisible({ timeout: 30_000 });
      await regarder(cloture, cloture.getByText(titre), 'projection-cloture');

      // Le texte le plus long du carnet (1 371 signes) tient aussi.
      if (CONTROLES) {
        const ligne = CORPUS.rows.find((r) => r[0] === LONG_TEXTE);
        const lire = (champ) => ligne[CORPUS.columns.indexOf(champ)];
        await db.execute(
          `UPDATE gl_game_rounds SET passeur_json = JSON_SET(passeur_json, '$.titre', ?, '$.texte', ?)
            WHERE game_id = ?`,
          [lire('titre'), lire('texte'), ctx.game.id],
        );
        await ecran.goto(adresse);
        const longue = cloture.getByText(lire('titre'));
        await expect(longue).toBeVisible({ timeout: 30_000 });
        await regarder(cloture, longue, 'projection-cloture-longue');
      }
      await ecran.context().close();
    } finally {
      await db.execute('DELETE FROM gl_tenir_passeur_pages WHERE plateau = 1 AND ordre = 125');
      if (actives.length) {
        await db.execute(
          `UPDATE gl_tenir_passeur_pages SET actif = 1 WHERE plateau = 1 AND ordre IN (${actives.map(() => '?').join(', ')})`,
          actives,
        );
      }
    }
  });

  test('les titres du copiste, dans « Mon sac » et dans la fenêtre du prof', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const ctx = await createTenirGame({ plateau: 1, playerCount: 4, stamp: Date.now() });
    await importExempleChasse(db, { game: ctx.game });
    await regler(request, ctx, ['modules.voyageur_enabled', 'modules.lore_carnet_enabled']);
    const zone = await db.queryOne(
      'SELECT id FROM gl_chasse_zones WHERE chapter_id = ? ORDER BY ordre, id LIMIT 1',
      [ctx.chapter.id],
    );
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, tenue_at, updated_at)
       VALUES (?, ?, 'tenue', NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'tenue', tenue_at = COALESCE(tenue_at, NOW())`,
      [ctx.game.id, Number(zone.id)],
    );
    await poster(request, ctx)('/end');
    const ouverte = await request.post('/api/gl/copiste/ouvrir', {
      headers: prof(ctx),
      data: { gameId: Number(ctx.game.id), quoi: 'enveloppe' },
    });
    expect(ouverte.ok(), await ouverte.text()).toBeTruthy();

    const controler = async (bloc) => {
      if (!CONTROLES) return;
      const note = bloc.locator('.gl-copiste-marges__note-titre').first();
      const enveloppe = bloc.locator('.gl-copiste-marges__enveloppe-titre').first();
      expect(await police(note)).toMatch(COPISTE);
      expect(await police(enveloppe)).toMatch(COPISTE);
      expect(await police(bloc.locator('.gl-copiste-marges__texte').first())).toMatch(/^"?Caudex/);
      for (const cible of [note, enveloppe]) await tient(cible);
    };

    for (const [width, height] of [
      [1024, 900],
      [390, 844],
    ]) {
      const sac = await nouvellePage(browser, { width, height });
      await mountGlSession(sac, {
        token: ctx.players[0].token,
        auth: authEleve(ctx.players[0], Number(ctx.game.id)),
        tab: 'seuil',
      });
      const bloc = sac.getByTestId('gl-copiste-marges');
      await expect(bloc).toBeVisible();
      await sac.evaluate(() => document.fonts.ready.then(() => true));
      await controler(bloc);
      await capturer(bloc, `mon-sac-copiste-${width}`, { page: sac });
      await sac.context().close();
    }

    const console_ = await nouvellePage(browser, { width: 1600, height: 1000 });
    await mountGlSession(console_, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await console_.getByRole('tab', { name: 'Parties' }).click();
    await console_
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Marges du copiste' })
      .click();
    const grand = console_
      .getByRole('dialog', { name: 'Les marges du copiste' })
      .getByTestId('gl-copiste-marges');
    await expect(grand).toBeVisible();
    await controler(grand);
    await capturer(console_, 'console-copiste-grand-texte-1600x1000');
    await grand.locator('.gl-copiste-marges__enveloppe').scrollIntoViewIfNeeded();
    await capturer(console_, 'console-copiste-enveloppe-1600x1000');
    await console_.context().close();
  });

  test('l’intro : relevé', async ({ browser }) => {
    test.skip(!PHASE, 'captures seulement ; les contrôles sont dans e2e/gl-intro.spec.js');
    for (const [width, height] of [
      [375, 667],
      [1920, 1080],
    ]) {
      const page = await nouvellePage(browser, { width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/gl/intro/index.html');
      await page.waitForTimeout(800);
      await capturer(page, `intro-ouverture-${width}x${height}`);
      await page.locator('#open-btn').click();
      await page.waitForTimeout(1_500);
      await page.evaluate(() => window.go(7));
      await expect(page.locator('.scene.active .line')).toContainText('Choisissez');
      await page.waitForTimeout(2_200);
      await capturer(page, `intro-selene-${width}x${height}`);
      await page.context().close();
    }
  });
});
