const { test, expect } = require('@playwright/test');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « décisions », lot ecrans-7 — la table de jeu, sans aucune image dans la
// médiathèque (les replis CSS) : la tablette d'une équipe Gnome et d'une équipe Licorne (deux
// cadres distincts), la même avec l'interrupteur « Table de jeu » coupé (l'écran d'avant), l'état
// « Le voile avance », et la barre d'un élève en une ligne à 1 024 px.
// Mesures (getComputedStyle) : sur la tablette, aucun texte de la carte du moment sous 17 px,
// aucun bouton sous 48 px, rien ne défile à 1 024 × 768.
// Captures : docs/captures/gl-decisions/ecrans-7/*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = 'docs/captures/gl-decisions/ecrans-7';

async function ouvrir(browser, options = TABLETTE) {
  const context = await browser.newContext(options);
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
  return { context, page };
}

/** Tailles calculées de l'écran d'équipe : textes de la carte, boutons, défilement. */
async function mesuresTypo(page) {
  return page.evaluate(() => {
    const racine = document.querySelector('[data-testid="gl-tenir-equipe"]');
    const carte = racine?.querySelector('.gl-tenir-moment__carte');
    const petitsTextes = [];
    if (carte) {
      for (const el of carte.querySelectorAll('*')) {
        const texte = [...el.childNodes]
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent.trim())
          .join('');
        if (!texte) continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const taille = parseFloat(style.fontSize);
        if (taille < 17)
          petitsTextes.push(`${el.className || el.tagName} ${taille}px « ${texte} »`);
      }
    }
    const petitsBoutons = [...(racine?.querySelectorAll('button') || [])]
      // Les repères et les pastilles du plateau peint sont au lot ecrans-9 : hors de ce contrôle.
      .filter((b) => b.offsetParent !== null && !b.closest('.gl-tenir-ecran__plateau'))
      .map((b) => ({ texte: b.textContent.trim(), h: b.getBoundingClientRect().height }))
      .filter((b) => b.h < 48)
      .map((b) => `${b.texte} ${b.h}px`);
    const doc = document.documentElement;
    return {
      petitsTextes,
      petitsBoutons,
      defile: doc.scrollHeight > window.innerHeight + 1 || doc.scrollWidth > window.innerWidth + 1,
      peuple: racine?.getAttribute('data-peuple') || null,
      table: !!racine?.classList.contains('gl-table'),
      cadre: racine ? getComputedStyle(racine).borderTopColor : null,
    };
  });
}

