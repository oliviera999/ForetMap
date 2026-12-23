const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { lirePageEntiere } = require('./fixtures/gl-page.fixture');

// Chantier G&L « projection », lot flou-1 (DEC-141) — le même flou derrière toutes les
// questions : `--gl-flou-question` (blur 14 px, saturate 0,3, brightness 0,75).
// 1. Tablette d'équipe : une page ouverte avec sa question de lecture floute le plateau.
// 2. Fiche d'espèce : la fenêtre de validation (« J'ai lu ») porte le même flou, sur un fond
//    léger ; en ForetMap, le fond partagé ne change pas (garde CSS :
//    tests/gl-question-reponse-cachee-css.test.js).
// Captures : docs/captures/gl-projection/flou-1/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = process.env.GL_FLOU_CAPTURES || 'docs/captures/gl-projection/flou-1';
const SUFFIXE = process.env.GL_FLOU_SUFFIXE || 'apres';
const FLOU = 'blur(14px) saturate(0.3) brightness(0.75)';
const AVANT = SUFFIXE === 'avant';

async function ouvrir(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera */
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

test.describe('GL — le même flou derrière toutes les questions (lot flou-1)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(DOSSIER, { recursive: true });
  });

  test('tablette : la question de lecture d’une page floute le plateau ; le carnet seul le laisse net', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    // Une page trouvée par les Gnomes attend une équipe de Licornes pour être lue et tenue.
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const zone = await db.queryOne(
      `SELECT z.id FROM gl_chasse_zones z
        WHERE z.chapter_id = ? AND z.actif = 1 ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    expect(zone, 'une zone de chasse au plateau 1').toBeTruthy();
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
       VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
      [gameId, Number(zone.id), Number(gnomes.id)],
    );
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const { context, page } = await ouvrir(browser, { width: 1024, height: 768 });
    try {
      await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await page.getByTestId(`gl-class-link-team-${licornes.id}`).click();
      await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
      await poster('/tenir/sessions/accepter-tout');
      await expect(page.getByTestId('gl-team-session')).toBeVisible();
      const plateau = page.getByTestId('gl-tenir-plateau');
      const lire = page.getByRole('button', { name: /^Lire/ }).first();
      await attendre(page, (timeout) => expect(lire).toBeVisible({ timeout }));
      await lire.click();
      const tiroir = page.getByTestId('gl-tenir-tiroir');
      await expect(tiroir).toHaveAttribute('data-section', 'carnet');
      // Le carnet ouvert, sans page : rien à cacher, le plateau reste net.
      await expect(plateau).not.toHaveClass(/is-question-ouverte/);

      await tiroir.getByRole('button', { name: 'Lire' }).first().click();
      const ouverte = await lirePageEntiere(page);
      await expect(ouverte.getByTestId('gl-tenir-question')).toBeVisible();
      if (!AVANT) {
        await expect(plateau).toHaveClass(/is-question-ouverte/);
        await expect(plateau).toHaveAttribute('aria-hidden', 'true');
        await expect(plateau).toHaveCSS('filter', FLOU);
        await expect(plateau).toHaveCSS('pointer-events', 'none');
      }
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DOSSIER}/tablette-lecture-page-${SUFFIXE}-1024x768.png` });
    } finally {
      await context.close();
    }
  });

  for (const [nom, viewport] of [
    ['tablette-1024x768', { width: 1024, height: 768 }],
    ['telephone-390x844', { width: 390, height: 844 }],
  ]) {
    test(`fiche d’espèce : la fenêtre de validation porte le même flou (${nom})`, async ({
      browser,
      request,
    }) => {
      test.setTimeout(180_000);
      const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
      const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
      const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
        headers: prof,
        data: { value: true },
      });
      expect(leve.ok(), await leve.text()).toBeTruthy();
      const code = `E2EFL${String(Date.now()).slice(-6)}`;
      await db.execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, groupe, nom_commun, nom_scientifique,
            role_ecologique, statut)
         VALUES (?, 'jungle_afc', 'faune', 'Mammifères', 'Okapi du flou', 'Okapia johnstoni',
            'Il broute les feuilles des arbres de la forêt.', 'actif')`,
        [code],
      );
      const gnomes = ctx.teams.find((t) => t.type === 'gnome');
      const eleve = ctx.players.find((p) => Number(p.teamId) === Number(gnomes.id));
      const { context, page } = await ouvrir(browser, viewport);
      try {
        await mountGlSession(page, {
          token: eleve.token,
          auth: {
            userType: 'gl_player',
            roleSlug: 'gl_player',
            displayName: eleve.pseudo,
            userId: String(eleve.id),
            teamId: Number(eleve.teamId),
          },
          tab: 'nature',
        });
        await page
          .getByRole('tablist', { name: 'La nature' })
          .getByRole('tab', { name: 'Les espèces' })
          .click();
        await page.locator('.gl-species-tile', { hasText: 'Okapi du flou' }).first().click();
        await page.getByRole('button', { name: "J'ai lu" }).click();
        const fenetre = page.locator('.fm-quiz-popover').first();
        await expect(fenetre).toBeVisible();
        if (!AVANT) {
          await expect(fenetre).toHaveCSS('backdrop-filter', FLOU);
          await expect(fenetre).toHaveCSS('background-color', 'rgba(1, 58, 64, 0.25)');
        }
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${DOSSIER}/fiche-validation-${SUFFIXE}-${nom}.png` });
      } finally {
        await context.close();
        await db.execute('DELETE FROM gl_species WHERE species_code = ?', [code]).catch(() => {});
      }
    });
  }
});
