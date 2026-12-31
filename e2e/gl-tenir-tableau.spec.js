const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { lirePageEntiere } = require('./fixtures/gl-page.fixture');
const { choixAffiche, memeChoix } = require('./helpers/qcmAffiche');

// Chantier G&L « décisions », lot ecrans-4 — au tableau, un seul écran d'équipe.
//
// 1. Console « Jouer le tour », surface tableau : le bloc « Équipe active » monte l'écran de
//    l'équipe active. Le prof y joue ses gestes pour elle — lancer, question (une seule
//    présentation, plateau flouté), sonde, fouille, piste d'un « pas encore », lecture —, puis
//    « Équipe suivante » ; « Passer » avant la fin ; « Le voile avance » après la dernière
//    équipe. Aucune bourse dans le bloc. Pendant ce temps, une tablette lit « Le tour se joue au
//    tableau. », et la projection montre la question posée sur son plateau flouté.
// 2. Surface tablette : à l'arrivée sur une case question, une seule présentation (la carte du
//    moment, aucune fenêtre du plateau) ; après un « pas encore », la piste s'ouvre en feuille,
//    puis « Revenir au jeu » rend la même carte.
//
// Repères des fixtures (rang) : 0 Départ · 1 Question 1 · 2 Trame 1 · 3 Étape · 4 Souffle 1 ·
// 5 Question 2 · 6 Péripétie · 7 Trame 2 · 8 Étape 2 · 9 Question 3 · 10 Souffle 2 · 11 Camp.
// Zones d'exemple du plateau 1 : cz-p1-01 autour de (0,35 ; 0,30), cz-p1-02 autour de (0,55 ; 0,30).
// Captures : docs/captures/gl-decisions/ecrans-4/*.png.

const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/ecrans-4';
/** Captures « après » du lot tablette-1 (chantier interface joueurs, DEC-110). */
const INTERFACE = 'docs/captures/gl-interface/tablette-1';
const LOIN = { x: 0.92, y: 0.9 };
const ZONE_1 = { x: 0.36, y: 0.335 };

