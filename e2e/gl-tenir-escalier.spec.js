const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Ensemble unifié, PR 2 (M8, M10) — l'escalier du chapitre 1, sur la tablette d'une équipe.
// Séance 1 : on avance et on cherche ; ni sorts ni voile. Le prof ouvre la suite : à la séance 3
// la page témoin se pose, à la séance 4 les sorts paraissent. L'écran d'équipe montre trois choses : le
// plateau, **une** carte du moment (le gros bouton du geste à faire, avec l'appel du rôle) et
// Olu ; le reste est dans le tiroir « L'équipe ». À 1024 × 768, rien ne défile. À la clôture du
// tour, la projection accroche la séance suivante.
// Captures : docs/captures/tenir-v2/escalier-*.png et
// docs/captures/ecrans-de-seance/apres/tablette-*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const APRES = 'docs/captures/ecrans-de-seance/apres';

/** Où sont le plateau et la carte du moment, et la page défile-t-elle ? */
async function mesures(page) {
  return page.evaluate(() => {
    const racine = document.documentElement;
    const boite = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, bas: r.bottom, droite: r.right };
    };
    const action = document.querySelector('[data-testid="gl-tenir-action"]');
    return {
      vue: { w: window.innerWidth, h: window.innerHeight },
      page: { w: racine.scrollWidth, h: racine.scrollHeight },
      plateau: boite('[data-testid="gl-tenir-plateau"]'),
      scene: boite('[data-testid="gl-tenir-plateau"] .gl-board'),
      carte: boite('[data-testid="gl-tenir-moment"] .gl-tenir-moment__carte'),
      action: boite('[data-testid="gl-tenir-action"]'),
      // Ce que la colonne d'action cache sous son bord (0 : tout se voit sans défiler).
      actionCachee: action ? action.scrollHeight - action.clientHeight : null,
    };
  });
}

async function ouvrir(browser, options = TABLETTE) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera, le test la passera */
    }
  });
  return { context, page };
}

