const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { initChassePagesForGame } = require('../lib/glChasse');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « pages », lot carnets-1 (`DEC-180`, `DEC-181`, `DEC-185`) : « Mes pages », « Les
// pages de la caravane », la page du soir. Relevé des écrans avant et après, aux trois tailles.
// Hors suite : `GL_CARNETS1_PHASE=avant|apres npx playwright test e2e/gl-carnets-1-captures.spec.js`.
// Les pages viennent du corpus du banc (`GL_SIM_DB`, `npm run gl:sim:db`).

const PHASE = process.env.GL_CARNETS1_PHASE || '';
const APRES = PHASE === 'apres';
const CAPTURES = path.join('docs/captures/gl-pages/carnets-1', PHASE || 'x');
const GL = { 'X-Foretmap-Product': 'gl' };
const FORMATS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];

/** Le carnet de l'élève : [page, provenance, jours depuis l'arrivée, lue]. */
const PAGES = [
  ['message-boite', 'ouverture', 40, true],
  ['ep-IV-01', 'prologue', 30, true],
  ['ep-IV-05', 'prologue', 23, true],
  ['ep-IV-02', 'prologue', 2, false],
  ['ep-IV-03', 'prologue', 2, false],
  ['ep-I-01', 'zone', 28, true],
  ['ep-I-02', 'zone', 21, true],
  ['ep-V-02', 'espece', 20, true],
  ['ren-savane-01', 'espece', 14, false],
  ['ep-VI-02', 'defi', 1, false],
];

const TITRE_DU_DEFI = 'Comment faire taire un corbeau';

