const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « pages », lot fonds-1 (`DEC-171`, `DEC-173`) : une table de bois par monde et la
// toile claire de « Mon sac ». Relevé des écrans avant et après, pour les quatre mondes ; en phase
// « apres », il contrôle aussi qu'un écran ne télécharge qu'**une** image de table, la bonne, et
// que l'ancienne toile n'est plus demandée.
// Hors suite : `GL_FONDS1_PHASE=avant|apres npx playwright test e2e/gl-fonds-1-captures.spec.js`.

const PHASE = process.env.GL_FONDS1_PHASE || '';
const CAPTURES = path.join('docs/captures/gl-pages/fonds-1', PHASE || 'x');
const GL = { 'X-Foretmap-Product': 'gl' };
const REPERE = { width: 1280, height: 800 };
const TABLETTE = [{ width: 1024, height: 768 }, REPERE];
const PORTRAIT = { width: 800, height: 1280 };
const TELEPHONE = { width: 390, height: 844 };
const VIDEO = [
  { width: 1024, height: 768 },
  REPERE,
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];

async function capturer(page, nom, formats) {
  for (const format of formats) {
    await page.setViewportSize(format);
    await page.waitForTimeout(700);
    await page.screenshot({
      path: path.join(CAPTURES, `${nom}-${format.width}x${format.height}.jpg`),
      type: 'jpeg',
      quality: 72,
      animations: 'disabled',
    });
  }
}

/** Une page, et la liste des images de table et de toile qu'elle demande (par clé). */
async function nouvellePage(browser, viewport = REPERE) {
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
  const demandes = [];
  page.on('request', (requete) => demandes.push(new URL(requete.url()).pathname));
  const matieres = async () => {
    const cles = await (await page.request.get('/uploads/media-library/_keys.json')).json();
    const parChemin = new Map(
      Object.entries(cles).map(([cle, e]) => [`/uploads/${e.relativePath}`, cle]),
    );
    const vues = demandes.map((url) => parChemin.get(url)).filter(Boolean);
    return [...new Set(vues)].filter((cle) => /^(table_|veillee_toile)/.test(cle)).sort();
  };
  return { context, page, demandes, matieres };
}