test.describe('GL — la table de jeu (lot ecrans-7)', () => {
  test('tablettes Gnome et Licorne, interrupteur coupé, voile qui avance, barre d’un élève', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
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

    // --- Deux tablettes : une équipe Gnome, une équipe Licorne -------------------------------
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const tablettes = [];
    for (const equipe of [gnomes, licornes]) {
      const t = await ouvrir(browser);
      await servirPlateau(t.page);
      await t.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await t.page.getByTestId(`gl-class-link-team-${equipe.id}`).click();
      await expect(t.page.getByTestId('gl-class-link-attente')).toBeVisible();
      tablettes.push(t);
    }
    const acceptee = await request.post(api('/tenir/sessions/accepter-tout'), {
      headers: prof,
      data: {},
    });
    expect(acceptee.ok(), await acceptee.text()).toBeTruthy();
    for (const t of tablettes) {
      await expect(t.page.getByTestId('gl-team-session')).toBeVisible({ timeout: 30_000 });
    }
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    const [tGnome, tLicorne] = tablettes;
    for (const [t, peuple, nom] of [
      [tGnome, 'gnome', 'tablette-gnome'],
      [tLicorne, 'licorne', 'tablette-licorne'],
    ]) {
      const equipe = t.page.getByTestId('gl-tenir-equipe');
      await expect(equipe).toBeVisible({ timeout: 30_000 });
      await expect(async () => {
        if (!(await t.page.getByTestId('gl-tenir-maintenant').isVisible())) await t.page.reload();
        await expect(t.page.getByTestId('gl-tenir-maintenant')).toBeVisible({ timeout: 8_000 });
      }).toPass({ timeout: 40_000 });
      await expect(equipe).toHaveClass(/gl-table/);
      await expect(equipe).toHaveAttribute('data-peuple', peuple);
      await expect(t.page.locator('.gl-tenir-moment__role')).toContainText(', à toi');
      const m = await mesuresTypo(t.page);
      expect(m.petitsTextes, 'textes de la carte du moment sous 17 px').toEqual([]);
      expect(m.petitsBoutons, 'boutons sous 48 px').toEqual([]);
      expect(m.defile, 'la tablette défile à 1 024 × 768').toBe(false);
      await t.page.screenshot({ path: `${DOSSIER}/${nom}.png` });
    }
    // Deux cadres distincts.
    const cadreGnome = (await mesuresTypo(tGnome.page)).cadre;
    const cadreLicorne = (await mesuresTypo(tLicorne.page)).cadre;
    expect(cadreGnome).not.toBe(cadreLicorne);

    // --- Interrupteur coupé : l'écran d'avant ------------------------------------------------
    await regler('modules.table_de_jeu_enabled', false);
    await tGnome.page.reload();
    await expect(tGnome.page.getByTestId('gl-tenir-maintenant')).toBeVisible({ timeout: 30_000 });
    await expect(tGnome.page.locator('.gl-table')).toHaveCount(0);
    await expect(tGnome.page.locator('.gl-tenir-moment__role')).not.toContainText('à toi');
    await tGnome.page.screenshot({ path: `${DOSSIER}/tablette-gnome-table-coupee.png` });
    await regler('modules.table_de_jeu_enabled', true);

    // --- Le voile avance ---------------------------------------------------------------------
    await poster('/tenir/tour/phase', { phase: 'souffle' });
    await tLicorne.page.reload();
    const moment = tLicorne.page.getByTestId('gl-tenir-moment');
    await expect(moment).toHaveAttribute('data-etat', 'souffle', { timeout: 30_000 });
    await expect(tLicorne.page.getByTestId('gl-tenir-moment-souffle')).toContainText(
      'Le voile avance.',
    );
    // Sans image : le texte seul, ni émoji ni icône.
    await expect(tLicorne.page.getByTestId('gl-tenir-moment-souffle')).not.toContainText('🌫️');
    await expect(tLicorne.page.getByTestId('gl-tenir-phase')).toContainText('Le voile avance');
    await tLicorne.page.screenshot({ path: `${DOSSIER}/tablette-licorne-voile-avance.png` });

    // --- La barre d'un élève, en une ligne à 1 024 px ----------------------------------------
    const eleve = ctx.players[0];
    const compte = await ouvrir(browser, { viewport: { width: 1024, height: 768 } });
    await servirPlateau(compte.page);
    await mountGlSession(compte.page, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: Number(eleve.teamId),
      },
      tab: 'maps',
    });
    const barre = compte.page.getByRole('banner');
    await expect(barre).toHaveClass(/gl-topbar--table/, { timeout: 30_000 });
    await expect(compte.page.locator('.gl-app.gl-table')).toHaveCount(1);
    await expect(compte.page.getByTestId('gl-topbar-compte')).toContainText(eleve.pseudo);
    await expect(compte.page.getByText(/^v\d+\.\d+\.\d+$/)).toHaveCount(0);
    const uneLigne = await barre.evaluate((el) => {
      // Le bandeau de l'équipe a sa propre ligne, sous la barre ; il arrive avec le tour.
      const enfants = [...el.children].filter(
        (c) => c.getBoundingClientRect().height > 0 && !c.matches('.gl-topbar__bandeau'),
      );
      const hauts = enfants.map((c) => Math.round(c.getBoundingClientRect().top));
      return {
        hauteur: el.getBoundingClientRect().height,
        ecart: Math.max(...hauts) - Math.min(...hauts),
      };
    });
    const nom = compte.page.getByTestId('gl-topbar-compte').locator('.gl-user-name');
    expect((await nom.boundingBox()).width, 'le prénom reste lisible').toBeGreaterThan(60);
    expect(uneLigne.ecart, 'les blocs de la barre sont sur une ligne').toBeLessThan(24);
    // « Mon profil » et « Déconnexion » restent atteignables, au clavier.
    await compte.page.getByTestId('gl-topbar-compte-bouton').focus();
    await compte.page.keyboard.press('Enter');
    await expect(compte.page.getByRole('button', { name: 'Mon profil' })).toBeVisible();
    await expect(compte.page.getByRole('button', { name: 'Déconnexion' })).toBeVisible();
    await compte.page.keyboard.press('Escape');
    await barre.screenshot({ path: `${DOSSIER}/barre-eleve.png` });

    for (const t of [...tablettes, compte]) await t.context.close();
  });
});
