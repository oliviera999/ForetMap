const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « décisions », lot ecrans-8 — « Mon sac », deux états, un seul écran.
//
// 1. Partie « en cours » sans tour ouvert (la veillée) : le sac est ouvert, « Ce soir, tu peux… »
//    en tête, les marges du copiste au crayon.
// 2. Le prof ouvre un tour : le sac se ferme — bourse et « Rejoindre le chemin », rien de la
//    veillée, aucun bouton grisé, et l'écran tient sans défiler (1 024 × 768). Un compte Gnome et
//    un compte Licorne : deux matières.
// 3. Le tour se clôt : le sac se rouvre.
// 4. Interrupteur « Table de jeu » coupé : plus d'habillage, les deux états de contenu tiennent.
//
// Captures en replis (aucune image) : docs/captures/gl-decisions/ecrans-8/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = 'docs/captures/gl-decisions/ecrans-8';

async function ouvrir(browser, viewport = { width: 1024, height: 768 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await servirPlateau(page);
  return { context, page };
}

test.describe('GL — « Mon sac », deux états (lot ecrans-8)', () => {
  test.describe.configure({ retries: 1 });

  test('ouvert à la veillée, fermé pendant le tour, rouvert au tour clos', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    const stamp = Date.now();
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const regler = async (cle, value) => {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    };
    const poster = async (chemin, data = {}) => {
      const res = await request.post(`/api/gl/games/${gameId}${chemin}`, { headers: prof, data });
      expect(res.ok(), `${chemin} : ${await res.text()}`).toBeTruthy();
    };
    await regler('gameplay.tenir_enabled', true);
    await regler('modules.voyageur_enabled', true);
    await regler('modules.table_de_jeu_enabled', true);
    const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    // Une page de Sélène tenue par la caravane : une note du copiste reparaît.
    const zone = await db.queryOne(
      'SELECT id FROM gl_chasse_zones WHERE chapter_id = ? ORDER BY ordre, id LIMIT 1',
      [ctx.chapter.id],
    );
    if (zone) {
      await db.execute(
        `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, tenue_at, updated_at)
         VALUES (?, ?, 'tenue', NOW(), NOW())
         ON DUPLICATE KEY UPDATE etat = 'tenue', tenue_at = COALESCE(tenue_at, NOW())`,
        [gameId, Number(zone.id)],
      );
    }

    const equipeDe = (type) => ctx.teams.find((t) => t.type === type);
    const eleveDe = (type) =>
      ctx.players.find((p) => Number(p.teamId) === Number(equipeDe(type).id));
    const comptes = {};
    for (const [peuple, type] of [
      ['gnome', 'gnome'],
      ['licorne', 'unicorn'],
    ]) {
      const eleve = eleveDe(type);
      const compte = await ouvrir(browser);
      compte.entrer = () =>
        mountGlSession(compte.page, {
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
      comptes[peuple] = compte;
    }

    // --- 1. La veillée : partie « en cours », aucun tour ouvert → le sac est ouvert ----------
    const gnome = comptes.gnome;
    await gnome.entrer();
    const sacGnome = gnome.page.getByTestId('gl-seuil');
    await expect(sacGnome).toHaveAttribute('data-etat', 'ouvert', { timeout: 30_000 });
    await expect(sacGnome).toHaveAttribute('data-peuple', 'gnome');
    await expect(sacGnome).toHaveClass(/gl-table/);
    await expect(gnome.page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    await expect(sacGnome.locator('h3').first()).toHaveText('Ce soir, tu peux…');
    await expect(gnome.page.getByRole('heading', { name: 'Moi, en voyage' })).toBeVisible();
    await expect(gnome.page.getByRole('button', { name: 'Rejoindre le chemin' })).toBeVisible();
    await gnome.page.screenshot({ path: `${DOSSIER}/mon-sac-ouvert.png`, fullPage: true });
    const marges = gnome.page.getByTestId('gl-copiste-marges');
    if (await marges.count()) {
      // L'écriture au crayon : italique, gris graphite, jamais de laiton.
      const style = await marges.evaluate((el) => {
        const s = getComputedStyle(el);
        return { italique: s.fontStyle, couleur: s.color };
      });
      expect(style.italique).toBe('italic');
      expect(style.couleur).toBe('rgb(74, 74, 74)');
      await marges.scrollIntoViewIfNeeded();
      await marges.screenshot({ path: `${DOSSIER}/marges-du-copiste.png` });
    }

    // --- 2. Un tour s'ouvre : le sac se ferme ------------------------------------------------
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    for (const [peuple, compte] of Object.entries(comptes)) {
      await compte.entrer();
      // L'élève est conduit sur le chemin quand le tour s'ouvre : il revient à son sac.
      await expect(compte.page.getByTestId('gl-tenir-equipe')).toBeVisible({ timeout: 30_000 });
      await compte.page
        .getByRole('tablist', { name: 'Navigation Gnomes et Licornes' })
        .getByRole('tab', { name: 'Mon sac' })
        .click();
      const sac = compte.page.getByTestId('gl-seuil');
      await expect(sac).toHaveAttribute('data-etat', 'ferme', { timeout: 30_000 });
      await expect(sac).toHaveAttribute('data-peuple', peuple);
      await expect(compte.page.getByTestId('gl-seuil-sac')).toBeVisible();
      await expect(compte.page.getByRole('button', { name: 'Rejoindre le chemin' })).toBeVisible();
      await expect(compte.page.getByTestId('gl-seuil-bourse')).toBeVisible();
      // Rien de la veillée.
      for (const titre of ['Ce soir, tu peux…', 'Moi, en voyage', 'Grimoire du voyageur']) {
        await expect(compte.page.getByRole('heading', { name: titre })).toHaveCount(0);
      }
      await expect(compte.page.getByTestId('gl-copiste-marges')).toHaveCount(0);
      // Un geste fermé est absent, pas grisé ; et l'écran tient sans défiler.
      const mesures = await compte.page.evaluate(() => {
        const sacEl = document.querySelector('[data-testid="gl-seuil"]');
        const doc = document.documentElement;
        return {
          grises: sacEl.querySelectorAll('button:disabled, [aria-disabled="true"], .is-locked')
            .length,
          defile: doc.scrollHeight > window.innerHeight + 1,
          fond: getComputedStyle(sacEl.querySelector('[data-testid="gl-seuil-sac"]'))
            .borderTopColor,
        };
      });
      expect(mesures.grises).toBe(0);
      expect(mesures.defile, 'le sac fermé tient sur un écran').toBe(false);
      compte.bord = mesures.fond;
      await compte.page.screenshot({ path: `${DOSSIER}/mon-sac-ferme-${peuple}.png` });
    }
    // Deux peuples, deux matières.
    expect(comptes.gnome.bord).not.toBe(comptes.licorne.bord);

    // « Rejoindre le chemin » ramène à l'écran d'équipe.
    await gnome.page.getByRole('button', { name: 'Rejoindre le chemin' }).click();
    await expect(gnome.page.getByTestId('gl-tenir-equipe')).toBeVisible();

    // --- 3. Le tour se clôt : le sac se rouvre -----------------------------------------------
    await poster('/tenir/tour/phase', { phase: 'souffle' });
    await poster('/tenir/tour/phase', { phase: 'clos' });
    await gnome.entrer();
    await expect(sacGnome).toHaveAttribute('data-etat', 'ouvert', { timeout: 30_000 });
    await expect(gnome.page.getByRole('heading', { name: 'Ce soir, tu peux…' })).toBeVisible();

    // --- 4. Interrupteur coupé : plus d'habillage, le nom et les deux états restent -----------
    await regler('modules.table_de_jeu_enabled', false);
    try {
      await gnome.entrer();
      await expect(sacGnome).toHaveAttribute('data-etat', 'ouvert', { timeout: 30_000 });
      await expect(sacGnome).not.toHaveClass(/gl-table/);
      await expect(gnome.page.locator('.gl-table')).toHaveCount(0);
      await expect(gnome.page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    } finally {
      await regler('modules.table_de_jeu_enabled', true);
    }

    for (const compte of Object.values(comptes)) await compte.context.close();
  });
});