test.describe('G&L — fonds-1 : une table par monde, la toile claire', () => {
  test.skip(!PHASE, 'relevé à la demande (GL_FONDS1_PHASE)');

  for (const plateau of [1, 2, 3, 4]) {
    test(`monde ${plateau} : Mon sac, tablette, projection`, async ({ browser, request }) => {
      test.setTimeout(300_000);
      fs.mkdirSync(CAPTURES, { recursive: true });
      const verifier = PHASE === 'apres';
      // Tous les formats pour les mondes 1 et 4, un par écran pour les deux autres.
      const complet = plateau === 1 || plateau === 4;
      const ctx = await createTenirGame({ stamp: Date.now(), plateau, playerCount: 8 });
      const gameId = Number(ctx.game.id);
      const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
      const poster = async (p, data = {}) => {
        const res = await request.post(`/api/gl/games/${gameId}${p}`, { headers: prof, data });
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
      const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
        headers: prof,
        data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
      });
      expect(profil.ok(), await profil.text()).toBeTruthy();

      // --- « Mon sac » ouvert (la veillée) -----------------------------------------------------
      const eleve = ctx.players[0];
      const compte = await nouvellePage(browser);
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
        tab: 'seuil',
      });
      await expect(compte.page.getByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ouvert', {
        timeout: 30_000,
      });
      // L'écran de connexion a servi à poser la session : on mesure le compte seul.
      compte.demandes.length = 0;
      await compte.page.reload();
      await expect(compte.page.getByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ouvert', {
        timeout: 30_000,
      });
      await capturer(
        compte.page,
        `p${plateau}-mon-sac`,
        complet ? [...TABLETTE, TELEPHONE] : [REPERE, TELEPHONE],
      );
      if (verifier) {
        expect(await compte.matieres()).toEqual([`table_p${plateau}`, 'veillee_toile_claire']);
      }

      // --- Tablette d'équipe --------------------------------------------------------------------
      const lien = await (
        await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
      ).json();
      const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
      const team = ctx.teams[1];
      const tablette = await nouvellePage(browser);
      await tablette.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await tablette.page.getByTestId(`gl-class-link-team-${team.id}`).click();
      await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
      if (verifier) expect(await tablette.matieres()).toEqual(['table_bois']);
      await poster('/tenir/sessions/accepter-tout');
      await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });
      await poster('/tenir/tour/ouvrir');
      await poster('/tenir/tour/phase', { phase: 'jeu' });
      tablette.demandes.length = 0;
      await tablette.page.reload();
      await expect(tablette.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
      await capturer(tablette.page, `p${plateau}-tablette`, complet ? TABLETTE : [REPERE]);
      if (verifier) expect(await tablette.matieres()).toEqual([`table_p${plateau}`]);
      // Tenue debout : l'image en hauteur, et elle seule après un rechargement.
      await tablette.page.setViewportSize(PORTRAIT);
      tablette.demandes.length = 0;
      await tablette.page.reload();
      await expect(tablette.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
      await capturer(tablette.page, `p${plateau}-tablette`, [PORTRAIT]);
      if (verifier) expect(await tablette.matieres()).toEqual([`table_p${plateau}_portrait`]);
      await tablette.page.setViewportSize(TELEPHONE);
      tablette.demandes.length = 0;
      await tablette.page.reload();
      await expect(tablette.page.getByTestId('gl-tenir-moment')).toBeVisible({ timeout: 30_000 });
      await capturer(tablette.page, `p${plateau}-tablette`, [TELEPHONE]);
      // Petit écran : bois uni, aucune image de table.
      if (verifier) expect(await tablette.matieres()).toEqual([]);

      // La nuit polaire (monde 4) : le sous-biome `toundra_hiver`, sans jouer jusqu'à sa case.
      const nuit = async (page) =>
        page.route(`**/api/gl/games/${gameId}`, async (route) => {
          const reponse = await route.fetch();
          const corps = await reponse.json();
          if (corps?.game) corps.game.chapter_biomes = [{ slug: 'toundra_hiver' }];
          await route.fulfill({ response: reponse, json: corps });
        });
      if (plateau === 4) {
        await nuit(tablette.page);
        await tablette.page.setViewportSize(REPERE);
        await tablette.page.reload();
        await expect(tablette.page.locator('[data-nuit="true"]').first()).toBeVisible({
          timeout: 30_000,
        });
        await capturer(tablette.page, 'p4-tablette-nuit', [REPERE]);
      }
      await tablette.context.close();

      // --- « Mon sac » fermé (pendant le tour) --------------------------------------------------
      await compte.page.setViewportSize(REPERE);
      await compte.page.reload();
      await expect(compte.page.getByTestId('gl-tenir-equipe')).toBeVisible({ timeout: 30_000 });
      await capturer(compte.page, `p${plateau}-compte-chemin`, complet ? [REPERE] : []);
      await compte.page
        .getByRole('tablist', { name: 'Navigation Gnomes et Licornes' })
        .getByRole('tab', { name: 'Mon sac' })
        .click();
      await expect(compte.page.getByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ferme');
      await capturer(compte.page, `p${plateau}-mon-sac-ferme`, [REPERE]);
      await compte.context.close();

      // --- Projection -------------------------------------------------------------------------
      const lienProjection = await poster('/projection-token');
      const adresse =
        lienProjection.url || `/?projection=${encodeURIComponent(lienProjection.token)}`;
      const projection = await nouvellePage(browser);
      await projection.page.goto(adresse);
      await expect(projection.page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
      await expect(projection.page.locator('.gl-projection__board').first()).toBeVisible();
      await capturer(projection.page, `p${plateau}-projection`, complet ? VIDEO : [REPERE]);
      if (verifier) expect(await projection.matieres()).toEqual([`table_p${plateau}`]);
      if (plateau === 4) {
        await nuit(projection.page);
        await projection.page.reload();
        await expect(projection.page.locator('[data-nuit="true"]').first()).toBeVisible({
          timeout: 30_000,
        });
        await capturer(projection.page, 'p4-projection-nuit', [REPERE]);
      }
      await projection.context.close();
    });
  }
});
