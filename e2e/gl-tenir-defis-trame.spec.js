const { test, expect } = require('@playwright/test');
const { queryOne, queryAll, execute } = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const core = require('../lib/shared/glTrameCore');
const catalogue = require('../data/gl/tenir/trame-reseaux.json');
const ranger = require('../data/gl/tenir/trame-ranger.json');
const adaptations = require('../data/gl/tenir/trame-adaptations.json');

// « Tenir à deux », lot 3 — défis de la Trame ; chantier « recette », lot veillee-1 : la veillée
// (« Le défi du soir », « Autres défis ») et « Vérifier ensemble » (DEC-132) — on place sans
// verdict, puis on vérifie.
// Une tablette d'équipe (Gnomes, hors tour) relève un Retisser niveau 5 de bout en bout, puis
// « Le bon rôle » par « Vérifier ensemble » ; un téléphone d'élève (Licorne, avec compte) relève
// une trame altérée en mode liste ; le prof lit le suivi dans sa console. Aucune ressource ne bouge.
// Captures : docs/captures/tenir-v2/defis-*.png, docs/captures/gl-recette/veillee-1/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const BIOME = 'savane';
const savane = catalogue.reseaux.find((r) => r.biome === BIOME);

/** Somme des bourses de la partie : un défi n'y touche jamais. */
async function bourses(gameId) {
  const row = await queryOne(
    `SELECT COALESCE(SUM(p.health_points), 0) AS pv, COALESCE(SUM(p.power_points), 0) AS gemmes
       FROM gl_players p INNER JOIN gl_team_members m ON m.player_id = p.id
      WHERE m.game_id = ?`,
    [gameId],
  );
  return `${row.pv}|${row.gemmes}`;
}

/** Trois pages de veillée du plateau 1, hors de toute zone de chasse : ce qu'un défi peut donner. */
async function semerPagesDeVeillee() {
  for (const [i, lettre] of ['a', 'b', 'c'].entries()) {
    await execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible, biome_slug,
          plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES (?, 'feuillet', ?, 'La savane respire.', 'La savane respire.', 'La savane respire.', 'savane',
          1, 'boite', ?, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif'`,
      [`e2e-trame-veillee-${lettre}`, `Page de veillée ${lettre}`, -20 + i],
    );
  }
}

/** Ouvre un défi de la veillée : « Commencer » s'il est le défi du soir, sinon le tiroir. */
async function ouvrirDefi(page, type, unite) {
  await expect(page.getByTestId('gl-defis')).toBeVisible();
  const bouton = page.getByTestId(`gl-defi-ouvrir-${type}-${unite}`);
  if (await bouton.count()) {
    const tiroir = page.getByTestId('gl-veillee-tiroir');
    if (!(await tiroir.evaluate((el) => el.open))) await tiroir.locator('summary').click();
    await bouton.click();
  } else {
    await page.getByTestId('gl-veillee-commencer').click();
  }
  await expect(page.getByTestId('gl-defi')).toBeVisible();
}

/** « Vérifier ensemble » : le bouton s'allume après le délai de débat (8 s par défaut). */
async function verifier(page) {
  const bouton = page.getByTestId('gl-trame-verifier');
  await expect(bouton).toBeEnabled({ timeout: 20_000 });
  await bouton.click();
}

/** Toucher une tuile, puis sa colonne (DEC-135). */
async function placer(page, code, colonne) {
  await page.getByTestId(`gl-trame-tuile-bouton-${code}`).click();
  await page.getByTestId(`gl-trame-ranger-vers-${colonne}`).click();
}

async function sansIntro(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera, le test la passera */
    }
  });
}