async function capturer(page, nom, montrer = null) {
  for (const format of FORMATS) {
    await page.setViewportSize(format);
    await page.waitForTimeout(500);
    if (montrer) await montrer.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    else await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.jpg`),
      type: 'jpeg',
      quality: 72,
      animations: 'disabled',
    });
  }
  await page.setViewportSize(FORMATS[0]);
}

async function nouvellePage(browser) {
  const context = await browser.newContext({ viewport: FORMATS[0], deviceScaleFactor: 1 });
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

test.describe('G&L — carnets-1 : les carnets et la page du soir', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_CARNETS1_PHASE)');

  test('compte et tablette', async ({ browser, request }) => {
    test.setTimeout(420_000);
    fs.mkdirSync(CAPTURES, { recursive: true });
    const corpus = String(process.env.GL_SIM_DB || 'foretmap_sim').replace(/[^\w]/g, '');
    await db.execute(
      `INSERT IGNORE INTO gl_lore_feuillets
         SELECT * FROM \`${corpus}\`.gl_lore_feuillets WHERE feuillet_code IN (${PAGES.map(() => '?').join(', ')})`,
      PAGES.map((p) => p[0]),
    );
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const poster = async (p, data = {}) => {
      const res = await request.post(`/api/gl/games/${gameId}${p}`, { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.table_de_jeu_enabled',
      'modules.voyageur_enabled',
    ]) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const [eleve, neuf] = ctx.players.filter((p) => Number(p.teamId) === Number(gnomes.id));
    for (const [code, source, jours, lue] of PAGES) {
      const recue = ['prologue', 'passeur', 'caravane'].includes(source);
      await db.execute(
        `INSERT INTO gl_player_feuillet_states
           (player_id, feuillet_code, status, acquired_via, discovered_by_player_id, discovered_source, acquired_at)
         VALUES (?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
        [
          Number(eleve.id),
          code,
          lue ? 'read' : 'discovered',
          recue ? source : 'decouverte',
          recue ? null : String(eleve.id),
          source,
          jours,
        ],
      );
      if (lue) {
        await db.execute(
          `INSERT IGNORE INTO gl_learning_acknowledgements
             (reader_user_type, reader_user_id, target_type, target_code)
           VALUES ('gl_player', ?, 'feuillet', ?)`,
          [String(eleve.id), code],
        );
      }
    }
    // Le chapitre d'exemple n'a que deux zones : quatre de plus, retirées à la fin.
    const zoneModele = await db.queryOne(
      'SELECT zone_key FROM gl_chasse_zones WHERE chapter_id = ? AND actif = 1 ORDER BY ordre, id LIMIT 1',
      [ctx.chapter.id],
    );
    const INDICES = [
      'Je bois sans bouche, tout en haut.',
      'Le jour s’arrête avant de me toucher.',
      'Je tombe, et tout le monde mange.',
      'On m’entend mieux qu’on ne me voit.',
    ];
    for (const [i, indice] of (APRES ? INDICES : []).entries()) {
      await db.execute(
        `INSERT INTO gl_chasse_zones
           (chapter_id, zone_key, plateau, feuillet_code, titre_prive, indice, polygone_json,
            centre_x, centre_y, geometrie_prete, question_code, theme_secours, ordre, actif, updated_at)
         SELECT chapter_id, ?, plateau, ?, 'zone d''essai', ?, polygone_json, centre_x, centre_y,
                geometrie_prete, question_code, theme_secours, ?, 1, NOW()
           FROM gl_chasse_zones WHERE zone_key = ?
         ON DUPLICATE KEY UPDATE chapter_id = VALUES(chapter_id), actif = 1`,
        [`e2e-carnets1-${i}`, PAGES[5 + i][0], indice, 10 + i, zoneModele.zone_key],
      );
    }
    if (APRES) await initChassePagesForGame(db, gameId);
    // Les pages du paysage : trois à faire tenir pour les Licornes, une tenue, le reste dort.
    const zones = await db.queryAll(
      'SELECT id FROM gl_chasse_zones WHERE chapter_id = ? AND actif = 1 ORDER BY ordre, id LIMIT 6',
      [ctx.chapter.id],
    );
    const etats = ['tenue', 'trouvee', 'trouvee', 'trouvee', 'revelee'];
    for (const [i, etat] of etats.entries()) {
      if (!zones[i]) continue;
      const trouvee = etat !== 'revelee';
      await db.execute(
        `INSERT INTO gl_game_chasse_pages
           (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, tenue_par_team_id, tenue_at, updated_at)
         VALUES (?, ?, ?, ?, ${trouvee ? 'NOW()' : 'NULL'}, ?, ${etat === 'tenue' ? 'NOW()' : 'NULL'}, NOW())
         ON DUPLICATE KEY UPDATE etat = VALUES(etat), trouvee_par_team_id = VALUES(trouvee_par_team_id),
           tenue_par_team_id = VALUES(tenue_par_team_id)`,
        [
          gameId,
          Number(zones[i].id),
          etat,
          trouvee ? Number(gnomes.id) : null,
          etat === 'tenue' ? Number(licornes.id) : null,
        ],
      );
    }
    const session = (p, tab) => ({
      token: p.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: p.pseudo,
        userId: String(p.id),
        teamId: Number(p.teamId),
        gameId,
      },
      tab,
    });

    const compte = await nouvellePage(browser);
    const autre = await nouvellePage(browser);
    const tablette = await nouvellePage(browser);
    try {
      // --- Le compte d'un élève, à la veillée ---------------------------------------------------
      const c = compte.page;
      await mountGlSession(c, session(eleve, 'seuil'));
      await expect(c.getByTestId('gl-seuil')).toBeVisible();
      if (APRES) await expect(c.getByTestId('gl-page-du-soir')).toBeVisible();
      await capturer(c, 'compte-mon-sac');
      if (APRES) {
        await capturer(c, 'compte-page-du-soir', c.getByTestId('gl-page-du-soir'));
        // Une page d'un défi réussi : la réponse du serveur est rejouée sur le vrai écran.
        await c.route('**/api/gl/games/*/defis/*', async (route) => {
          if (route.request().method() !== 'PUT') return route.fallback();
          const reponse = await route.fetch();
          const corps = await reponse.json();
          return route.fulfill({
            response: reponse,
            json: {
              defi: { ...corps.defi, statut: 'reussi' },
              reussite: {
                premiere: true,
                page: true,
                pageGagnee: { feuilletCode: 'ep-VI-02', titre: TITRE_DU_DEFI },
                pagesEpuisees: false,
                message: null,
                piste: 'z',
              },
            },
          });
        });
        await c.getByTestId('gl-defis-entree-bouton').click();
        await c.getByTestId('gl-veillee-commencer').click();
        const cartes = c.locator('[data-testid^="gl-trame-carte-"]');
        await cartes.nth(0).click();
        await cartes.nth(1).click();
        await expect(c.getByTestId('gl-defi-reussi')).toBeVisible();
        await capturer(c, 'compte-defi-reussi', c.getByTestId('gl-defi-reussi'));
        await c.getByRole('button', { name: 'Lire la page' }).click();
        await expect(c.getByTestId('gl-page-feuille')).toBeVisible();
        await capturer(c, 'compte-defi-page');
        // La page du soir s'est montrée : le même jour, elle ne revient pas.
        await mountGlSession(c, session(eleve, 'seuil'));
        await expect(c.getByText('Ce soir, tu peux…')).toBeVisible();
        await expect(c.getByTestId('gl-page-du-soir')).toHaveCount(0);
      }
      await mountGlSession(c, session(eleve, 'carnet'));
      await c.getByRole('tab', { name: 'Mes pages' }).click();
      await expect(c.locator('.gl-selene-carnet')).toBeVisible();
      await expect(c.getByText('Chargement…')).toHaveCount(0);
      await capturer(c, 'compte-mes-pages');
      await c.getByRole('tab', { name: 'Les pages de la caravane' }).click();
      await expect(c.getByTestId('gl-carnet-classe')).toBeVisible();
      await capturer(c, 'compte-pages-de-la-caravane');

      // --- Un carnet vide -----------------------------------------------------------------------
      await mountGlSession(autre.page, session(neuf, 'carnet'));
      await autre.page.getByRole('tab', { name: 'Mes pages' }).click();
      await expect(autre.page.locator('.gl-selene-carnet')).toBeVisible();
      await capturer(autre.page, 'compte-carnet-vide');

      // --- La tablette des Licornes, pendant un tour : « Lire » -----------------------------------
      await poster('/tenir/tour/ouvrir');
      await poster('/tenir/tour/phase', { phase: 'jeu' });
      const lien = await (
        await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
      ).json();
      const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
      const t = tablette.page;
      await t.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await t.getByTestId(`gl-class-link-team-${licornes.id}`).click();
      await expect(t.getByTestId('gl-class-link-attente')).toBeVisible();
      await poster('/tenir/sessions/accepter-tout');
      await expect(t.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });
      await t.reload();
      await t.getByRole('button', { name: /^Lire/ }).first().click();
      await expect(t.getByTestId('gl-tenir-tiroir')).toBeVisible();
      await capturer(t, 'tablette-lire-trois-pages');
      if (APRES) {
        // Une seule page attend : « Lire » ouvre la feuille tout de suite.
        await db.execute(
          `UPDATE gl_game_chasse_pages SET etat = 'tenue', tenue_par_team_id = ?, tenue_at = NOW()
            WHERE game_id = ? AND zone_id IN (?, ?)`,
          [Number(licornes.id), gameId, Number(zones[1].id), Number(zones[2].id)],
        );
        await t.reload();
        await t.getByRole('button', { name: /^Lire/ }).first().click();
        await expect(t.getByTestId('gl-page-feuille')).toBeVisible();
        await expect(t.getByTestId('gl-tenir-tiroir')).toHaveCount(0);
        await capturer(t, 'tablette-lire-une-page');
      }
    } finally {
      await compte.context.close();
      await autre.context.close();
      await tablette.context.close();
      await db.execute(
        `DELETE p FROM gl_game_chasse_pages p
           INNER JOIN gl_chasse_zones z ON z.id = p.zone_id WHERE z.zone_key LIKE 'e2e-carnets1-%'`,
      );
      await db.execute("DELETE FROM gl_chasse_zones WHERE zone_key LIKE 'e2e-carnets1-%'");
    }
  });
});
