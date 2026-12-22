const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « pages », lot feuille-1 (`DEC-168`, `DEC-172`, `DEC-182`) : une seule feuille pour
// lire une page. Relevé des écrans avant et après, aux trois tailles : le compte d'un élève
// (« Mes pages », une page de 1 552 signes et une de 173) et la tablette d'équipe pendant un tour.
// Hors suite : `GL_FEUILLE1_PHASE=avant|apres npx playwright test e2e/gl-feuille-1-captures.spec.js`.
// Les deux pages viennent du corpus du banc (`GL_SIM_DB`, `npm run gl:sim:db`).

const PHASE = process.env.GL_FEUILLE1_PHASE || '';
const APRES = PHASE === 'apres';
const CAPTURES = path.join('docs/captures/gl-pages/feuille-1', PHASE || 'x');
const GL = { 'X-Foretmap-Product': 'gl' };
const FORMATS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const LONGUE = 'ep-VII-feu';
const COURTE = 'ep-VI-10';

async function capturer(page, nom, formats = FORMATS) {
  for (const format of formats) {
    await page.setViewportSize(format);
    await page.waitForTimeout(900);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.jpg`),
      type: 'jpeg',
      quality: 72,
      animations: 'disabled',
    });
  }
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

const feuille = (page) => page.getByTestId('gl-page-feuille');

/** Dénoue, puis déroule jusqu'au bout. */
async function toutDerouler(page) {
  const suite = feuille(page).getByRole('button', { name: 'Dérouler la suite' });
  while (await suite.count()) {
    await suite.click();
    await page.waitForTimeout(250);
  }
}

test.describe('G&L — feuille-1 : une seule feuille pour lire une page', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_FEUILLE1_PHASE)');

  test('compte et tablette', async ({ browser, request }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(CAPTURES, { recursive: true });
    const corpus = String(process.env.GL_SIM_DB || 'foretmap_sim').replace(/[^\w]/g, '');
    await db.execute(
      `INSERT IGNORE INTO gl_lore_feuillets
         SELECT * FROM \`${corpus}\`.gl_lore_feuillets WHERE feuillet_code IN (?, ?)`,
      [LONGUE, COURTE],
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
    for (const cle of ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']) {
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
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(gnomes.id));
    for (const code of [LONGUE, COURTE]) {
      await db.execute(
        `INSERT INTO gl_game_feuillet_states
           (game_id, team_id, feuillet_code, status, discovered_by_player_id, discovered_source,
            effacement_pct, discovered_at)
         VALUES (?, ?, ?, 'discovered', ?, 'espece', ?, NOW())`,
        [gameId, Number(gnomes.id), code, String(eleve.id), code === COURTE ? 50 : 0],
      );
    }
    // La page de zone de la tablette prend le texte long : c'est lui qu'on veut voir.
    const zone = await db.queryOne(
      `SELECT z.id, z.feuillet_code, f.texte FROM gl_chasse_zones z
         JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code
        WHERE z.chapter_id = ? AND z.actif = 1 ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    const long = await db.queryOne(
      'SELECT titre, texte FROM gl_lore_feuillets WHERE feuillet_code = ?',
      [LONGUE],
    );
    const court = await db.queryOne('SELECT titre FROM gl_lore_feuillets WHERE feuillet_code = ?', [
      COURTE,
    ]);
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
       VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
      [gameId, Number(zone.id), Number(gnomes.id)],
    );
    await db.execute('UPDATE gl_lore_feuillets SET texte = ? WHERE feuillet_code = ?', [
      long.texte,
      zone.feuillet_code,
    ]);

    const compte = await nouvellePage(browser);
    const tablette = await nouvellePage(browser);
    try {
      // --- Le compte d'un élève, « Mes pages » ------------------------------------------------
      await mountGlSession(compte.page, {
        token: eleve.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleve.pseudo,
          userId: String(eleve.id),
          teamId: Number(eleve.teamId),
          gameId,
        },
        tab: 'carnet',
      });
      await compte.page.getByRole('tab', { name: 'Mes pages' }).click();
      const ouvrir = (titre) =>
        compte.page
          .locator('.gl-selene-carnet__list')
          .getByRole('button', { name: titre })
          .first()
          .click();
      await ouvrir(long.titre);
      if (APRES) {
        await expect(
          feuille(compte.page).getByRole('button', { name: 'Dénoue la ficelle' }),
        ).toBeVisible();
        await capturer(compte.page, 'compte-rouleau');
        await feuille(compte.page).getByRole('button', { name: 'Dénoue la ficelle' }).click();
        await expect(
          feuille(compte.page).getByRole('button', { name: 'Dérouler la suite' }),
        ).toBeVisible();
        await capturer(compte.page, 'compte-a-derouler');
        await toutDerouler(compte.page);
        await capturer(compte.page, 'compte-deroulee');
        await feuille(compte.page).locator('[data-phrase="1"]').first().click();
        await expect(feuille(compte.page).getByText('Gardée dans ton carnet.')).toBeVisible();
        await feuille(compte.page).locator('[data-phrase="1"]').first().scrollIntoViewIfNeeded();
        await capturer(compte.page, 'compte-phrase-gardee');
        await feuille(compte.page).getByText('Gardée dans ton carnet.').scrollIntoViewIfNeeded();
        await capturer(compte.page, 'compte-bas-de-page');
        await feuille(compte.page).getByRole('button', { name: 'Fermer' }).click();
      } else {
        await capturer(compte.page, 'compte-page-longue');
      }
      await compte.page.setViewportSize(FORMATS[0]);
      await ouvrir(court.titre);
      if (APRES) {
        await feuille(compte.page).getByRole('button', { name: 'Dénoue la ficelle' }).click();
        await expect(feuille(compte.page).locator('[data-phrase]').first()).toBeVisible();
      }
      await capturer(compte.page, APRES ? 'compte-page-courte-palie' : 'compte-page-courte');

      // --- La tablette d'équipe, pendant un tour ----------------------------------------------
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
      await t.getByTestId('gl-tenir-tiroir').getByRole('button', { name: 'Lire' }).first().click();
      if (APRES) {
        await expect(feuille(t).getByRole('button', { name: 'Dénouez la ficelle' })).toBeVisible();
        await capturer(t, 'tablette-rouleau');
        await feuille(t).getByRole('button', { name: 'Dénouez la ficelle' }).click();
        await toutDerouler(t);
        await expect(feuille(t).getByTestId('gl-tenir-question')).toBeVisible();
        await feuille(t).getByTestId('gl-tenir-question').scrollIntoViewIfNeeded();
        await capturer(t, 'tablette-question');
      } else {
        await expect(t.getByTestId('gl-carnet-page-ouverte')).toBeVisible();
        await t.getByTestId('gl-carnet-page-ouverte').scrollIntoViewIfNeeded();
        await capturer(t, 'tablette-page');
      }
    } finally {
      await compte.context.close();
      await tablette.context.close();
      await db.execute('UPDATE gl_lore_feuillets SET texte = ? WHERE feuillet_code = ?', [
        zone.texte,
        zone.feuillet_code,
      ]);
    }
  });
});
