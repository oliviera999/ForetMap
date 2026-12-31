const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Audit de l'interface du 30/12/2026 (U2, U3, U4, U5, B6) — l'écran d'équipe sur un petit écran :
//
// 1. La fouille : un indice et « Arrêter de fouiller » se voient sans défiler.
// 2. Une question : le plateau se replie sur un écran étroit ou bas, l'énoncé est au moins aussi
//    grand que les réponses (48 px au moins), « Valider » se voit, la page ne défile pas.
// 3. Répondue : le plateau revient avec son zoom ; la question et la réponse donnée se lisent
//    au-dessus du retour, « Continuer » se voit.
// 4. Téléphone couché : le plateau à gauche, la carte à droite, le bandeau sur une ligne.

const GL = { 'X-Foretmap-Product': 'gl' };
const TABLETTE = { width: 1024, height: 768 };
const TAILLES = [
  { width: 390, height: 844, replie: true, entiere: true },
  { width: 360, height: 640, replie: true },
  { width: 844, height: 390, replie: true },
  { width: 768, height: 1024, replie: false, entiere: true },
  { ...TABLETTE, replie: false, entiere: true },
];

/** Dans la zone d'exemple `cz-p1-01` (centre 0,35 ; 0,30). */
const ZONE = { x: 0.35, y: 0.3 };

const nom = (t) => `${t.width}×${t.height}`;

/** Le bas et le haut d'un élément, dans la partie de la colonne qui se voit. */
async function seVoitEntier(locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const colonne = el.closest('.gl-tenir-ecran__action').getBoundingClientRect();
    return r.top >= colonne.top - 1 && r.bottom <= Math.min(colonne.bottom, innerHeight) + 1;
  });
}

async function pageSansDefilement(page, t) {
  const p = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    h: document.documentElement.scrollHeight,
  }));
  expect(p.h, `${nom(t)} : la page ne défile pas`).toBeLessThanOrEqual(t.height);
  expect(p.w, `${nom(t)} : rien ne dépasse en largeur`).toBeLessThanOrEqual(t.width);
}

/** Change de taille et laisse la mise en page se poser. */
async function taille(page, t) {
  await page.setViewportSize({ width: t.width, height: t.height });
  await page.waitForTimeout(500);
}

test.describe('GL — l’écran d’équipe sur un petit écran', () => {
  test('fouille, question et retour tiennent à l’écran ; le plateau replié garde son zoom', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const poster = async (path, data = {}) => {
      const res = await request.post(`/api/gl/games/${gameId}${path}`, { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
    };
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const context = await browser.newContext({ viewport: TABLETTE });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    await page.setExtraHTTPHeaders(GL);
    await page.addInitScript(() => localStorage.setItem('gl_intro_seen', '1'));
    await servirPlateau(page);
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    const moment = page.getByTestId('gl-tenir-moment');
    const plateau = page.getByTestId('gl-tenir-plateau');
    const image = plateau.locator('.gl-board-fit-layer img').first();
    const fouiller = page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]');
    await expect(async () => {
      if (!(await fouiller.isVisible())) await page.reload();
      await expect(fouiller).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 60_000 });

    // --- 1. La fouille ---
    await fouiller.click();
    // La carte passe en grand (`gl-carte-plein-cadre.spec.js`) ; refermée, la fouille continue dans
    // la carte du moment.
    await page.getByRole('button', { name: 'Fermer la grande carte' }).click();
    const indices = page.getByTestId('gl-indices-caravane');
    const arreter = moment.getByRole('button', { name: 'Arrêter de fouiller' });
    for (const t of TAILLES) {
      await taille(page, t);
      await pageSansDefilement(page, t);
      expect(await seVoitEntier(arreter), `${nom(t)} : « Arrêter de fouiller » se voit`).toBe(true);
      expect(await seVoitEntier(indices), `${nom(t)} : les indices se voient`).toBe(true);
      await expect(plateau, `${nom(t)} : on fouille sur le plateau`).toBeVisible();
    }

    // --- 4. Couché : côte à côte, bandeau sur une ligne ---
    await taille(page, { width: 844, height: 390 });
    const boitePlateau = await plateau.boundingBox();
    const boiteAction = await page.getByTestId('gl-tenir-action').boundingBox();
    expect(boiteAction.x).toBeGreaterThanOrEqual(boitePlateau.x + boitePlateau.width - 1);
    expect((await page.getByTestId('gl-tenir-bandeau').boundingBox()).height).toBeLessThan(64);
    const nomEquipe = await page.locator('.gl-tenir-bandeau__nom').boundingBox();
    const phase = await page.getByTestId('gl-tenir-phase').boundingBox();
    expect(phase.x, 'la phase ne couvre pas le nom').toBeGreaterThanOrEqual(
      nomEquipe.x + nomEquipe.width - 1,
    );

    // --- 2. La question, après un zoom sur le plateau du téléphone ---
    const telephone = TAILLES[0];
    await taille(page, telephone);
    const avant = await image.boundingBox();
    const point = {
      x: avant.x + avant.width * ZONE.x,
      y: avant.y + avant.height * ZONE.y,
    };
    await page.mouse.move(point.x, point.y);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(500);
    const zoome = await image.boundingBox();
    expect(zoome.width, 'le plateau a zoomé').toBeGreaterThan(avant.width * 1.05);
    await page.mouse.click(zoome.x + zoome.width * ZONE.x, zoome.y + zoome.height * ZONE.y);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    const carte = page.getByTestId('gl-tenir-question');
    const enonce = carte.locator('.gl-tenir-question__enonce');
    const choix = carte.getByTestId('gl-tenir-choix');
    const valider = carte.locator('.gl-tenir-question__actions button').first();
    for (const t of [...TAILLES].reverse()) {
      await taille(page, t);
      await pageSansDefilement(page, t);
      if (t.replie) await expect(plateau, `${nom(t)} : plateau replié`).toBeHidden();
      else await expect(plateau, `${nom(t)} : plateau à côté, flouté`).toBeVisible();
      expect(await seVoitEntier(enonce), `${nom(t)} : l’énoncé se voit`).toBe(true);
      expect(await seVoitEntier(valider), `${nom(t)} : le bouton se voit`).toBe(true);
      const corps = (l) => l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(await corps(enonce)).toBeGreaterThanOrEqual(await corps(choix.first()));
      for (const c of await choix.all()) {
        expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(48);
        if (t.entiere) expect(await seVoitEntier(c), `${nom(t)} : chaque réponse`).toBe(true);
      }
    }

    // --- 3. Le retour : la réponse donnée au-dessus, le plateau et son zoom revenus ---
    const texteEnonce = (await enonce.innerText()).trim();
    const texteChoix = (await choix.first().innerText()).trim();
    await choix.first().click();
    await expect(valider).toBeEnabled({ timeout: 20_000 });
    await valider.click();
    await expect(moment).toHaveAttribute('data-etat', 'retour', { timeout: 20_000 });
    await expect(plateau).toBeVisible();
    await page.waitForTimeout(500);
    const revenu = await image.boundingBox();
    expect(Math.abs(revenu.width - zoome.width), 'le zoom est gardé').toBeLessThan(2);
    const donnee = page.getByTestId('gl-tenir-reponse-donnee');
    await expect(donnee).toContainText(texteEnonce);
    await expect(donnee).toContainText(texteChoix);
    for (const t of TAILLES) {
      await taille(page, t);
      await pageSansDefilement(page, t);
      expect(
        await seVoitEntier(page.getByTestId('gl-tenir-continuer')),
        `${nom(t)} : « Continuer » se voit`,
      ).toBe(true);
    }
    await context.close();
  });
});
