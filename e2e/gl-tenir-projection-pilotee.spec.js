const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { passerLeRecit } = require('./fixtures/gl-recit.fixture');
const { choixAffiche } = require('./helpers/qcmAffiche');

// Plan « le tour au tableau » (14/12/2026), lot L6 — projection pilotée depuis le poste du prof.
//
// Le poste du prof est en écran étendu : la console dans un onglet, la projection dans un autre
// onglet du MÊME navigateur (même contexte : le compte du prof est dans son `localStorage`).
// Les élèves jouent sur la projection, pour l'équipe active : lancer (dés physiques saisis),
// répondre (la projection présente la question, les choix se touchent), « On passe » sur la
// péripétie, sonder et fouiller en touchant le plateau projeté. Chaque geste part avec le compte
// du prof et l'identifiant de l'équipe active. Le même lien, ouvert dans un autre navigateur
// (autre contexte, aucun compte), reste en lecture seule : ni interrupteur, ni geste.
//
// Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
// 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
// Captures : docs/captures/gl-tableau/l6/*.png.

const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-tableau/l6';
const CAPTURES_LOT = 'docs/captures/gl-recette/projection-3';
/** Un point du paysage loin des zones d'exemple (cz-p1-01 vers (0,35 ; 0,30), cz-p1-02 vers (0,55 ; 0,30)). */
const LOIN = { x: 0.9, y: 0.12 };

async function preparer(page) {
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
  await passerLeRecit(page);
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

/** Texte du bon choix d'une question, lu en base par son énoncé (le tirage est aléatoire). */
async function bonChoix(enonce) {
  const row = await db.queryOne(
    `SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
       FROM gl_qcm_questions WHERE question = ? LIMIT 1`,
    [enonce],
  );
  if (!row) return null;
  return String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`] || '').trim();
}

/** Touche le plateau projeté au point normalisé `p` (sonde ou fouille armée). */
async function toucher(page, p) {
  const image = await page
    .getByTestId('gl-projection-board')
    .locator('.gl-board-fit-layer img')
    .first()
    .boundingBox();
  await page.mouse.click(image.x + image.width * p.x, image.y + image.height * p.y);
}

/** Appui long d'une seconde sur un geste du prof (`DEC-129`) : relâché après 1,2 s. */
async function maintenir(page, bouton) {
  await bouton.scrollIntoViewIfNeeded();
  await bouton.hover();
  await page.mouse.down();
  await page.waitForTimeout(1_200);
  await page.mouse.up();
}

/** Deux captures du même écran : 1920 × 1080, puis 1280 × 720. */
async function capturer(page, nom) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURES_LOT}/${nom}-1920x1080.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURES_LOT}/${nom}-1280x720.png` });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(300);
}

