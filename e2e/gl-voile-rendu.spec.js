const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { PLATEAU_SVG } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « projection », lot voile-1 (`DEC-140`) — le voile qui efface (rendu A), sur la
// table de jeu : au tableau en 1024 × 768, 1280 × 800 et 1920 × 1080, et sur une tablette en
// 1024 × 768. Deux fonds : le plateau d'exemple des e2e (16:10, couleurs franches) et une
// peinture réelle du plateau 2 (sable pâle, 1360 × 762 : la capture du dépôt
// `docs/captures/tenir-v2/zones-plateau-2.jpg`, contours de zones dessinés compris).
// Le calque du voile prend le rapport de l'image ; les pions restent au-dessus.
// Captures : docs/captures/gl-projection/voile-1/<etat>-<fond>-<écran>.png, `etat` venant de
// VOILE_CAPTURE_ETAT (« apres » par défaut ; « avant » pour la série prise avant le lot).

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = 'docs/captures/gl-projection/voile-1';
const ETAT = process.env.VOILE_CAPTURE_ETAT === 'avant' ? 'avant' : 'apres';
const PEINT = fs.readFileSync(
  path.join(__dirname, '../docs/captures/tenir-v2/zones-plateau-2.jpg'),
);
const FONDS = [
  { nom: 'exemple', contentType: 'image/svg+xml', body: PLATEAU_SVG, rapport: 1.6 },
  { nom: 'peint', contentType: 'image/jpeg', body: PEINT, rapport: 1360 / 762 },
];
const PROJECTIONS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|krâ|kraa/i;

async function servirFond(page, fond) {
  await page.route('**/maps/map-foret.svg', (route) =>
    route.fulfill({ contentType: fond.contentType, body: fond.body }),
  );
}