async function ouvrir(browser, options) {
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

/** Répond à la carte de question affichée dans `zone` : juste, ou exprès à côté. */
async function repondre(zone, { juste }) {
  const carte = zone.getByTestId('gl-tenir-question');
  await expect(carte).toBeVisible();
  const enonce = (await carte.locator('.gl-tenir-question__enonce').innerText()).trim();
  const bon = await bonChoix(enonce);
  expect(bon, `bon choix de « ${enonce} »`).toBeTruthy();
  // DEC-110 : chaque choix est une ligne pleine largeur qui se touche partout (le texte suffit).
  const choix = carte.getByTestId('gl-tenir-choix');
  const textes = (await choix.allInnerTexts()).map((t) => t.trim());
  const cible = juste ? choixAffiche(textes, bon).texte : textes.find((t) => !memeChoix(t, bon));
  await choix.nth(textes.indexOf(cible)).click();
  await expect(carte.getByRole('radio', { name: cible, exact: true })).toBeChecked();
  await expect(choix.nth(textes.indexOf(cible))).toHaveClass(/is-choisi/);
  const valider = carte.locator('.gl-tenir-question__actions button').first();
  await expect(valider).toBeEnabled({ timeout: 20_000 });
  await valider.click();
  return enonce;
}

/** Touche le plateau de `zone` au point normalisé `p` (fouille ou sonde). */
async function toucher(page, zone, p) {
  const plateau = zone.getByTestId('gl-tenir-plateau');
  await plateau.scrollIntoViewIfNeeded();
  // La carte remplit son cadre et déborde : la montrer entière met tout le paysage à portée.
  const entiere = plateau.getByRole('button', { name: 'Voir toute la carte' });
  if (await entiere.isVisible()) {
    await entiere.click();
    await page.waitForTimeout(500);
  }
  // Une fouille armée agrandit la carte à tout l'écran : viser une fois qu'elle est posée.
  const calque = plateau.locator('.gl-board-fit-layer img').first();
  let image = null;
  for (let calmes = 0; calmes < 3;) {
    await page.waitForTimeout(100);
    const place = await calque.boundingBox();
    calmes = JSON.stringify(place) === JSON.stringify(image) ? calmes + 1 : 0;
    image = place;
  }
  await page.mouse.click(image.x + image.width * p.x, image.y + image.height * p.y);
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

/** Une fiche d'espèce d'essai, reliée à la zone `cz-p1-01` : c'est la piste d'un « pas encore ». */
async function poserLaPiste(code) {
  await db.execute(
    `INSERT INTO gl_species (species_code, biome_slug, type, nom_commun, role_ecologique, statut, created_at, updated_at)
     VALUES (?, 'jungle_afc', 'faune', 'Fourmi de la piste', 'Elle nettoie le sol de la forêt.', 'actif', NOW(), NOW())`,
    [code],
  );
  await db.execute(
    "UPDATE gl_chasse_zones SET especes_json = ?, glossaire_json = NULL WHERE zone_key = 'cz-p1-01'",
    [JSON.stringify([code])],
  );
}

async function retirerLaPiste(code) {
  await db
    .execute(
      "UPDATE gl_chasse_zones SET especes_json = NULL, glossaire_json = NULL WHERE zone_key = 'cz-p1-01'",
    )
    .catch(() => {});
  await db.execute('DELETE FROM gl_species WHERE species_code = ?', [code]).catch(() => {});
}

test.describe('GL — lot ecrans-4 : au tableau, un seul écran d’équipe', () => {
  let fiche = null;
  test.afterEach(async ({ request }) => {
    if (fiche) await retirerLaPiste(fiche.code);
    if (fiche?.prof) {
      await request.put('/api/gl/admin/settings/gameplay.tenir_delai_debat_secondes', {
        headers: fiche.prof,
        data: { value: 8 },
      });
    }
    fiche = null;
  });

  test('console au tableau : deux équipes jouent depuis le bloc « Équipe active », puis « Le voile avance » ; la tablette et la projection suivent', async ({
    browser,
    request,
  }) => {
    test.setTimeout(420_000);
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
    const lireLeTour = async () =>
      (await request.get(api('/tenir/tour'), { headers: prof })).json();
    fiche = { code: `SPE${String(Date.now()).slice(-7)}`, prof };
    await poserLaPiste(fiche.code);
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

    const [gnomesA, gnomesB, licornesA, licornesB] = ctx.teams;
    // L'ordre du tour : la plus en retard d'abord. Les Licornes partent du départ, les Gnomes
    // sont devant — Licornes A, Licornes B, Gnomes B, puis Gnomes A (dernière de l'ordre).
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[8].id,
      gnomesA.id,
    ]);
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[7].id,
      gnomesB.id,
    ]);
    // Une page déjà trouvée par des Gnomes : les Licornes peuvent la lire et la faire tenir.
    await request.get(api('/tenir'), { headers: prof });
    await db.execute(
      `UPDATE gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
          SET p.etat = 'trouvee', p.trouvee_par_team_id = ?, p.trouvee_at = NOW()
        WHERE p.game_id = ? AND z.zone_key = 'cz-p1-02'`,
      [gnomesB.id, gameId],
    );
    const ouvert = await poster('/tenir/tour/ouvrir');
    expect(ouvert.ordre.map(Number)).toEqual(
      [licornesA.id, licornesB.id, gnomesB.id, gnomesA.id].map(Number),
    );
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // --- Une tablette de classe, pendant que le tour se joue au tableau ----------------------
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jetonClasse = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await ouvrir(browser, TABLETTE);
    await tablette.page.goto(`/?classe=${encodeURIComponent(jetonClasse)}`);
    await tablette.page.getByTestId(`gl-class-link-team-${licornesA.id}`).click();
    await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible();
    // Le même écran qu'ailleurs, en trois choses ; sa carte dit où le tour se joue. Licornes A a
    // la main (première de l'ordre) : sa tablette lui dit que c'est son tour (lot L5, T9).
    const ecranTablette = tablette.page.getByTestId('gl-tenir-equipe');
    await attendre(tablette.page, (timeout) =>
      expect(tablette.page.getByTestId('gl-tenir-moment-joue')).toContainText(
        'C’est votre tour, au tableau.',
        { timeout },
      ),
    );
    await expect(ecranTablette).toHaveAttribute('data-surface', 'tableau');
    await expect(tablette.page.locator('[data-geste]')).toHaveCount(0);
    await expect(tablette.page.locator('button:disabled')).toHaveCount(0);
    await expect(tablette.page.getByTestId('gl-tenir-plateau')).toBeVisible();
    await expect(tablette.page.getByTestId('gl-team-session-attente')).toHaveCount(0);
    await expect(ecranTablette).not.toContainText(INTERDITS);
    await tablette.page.waitForTimeout(600);
    await tablette.page.screenshot({
      path: `${CAPTURES}/tablette-le-tour-se-joue-au-tableau-1024x768.png`,
    });

    // --- La projection ----------------------------------------------------------------------
    const jetonProjection = await poster('/projection-token');
    const ecran = await ouvrir(browser, TABLEAU);
    await ecran.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    const plateauProjete = ecran.page.getByTestId('gl-projection-board');
    await expect(plateauProjete).toBeVisible({ timeout: 30_000 });
    await expect(plateauProjete).not.toHaveClass(/is-question-ouverte/);

    // --- La console du prof, sur « Jouer le tour » ------------------------------------------
    const console_ = await ouvrir(browser, TABLEAU);
    const page = console_.page;
    await mountGlSession(page, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await expect(page.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
    await page
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    await expect(page.getByTestId('gl-tour-screen')).toBeVisible();
    const bloc = page.getByTestId('gl-tour-equipe-active');
    await expect(bloc).toBeVisible({ timeout: 30_000 });
    await expect(bloc.getByRole('heading', { level: 3 })).toHaveText('Équipe active : Licornes A');
    const moment = bloc.getByTestId('gl-tenir-moment');
    const gros = bloc.locator('.gl-tenir-moment__gros');
    const plateau = bloc.getByTestId('gl-tenir-plateau');
    const continuer = bloc.getByTestId('gl-tenir-continuer');
    // La carte de l'équipe active a laissé sa place ; les trois autres restent, en lecture.
    await expect(page.getByTestId(`gl-tour-team-${licornesA.id}`)).toHaveCount(0);
    await expect(page.locator('[data-testid^="gl-tour-team-"]')).toHaveCount(3);
    // Bourses masquées : cet écran peut être recopié au vidéoprojecteur.
    await expect(bloc.getByTestId('gl-tenir-bourses')).toHaveCount(0);
    await expect(bloc).not.toContainText('💎');

    // 1. Lancer : la saisie des dés du bloc, pour l'équipe active (2 + 3 → « Question 2 »).
    await expect(gros).toHaveAttribute('data-geste', 'lancer');
    await expect(bloc.getByRole('button', { name: 'Équipe suivante' })).toHaveCount(0);
    await bloc.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/console-1-lancer-1920x1080.png` });
    await gros.click();
    await bloc.getByLabel('Dé 1').selectOption('2');
    await bloc.getByLabel('Dé 2').selectOption('3');
    await bloc.getByRole('button', { name: 'Saisir le jet (5)' }).click();
    await expect
      .poll(async () => (await lireLeTour()).teams.find((t) => t.id === Number(licornesA.id)), {
        timeout: 20_000,
      })
      .toMatchObject({ pathIndex: 5, hasRolledDiceThisRound: true });
    // DEC-110 : le retour du jet, au-dessus du geste suivant.
    await expect(bloc.getByTestId('gl-tenir-apres-jet')).toHaveText(
      'Vous avancez de 5 cases : Question 2.',
      { timeout: 30_000 },
    );

    // 2. La question de la case : une seule présentation, plateau flouté ; pas d'« Équipe suivante ».
    await expect(gros).toHaveAttribute('data-geste', 'repondre', { timeout: 30_000 });
    await expect(bloc.getByTestId('gl-tenir-passer-question')).toHaveText('Passer la question');
    await expect(bloc.getByTestId('gl-tenir-passer')).toHaveCount(0);
    await expect(bloc.getByRole('button', { name: 'Équipe suivante' })).toHaveCount(0);
    // Le serveur tient la main tant que la question n'a reçu aucune réponse.
    const refus = await request.post(api('/tenir/tour/equipe-suivante'), { headers: prof });
    expect(refus.status()).toBe(409);
    expect((await refus.json()).code).toBe('QUESTION_DUE');
    await gros.click();
    await expect(moment).toHaveAttribute('data-etat', 'question');
    await expect(plateau).toHaveClass(/is-question-ouverte/);
    // Laisse passer le délai d'arrivée de la mascotte : aucune fenêtre du plateau ne s'ouvre.
    await page.waitForTimeout(2_500);
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    await expect(page.locator('.gl-qcm-popover__body')).toHaveCount(0);
    await expect(page.locator('.gl-marker-effect-popover')).toHaveCount(0);
    await expect(bloc).not.toContainText(INTERDITS);
    await page.screenshot({ path: `${CAPTURES}/console-2-question-plateau-floute-1920x1080.png` });
    // La projection : la même question, sur un plateau flouté, sans la bonne réponse.
    const enonce = (await bloc.locator('.gl-tenir-question__enonce').innerText()).trim();
    const choixPoses = (await bloc.locator('.gl-tenir-question label').allInnerTexts()).map((t) =>
      t.trim(),
    );
    const questionProjetee = ecran.page.getByTestId('gl-projection-question');
    await attendre(ecran.page, (timeout) => expect(questionProjetee).toBeVisible({ timeout }));
    await expect(questionProjetee).toContainText(enonce);
    await expect(questionProjetee).toContainText('Licornes A');
    expect(
      (await questionProjetee.locator('li').allInnerTexts()).map((t) => t.trim()),
      'les choix, dans l’ordre montré à l’équipe',
    ).toEqual(choixPoses);
    await expect(plateauProjete).toHaveClass(/is-question-ouverte/);
    await expect(questionProjetee.locator('button, input')).toHaveCount(0);
    await ecran.page.waitForTimeout(600);
    await ecran.page.screenshot({
      path: `${CAPTURES}/projection-question-posee-plateau-floute-1920x1080.png`,
    });

    // Bonne réponse : une case de plus (rang 6, une péripétie), et une sonde.
    await repondre(bloc, { juste: true });
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await attendre(ecran.page, (timeout) =>
      expect(plateauProjete).not.toHaveClass(/is-question-ouverte/, { timeout }),
    );
    await expect(questionProjetee).toHaveCount(0);
    const onPasse = page.getByRole('button', { name: 'On passe' });
    await expect(async () => {
      if (await onPasse.isVisible()) await onPasse.click();
      if ((await moment.getAttribute('data-etat')) === 'retour') await continuer.click();
      await expect(moment).toHaveAttribute('data-etat', 'sonde', { timeout: 4_000 });
    }).toPass({ timeout: 60_000 });

    // 3. Sonder : le plateau du bloc attend le toucher.
    await expect(bloc.getByTestId('gl-tenir-moment-sonde')).toContainText(
      'Sondez le paysage : touchez un dessin.',
    );
    await expect(plateau).toHaveClass(/is-fouille/);
    await page.waitForTimeout(1_500);
    await page.screenshot({ path: `${CAPTURES}/console-3-sonder-1920x1080.png` });
    await toucher(page, bloc, LOIN);
    await expect(moment).toHaveAttribute('data-etat', 'retour', { timeout: 20_000 });
    await expect(bloc.getByTestId('gl-tenir-retour')).toContainText('Sonde :');
    await continuer.click();

    // 4. Fouiller : le plateau du bloc en mode fouille, comme sur une tablette.
    await expect(gros).toHaveAttribute('data-geste', 'fouiller', { timeout: 30_000 });
    await expect(bloc.getByTestId('gl-tenir-passer')).toHaveText('Passer');
    await gros.click();
    await expect(bloc.getByTestId('gl-tenir-fouilles')).toContainText('Touchez la carte');
    await expect(plateau).toHaveClass(/is-fouille/);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/console-4-fouille-en-cours-1920x1080.png` });
    await toucher(page, bloc, ZONE_1);
    // Une page dort ici : sa question. « Pas encore » : la piste, qui s'ouvre en feuille.
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await repondre(bloc, { juste: false });
    const retour = bloc.getByTestId('gl-tenir-retour');
    await expect(retour).toContainText('Pas encore', { timeout: 20_000 });
    await expect(bloc.getByTestId('gl-tenir-piste-reponse')).toContainText(
      'La réponse se trouve dans la fiche « Fourmi de la piste ».',
    );
    await bloc.getByTestId('gl-tenir-piste-ouvrir').click();
    const feuille = page.getByRole('dialog');
    await expect(feuille.getByRole('heading', { name: 'Fourmi de la piste' })).toBeVisible();
    await expect(feuille.getByRole('button')).toHaveCount(1);
    await expect(feuille.getByRole('link')).toHaveCount(0);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${CAPTURES}/console-piste-ouverte-1920x1080.png` });
    await page.getByTestId('gl-piste-revenir').click();
    await expect(feuille).toHaveCount(0);
    await expect(retour).toContainText('Pas encore');
    await continuer.click();
    // Seconde fouille, à côté : plus de fouille ensuite.
    await expect(gros).toHaveAttribute('data-geste', 'fouiller', { timeout: 30_000 });
    await gros.click();
    await expect(bloc.getByTestId('gl-tenir-fouilles')).toBeVisible();
    await toucher(page, bloc, LOIN);
    await expect(moment).toHaveAttribute('data-etat', 'retour', { timeout: 20_000 });
    await continuer.click();

    // 5. Lire et faire tenir : la page trouvée par les Gnomes attend une équipe de Licornes.
    await expect(gros).toHaveAttribute('data-geste', 'lire', { timeout: 30_000 });
    await gros.click();
    // Une seule page attend : la feuille de lecture s'ouvre tout de suite, par-dessus la console.
    const pageOuverte = await lirePageEntiere(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-5-lire-une-page-1920x1080.png` });
    // La question de lecture passe par la même carte : toucher le texte du choix le choisit.
    await pageOuverte
      .getByTestId('gl-tenir-choix')
      .filter({ hasText: 'Que la forêt respire' })
      .click();
    await expect(
      pageOuverte.getByRole('radio', { name: 'Que la forêt respire', exact: true }),
    ).toBeChecked();
    await pageOuverte.getByRole('button', { name: 'Tenir' }).click();
    await expect
      .poll(
        async () => {
          const c = await (await request.get(api('/chasse'), { headers: prof })).json();
          return c.pages.find((p) => p.zoneKey === 'cz-p1-02');
        },
        { timeout: 20_000 },
      )
      .toMatchObject({ etat: 'tenue', tenuePar: { id: Number(licornesA.id) } });
    await pageOuverte.getByRole('button', { name: 'Revenir au jeu' }).click();
    await expect(pageOuverte).toHaveCount(0);

    // 6. L'équipe a fini : « Équipe suivante », un seul bouton, dans la carte du moment.
    const suivante = bloc.getByRole('button', { name: 'Équipe suivante' });
    await expect(suivante).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Équipe suivante' })).toHaveCount(1);
    await expect(bloc.getByTestId('gl-tenir-passer')).toHaveCount(0);
    await expect(bloc).not.toContainText('💎');
    await expect(bloc).not.toContainText(INTERDITS);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-6-equipe-suivante-1920x1080.png` });
    await suivante.click();

    // --- Deuxième équipe : elle lance (1 + 1 → Trame 1), puis le prof passe avant la fin -----
    await expect(bloc.getByRole('heading', { level: 3 })).toHaveText('Équipe active : Licornes B', {
      timeout: 20_000,
    });
    await expect(gros).toHaveAttribute('data-geste', 'lancer');
    await gros.click();
    await bloc.getByRole('button', { name: 'Saisir le jet (2)' }).click();
    await expect
      .poll(async () => (await lireLeTour()).teams.find((t) => t.id === Number(licornesB.id)), {
        timeout: 20_000,
      })
      .toMatchObject({ pathIndex: 2, hasRolledDiceThisRound: true });
    const passer = bloc.getByTestId('gl-tenir-passer');
    await expect(passer).toBeVisible({ timeout: 30_000 });
    await passer.click();
    const motif = page.locator('.app-dialog--prompt');
    await expect(motif).toBeVisible();
    await motif.locator('input, textarea').first().fill('la cloche sonne');
    await motif.getByRole('button', { name: 'Valider' }).click();
    await expect(bloc.getByRole('heading', { level: 3 })).toHaveText('Équipe active : Gnomes B', {
      timeout: 20_000,
    });
    const trace = await db.queryOne(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'turn_change' ORDER BY id DESC LIMIT 1",
      [gameId],
    );
    expect(JSON.parse(trace.payload_json)).toMatchObject({
      passe: true,
      passeTeamId: Number(licornesB.id),
      motif: 'la cloche sonne',
    });

    // --- Troisième équipe : le prof passe, sans motif ----------------------------------------
    await passer.click();
    await expect(motif).toBeVisible();
    await motif.getByRole('button', { name: 'Valider' }).click();
    await expect(bloc.getByRole('heading', { level: 3 })).toHaveText('Équipe active : Gnomes A', {
      timeout: 20_000,
    });

    // --- Dernière équipe de l'ordre : ni « Équipe suivante », ni « Passer » ------------------
    await expect(gros).toHaveAttribute('data-geste', 'lancer');
    await expect(bloc.getByTestId('gl-tenir-passer')).toHaveCount(0);
    // Elle joue son tour (jet de 2 → Souffle 2, deux fouilles à côté) : le prof l'a fait pour elle.
    await poster('/tenir/lancer', { mode: 'physique', teamId: gnomesA.id, faces: [1, 1] });
    for (let i = 0; i < 2; i += 1) {
      await poster('/chasse/fouiller', { ...LOIN, teamId: gnomesA.id });
    }
    const voile = bloc.getByRole('button', { name: 'Le voile avance' });
    await expect(voile).toBeVisible({ timeout: 30_000 });
    await expect(voile).toHaveAttribute('data-fin', 'voile');
    await expect(page.getByRole('button', { name: 'Équipe suivante' })).toHaveCount(0);
    // Le bloc « Le voile » reste dans la console (dé gris saisi, « Le voile dort »).
    await expect(page.getByTestId('gl-tour-souffle')).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/console-7-le-voile-avance-1920x1080.png` });
    await voile.click();
    await expect
      .poll(async () => (await lireLeTour()).round.phase, { timeout: 20_000 })
      .toBe('souffle');
    await expect(bloc).toHaveCount(0);
    // La tablette suit : « Le voile avance. »
    await attendre(tablette.page, (timeout) =>
      expect(tablette.page.getByTestId('gl-tenir-moment-souffle')).toContainText(
        'Le voile avance.',
        {
          timeout,
        },
      ),
    );

    await console_.context.close();
    await ecran.context.close();
    await tablette.context.close();
  });

  test('tablettes : arrivée sur une case question, une seule présentation ; la piste d’un « pas encore » s’ouvre, puis « Revenir au jeu »', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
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
    fiche = { code: `SPE${String(Date.now()).slice(-7)}`, prof };
    await poserLaPiste(fiche.code);
    await regler(request, prof, {
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
    });
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[3].id,
      licornes.id,
    ]);

    // La tablette de l'équipe est ouverte AVANT le jet : elle voit sa mascotte arriver.
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await ouvrir(browser, TABLETTE);
    const page = tablette.page;
    const presentations = [];
    page.on('request', (req) => {
      if (/\/present-(question|arrival)$/.test(new URL(req.url()).pathname)) {
        presentations.push(req.url());
      }
    });
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${licornes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    const moment = page.getByTestId('gl-tenir-moment');
    const gros = page.locator('.gl-tenir-moment__gros');
    await attendre(page, (timeout) =>
      expect(gros).toHaveAttribute('data-geste', 'lancer', { timeout }),
    );

    // DEC-110 : la saisie des dés (physiques) — la validation des faces est le gros bouton,
    // « Pas maintenant » un lien discret dessous ; une seule mention du rôle (la plaque).
    await gros.click();
    const saisie = page.getByTestId('gl-tour-des');
    const valider = saisie.getByRole('button', { name: /^Saisir le jet \(\d+\)$/ });
    await expect(valider).toHaveClass(/gl-tenir-moment__gros/);
    const pasMaintenant = page.getByTestId('gl-tenir-quitter-saisie');
    await expect(pasMaintenant).toHaveText('Pas maintenant');
    await expect(pasMaintenant).toHaveClass(/gl-tenir-moment__lien/);
    const boiteValider = await valider.boundingBox();
    const boiteLien = await pasMaintenant.boundingBox();
    expect(boiteLien.y, '« Pas maintenant » sous le geste').toBeGreaterThan(boiteValider.y);
    expect(boiteLien.height).toBeGreaterThanOrEqual(44);
    expect(boiteValider.width, 'le geste est le plus large').toBeGreaterThan(boiteLien.width);
    await expect(page.getByTestId('gl-tenir-plaque-role')).toHaveCount(1);
    await expect(moment).not.toContainText('C’est le moment de');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${INTERFACE}/des-saisie-1024x768.png` });
    await pasMaintenant.click();
    await expect(saisie).toHaveCount(0);

    // Le jet (saisi par le prof) pose l'équipe sur « Question 2 ».
    await poster('/tenir/lancer', { mode: 'physique', teamId: licornes.id, faces: [1, 1] });
    await attendre(page, (timeout) =>
      expect(gros).toHaveAttribute('data-geste', 'repondre', { timeout }),
    );
    // DEC-110 : le retour du jet, au-dessus du geste suivant (la tablette de l'équipe).
    const apresJet = page.getByTestId('gl-tenir-apres-jet');
    await expect(apresJet).toHaveText('Vous avancez de 2 cases : Question 2.');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${INTERFACE}/apres-jet-1024x768.png` });
    // La mascotte a fini ses sauts depuis longtemps : le plateau n'a ouvert aucune fenêtre, et
    // n'a rien demandé au serveur. La question attend sur la carte du moment.
    await page.waitForTimeout(3_500);
    await expect(page.locator('.gl-qcm-popover__body')).toHaveCount(0);
    await expect(page.locator('.gl-marker-effect-popover')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(presentations, 'aucune présentation par le plateau').toEqual([]);
    await gros.click();
    await expect(moment).toHaveAttribute('data-etat', 'question');
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    await expect(page.getByTestId('gl-tenir-plateau')).toHaveClass(/is-question-ouverte/);
    expect(
      presentations.filter((u) => u.endsWith('/present-question')),
      'une seule présentation : celle de la carte du moment',
    ).toHaveLength(1);
    await expect(page.getByTestId('gl-tenir-passer-question')).toHaveCount(0);
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `${CAPTURES}/tablette-case-question-une-seule-presentation-1024x768.png`,
    });
    // DEC-110 : la question prend la carte (le retour du jet n'y est plus) ; chaque choix est une
    // ligne pleine largeur de 48 px au moins, dans un groupe radio nommé par l'énoncé ; rien de
    // choisi (délai de débat à 0) : « Choisissez une réponse. » sous « Valider » grisé.
    await expect(apresJet).toHaveCount(0);
    const carteQuestion = page.getByTestId('gl-tenir-question');
    const enonceQuestion = (
      await carteQuestion.locator('.gl-tenir-question__enonce').innerText()
    ).trim();
    await expect(carteQuestion.getByRole('radiogroup', { name: enonceQuestion })).toBeVisible();
    const lignes = carteQuestion.getByTestId('gl-tenir-choix');
    expect(await lignes.count()).toBeGreaterThan(1);
    const largeurCarte = (await carteQuestion.boundingBox()).width;
    for (const boite of await Promise.all((await lignes.all()).map((l) => l.boundingBox()))) {
      expect(boite.height).toBeGreaterThanOrEqual(48);
      expect(boite.width).toBeGreaterThan(largeurCarte * 0.9);
    }
    await expect(page.getByTestId('gl-tenir-choisir')).toHaveText('Choisissez une réponse.');
    await expect(
      carteQuestion.locator('.gl-tenir-question__actions button').first(),
    ).toBeDisabled();
    await page.screenshot({ path: `${INTERFACE}/question-choix-1024x768.png` });
    // Le même écran sur un téléphone : les choix restent des lignes entières.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await carteQuestion.locator('.gl-tenir-question__actions').scrollIntoViewIfNeeded();
    for (const boite of await Promise.all((await lignes.all()).map((l) => l.boundingBox()))) {
      expect(boite.height).toBeGreaterThanOrEqual(48);
    }
    await page.screenshot({ path: `${INTERFACE}/question-choix-telephone-390x844.png` });
    await page.setViewportSize(TABLETTE.viewport);
    await page.waitForTimeout(400);
    // « Pas encore » à la question de la case : rien ne se retire, la carte revient aux gestes.
    await repondre(page, { juste: false });
    await expect(page.getByTestId('gl-tenir-retour')).toContainText('Pas encore', {
      timeout: 20_000,
    });
    await page.getByTestId('gl-tenir-continuer').click();
    // Le geste suivant (la réponse) a effacé le retour du jet.
    await expect(apresJet).toHaveCount(0);

    // Fouille dans la zone d'exemple, « pas encore » : la piste s'ouvre en feuille.
    const fouiller = page.locator('[data-geste="fouiller"]').first();
    await attendre(page, (timeout) => expect(fouiller).toBeVisible({ timeout }));
    await fouiller.click();
    // Tablette, table de jeu allumée (lot ecrans-10) : la phrase d'invitation de la fouille.
    await expect(page.getByTestId('gl-tenir-fouilles')).toContainText('Touchez le paysage.');
    await toucher(page, page, ZONE_1);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await repondre(page, { juste: false });
    const retour = page.getByTestId('gl-tenir-retour');
    await expect(retour).toContainText('Pas encore', { timeout: 20_000 });
    const ouvrirLaFiche = page.getByTestId('gl-tenir-piste-ouvrir');
    await expect(ouvrirLaFiche).toHaveText('Ouvrir la fiche');
    const avant = await retour.innerText();
    await ouvrirLaFiche.click();
    const feuille = page.getByRole('dialog');
    await expect(feuille.getByRole('heading', { name: 'Fourmi de la piste' })).toBeVisible();
    await expect(feuille).toContainText('Elle nettoie le sol de la forêt.');
    await expect(feuille.getByRole('button')).toHaveCount(1);
    await expect(feuille.getByRole('link')).toHaveCount(0);
    await expect(feuille).not.toContainText(/Marquer comme appris|J['’]ai lu|journal/i);
    await expect(feuille).not.toContainText(INTERDITS);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${CAPTURES}/tablette-piste-ouverte-1024x768.png` });
    await page.getByTestId('gl-piste-revenir').click();
    await expect(feuille).toHaveCount(0);
    // La même carte : le « pas encore », sa piste, « Continuer ».
    await expect(moment).toHaveAttribute('data-etat', 'retour');
    expect(await retour.innerText()).toBe(avant);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURES}/tablette-piste-revenir-au-jeu-1024x768.png` });
    // Et l'équipe peut réessayer : il lui reste une fouille.
    await page.getByTestId('gl-tenir-continuer').click();
    await attendre(page, (timeout) => expect(fouiller).toBeVisible({ timeout }));
    await expect(fouiller).toContainText('1 fouille');

    await tablette.context.close();
  });
});