test.describe('GL — défis de la Trame', () => {
  test('Retisser niveau 5 sur tablette, trame altérée sur téléphone, suivi du prof', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;

    // Le serveur e2e tourne dans un autre processus : écrire par sa route périme son cache.
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    // « Vérifier ensemble » s'allume après le délai de débat (DEC-132) : 8 s, la valeur par
    // défaut (une autre suite a pu le laisser à 0).
    const debat = await request.put('/api/gl/admin/settings/gameplay.tenir_delai_debat_secondes', {
      headers: prof,
      data: { value: 8 },
    });
    expect(debat.ok(), await debat.text()).toBeTruthy();
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    await semerPagesDeVeillee();
    const avant = await bourses(gameId);

    // --- Tablette d'équipe (Gnomes), hors tour : Retisser niveau 5 ---------------------------
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const tablette = await browser.newContext({
      viewport: { width: 1024, height: 768 },
      deviceScaleFactor: 2,
    });
    const page = await tablette.newPage();
    page.setDefaultTimeout(20_000);
    await page.setExtraHTTPHeaders(GL);
    await sansIntro(page);
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    // Sessions protégées (ensemble unifié, M13) : la tablette demande à rejoindre l'équipe ; le
    // prof l'accepte (« Tout accepter »).
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    const acceptee = await request.post(api('/tenir/sessions/accepter-tout'), {
      headers: prof,
      data: {},
    });
    expect(acceptee.ok(), await acceptee.text()).toBeTruthy();
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    await expect(page.getByTestId('gl-defis-entree-bouton')).toHaveText('La veillée');
    await page.getByTestId('gl-defis-entree-bouton').click();
    await expect(page.getByTestId('gl-defis')).toBeVisible();
    // La veillée (DEC-133, DEC-135) : un défi du soir, puis le tiroir « Autres défis ».
    await expect(page.getByTestId('gl-defis-plein').locator('h2')).toHaveText('La veillée');
    await expect(page.getByTestId('gl-veillee-sous-titre')).toHaveText('Retissez la Trame');
    await expect(page.getByTestId('gl-veillee-soir')).toContainText('Le défi du soir');
    await expect(page.getByTestId('gl-veillee-commencer')).toHaveText('Commencer');
    await page.screenshot({ path: 'docs/captures/gl-recette/veillee-1/veillee-tablette-1024.png' });
    // Les Gnomes retissent et réparent ; les défis des Licornes ne leur sont pas proposés. Aucun
    // niveau fermé n'est montré : seul le prochain (DEC-108).
    await expect(page.getByTestId(`gl-defi-ouvrir-retisser-${BIOME}:7`)).toHaveCount(0);
    await expect(page.getByTestId('gl-defis')).not.toContainText('s’ouvre quand');
    await expect(page.getByTestId('gl-veillee-prochain')).toHaveText('Prochain niveau : 7 cartes');
    await expect(page.locator('[data-testid^="gl-defi-ouvrir-alteree-"]')).toHaveCount(0);
    await ouvrirDefi(page, 'retisser', `${BIOME}:5`);

    const board = page.getByTestId('gl-trame-board');
    await expect(board).toBeVisible();
    await expect(board).toHaveAttribute('data-mode', 'plateau');
    const modele = core.buildReseau(savane, 5);
    const nom = Object.fromEntries(modele.cartes.map((c) => [c.code, c.nom]));
    const relier = async (de, vers) => {
      await page.getByTestId(`gl-trame-carte-${de}`).click();
      await page.getByTestId(`gl-trame-carte-${vers}`).click();
    };
    // Une flèche dans le mauvais sens : posée sans verdict ; « Vérifier ensemble » la dit — au
    // « vous », sur l'écran de l'équipe —, jamais punie ; on la retire.
    const [premier] = modele.liens;
    await relier(premier.vers, premier.de);
    await expect(page.getByTestId('gl-trame-compteur')).toHaveText('1 flèche posée');
    await expect(page.locator('.gl-trame-legende li.is-posee')).toHaveCount(1);
    await expect(page.getByTestId('gl-trame-verifier')).toHaveText('Vérifier ensemble');
    await expect(page.getByTestId('gl-trame-attente')).toContainText('Mettez-vous d’accord');
    await verifier(page);
    const inversee = page.locator('.gl-trame-legende li.is-inversee');
    await expect(inversee).toContainText('Regardez le sens');
    await expect(page.getByTestId('gl-trame-manquent')).toContainText('Il manque encore');
    await page
      .getByRole('button', {
        name: `Retirer la flèche de la carte « ${nom[premier.vers]} » vers la carte « ${nom[premier.de]} »`,
      })
      .click();
    await expect(inversee).toHaveCount(0);

    // Les liens du niveau, puis une flèche vers les décomposeurs.
    const dec = modele.decomposeurs[0];
    const sommet = modele.cartes.find(
      (c) => c.role === 'consommateur' && !modele.liens.some((l) => l.de === c.code),
    );
    for (const [i, l] of modele.liens.entries()) {
      await relier(l.de, l.vers);
      await expect(page.getByTestId('gl-trame-compteur')).toHaveText(
        i === 0 ? '1 flèche posée' : `${i + 1} flèches posées`,
      );
    }
    await relier(sommet.code, dec);
    // Tout est posé : rien n'est jugé tant que l'équipe ne vérifie pas.
    await expect(page.getByTestId('gl-defi-reussi')).toHaveCount(0);
    await expect(page.locator('.gl-trame-legende li.is-trouvee')).toHaveCount(0);
    await page.getByTestId('gl-trame-verification').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'docs/captures/tenir-v2/defis-retisser-tablette.png' });
    await page.screenshot({
      path: 'docs/captures/gl-recette/veillee-1/defi-avant-verification-1024.png',
    });
    await verifier(page);
    const reussi = page.getByTestId('gl-defi-reussi');
    await expect(reussi).toBeVisible();
    await expect(reussi).not.toContainText(/gemme|cœur/i);
    await expect(reussi).toBeInViewport();
    // La page gagnée est nommée, et s'ouvre sur la tablette de l'équipe (`DEC-183`).
    await expect(reussi).toContainText('Une page rejoint votre carnet');
    await page.screenshot({ path: 'docs/captures/tenir-v2/defis-retisser-reussi.png' });
    await page.screenshot({
      path: 'docs/captures/gl-recette/veillee-1/defi-apres-verification-1024.png',
    });
    await reussi.getByRole('button', { name: 'Lire la page' }).click();
    const pageGagnee = page.getByTestId('gl-page-feuille');
    await expect(pageGagnee.getByRole('button', { name: 'Dénouez la ficelle' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pageGagnee).toHaveCount(0);
    // Retour à la veillée : le niveau suivant s'est ouvert.
    await page.getByRole('button', { name: 'Retour aux défis' }).click();
    await expect(page.getByTestId('gl-defis')).toBeVisible();
    const sept = page.getByTestId(`gl-defi-ouvrir-retisser-${BIOME}:7`);
    if (!(await sept.count())) {
      await expect(page.getByTestId('gl-veillee-soir-nom')).toContainText('7 cartes');
    }

    // « Le bon rôle » par « Vérifier ensemble » : une carte à côté revient à la pile.
    const jeuRole = ranger.jeux.find((j) => j.code === `role-${BIOME}`);
    await ouvrirDefi(page, 'ranger', `role:${BIOME}`);
    await expect(page.getByTestId('gl-trame-tout-placer')).toHaveText(
      'Placez toutes les cartes avant de vérifier.',
    );
    await expect(page.getByTestId('gl-trame-verifier')).toHaveCount(0);
    const [aCote] = jeuRole.cartes;
    const ailleurs = ranger.familles.role.categories.find((c) => c.code !== aCote.categorie).code;
    for (const c of jeuRole.cartes) {
      await placer(page, c.code, c.code === aCote.code ? ailleurs : c.categorie);
    }
    await expect(page.getByTestId('gl-trame-compteur')).toHaveText(
      `${jeuRole.cartes.length} sur ${jeuRole.cartes.length} placées`,
    );
    await verifier(page);
    const pasEncore = page.getByTestId(`gl-trame-retour-${aCote.code}`);
    await expect(pasEncore).toHaveText('Pas encore.');
    await expect(page.getByTestId('gl-trame-pile')).toContainText(aCote.nom);
    await expect(page.getByTestId('gl-defi')).not.toContainText(aCote.pourquoi);
    await expect(page.getByTestId('gl-defi-reussi')).toHaveCount(0);
    await placer(page, aCote.code, aCote.categorie);
    await verifier(page);
    await expect(page.getByTestId('gl-defi-reussi')).toBeVisible();
    await expect(page.getByTestId(`gl-trame-retour-${aCote.code}`)).toContainText(aCote.pourquoi);
    await tablette.close();

    // --- La veillée sur deux autres formats : tablette 1280 × 800, téléphone 390 × 844 -------
    for (const [largeur, hauteur, nomCapture] of [
      [1280, 800, 'veillee-tablette-1280.png'],
      [390, 844, 'veillee-telephone-390.png'],
    ]) {
      const format = await browser.newContext({
        viewport: { width: largeur, height: hauteur },
        deviceScaleFactor: 1,
      });
      const ecran = await format.newPage();
      ecran.setDefaultTimeout(20_000);
      const eleveGnome = ctx.players.find((p) => Number(p.teamId) === Number(gnomes.id));
      await mountGlSession(ecran, {
        token: eleveGnome.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleveGnome.pseudo,
          userId: String(eleveGnome.id),
          teamId: Number(eleveGnome.teamId),
        },
        tab: 'seuil',
      });
      await ecran.getByTestId('gl-defis-entree-bouton').click();
      await expect(ecran.getByTestId('gl-veillee-sous-titre')).toHaveText('Retisse la Trame');
      await expect(ecran.getByTestId('gl-veillee-soir')).toBeVisible();
      // Cibles de 48 px au moins, texte de 18 px au moins (DEC-135).
      const mesures = await ecran.evaluate(() => {
        const vue = document.querySelector('[data-testid="gl-defis-plein"]');
        const cibles = [...vue.querySelectorAll('button, summary')].filter(
          (el) => el.getBoundingClientRect().height > 0,
        );
        const textes = [...vue.querySelectorAll('p, li, h5, summary, button')].filter(
          (el) => el.getBoundingClientRect().height > 0,
        );
        const nom = (el) =>
          `${el.tagName.toLowerCase()}.${String(el.className).split(' ').join('.')} « ${el.textContent.trim().slice(0, 30)} »`;
        return {
          petitesCibles: cibles
            .filter((el) => el.getBoundingClientRect().height < 48)
            .map((el) => `${nom(el)} ${Math.round(el.getBoundingClientRect().height)} px`),
          petitsTextes: textes
            .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 18)
            .map((el) => `${nom(el)} ${getComputedStyle(el).fontSize}`),
        };
      });
      expect(mesures.petitesCibles, `${largeur} px`).toEqual([]);
      expect(mesures.petitsTextes, `${largeur} px`).toEqual([]);
      expect(
        await ecran.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);
      await ecran.screenshot({ path: `docs/captures/gl-recette/veillee-1/${nomCapture}` });
      await format.close();
    }

    // --- Téléphone d'un élève (Licorne, avec compte) : la trame altérée, mode liste ----------
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(licornes.id));
    const telephone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    const tel = await telephone.newPage();
    tel.setDefaultTimeout(20_000);
    await mountGlSession(tel, {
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
    await tel.getByTestId('gl-defis-entree-bouton').click();
    await expect(tel.getByTestId('gl-defis')).toBeVisible();
    const retiree = savane.scenarios_trame_alteree[0];
    await expect(tel.locator('[data-testid^="gl-defi-ouvrir-retisser-"]')).toHaveCount(0);
    await ouvrirDefi(tel, 'alteree', `${BIOME}:${retiree}`);
    const liste = tel.getByTestId('gl-trame-board');
    await expect(liste).toBeVisible();
    await expect(liste).toHaveAttribute('data-mode', 'liste');
    // Aucun défilement horizontal sur un téléphone.
    expect(
      await tel.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);

    const niveau9 = core.buildReseau(savane, core.TRAME_NIVEAU_ALTEREE);
    const attendu = core.cascade(niveau9, retiree);
    const aPrevoir = niveau9.cartes.filter((c) => c.code !== retiree);
    const juste = (code) => attendu.effets[code] || 'rien';
    const touchee = aPrevoir.find((c) => juste(c.code) !== 'rien');
    // Une première prédiction à côté : « Pas encore », sans donner la réponse.
    for (const c of aPrevoir) {
      const valeur = c.code === touchee.code ? 'rien' : juste(c.code);
      await tel.getByTestId(`gl-trame-prediction-${c.code}-${valeur}`).click();
    }
    await verifier(tel);
    const retour = tel.getByTestId(`gl-trame-retour-${touchee.code}`);
    await expect(retour).toContainText('Pas encore');
    await expect(retour).not.toContainText(/faux|raté|perdu/i);
    await expect(tel.getByTestId('gl-defi-reussi')).toHaveCount(0);
    await retour.scrollIntoViewIfNeeded();
    await tel.screenshot({ path: 'docs/captures/tenir-v2/defis-alteree-telephone.png' });
    await tel.getByTestId(`gl-trame-prediction-${touchee.code}-${juste(touchee.code)}`).click();
    await verifier(tel);
    await expect(tel.getByTestId('gl-defi-reussi')).toBeVisible();
    await expect(tel.getByTestId('gl-defi-reussi')).toContainText(
      /^Défi réussi\. (Une page rejoint ton carnet|La Trame se resserre)/,
    );
    await telephone.close();

    // --- Le prof : onglet « Défis », suivi par élève, lancer pour une équipe (1920×1080) -----
    const consoleProf = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const pageProf = await consoleProf.newPage();
    pageProf.setDefaultTimeout(20_000);
    await mountGlSession(pageProf, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await pageProf
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    // Les onglets de la console sont dans « Menu » pendant « Jouer le tour ».
    await pageProf.getByTestId('gl-topbar-menu').click();
    await pageProf.getByRole('tab', { name: 'Défis' }).click();
    const suivi = pageProf.getByTestId('gl-defis-suivi');
    await expect(suivi).toBeVisible();
    await expect(suivi.locator('tbody tr')).toHaveCount(8);
    // Le suivi nomme les élèves (nom puis prénom), dans l'ordre alphabétique.
    const nomEleve = `${eleve.pseudo.split('-')[1].toUpperCase()} J`;
    const ligne = suivi
      .locator('tbody tr')
      .filter({ has: pageProf.getByRole('rowheader', { name: nomEleve, exact: true }) });
    await expect(ligne).toContainText('1 réussi');
    const noms = await suivi.locator('tbody th').allInnerTexts();
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, 'fr')));
    await expect(suivi).not.toContainText(/classement|rang|score/i);
    await suivi.scrollIntoViewIfNeeded();
    await pageProf.screenshot({ path: 'docs/captures/tenir-v2/defis-suivi-console.png' });
    // Le prof lance un défi pour l'autre équipe de Gnomes : plateau libre sur le grand écran.
    const autres = ctx.teams.filter((t) => t.type === 'gnome')[1];
    await pageProf.getByTestId(`gl-defis-console-equipe-${autres.id}`).click();
    await ouvrirDefi(pageProf, 'retisser', `${BIOME}:5`);
    await expect(pageProf.getByTestId('gl-trame-board')).toHaveAttribute('data-mode', 'plateau');
    await consoleProf.close();

    // --- Ce qui est écrit : des réussites, des pages, aucune ressource -----------------------
    const reussites = await queryAll(
      'SELECT type, unite, mode, page_feuillet_code FROM gl_trame_reussites WHERE game_id = ?',
      [gameId],
    );
    expect(reussites.filter((r) => r.type === 'retisser' && r.mode === 'equipe').length).toBe(2);
    expect(reussites.filter((r) => r.type === 'alteree')).toHaveLength(1);
    expect(await bourses(gameId)).toBe(avant);
    const evenements = await queryOne(
      "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'defi_trame_reussi'",
      [gameId],
    );
    expect(Number(evenements.n)).toBeGreaterThanOrEqual(2);
  });
  // Ensemble unifié (M21) : trois défis de plus, ouverts aux deux peuples, sans nouvel écran.
  test('Le bon rôle, Le bon pays et Les fils de l’adaptation, pour une Licorne comme pour un Gnome', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    await semerPagesDeVeillee();
    const avant = await bourses(gameId);

    const ouvrirSeuil = async (eleve, viewport) => {
      const contexte = await browser.newContext({ viewport, deviceScaleFactor: 2 });
      const page = await contexte.newPage();
      page.setDefaultTimeout(20_000);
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
      await page.getByTestId('gl-defis-entree-bouton').click();
      await expect(page.getByTestId('gl-defis')).toBeVisible();
      return { contexte, page };
    };
    const membre = (type) => {
      const equipe = ctx.teams.find((t) => t.type === type);
      return ctx.players.find((p) => Number(p.teamId) === Number(equipe.id));
    };

    // --- Une Licorne : « Le bon rôle », puis « Le bon pays » ---------------------------------
    const licorne = await ouvrirSeuil(membre('unicorn'), { width: 1024, height: 768 });
    const tab = licorne.page;
    // Les trois défis communs sont proposés à côté de ceux de son peuple.
    // (Le défi du soir en haut, les autres au tiroir « Autres défis ».)
    await expect(tab.locator('[data-type="ranger"][data-famille="role"]')).toBeAttached();
    await expect(tab.locator('[data-type="ranger"][data-famille="pays"]')).toBeAttached();
    await expect(tab.locator('[data-type="adaptation"]')).toBeAttached();
    await ouvrirDefi(tab, 'ranger', `role:${BIOME}`);
    const jeu = ranger.jeux.find((j) => j.code === `role-${BIOME}`);
    await expect(tab.getByTestId('gl-defi')).toHaveAttribute('data-type', 'ranger');
    await expect(tab.getByTestId('gl-defi')).toContainText(
      ranger.familles.role.consigne.replace(/'/g, '’'),
    );
    // Une carte dans la mauvaise colonne : à la vérification, « Pas encore. », sans la réponse.
    const [premiere] = jeu.cartes;
    const autre = ranger.familles.role.categories.find((c) => c.code !== premiere.categorie).code;
    for (const c of jeu.cartes) {
      await placer(tab, c.code, c.code === premiere.code ? autre : c.categorie);
    }
    await verifier(tab);
    const retour = tab.getByTestId(`gl-trame-retour-${premiere.code}`);
    await expect(retour).toContainText('Pas encore.');
    await expect(retour).not.toContainText(premiere.pourquoi);
    await expect(tab.getByTestId('gl-defi')).not.toContainText(/faux|raté|perdu/i);
    await placer(tab, premiere.code, premiere.categorie);
    await verifier(tab);
    await expect(retour).toContainText(premiere.pourquoi);
    await expect(tab.getByTestId('gl-defi-reussi')).toBeVisible();
    await expect(tab.getByTestId('gl-defi-reussi')).not.toContainText(/gemme|cœur/i);
    await expect(tab.getByTestId('gl-trame-bilan')).toHaveText(jeu.bilan);
    await tab.getByTestId('gl-trame-bilan').scrollIntoViewIfNeeded();
    await tab.screenshot({ path: 'docs/captures/tenir-v2/defis-bon-role-tablette.png' });
    await tab.getByRole('button', { name: 'Retour aux défis' }).click();

    await ouvrirDefi(tab, 'ranger', 'pays:p1');
    const pays = ranger.jeux.find((j) => j.code === 'pays-p1');
    await expect(tab.getByTestId(`gl-trame-indice-${pays.cartes[0].code}`)).toContainText(
      pays.cartes[0].indice,
    );
    await tab.screenshot({ path: 'docs/captures/tenir-v2/defis-bon-pays-tablette.png' });
    for (const c of pays.cartes) await placer(tab, c.code, c.categorie);
    await verifier(tab);
    await expect(tab.getByTestId('gl-defi-reussi')).toBeVisible();
    await expect(tab.getByTestId('gl-trame-bilan')).toHaveText(pays.bilan);
    await licorne.contexte.close();

    // --- Un Gnome : « Les fils de l'adaptation », sur le plateau de flèches ------------------
    const gnome = await ouvrirSeuil(membre('gnome'), { width: 1024, height: 768 });
    const g = gnome.page;
    await ouvrirDefi(g, 'adaptation', `adaptation:${BIOME}`);
    const board = g.getByTestId('gl-trame-board');
    await expect(board).toBeVisible();
    const modele = core.buildAdaptation(adaptations.biomes.find((b) => b.biome === BIOME));
    const relier = async (de, vers) => {
      await g.getByTestId(`gl-trame-carte-${de}`).click();
      await g.getByTestId(`gl-trame-carte-${vers}`).click();
    };
    // Un fil à l'envers : dit à la vérification, jamais puni — on le retire.
    const [fil] = modele.liens;
    await relier(fil.vers, fil.de);
    await verifier(g);
    const inversee = g.locator('.gl-trame-legende li.is-inversee');
    await expect(inversee).toContainText('Regarde le sens');
    const nom = Object.fromEntries(modele.cartes.map((c) => [c.code, c.nom]));
    await g
      .getByRole('button', {
        name: `Retirer la flèche de la carte « ${nom[fil.vers]} » vers la carte « ${nom[fil.de]} »`,
      })
      .click();
    await expect(inversee).toHaveCount(0);
    for (const l of modele.liens) await relier(l.de, l.vers);
    await verifier(g);
    await expect(g.getByTestId('gl-defi-reussi')).toBeVisible();
    await g.getByTestId('gl-defi').scrollIntoViewIfNeeded();
    await g.screenshot({ path: 'docs/captures/tenir-v2/defis-adaptation-tablette.png' });
    await gnome.contexte.close();

    // --- Ce qui est écrit : trois réussites, aucune ressource --------------------------------
    const reussites = await queryAll(
      'SELECT type, unite FROM gl_trame_reussites WHERE game_id = ? ORDER BY id',
      [gameId],
    );
    expect(reussites.map((r) => `${r.type}|${r.unite}`)).toEqual([
      `ranger|role:${BIOME}`,
      'ranger|pays:p1',
      `adaptation|adaptation:${BIOME}`,
    ]);
    expect(await bourses(gameId)).toBe(avant);
  });
});
