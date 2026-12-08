const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const db = require('../database');
const {
  createTenirGame,
  importExempleChasse,
  setPlayerBourses,
} = require('../tests/helpers/glTenirFixtures');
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
//
// Chantier G&L « interface joueurs », lot compte-2 (`DEC-108`) — le sac ouvert en trois cartes :
// un compte neuf tient en trois hauteurs d'écran au plus sur un téléphone (390 × 844), sans rien
// de verrouillé ; « Mes badges » et « Les pages de la caravane » sont deux lignes, en bas.
// Captures : docs/captures/gl-interface/compte-2/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = 'docs/captures/gl-decisions/ecrans-8';
const DOSSIER_COMPTE_2 = 'docs/captures/gl-interface/compte-2';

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
    await expect(gnome.page.getByRole('heading', { name: 'Mon expédition' })).toBeVisible();
    await expect(gnome.page.getByTestId('gl-seuil-niveau')).toHaveText('Niveau 1');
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
      for (const titre of ['Ce soir, tu peux…', 'Mon expédition', 'Mes sorts']) {
        await expect(compte.page.getByRole('heading', { name: titre })).toHaveCount(0);
      }
      await expect(compte.page.getByTestId('gl-copiste-marges')).toHaveCount(0);
      await expect(compte.page.getByTestId('gl-seuil-lignes')).toHaveCount(0);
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

  test('compte neuf, sac ouvert : trois cartes, deux lignes, trois hauteurs d’écran au plus (390 × 844)', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    fs.mkdirSync(DOSSIER_COMPTE_2, { recursive: true });
    const stamp = Date.now();
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.voyageur_enabled',
      'modules.table_de_jeu_enabled',
      'modules.rewards_enabled',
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

    const equipe = ctx.teams.find((t) => t.type === 'gnome');
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(equipe.id));
    const entrer = (page) =>
      mountGlSession(page, {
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

    // --- Un téléphone : 390 × 844 -------------------------------------------------------------
    const HAUTEUR = 844;
    const telephone = await ouvrir(browser, { width: 390, height: HAUTEUR });
    const page = telephone.page;
    await entrer(page);
    const sac = page.getByTestId('gl-seuil');
    await expect(sac).toHaveAttribute('data-etat', 'ouvert', { timeout: 30_000 });

    // Les trois cartes, dans l'ordre ; une carte sans rien à montrer (« Mes sorts » d'un compte
    // neuf) est absente, jamais vide.
    await expect(sac.locator('h3').first()).toHaveText('Ce soir, tu peux…');
    const expedition = page.getByTestId('gl-seuil-carte-expedition');
    await expect(expedition.getByRole('heading', { name: 'Mon expédition' })).toBeVisible();
    await expect(expedition.getByRole('button', { name: 'Rejoindre le chemin' })).toBeVisible();
    await expect(expedition.getByTestId('gl-seuil-niveau')).toHaveText('Niveau 1');
    await expect(expedition.getByRole('progressbar')).toHaveCount(2);
    // Une seule ligne pour la prochaine chose qui s'ouvre.
    await expect(expedition.getByTestId('gl-seuil-prochaine')).toHaveText(/^Au niveau \d+ : .+\.$/);
    await expect(sac.getByText(/Au niveau \d+ :/)).toHaveCount(1);

    // En bas, deux lignes : les badges (repliés) et les pages de la caravane (un lien).
    const badges = page.getByTestId('gl-seuil-badges-ligne');
    await expect(badges).toHaveText(/^Mes badges : 0 sur \d+$/);
    await expect(badges).toHaveAttribute('aria-expanded', 'false');
    const pages = page.getByTestId('gl-seuil-pages-ligne');
    await expect(pages).toHaveText(/^Les pages de la caravane : 0 tenue sur \d+$/);
    await expect(page.getByTestId('gl-carnet-classe')).toHaveCount(0);

    const mesures = await page.evaluate(() => {
      const sacEl = document.querySelector('[data-testid="gl-seuil"]');
      const lignes = Array.from(sacEl.querySelectorAll('.gl-seuil-repli__ligne'));
      return {
        hauteur: document.documentElement.scrollHeight,
        deborde: document.documentElement.scrollWidth > window.innerWidth + 1,
        verrous: sacEl.textContent.includes('🔒'),
        grises: sacEl.querySelectorAll('button:disabled, [aria-disabled="true"], .is-locked')
          .length,
        lignesBasses: lignes.filter((l) => l.getBoundingClientRect().height < 44).length,
        derniere: sacEl.lastElementChild?.getAttribute('data-testid'),
      };
    });
    expect(mesures.verrous, 'aucun verrou sur l’écran').toBe(false);
    expect(mesures.grises, 'rien de grisé').toBe(0);
    expect(mesures.deborde, 'pas de défilement horizontal').toBe(false);
    expect(mesures.lignesBasses, 'les deux lignes se touchent (44 px au moins)').toBe(0);
    expect(mesures.derniere).toBe('gl-seuil-lignes');
    // La cible du lot : trois hauteurs d'écran au plus.
    expect(mesures.hauteur, `hauteur de la page : ${mesures.hauteur} px`).toBeLessThanOrEqual(
      3 * HAUTEUR,
    );
    await page.screenshot({ path: `${DOSSIER_COMPTE_2}/mon-sac-390x844.png`, fullPage: true });

    // « Mes badges » dépliée : trois badges au plus, puis la vitrine complète dans une feuille.
    await badges.click();
    await expect(badges).toHaveAttribute('aria-expanded', 'true');
    const proches = page.getByTestId('gl-seuil-badges-proches');
    await expect(proches).toBeVisible();
    expect(await proches.locator('.gl-seuil-proche').count()).toBeLessThanOrEqual(3);
    expect(await proches.innerText()).not.toContain('🔒');
    // La fin de la page : la ligne dépliée entière, au-dessus de la barre du bas.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: `${DOSSIER_COMPTE_2}/mon-sac-badges-ouverts.png` });
    await proches.getByRole('button', { name: 'Voir tous mes badges' }).click();
    const feuille = page.getByRole('dialog', { name: 'Mes badges' });
    await expect(feuille.getByTestId('gl-rewards-panel')).toBeVisible();
    // La vitrine complète : un badge à obtenir montre son dessin, jamais un cadenas.
    expect(await feuille.innerText()).not.toContain('🔒');
    await page.keyboard.press('Escape');
    await expect(feuille).toHaveCount(0);

    // « Les pages de la caravane » mène au carnet, où vit la liste des indices.
    await pages.click();
    await expect(page.getByTestId('gl-carnet-classe')).toBeVisible();
    await expect(page.getByTestId('gl-seuil')).toHaveCount(0);
    await telephone.context.close();

    // --- Un ordinateur : 1 280 × 800 ----------------------------------------------------------
    const ordinateur = await ouvrir(browser, { width: 1280, height: 800 });
    await entrer(ordinateur.page);
    await expect(ordinateur.page.getByTestId('gl-seuil')).toHaveAttribute('data-etat', 'ouvert', {
      timeout: 30_000,
    });
    await expect(ordinateur.page.getByTestId('gl-seuil-badges-ligne')).toBeVisible();
    await ordinateur.page.screenshot({
      path: `${DOSSIER_COMPTE_2}/mon-sac-1280x800.png`,
      fullPage: true,
    });
    await ordinateur.context.close();
  });

  test('plateau 3, à la veillée : « Mes sorts » montre les sorts qui se jouent d’ici, « Lancer » ouvre l’assistant', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const stamp = Date.now();
    const ctx = await createTenirGame({ plateau: 3, playerCount: 8, stamp });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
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

    const equipe = ctx.teams.find((t) => t.type === 'unicorn');
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(equipe.id));
    await setPlayerBourses(eleve.id, 0, 6);

    const compte = await ouvrir(browser, { width: 390, height: 844 });
    const page = compte.page;
    await mountGlSession(page, {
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
    const sac = page.getByTestId('gl-seuil');
    await expect(sac).toHaveAttribute('data-etat', 'ouvert', { timeout: 30_000 });
    const carte = page.getByTestId('gl-seuil-carte-sorts');
    await expect(carte.getByRole('heading', { name: 'Mes sorts' })).toBeVisible();

    // Les sorts du chapitre servis à son équipe pour le camp et la veillée : chacun son prix, en
    // gemme dessinée, et son bouton. La liste vient du serveur, qui ne sert que son peuple.
    const sorts = carte.getByTestId('gl-seuil-sort');
    await expect(sorts.first()).toBeVisible({ timeout: 15_000 });
    const noms = await sorts.locator('strong').allInnerTexts();
    expect(noms).toContain('Lettre');
    for (const sort of await sorts.all()) {
      await expect(sort.getByTestId('gl-sort-prix').getByTestId('gl-gemme')).toHaveCount(1);
      await expect(sort.getByRole('button', { name: /^Lancer / })).toBeEnabled();
    }
    // Un sort du tour ne se joue pas du sac : la Progression (« 2 par case ») n'y est pas.
    expect(noms).not.toContain('Progression');
    // Le but de l'année, en jauge vers ses 8 gemmes : 6 sur 8, sans bouton.
    const but = carte.getByTestId('gl-seuil-but');
    await expect(but.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '6');
    await expect(but.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '8');
    await expect(but.getByRole('button')).toHaveCount(0);
    // Rien de verrouillé, rien de grisé.
    const mesures = await page.evaluate(() => {
      const sacEl = document.querySelector('[data-testid="gl-seuil"]');
      return {
        verrous: sacEl.textContent.includes('🔒'),
        grises: sacEl.querySelectorAll('button:disabled, [aria-disabled="true"], .is-locked')
          .length,
      };
    });
    expect(mesures.verrous).toBe(false);
    expect(mesures.grises).toBe(0);

    // « Lancer » ouvre l'assistant sur ce sort.
    await sorts
      .filter({ hasText: 'Lettre' })
      .getByRole('button', { name: 'Lancer Lettre' })
      .click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: /Lettre/ })).toBeVisible();
    await compte.context.close();
  });
});
