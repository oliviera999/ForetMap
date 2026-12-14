const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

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
    await expect(consolePage.getByRole('heading', { name: 'Console MJ' })).toBeVisible();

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
    await expect(consolePage.getByRole('heading', { name: 'Console MJ' })).toBeVisible();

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
    const ligne = choix.nth(textes.indexOf(bon));
    expect((await ligne.boundingBox()).height).toBeGreaterThanOrEqual(64);
    await expect(projection).not.toContainText(INTERDITS);
    await page.screenshot({ path: `${CAPTURES}/projection-2-question-1920x1080.png` });
    await ligne.click();
    await expect(carte.getByRole('radio', { name: bon, exact: true })).toBeChecked();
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
    const consigneSonde = commande.getByText('Sondez le paysage : touchez un dessin.');
    let peripetieVue = false;
    await expect(async () => {
      if (await onPasse.isVisible()) {
        if (!peripetieVue) {
          peripetieVue = true;
          await page.screenshot({ path: `${CAPTURES}/projection-3-peripetie-1920x1080.png` });
        }
        await onPasse.click();
      }
      await expect(consigneSonde).toBeVisible({ timeout: 4_000 });
    }).toPass({ timeout: 60_000 });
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
    await page.waitForTimeout(600);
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
});
