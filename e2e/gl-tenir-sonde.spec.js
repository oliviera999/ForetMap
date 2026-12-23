const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « décisions », lot moteur-4 — la question de case récompensée et la sonde :
// - une bonne réponse à la question de la case fait avancer l'équipe d'une case, de trois si
//   elle est sous le voile (c'est le cas joué ici), sans relance ;
// - la carte du moment propose alors de sonder, avant de fouiller : « Sondez le paysage :
//   touchez un dessin. », plateau au bord doré ;
// - le toucher lit « Sonde : chaud, une page dort tout près. » (ni question, ni page), laisse
//   une empreinte que toute la classe voit, et les deux fouilles du tour restent intactes.
// Captures : docs/captures/gl-decisions/moteur-4/*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/moteur-4';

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

test.describe('GL — lot moteur-4 : la question de case récompensée et la sonde', () => {
  test('tablette : bonne réponse sous le voile → trois cases, puis « Sondez le paysage », le verdict, et deux fouilles intactes', async ({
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
    const lireLeTour = async () =>
      (await request.get(api('/tenir/tour'), { headers: prof })).json();
    // Le serveur e2e tourne dans un autre processus : écrire par sa route périme son cache.
    for (const [cle, value] of [
      ['gameplay.tenir_enabled', true],
      // Le délai de débat a son propre test : ici, « Valider » s'allume tout de suite.
      ['gameplay.tenir_delai_debat_secondes', 0],
    ]) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    // Le tour. Les Gnomes A sont au rang 3, sous le voile (qui couvre jusqu'au rang 5) ; leur
    // jet de 2 (un vrai jet, saisi par le prof) les pose sur la case question du rang 5.
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[3].id,
      gnomes.id,
    ]);
    await db.execute(
      `INSERT INTO gl_game_tenir_state (game_id, voile_position) VALUES (?, 5)
       ON DUPLICATE KEY UPDATE voile_position = 5`,
      [gameId],
    );
    await poster('/tenir/lancer', { mode: 'physique', teamId: gnomes.id, faces: [1, 1] });
    const arrive = (await lireLeTour()).teams.find((t) => t.id === Number(gnomes.id));
    expect(arrive.pathIndex, 'les Gnomes A sont sur la case question').toBe(5);
    expect(arrive.hasRolledDiceThisRound, 'leur jet du tour est joué').toBe(true);
    expect(arrive.sondesRestantes, 'aucune sonde avant la bonne réponse').toBe(0);

    // La tablette de l'équipe s'ouvre après l'arrivée : la question l'attend sur sa carte.
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await ouvrir(browser, TABLETTE);
    const page = tablette.page;
    await servirPlateau(page);
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible();

    const moment = page.getByTestId('gl-tenir-moment');
    const plateau = page.getByTestId('gl-tenir-plateau');
    const gros = page.locator('.gl-tenir-moment__gros');
    await attendre(page, (timeout) =>
      expect(gros).toHaveAttribute('data-geste', 'repondre', { timeout }),
    );
    await page.screenshot({ path: `${CAPTURES}/tablette-1-question-de-la-case-1024x768.png` });

    // --- Répondre juste à la question de la case ---
    await gros.click();
    const carte = page.getByTestId('gl-tenir-question');
    await expect(carte).toBeVisible();
    const enonce = (await carte.locator('.gl-tenir-question__enonce').innerText()).trim();
    const juste = await bonChoix(enonce);
    expect(juste, `bon choix de « ${enonce} »`).toBeTruthy();
    await carte.locator('label', { hasText: juste }).first().locator('input').check();
    const valider = carte.locator('.gl-tenir-question__actions button').first();
    await expect(valider).toBeEnabled({ timeout: 20_000 });
    await valider.click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });

    // Sous le voile : trois cases de plus (rang 8, hors du voile), pas de relance, une sonde.
    await expect
      .poll(async () => (await lireLeTour()).teams.find((t) => t.id === Number(gnomes.id)), {
        timeout: 20_000,
      })
      .toMatchObject({ pathIndex: 8, sondesRestantes: 1, hasRolledDiceThisRound: true });
    const evenements = await db.queryAll(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'relance_bonus'",
      [gameId],
    );
    expect(evenements).toHaveLength(1);
    expect(JSON.parse(evenements[0].payload_json)).toMatchObject({
      cases: 3,
      sousVoile: true,
      sortDuVoile: true,
      relance: false,
    });
    // Le dé n'est pas rendu : un second jet du tour est refusé.
    const second = await request.post(api('/tenir/lancer'), {
      headers: prof,
      data: { mode: 'physique', teamId: gnomes.id, faces: [1, 1] },
    });
    expect(second.status()).toBe(409);
    const relances = await db.queryOne(
      "SELECT COUNT(*) AS n FROM gl_game_tenir_effets WHERE game_id = ? AND kind = 'relance_case'",
      [gameId],
    );
    expect(Number(relances.n)).toBe(0);

    // Le retour de la question, puis « Continuer » : la carte propose de sonder.
    if ((await moment.getAttribute('data-etat')) === 'retour') {
      await expect(page.getByTestId('gl-tenir-retour')).not.toContainText(INTERDITS);
      await page.getByTestId('gl-tenir-continuer').click();
    }
    await attendre(page, (timeout) =>
      expect(moment).toHaveAttribute('data-etat', 'sonde', { timeout }),
    );
    await expect(page.getByTestId('gl-tenir-moment-sonde')).toHaveText(
      'Sondez le paysage : touchez un dessin.',
    );
    await expect(plateau).toHaveClass(/is-fouille/);
    // Lot tablette-2 (DEC-106) : la sonde montre les mêmes indices que la fouille, dans la carte —
    // les deux pages d'exemple dorment encore —, sous sa phrase et avant les puces.
    const indices = page.getByTestId('gl-tenir-moment-carte').getByTestId('gl-indices-caravane');
    await expect(indices).toHaveAttribute('data-taille', 'carte');
    await expect(indices.locator('li')).toHaveCount(2);
    await expect(indices.locator('li').first()).toContainText('1');
    // La sonde n'est pas un bouton ; les deux fouilles sont là, en puce.
    await expect(gros).toHaveCount(0);
    await expect(page.locator('[data-geste="fouiller"]')).toHaveText('Fouiller · 2 fouilles');
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    // (Le temps que la mascotte finisse ses trois cases, pour la capture.)
    await page.waitForTimeout(2_000);
    await page.screenshot({ path: `${CAPTURES}/tablette-2-sondez-le-plateau-1024x768.png` });

    // --- Toucher un dessin, dans la zone d'exemple `cz-p1-01` (centre 0,35 ; 0,30) ---
    const image = await plateau.locator('.gl-board-fit-layer img').first().boundingBox();
    await page.mouse.click(image.x + image.width * 0.36, image.y + image.height * 0.335);
    await expect(moment).toHaveAttribute('data-etat', 'retour', { timeout: 20_000 });
    await expect(page.getByTestId('gl-tenir-retour')).toContainText(
      'Sonde : chaud, une page dort tout près.',
    );
    // Ni question, ni page : la zone dort encore, sans contour.
    const carnet = await (await request.get(api('/chasse'), { headers: prof })).json();
    const zone = carnet.pages.find((p) => p.zoneKey === 'cz-p1-01');
    expect(zone.etat).toBe('endormie');
    expect(carnet.empreintes).toHaveLength(1);
    expect(carnet.empreintes[0]).toMatchObject({
      sonde: true,
      verdict: 'chaud',
      teamId: Number(gnomes.id),
    });
    await expect(plateau).not.toHaveClass(/is-fouille/);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/tablette-3-sonde-verdict-empreinte-1024x768.png` });

    // « Continuer » : la sonde est jouée, les deux fouilles du tour sont intactes.
    await page.getByTestId('gl-tenir-continuer').click();
    await attendre(page, (timeout) =>
      expect(gros).toHaveAttribute('data-geste', 'fouiller', { timeout }),
    );
    await expect(gros).toContainText('2 fouilles');
    const apres = (await lireLeTour()).teams.find((t) => t.id === Number(gnomes.id));
    expect(apres.sondesRestantes).toBe(0);
    expect(apres.fouilles).toMatchObject({ quota: 2, restantes: 2 });
    await page.screenshot({ path: `${CAPTURES}/tablette-4-deux-fouilles-intactes-1024x768.png` });

    // --- Une fouille sur une pierre du chemin : le toucher va au paysage, la fouille part ---
    await gros.click();
    await expect(plateau).toHaveClass(/is-fouille/);
    await page.waitForTimeout(800); // le plateau se cadre
    // La pierre où se tient l'équipe : sa figurine et son fanion sont au même endroit.
    const pierre = await plateau.locator('.gl-board-marker').nth(8).boundingBox();
    await page.mouse.click(pierre.x + pierre.width / 2, pierre.y + pierre.height / 2);
    await expect
      .poll(
        async () =>
          (await lireLeTour()).teams.find((t) => t.id === Number(gnomes.id)).fouilles.restantes,
        { timeout: 20_000 },
      )
      .toBe(1);

    // --- La projection : l'empreinte de la sonde est là, comme celle d'une fouille ---
    const jetonProjection = await poster('/projection-token');
    const ecran = await ouvrir(browser, TABLEAU);
    await servirPlateau(ecran.page);
    await ecran.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    await expect(ecran.page.locator('.gl-projection__team').first()).toBeVisible({
      timeout: 30_000,
    });
    const vueProjection = await (
      await request.get(api('/chasse'), {
        headers: { Authorization: `Bearer ${jetonProjection.token}`, ...GL },
      })
    ).json();
    expect(vueProjection.empreintes.filter((e) => e.sonde)).toHaveLength(1);
    await expect(ecran.page.locator('body')).not.toContainText(INTERDITS);
    await ecran.page.waitForTimeout(800);
    await ecran.page.screenshot({ path: `${CAPTURES}/projection-empreinte-sonde-1920x1080.png` });

    await ecran.context.close();
    await tablette.context.close();
    // Le réglage du délai de débat retrouve son défaut.
    await request.put('/api/gl/admin/settings/gameplay.tenir_delai_debat_secondes', {
      headers: prof,
      data: { value: 8 },
    });
  });
});