test.describe('GL — escalier du chapitre 1', () => {
  test('séance 1 sans sorts ni voile, « Maintenant, vous pouvez… », puis la suite s’ouvre : sorts et page témoin', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({
      stamp: Date.now(),
      plateau: 1,
      playerCount: 8,
      overrides: { escalier: true, escalier_pas: 1 },
    });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };

    // Le serveur e2e tourne dans un autre processus : écrire par sa route périme son cache.
    const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(leve.ok(), await leve.text()).toBeTruthy();
    // Le profil garde l'escalier (son pas appartient au serveur), sur tablette, dés tirés par l'app.
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: {
        profil: 'complet',
        overrides: { surface: 'tablette', des_mode: 'serveur', escalier: true },
      },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    expect((await profil.json()).settings.escalier_pas).toBe(1);

    // --- Une tablette rejoint les Gnomes ; le prof ouvre le tour -----------------------------
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const { context, page } = await ouvrir(browser);
    await servirPlateau(page);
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
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // L'écran d'équipe est là dès l'acceptation ; il passe seul au tour ouvert (temps réel).
    const equipe = page.getByTestId('gl-tenir-equipe');
    const moment = page.getByTestId('gl-tenir-moment');
    const etat = async (attendu, timeout = 30_000) => {
      await expect(async () => {
        if ((await moment.getAttribute('data-etat')) !== attendu) await page.reload();
        await expect(moment).toHaveAttribute('data-etat', attendu, { timeout: 8_000 });
      }).toPass({ timeout });
    };
    await expect(equipe).toBeVisible();
    await expect(moment).toHaveAttribute('data-etat', 'geste', { timeout: 30_000 });

    // Séance 1 : une seule carte du moment — le gros bouton du premier geste, l'appel du rôle
    // au-dessus, les autres gestes ouverts en puces. Aucun bouton de sort, même grisé.
    const maintenant = page.getByTestId('gl-tenir-maintenant');
    await expect(maintenant).toBeVisible();
    // Table de jeu (lot ecrans-7, allumée par défaut) : la plaque tutoie le rôle appelé.
    // Les rôles du jour (lot roles-1) : la plaque ajoute le prénom de qui porte le rôle.
    await expect(maintenant.locator('.gl-tenir-moment__role')).toHaveText(
      /^Gestionnaire, à toi\s: \S.*$/,
    );
    await expect(maintenant.locator('.gl-tenir-moment__gros')).toHaveAttribute(
      'data-geste',
      'lancer',
    );
    await expect(maintenant.locator('.gl-tenir-moment__gros')).toContainText('Lancer les dés');
    await expect(page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]')).toHaveText(
      'Fouiller · 2 fouilles',
    );
    await expect(equipe.locator('[data-geste="jeter"]')).toHaveCount(0);
    await expect(equipe.locator('[data-geste]:disabled')).toHaveCount(0);
    await expect(equipe.locator('[data-geste="lancer"]')).toBeEnabled();
    await expect(equipe).not.toContainText(INTERDITS);
    // Plus d'en-tête de session, plus de mot de surface, plus de bouton « Actualiser ».
    await expect(page.getByTestId('gl-tenir-bandeau')).toContainText(gnomes.name);
    await expect(page.getByTestId('gl-tenir-phase')).toHaveText('Tour 1 · À vous de jouer');
    await expect(equipe).not.toContainText(/tablette|Actualiser|Maintenant, vous pouvez/);
    await expect(page.getByTestId('gl-tenir-reconnexion')).toHaveCount(0);

    // 1024 × 768 : le plateau commence sous le bandeau (plus bas que 120 px : jamais), la carte
    // du moment est tout entière à l'écran, et la page ne défile pas.
    const m = await mesures(page);
    expect(m.page.h, 'la page ne défile pas').toBeLessThanOrEqual(m.vue.h);
    expect(m.page.w).toBeLessThanOrEqual(m.vue.w);
    expect(m.plateau.y, 'le plateau est en haut de l’écran').toBeLessThan(120);
    expect(m.plateau.w / m.vue.w).toBeGreaterThan(0.55);
    expect(m.scene.h, 'le plateau remplit sa zone').toBeGreaterThan(m.plateau.h - 4);
    expect(m.action.x).toBeGreaterThan(m.plateau.droite - 1);
    expect(m.action.w).toBeGreaterThanOrEqual(320);
    expect(m.carte.y).toBeGreaterThanOrEqual(0);
    expect(m.carte.bas, 'la carte du moment est entière à l’écran').toBeLessThanOrEqual(m.vue.h);
    expect(m.actionCachee, 'la colonne d’action ne défile pas').toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'docs/captures/tenir-v2/escalier-seance-1-equipe.png' });
    await page.screenshot({ path: `${APRES}/tablette-geste-1024x768.png` });

    // Le tiroir « L'équipe » : fermé par défaut, il garde le reste (cases à venir, carnet…).
    await expect(page.getByTestId('gl-tenir-tiroir')).toHaveCount(0);
    await page.getByTestId('gl-tenir-tiroir-bouton').click();
    const tiroir = page.getByTestId('gl-tenir-tiroir');
    await expect(tiroir).toBeVisible();
    await expect(tiroir.getByTestId('gl-tenir-cases-a-venir')).toContainText('cases à venir');
    await expect(tiroir.getByTestId('gl-tenir-changer-equipe')).toBeVisible();
    await expect(tiroir).not.toContainText(INTERDITS);
    expect((await mesures(page)).page.h).toBeLessThanOrEqual(m.vue.h);
    await page.screenshot({ path: `${APRES}/tablette-tiroir-1024x768.png` });
    await page.getByTestId('gl-tenir-tiroir-fermer').click();
    await expect(tiroir).toHaveCount(0);

    // Fouiller : la carte du moment dit de toucher le plateau, qui prend le bord doré.
    await page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]').click();
    // Table de jeu (lot ecrans-10) : la plaque dit qui touche, la phrase dit où ; le compte reste.
    await expect(page.getByTestId('gl-tenir-fouilles')).toHaveText(
      'Touchez le paysage. · 2 fouilles',
    );
    await expect(equipe.getByTestId('gl-tenir-plaque-role')).toHaveText(
      /^Éclaireuse ou Éclaireur, à toi\s: \S.*$/,
    );
    const plateau = page.getByTestId('gl-tenir-plateau');
    await expect(plateau).toHaveClass(/is-fouille/);
    await expect(equipe.getByRole('button', { name: 'Arrêter de fouiller' })).toBeVisible();
    await page.screenshot({ path: `${APRES}/tablette-fouille-1024x768.png` });
    // Un toucher sur le plateau : le serveur dit froid, tiède ou chaud — ou ouvre la question
    // de la page qui dort là. Dans les deux cas, une seule chose à l'écran.
    // On vise la peinture, pas le plateau : en grand, la barre des indices a sa place sous la carte.
    const zone = await plateau.locator('.gl-board-image').boundingBox();
    await page.mouse.click(zone.x + zone.width * 0.12, zone.y + zone.height * 0.88);
    await expect(moment).toHaveAttribute('data-etat', /^(retour|question)$/, { timeout: 20_000 });
    if ((await moment.getAttribute('data-etat')) === 'retour') {
      await expect(page.getByTestId('gl-tenir-retour')).toBeVisible();
      await expect(page.getByTestId('gl-tenir-retour')).not.toContainText(INTERDITS);
      await page.screenshot({ path: `${APRES}/tablette-retour-1024x768.png` });
      await page.getByTestId('gl-tenir-continuer').click();
    } else {
      await page.getByRole('button', { name: 'Fermer' }).click();
    }
    await expect(moment).toHaveAttribute('data-etat', 'geste');
    await expect(plateau).not.toHaveClass(/is-fouille/);
    await expect(page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]')).toHaveText(
      'Fouiller · 1 fouille',
    );

    // --- Une page trouvée se lit tout de suite : « Lire la page », sans question (séance 1) -----
    await page.getByTestId('gl-tenir-puces').locator('[data-geste="fouiller"]').click();
    await expect(plateau).toHaveClass(/is-fouille/);
    const fouillee = page.waitForResponse(
      (r) => r.url().endsWith('/chasse/fouiller') && r.request().method() === 'POST',
    );
    // La zone d'exemple cz-p1-01 est centrée en (0,35 ; 0,30) sur la peinture.
    const peinture = await plateau.locator('.gl-board-image').boundingBox();
    await page.mouse.click(peinture.x + peinture.width * 0.35, peinture.y + peinture.height * 0.3);
    const { question, zoneKey } = await (await fouillee).json();
    expect(zoneKey).toBe('cz-p1-01');
    const corrige = await db.queryOne(
      `SELECT choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte
         FROM gl_qcm_questions WHERE question_code = ?`,
      [question.questionCode],
    );
    const juste = corrige[`choix_${String(corrige.reponse_correcte).toLowerCase()}`];
    const rang = question.choices.findIndex((c) => c.text === juste);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await page.getByTestId('gl-tenir-choix').nth(rang).click();
    await page.getByRole('button', { name: 'Répondre', exact: true }).click();
    await expect(page.getByTestId('gl-tenir-retour')).toContainText('Lire la page');
    await page.screenshot({ path: 'docs/captures/gl-lire-page/carte-page-trouvee-1024x768.png' });
    // Écran très bas, où le pli coupe la carte (ailleurs : un long retour sur un téléphone
    // couché) : le bas de la carte reste en vue et aucun bouton ne passe sur l'autre.
    await page.setViewportSize({ width: 1024, height: 240 });
    for (const id of ['gl-tenir-lire-page', 'gl-tenir-continuer']) {
      await expect
        .poll(() =>
          page.evaluate((testid) => {
            const bouton = document.querySelector(`[data-testid="${testid}"]`);
            const r = bouton.getBoundingClientRect();
            const dessus = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return dessus?.closest('button')?.getAttribute('data-testid') || null;
          }, id),
        )
        .toBe(id);
    }
    await page.setViewportSize(TABLETTE.viewport);

    await page.getByTestId('gl-tenir-lire-page').click();
    const feuille = page.getByTestId('gl-page-feuille');
    await expect(feuille).toBeVisible();
    const rouleau = feuille.getByTestId('gl-page-rouleau');
    const encre = feuille.getByTestId('gl-page-encre');
    await expect(rouleau.or(encre)).toBeVisible();
    if (await rouleau.isVisible()) await rouleau.click();
    const attendue = await db.queryOne(
      `SELECT f.titre, f.texte FROM gl_chasse_zones z
         INNER JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code
        WHERE z.zone_key = 'cz-p1-01'`,
    );
    await expect(feuille.getByRole('heading', { name: attendue.titre })).toBeVisible();
    await expect(encre).toContainText(attendue.texte.replace(/[*_#>]/g, '').slice(0, 20));
    await expect(feuille.getByTestId('gl-tenir-question')).toHaveCount(0);
    await expect(feuille.getByRole('button', { name: 'Tenir' })).toHaveCount(0);
    await expect(feuille).not.toContainText(INTERDITS);
    // La feuille se déroule en 0,7 s : la capture la prend arrivée, pas en chemin.
    await page.screenshot({
      path: 'docs/captures/gl-lire-page/feuille-ouverte-1024x768.png',
      animations: 'disabled',
    });
    // La main prise pour ouvrir la page est rendue : aucun autre appareil n'attend.
    const main = await db.queryOne(
      'SELECT main_holder FROM gl_team_etat WHERE game_id = ? AND team_id = ?',
      [gameId, gnomes.id],
    );
    expect(main?.main_holder ?? null).toBeNull();

    // Fermée, la carte du retour est toujours là ; « Continuer » l'acquitte.
    await feuille.getByRole('button', { name: 'Revenir au jeu' }).click();
    await expect(page.getByTestId('gl-page-feuille')).toHaveCount(0);
    await expect(moment).toHaveAttribute('data-etat', 'retour');
    await page.getByTestId('gl-tenir-continuer').click();
    await expect(moment).toHaveAttribute('data-etat', 'geste');

    // --- Le prof ouvre la suite, trois fois : séances 2, 3 (le voile, la page témoin), 4 (les
    // sorts, la Lumière). « Ouvrir la suite » n'est pas bridé par la marche par jour. ----------
    const s2 = await poster('/tenir/escalier/suite');
    expect(s2.escalier.pas).toBe(2);
    const s3 = await poster('/tenir/escalier/suite');
    expect(s3.escalier.pas).toBe(3);
    expect(s3.ouvert.modules).toEqual(['voile', 'page_temoin']);
    const s4 = await poster('/tenir/escalier/suite');
    expect(s4.escalier.pas).toBe(4);
    expect(s4.ouvert.modules).toEqual(['sorts', 'lumiere']);
    // La page témoin : une zone encore endormie a pâli, une seule fois.
    const temoin = await db.queryAll(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'page_temoin'",
      [gameId],
    );
    expect(temoin).toHaveLength(1);
    const palies = await db.queryOne(
      "SELECT COUNT(*) AS n FROM gl_game_chasse_pages WHERE game_id = ? AND etat = 'palie'",
      [gameId],
    );
    expect(Number(palies.n)).toBe(1);

    // La tablette suit seule : le geste « Jeter un sort » paraît, en puce sous le gros bouton.
    const sorts = page.getByTestId('gl-tenir-puces').locator('[data-geste="jeter"]');
    await expect(async () => {
      if (!(await sorts.isVisible())) await page.reload();
      await expect(sorts).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 30_000 });
    await expect(sorts).toHaveText('Jeter un sort');
    await expect(sorts).toHaveAttribute('title', 'Assistante ou Assistant');
    await page.screenshot({ path: 'docs/captures/tenir-v2/escalier-seance-3-equipe.png' });

    // --- Fin de séance : la projection accroche la suivante ----------------------------------
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [2] });
    // Pendant que le voile avance, la tablette ne propose plus rien : elle le dit.
    await etat('souffle');
    await expect(page.getByTestId('gl-tenir-moment-souffle')).toContainText('Le voile avance.');
    await expect(page.getByTestId('gl-tenir-phase')).toHaveText('Tour 1 · Le voile avance');
    await expect(equipe.locator('[data-geste]')).toHaveCount(0);
    await poster('/tenir/tour/phase', { phase: 'clos' });
    await etat('clos');
    await expect(page.getByTestId('gl-tenir-moment-clos')).toContainText('Le tour est terminé.');
    const jetonProjection = await poster('/projection-token');
    expect(jetonProjection.url || jetonProjection.token).toBeTruthy();
    const ecran = await ouvrir(browser, {
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const urlProjection =
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`;
    await ecran.page.goto(urlProjection);
    const accroche = ecran.page.getByTestId('gl-projection-accroche');
    await expect(accroche).toBeVisible({ timeout: 30_000 });
    await expect(accroche).toContainText('À la prochaine séance');
    // D7 (lot projection-3) : aucun indice de page à la projection, même à la clôture.
    await expect(ecran.page.getByTestId('gl-projection-accroche-indice')).toHaveCount(0);
    await expect(accroche).not.toContainText('Une page dort encore');
    // Mode tableau : la carte remplace l'écran, rien ne défile.
    await expect(ecran.page.getByTestId('gl-projection')).toHaveAttribute('data-vue', 'carte');
    await expect(ecran.page.getByTestId('gl-projection-board')).toHaveCount(0);
    expect(
      await ecran.page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight),
    ).toBe(true);
    await ecran.page.screenshot({
      path: 'docs/captures/tenir-v2/escalier-accroche-projection.png',
    });

    await ecran.context.close();
    await context.close();
    // Le pas n'a fait que monter : trois avances du prof. La clôture du tour, le même jour, ne
    // monte pas une marche de plus (une marche par jour) : la dernière attend la séance suivante.
    const fin = await (await request.get(api('/tenir'), { headers: prof })).json();
    expect(fin.escalier.pas).toBe(4);
    expect(fin.escalier.monte).toBe(false);
    expect(fin.escalier.prochaine.seance).toBe(5);
  });
});