test.describe('GL — le voile qui efface (lot voile-1)', () => {
  for (const fond of FONDS) {
    test(`projection et tablette, plateau ${fond.nom}`, async ({ browser, request }) => {
      test.setTimeout(240_000);
      fs.mkdirSync(DOSSIER, { recursive: true });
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
      const regler = async (cle, value) => {
        const res = await request.put(`/api/gl/admin/settings/${cle}`, {
          headers: prof,
          data: { value },
        });
        expect(res.ok(), await res.text()).toBeTruthy();
      };
      await regler('gameplay.tenir_enabled', true);
      await regler('modules.table_de_jeu_enabled', true);
      const profil = await request.put(api('/tenir/profil'), {
        headers: prof,
        data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
      });
      expect(profil.ok(), await profil.text()).toBeTruthy();

      // Un tour : les équipes avancent, puis le voile avance de plusieurs cases.
      await poster('/tenir/tour/ouvrir');
      await poster('/tenir/tour/phase', { phase: 'jeu' });
      for (const [i, equipe] of ctx.teams.entries()) {
        await poster('/tenir/lancer', {
          mode: 'libre',
          teamId: equipe.id,
          cases: Math.min(12, 6 + i * 2),
          motif: 'voile (e2e)',
        });
      }
      await poster('/tenir/tour/phase', { phase: 'souffle', faces: [4] });

      // --- Au tableau --------------------------------------------------------------------------
      const jeton = await poster('/projection-token');
      const context = await browser.newContext({
        viewport: PROJECTIONS[0],
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await page.setExtraHTTPHeaders(GL);
      await servirFond(page, fond);
      await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
      const plateau = page.getByTestId('gl-projection-board');
      const voile = plateau.getByTestId('gl-voile-layer');
      await expect(voile).toBeVisible({ timeout: 30_000 });
      await expect(voile).toHaveAttribute('data-mode', 'palir');
      await expect(plateau.locator('.gl-board-fit-layer img').first()).toBeVisible();
      if (ETAT === 'apres') {
        // Le repère suit l'image chargée : même rapport que le cadre du plateau.
        await expect(async () => {
          const box = await voile.evaluate((el) => {
            const [, , w, h] = el.getAttribute('viewBox').split(' ').map(Number);
            const r = el.getBoundingClientRect();
            return { repere: w / h, cadre: r.width / r.height };
          });
          expect(Math.abs(box.repere - fond.rapport)).toBeLessThan(0.02);
          expect(Math.abs(box.repere - box.cadre)).toBeLessThan(0.02);
        }).toPass({ timeout: 15_000 });
        await expect(voile.locator('.gl-voile-lisere')).toHaveCount(1);
        await expect(voile.locator('.gl-voile-brume')).toHaveCount(1);
        await expect(voile.locator('.gl-voile-anneau-trait')).toHaveCount(1);
        // Les pions sont posés au-dessus du voile : le calque n'a pas de z-index, et les
        // figurines viennent après lui (z-index 6 et plus).
        const pionsDessus = await voile.evaluate((el) => {
          const fanion = document.querySelector('[data-testid="gl-board-mascot-fanion"]');
          if (!fanion) return 'pas de fanion';
          if (getComputedStyle(el).zIndex !== 'auto') return 'voile avec z-index';
          return el.compareDocumentPosition(fanion) & Node.DOCUMENT_POSITION_FOLLOWING
            ? 'dessus'
            : 'dessous';
        });
        expect(pionsDessus).toBe('dessus');
      }
      await expect(page.getByTestId('gl-projection')).not.toContainText(INTERDITS);
      for (const vue of PROJECTIONS) {
        await page.setViewportSize(vue);
        // Le glissement du voile dure 1,6 s.
        await page.waitForTimeout(2_000);
        await page.screenshot({
          path: `${DOSSIER}/${ETAT}-${fond.nom}-projection-${vue.width}x${vue.height}.png`,
        });
      }
      await context.close();

      // --- Une tablette ------------------------------------------------------------------------
      const lien = await (
        await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
      ).json();
      const jetonClasse = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
      // Une équipe qui n'est pas sous le voile (la première l'est).
      const equipe = ctx.teams[1];
      const tContext = await browser.newContext({
        viewport: { width: 1024, height: 768 },
        deviceScaleFactor: 1,
      });
      const tPage = await tContext.newPage();
      tPage.setDefaultTimeout(20_000);
      await tPage.setExtraHTTPHeaders(GL);
      await tPage.addInitScript(() => {
        try {
          localStorage.setItem('gl_intro_seen', '1');
        } catch (_) {
          /* stockage indisponible : l'intro s'affichera */
        }
      });
      await servirFond(tPage, fond);
      await tPage.goto(`/?classe=${encodeURIComponent(jetonClasse)}`);
      await tPage.getByTestId(`gl-class-link-team-${equipe.id}`).click();
      await expect(tPage.getByTestId('gl-class-link-attente')).toBeVisible();
      const acceptee = await request.post(api('/tenir/sessions/accepter-tout'), {
        headers: prof,
        data: {},
      });
      expect(acceptee.ok(), await acceptee.text()).toBeTruthy();
      await expect(tPage.getByTestId('gl-team-session')).toBeVisible({ timeout: 30_000 });
      const tVoile = tPage.getByTestId('gl-voile-layer');
      await expect(async () => {
        if (!(await tVoile.isVisible())) await tPage.reload();
        await expect(tVoile).toBeVisible({ timeout: 8_000 });
      }).toPass({ timeout: 40_000 });
      await expect(tVoile).toHaveAttribute('data-mode', 'palir');
      // Une péripétie tirée à l'arrivée peut couvrir le plateau : l'équipe passe.
      const passe = tPage.getByRole('button', { name: 'On passe' });
      if (await passe.isVisible().catch(() => false)) await passe.click();
      await expect(passe).toHaveCount(0, { timeout: 15_000 });
      await tPage.waitForTimeout(2_000);
      await tPage.screenshot({ path: `${DOSSIER}/${ETAT}-${fond.nom}-tablette-1024x768.png` });
      await tContext.close();
    });
  }
});