/** Réglages du jeu posés par la route du serveur e2e (autre processus : son cache suit). */
async function regler(request, prof, reglages) {
  for (const [cle, value] of Object.entries(reglages)) {
    const res = await request.put(`/api/gl/admin/settings/${cle}`, {
      headers: prof,
      data: { value },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
}

test.describe('GL — lot L6 : la projection pilotée depuis le poste du prof', () => {
  let profPourNettoyer = null;
  test.afterEach(async ({ request }) => {
    if (profPourNettoyer) {
      await request.put('/api/gl/admin/settings/gameplay.tenir_delai_debat_secondes', {
        headers: profPourNettoyer,
        data: { value: 8 },
      });
    }
    profPourNettoyer = null;
  });

  test('les élèves lancent, répondent, passent la péripétie, sondent et fouillent sur la projection ; ailleurs, lecture seule', async ({
    browser,
    request,
  }) => {
    test.setTimeout(360_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    profPourNettoyer = prof;
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const lireLeTour = async () =>
      (await request.get(api('/tenir/tour'), { headers: prof })).json();
    await regler(request, prof, {
      'gameplay.tenir_enabled': true,
      // Le délai de débat a son propre test : ici, « Valider » s'allume tout de suite.
      'gameplay.tenir_delai_debat_secondes': 0,
    });
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tableau', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const [gnomesA, gnomesB, licornesA] = ctx.teams;
    // L'ordre du tour : la plus en retard d'abord. Les Gnomes sont devant : Licornes A ouvre.
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[8].id,
      gnomesA.id,
    ]);
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[7].id,
      gnomesB.id,
    ]);
    await request.get(api('/tenir'), { headers: prof });
    const ouvert = await poster('/tenir/tour/ouvrir');
    expect(Number(ouvert.ordre[0])).toBe(Number(licornesA.id));
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const jetonProjection = await poster('/projection-token');
    const lienProjection =
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`;

    // --- Le poste du prof : la console, puis la projection dans un autre onglet ------------
    const poste = await browser.newContext(TABLEAU);
    const consolePage = await poste.newPage();
    await preparer(consolePage);
    await mountGlSession(consolePage, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(consolePage.getByRole('heading', { name: 'Console du prof' })).toBeVisible();

    const page = await poste.newPage();
    await preparer(page);
    await page.goto(lienProjection);
    const projection = page.getByTestId('gl-projection');
    const plateau = page.getByTestId('gl-projection-board');
    const commande = page.getByTestId('gl-projection-commande');
    await expect(plateau).toBeVisible({ timeout: 30_000 });
    // L'interrupteur du bandeau, allumé par défaut.
    const interrupteur = page.getByTestId('gl-projection-interrupteur');
    await expect(interrupteur).toBeVisible({ timeout: 30_000 });
    await expect(interrupteur).toHaveAttribute('aria-checked', 'true');
    await expect(interrupteur).toContainText('Les élèves jouent au tableau');
    // La console du prof n'a pas été déconnectée par la projection.
    await expect(consolePage.getByRole('heading', { name: 'Console du prof' })).toBeVisible();

    // 1. Lancer : dés physiques, saisis sur la projection (2 + 3 → « Question 2 »).
    await expect(commande).toHaveAttribute('data-geste', 'lancer', { timeout: 30_000 });
    // Les grands boutons de la projection : 64 px au moins.
    const saisir = commande.getByRole('button', { name: /Saisir le jet/ });
    expect((await saisir.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/projection-1-lancer-1920x1080.png` });
    await commande.getByLabel('Dé 1').selectOption('2');
    await commande.getByLabel('Dé 2').selectOption('3');
    await commande.getByRole('button', { name: 'Saisir le jet (5)' }).click();
    await expect
      .poll(async () => (await lireLeTour()).teams.find((t) => t.id === Number(licornesA.id)), {
        timeout: 20_000,
      })
      .toMatchObject({ pathIndex: 5, hasRolledDiceThisRound: true });

    // 2. Répondre : la projection présente la question ; ses choix se touchent.
    const repondre = commande.getByRole('button', { name: 'Répondre à la question' });
    await attendre(page, (timeout) => expect(repondre).toBeVisible({ timeout }));
    expect((await repondre.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await repondre.click();
    const carte = commande.getByTestId('gl-tenir-question');
    await expect(carte).toBeVisible({ timeout: 20_000 });
    await expect(commande).toHaveAttribute('data-geste', 'question');
    await expect(plateau).toHaveClass(/is-question-ouverte/);
    // Une seule présentation : pas de lecture seule en double.
    await page.waitForTimeout(1_500);
    await expect(page.getByTestId('gl-projection-question')).toHaveCount(0);
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    const enonce = (await carte.locator('.gl-tenir-question__enonce').innerText()).trim();
    const bon = await bonChoix(enonce);
    expect(bon, `bon choix de « ${enonce} »`).toBeTruthy();
    const choix = carte.getByTestId('gl-tenir-choix');
    const textes = (await choix.allInnerTexts()).map((t) => t.trim());
    const affiche = choixAffiche(textes, bon);
    const ligne = choix.nth(affiche.rang);
    expect((await ligne.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await expect(projection).not.toContainText(INTERDITS);
    await page.screenshot({ path: `${CAPTURES}/projection-2-question-1920x1080.png` });
    await ligne.click();
    await expect(carte.getByRole('radio', { name: affiche.texte, exact: true })).toBeChecked();
    await carte.getByRole('button', { name: 'Valider' }).click();
    await expect
      .poll(
        async () =>
          ((await lireLeTour()).round.questionsEnAttente || []).filter(
            (q) => Number(q.teamId) === Number(licornesA.id),
          ).length,
        { timeout: 20_000 },
      )
      .toBe(0);

    // 3. La bonne réponse avance d'une case (rang 6, une péripétie) : « On passe » au tableau,
    //    puis la sonde arme le plateau projeté.
    const onPasse = page.getByRole('button', { name: 'On passe' });
    // Plateau armé : il passe en grand, et la consigne se lit au bandeau.
    const consigneSonde = page
      .getByTestId('gl-projection-action')
      .getByText('sondez le paysage', { exact: false });
    // La péripétie attend la fin du verdict (file des surcouches) : la consigne de la sonde peut
    // paraître avant elle, dans la colonne (projection-3). On attend la péripétie, on la passe.
    await expect(onPasse).toBeVisible({ timeout: 60_000 });
    await page.screenshot({ path: `${CAPTURES}/projection-3-peripetie-1920x1080.png` });
    await onPasse.click();
    await expect(onPasse).toHaveCount(0, { timeout: 20_000 });
    await expect(consigneSonde).toBeVisible({ timeout: 30_000 });
    await expect(plateau).toHaveClass(/is-armee/);
    await expect(plateau).toHaveAttribute('data-armee', 'sonde');
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/projection-4-sonder-1920x1080.png` });
    await toucher(page, LOIN);
    await expect(page.getByTestId('gl-projection-commande-retour')).toContainText('Sonde :', {
      timeout: 20_000,
    });

    // 4. Fouiller : le gros bouton arme le plateau ; le toucher fouille pour l'équipe active.
    const avant = (await lireLeTour()).teams.find((t) => t.id === Number(licornesA.id)).fouilles;
    const fouiller = commande.locator('[data-geste="fouiller"]');
    await expect(fouiller).toBeVisible({ timeout: 30_000 });
    expect((await fouiller.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await fouiller.click();
    await expect(page.getByTestId('gl-projection-commande-fouille')).toContainText(
      'Touchez le paysage.',
    );
    await expect(plateau).toHaveAttribute('data-armee', 'fouille');
    // Le temps d'un double appui : le plateau armé ne fouille qu'ensuite.
    await page.waitForTimeout(1_100);
    await page.screenshot({ path: `${CAPTURES}/projection-5-fouiller-1920x1080.png` });
    await toucher(page, LOIN);
    await expect
      .poll(
        async () =>
          (await lireLeTour()).teams.find((t) => t.id === Number(licornesA.id)).fouilles.restantes,
        { timeout: 20_000 },
      )
      .toBe(Number(avant.restantes) - 1);
    await expect(plateau).not.toHaveClass(/is-armee/, { timeout: 20_000 });
    await expect(projection).not.toContainText(INTERDITS);
    // Aucune bourse, aucun sort, pas d'« Équipe suivante » sur la projection.
    await expect(projection).not.toContainText('💎');
    await expect(page.getByRole('button', { name: 'Équipe suivante' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /sort/i })).toHaveCount(0);

    // 5. L'interrupteur éteint : la projection redevient une vue, sans geste.
    await interrupteur.click();
    await expect(interrupteur).toHaveAttribute('aria-checked', 'false');
    await expect(commande).toHaveCount(0);
    await page.screenshot({ path: `${CAPTURES}/projection-6-interrupteur-eteint-1920x1080.png` });
    await interrupteur.click();
    await expect(interrupteur).toHaveAttribute('aria-checked', 'true');

    // --- Le même lien, dans un autre navigateur (aucun compte) : lecture seule -------------
    const ailleurs = await browser.newContext(TABLEAU);
    const autre = await ailleurs.newPage();
    await preparer(autre);
    await autre.goto(lienProjection);
    await expect(autre.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });
    await autre.waitForTimeout(2_000);
    await expect(autre.getByTestId('gl-projection-interrupteur')).toHaveCount(0);
    await expect(autre.getByTestId('gl-projection-commande')).toHaveCount(0);
    await expect(autre.locator('[data-geste]')).toHaveCount(0);
    await autre.screenshot({
      path: `${CAPTURES}/projection-autre-poste-lecture-seule-1920x1080.png`,
    });

    await ailleurs.close();
    await poste.close();
  });

  test('un tour complet au tableau, sans toucher la console (projection-3)', async ({
    browser,
    request,
  }) => {
    test.setTimeout(420_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    profPourNettoyer = prof;
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const lireLeTour = async () =>
      (await request.get(api('/tenir/tour'), { headers: prof })).json();
    await regler(request, prof, {
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
      // L'erreur du jour d'Olu (comme `gl-tenir-erreur-olu`) : la classe la désigne au tableau.
      'gameplay.tenir_olu_erreur_du_jour': true,
    });
    // Dés physiques saisis au tableau (le chemin est connu), sans péripétie, sans défi de case ni
    // vent : chaque équipe pose ses dés, la main passe, le voile avance.
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: {
        profil: 'complet',
        overrides: {
          surface: 'tableau',
          des_mode: 'physique',
          peripeties: false,
          defis_case: false,
          vent: false,
          chapardeur: false,
        },
      },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    // Toutes les équipes sur la case 1 : 1 + 1 les pose sur l'Étape (rang 3).
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
      ctx.markers[1].id,
      gameId,
    ]);
    // Une page trouvée par les Gnomes A attend son lecteur chez les Licornes.
    const gnomesA = ctx.teams.find((t) => t.name === 'Gnomes A');
    const zone = await db.queryOne('SELECT id FROM gl_chasse_zones WHERE zone_key = ?', [
      'cz-p1-01',
    ]);
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
       VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
      [gameId, zone.id, gnomesA.id],
    );
    await request.get(api('/tenir'), { headers: prof });
    const jetonProjection = await (
      await request.post(api('/projection-token'), { headers: prof, data: {} })
    ).json();
    const lienProjection =
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`;

    // Le poste du prof : son compte est dans ce navigateur (la console n'est jamais touchée).
    const poste = await browser.newContext(TABLEAU);
    const consolePage = await poste.newPage();
    await preparer(consolePage);
    await mountGlSession(consolePage, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(consolePage.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    const page = await poste.newPage();
    await preparer(page);
    await page.goto(lienProjection);
    const projection = page.getByTestId('gl-projection');
    const commande = page.getByTestId('gl-projection-commande');
    const gesteProf = page.getByTestId('gl-projection-geste-prof');
    await expect(page.getByTestId('gl-projection-interrupteur')).toBeVisible({ timeout: 30_000 });

    // 1. Aucun tour : « Ouvrir le tour », en appui long. Un simple clic ne fait rien.
    const ouvrir = gesteProf.getByRole('button', { name: 'Ouvrir le tour' });
    await expect(ouvrir).toBeVisible({ timeout: 30_000 });
    await expect(gesteProf).toContainText('Maintenir une seconde');
    expect((await ouvrir.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await capturer(page, 'prof-1-ouvrir-le-tour');
    await ouvrir.click();
    await page.waitForTimeout(1_500);
    expect((await lireLeTour()).round).toBeFalsy();
    await maintenir(page, ouvrir);
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('ouverture');

    // 2. Ouverture : les rôles du jour couvrent l'écran (lot roles-1) ; les cartes posées, un
    // toucher les ferme.
    // Puis « À vous de jouer ».
    const rolesDuJour = page.getByTestId('gl-projection-roles');
    await expect(rolesDuJour).toBeVisible({ timeout: 30_000 });
    await expect(rolesDuJour).not.toHaveClass(/is-donne/);
    await rolesDuJour.click();
    await expect(rolesDuJour).toHaveCount(0);
    const jouer = gesteProf.getByRole('button', { name: 'À vous de jouer' });
    await expect(jouer).toBeVisible({ timeout: 30_000 });
    await maintenir(page, jouer);
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('jeu');

    // 3. La bêtise du jour : « Qui l'a trouvée ? », un toucher désigne l'équipe.
    const tour = await lireLeTour();
    const ordre = tour.round.ordre.map(Number);
    expect(ordre).toHaveLength(4);
    const nomDe = (id) => ctx.teams.find((t) => Number(t.id) === Number(id)).name;
    const designer = page.getByTestId('gl-projection-olu-designer');
    if (tour.round.oluErreur?.texte) {
      await expect(designer).toContainText("Qui l'a trouvée ?", { timeout: 30_000 });
      await capturer(page, 'olu-1-qui-l-a-trouvee');
      await designer.getByRole('button', { name: nomDe(ordre[1]), exact: true }).click();
      await expect(page.getByTestId('gl-olu-betise-trouvee')).toContainText(
        `${nomDe(ordre[1])} a trouvé :`,
        { timeout: 30_000 },
      );
      await expect(designer).toHaveCount(0);
    }

    // 4. Les quatre équipes : les dés d'abord, puis « Nous avons fini ».
    for (let i = 0; i < ordre.length; i += 1) {
      const equipe = ordre[i];
      await expect
        .poll(async () => Number((await lireLeTour()).round.equipeActiveId), { timeout: 30_000 })
        .toBe(equipe);
      await attendre(page, (timeout) =>
        expect(commande.getByLabel('Dé 1')).toBeVisible({ timeout }),
      );
      if (i === 0) await capturer(page, 'commande-1-lancer');
      await commande.getByLabel('Dé 1').selectOption('1');
      await commande.getByLabel('Dé 2').selectOption('1');
      await commande.getByRole('button', { name: 'Saisir le jet (2)' }).click();
      // Les dés paraissent avant le geste suivant (`DEC-130`).
      const fini = commande.getByRole('button', { name: 'Nous avons fini' });
      await expect(page.getByTestId('gl-projection-des')).toBeVisible({ timeout: 30_000 });
      await expect(fini).toHaveCount(0);
      await expect(fini).toBeVisible({ timeout: 30_000 });
      const fin = page.getByTestId('gl-projection-commande-fin');
      if (i < ordre.length - 1) {
        await expect(fin).toContainText(`Main à : ${nomDe(ordre[i + 1])}`);
      } else {
        await expect(fin).toContainText('Puis le voile avance');
      }
      // « Nous avons fini » est la dernière puce, sous « Fouiller ».
      const gestes = await commande
        .locator('button[data-geste]')
        .evaluateAll((els) => els.map((e) => e.dataset.geste));
      expect(gestes.at(-1)).toBe('fini');
      if (i === 0) {
        await capturer(page, 'commande-2-nous-avons-fini');
        // Une page trouvée par les Gnomes, lue par une équipe des Licornes, au tableau.
        await page.getByTestId('gl-projection-page-a-lire').click();
        const lecteurs = page.getByTestId('gl-projection-lecteurs');
        await expect(lecteurs).toContainText('Quelle équipe la lit ?');
        const noms = (await lecteurs.getByRole('button').allInnerTexts()).map((t) => t.trim());
        expect(noms.sort()).toEqual(['Licornes A', 'Licornes B']);
        await capturer(page, 'lecture-1-quelle-equipe');
        await lecteurs.getByRole('button', { name: 'Licornes B' }).click();
        const lecture = page.getByTestId('gl-projection-commande-lecture');
        await expect(lecture).toBeVisible({ timeout: 30_000 });
        await expect(lecture).toContainText('Tenir la page · Licornes B');
        await expect(page.getByTestId('gl-projection-board')).toHaveClass(/is-question-ouverte/);
        // La page entière à gauche, la question à droite : ni coupure ni fondu.
        const pageLue = await page.getByTestId('gl-projection-page-lue').evaluate((el) => ({
          defile: el.scrollHeight - el.clientHeight,
          masque: getComputedStyle(el).maskImage,
          droite: el.getBoundingClientRect().right,
          question: el.nextElementSibling.getBoundingClientRect().left,
        }));
        expect(pageLue.defile).toBeLessThanOrEqual(0);
        expect(pageLue.masque).toBe('none');
        expect(pageLue.droite).toBeLessThanOrEqual(pageLue.question);
        await capturer(page, 'lecture-2-question');
        await lecture
          .getByTestId('gl-tenir-choix')
          .filter({ hasText: 'Que la forêt respire' })
          .click();
        await lecture.getByRole('button', { name: 'Tenir' }).click();
        await expect(page.getByTestId('gl-projection-retour')).toBeVisible({
          timeout: 30_000,
        });
        const page1 = await db.queryOne(
          'SELECT etat, tenue_par_team_id FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ?',
          [gameId, zone.id],
        );
        expect(page1.etat).toBe('tenue');
        expect(Number(page1.tenue_par_team_id)).toBe(
          Number(ctx.teams.find((t) => t.name === 'Licornes B').id),
        );
        await expect(fini).toBeVisible({ timeout: 30_000 });
      }
      await expect(projection).not.toContainText(INTERDITS);
      await fini.click();
      // Il reste des fouilles : le premier toucher le dit, le second (posé) passe la main.
      const quandMeme = commande.getByRole('button', { name: 'Finir quand même' });
      await expect(quandMeme).toBeVisible();
      await expect(fin).toContainText('Il reste');
      await page.waitForTimeout(1_100);
      await quandMeme.click();
    }

    // 5. La dernière équipe a fini : « Lancer le dé gris », en appui long.
    const deGris = gesteProf.getByRole('button', { name: 'Lancer le dé gris' });
    await expect(deGris).toBeVisible({ timeout: 30_000 });
    await capturer(page, 'prof-2-de-gris');
    await maintenir(page, deGris);
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('souffle');
    await expect(page.getByTestId('gl-projection-des')).toBeVisible({ timeout: 30_000 });

    // 6. Après le voile : « Clore le tour » ; la carte « À la prochaine séance », sans indice.
    const clore = gesteProf.getByRole('button', { name: 'Clore le tour' });
    await expect(clore).toBeVisible({ timeout: 30_000 });
    await maintenir(page, clore);
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('clos');
    const accroche = page.getByTestId('gl-projection-accroche');
    await expect(accroche).toBeVisible({ timeout: 30_000 });
    await expect(accroche).not.toContainText('Une page dort encore');
    await expect(accroche.getByRole('button', { name: 'Ouvrir le tour' })).toBeVisible();
    await capturer(page, 'prof-3-a-la-prochaine-seance');
    await expect(projection).not.toContainText(INTERDITS);
    await expect(projection).not.toContainText('💎');

    // La console n'a servi qu'à porter le compte du prof : aucun geste n'en est parti.
    const gestesConsole = await db.queryAll(
      `SELECT event_type FROM gl_game_events WHERE game_id = ? AND event_type = 'turn_change'
         AND JSON_EXTRACT(COALESCE(payload_json, '{}'), '$.passe') = true`,
      [gameId],
    );
    expect(gestesConsole).toHaveLength(0);
    await poste.close();
  });

  // Panne du 31/12/2026 : aux séances 1 et 2 du chapitre 1, le voile est fermé ; la dernière équipe
  // n'avait aucun bouton, et le tour ne se finissait que depuis la console.
  test('voile encore fermé (séance 1) : le tour se finit et se clôt au tableau ; aucun double appui ne coûte', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    profPourNettoyer = prof;
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const lireLeTour = async () =>
      (await request.get(api('/tenir/tour'), { headers: prof })).json();
    await regler(request, prof, {
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
    });
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: {
        profil: 'complet',
        overrides: { surface: 'tableau', des_mode: 'physique', peripeties: false, vent: false },
      },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    await db.execute(
      `UPDATE gl_games SET tenir_overrides_json =
         JSON_SET(COALESCE(tenir_overrides_json, '{}'), '$.escalier', TRUE, '$.escalier_pas', 1)
       WHERE id = ?`,
      [gameId],
    );
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
      ctx.markers[1].id,
      gameId,
    ]);
    const ouvert = await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    // Les deux premières équipes ont joué ; l'avant-dernière a la main.
    await poster('/tenir/tour/equipe-suivante');
    await poster('/tenir/tour/equipe-suivante');
    const jeton = await poster('/projection-token');

    const poste = await browser.newContext(TABLEAU);
    const consolePage = await poste.newPage();
    await preparer(consolePage);
    await mountGlSession(consolePage, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    const page = await poste.newPage();
    await preparer(page);
    await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    const projection = page.getByTestId('gl-projection');
    const commande = page.getByTestId('gl-projection-commande');
    const gesteProf = page.getByTestId('gl-projection-geste-prof');
    const fini = commande.locator('button[data-geste="fini"]');
    const fouiller = commande.locator('button[data-geste="fouiller"]');
    const jouer = async () => {
      await expect(commande.getByLabel('Dé 1')).toBeVisible({ timeout: 30_000 });
      await commande.getByLabel('Dé 1').selectOption('1');
      await commande.getByLabel('Dé 2').selectOption('1');
      await commande.getByRole('button', { name: 'Saisir le jet (2)' }).click();
      await expect(fini).toBeVisible({ timeout: 30_000 });
      await expect(projection).not.toHaveAttribute('data-grand', /./, { timeout: 20_000 });
    };
    const restantes = async (id) =>
      Number((await lireLeTour()).teams.find((t) => t.id === id).fouilles.restantes);
    const [avantDerniere, derniere] = ouvert.ordre.map(Number).slice(-2);

    // Un double appui sur « Fouiller » : le second toucher tombe sur le plateau, sans fouiller.
    await jouer();
    const bouton = await fouiller.boundingBox();
    const centre = [bouton.x + bouton.width / 2, bouton.y + bouton.height / 2];
    await page.mouse.click(...centre);
    await page.waitForTimeout(500);
    await page.mouse.click(...centre);
    await expect(page.getByTestId('gl-projection-board')).toHaveClass(/is-armee/);
    await page.waitForTimeout(1_000);
    expect(await restantes(avantDerniere)).toBe(2);
    await commande.getByRole('button', { name: 'Arrêter de fouiller' }).click();
    await expect(projection).not.toHaveAttribute('data-grand', /./, { timeout: 20_000 });

    // Un double appui sur « Nous avons fini » : la main ne passe pas, il reste deux fouilles.
    await fini.dblclick();
    await expect(fini).toHaveText('Finir quand même');
    await expect(page.getByTestId('gl-projection-commande-fin')).toContainText(
      'Il reste 2 fouilles',
    );
    await page.waitForTimeout(1_100);
    expect(Number((await lireLeTour()).round.equipeActiveId)).toBe(avantDerniere);
    await fini.click();
    await expect
      .poll(async () => Number((await lireLeTour()).round.equipeActiveId), { timeout: 20_000 })
      .toBe(derniere);

    // La dernière équipe : elle finit, le prof passe à la suite, sans un mot du voile.
    await jouer();
    const fin = page.getByTestId('gl-projection-commande-fin');
    await expect(fin).toContainText('Puis on passe à la suite');
    await fini.click();
    await page.waitForTimeout(1_100);
    await fini.click();
    await expect(gesteProf.getByRole('button', { name: 'Lancer le dé gris' })).toHaveCount(0);
    await maintenir(page, gesteProf.getByRole('button', { name: 'Passer à la suite' }));
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('souffle');
    const clore = gesteProf.getByRole('button', { name: 'Clore le tour' });
    await expect(clore).toBeVisible({ timeout: 30_000 });
    await maintenir(page, clore);
    await expect
      .poll(async () => (await lireLeTour()).round?.phase, { timeout: 20_000 })
      .toBe('clos');
    await expect(projection).not.toContainText(INTERDITS);
    await poste.close();
  });
});
