const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { initChassePagesForGame } = require('../lib/glChasse');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « interface joueurs », lot tablette-2 (DEC-106) — la fouille montre les indices ;
// tiroir et attente rangés. Une tablette d'équipe, 1024 × 768, table de jeu allumée :
//
// 1. Hors du tour : « Le prof ouvre bientôt le tour. » ne se lit qu'une fois (la carte, plus le
//    bandeau) ; dessous, « En attendant, relisez vos indices. » et les indices des pages qui
//    dorment encore, numérotés, texte entier.
// 2. La fouille : la plaque, « Touchez le paysage. » et le compte, les mêmes indices, « Arrêter de
//    fouiller ». La liste défile dans la carte, jamais la page. La fouille se joue **sans ouvrir
//    le tiroir**.
// 3. Le tiroir « L'équipe » : les cases à venir (libellés entiers), la légende des plumes en
//    quatre puces, la réserve ; plus de carnet, plus de phrase de rôle.
//
// Les jeux d'essai n'ont que deux zones par plateau : six zones d'essai de plus (indices longs,
// polygones loin du toucher) font une liste de huit, comme en classe. Elles sont retirées ensuite.
// Captures « après » : docs/captures/gl-interface/tablette-2/*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TELEPHONE = { width: 390, height: 844 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-interface/tablette-2';
// Chantier « finitions », lot tablette-4 (DEC-124) : la bulle d'Olu avant la liste à relire.
const CAPTURES_FINITIONS = 'docs/captures/gl-finitions/tablette-4';
/** Dans la zone d'exemple `cz-p1-01` (centre 0,35 ; 0,30). */
const ZONE_1 = { x: 0.36, y: 0.335 };
const PREFIXE = 'cz-e2e-ind-';

/** Six indices d'essai, de la longueur de ceux d'une vraie partie (160 caractères au plus). */
const INDICES_D_ESSAI = [
  'Là où l’exemple 3 du plateau 1 dort sous les feuilles, tout près de la rivière qui fait un coude',
  'Là où l’exemple 4 du plateau 1 attend, entre deux grands arbres dont les racines sortent du sol',
  'Là où l’exemple 5 du plateau 1 se cache : une clairière ronde, de l’herbe haute, un rocher plat',
  'Là où l’exemple 6 du plateau 1 dort, au pied de la colline, du côté où le soleil se lève',
  'Là où l’exemple 7 du plateau 1 attend le passage de la caravane, juste après le gué',
  'Là où l’exemple 8 du plateau 1 dort encore, sous les buissons du bord du chemin',
];

async function ouvrir(browser) {
  const context = await browser.newContext(TABLETTE);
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

/** Touche le plateau au point normalisé `p` (fouille). */
async function toucher(page, p) {
  const plateau = page.getByTestId('gl-tenir-plateau');
  const lire = () => plateau.locator('.gl-board-fit-layer img').first().boundingBox();
  // La carte passe en grand quand la fouille s'arme : on la touche une fois immobile.
  let image = await lire();
  await expect(async () => {
    const avant = image;
    await page.waitForTimeout(150);
    image = await lire();
    expect(image).toEqual(avant);
  }).toPass({ timeout: 10_000 });
  await page.mouse.click(image.x + image.width * p.x, image.y + image.height * p.y);
}

/** La page défile-t-elle ? Où est la carte du moment ? */
async function mesures(page) {
  return page.evaluate(() => {
    const racine = document.documentElement;
    const bas = (sel) => document.querySelector(sel)?.getBoundingClientRect().bottom ?? null;
    return {
      vue: { w: window.innerWidth, h: window.innerHeight },
      page: { w: racine.scrollWidth, h: racine.scrollHeight },
      basDeLaCarte: bas('[data-testid="gl-tenir-moment"] .gl-tenir-moment__carte'),
    };
  });
}

/** Les blocs d'un conteneur, dans l'ordre du document (`data-testid`, sinon `data-geste`). */
async function blocs(conteneur) {
  return conteneur.evaluate((el) =>
    [...el.children].map(
      (c) => c.getAttribute('data-testid') || c.getAttribute('data-geste') || c.tagName,
    ),
  );
}

/** Six zones d'essai de plus pour le chapitre de la partie : le carnet en compte huit. */
async function ajouterDesZones(ctx) {
  const chapitre = await db.queryOne('SELECT chapter_id FROM gl_games WHERE id = ?', [ctx.game.id]);
  for (const [i, indice] of INDICES_D_ESSAI.entries()) {
    // Un petit carré dans le coin du haut à droite, loin de tout toucher du test.
    const x = 0.9 + (i % 3) * 0.03;
    const y = 0.02 + Math.floor(i / 3) * 0.03;
    const polygone = [
      [x, y],
      [x + 0.02, y],
      [x + 0.02, y + 0.02],
      [x, y + 0.02],
    ];
    await db.execute(
      `INSERT INTO gl_chasse_zones
         (chapter_id, zone_key, plateau, feuillet_code, titre_prive, indice, polygone_json,
          centre_x, centre_y, geometrie_prete, question_code, theme_secours, ordre, actif, updated_at)
       VALUES (?, ?, 1, 'tenir-ex-p1-1', ?, ?, ?, ?, ?, 1, 'TEX-P1-01', 'faune', ?, 1, NOW())
       ON DUPLICATE KEY UPDATE chapter_id = VALUES(chapter_id), indice = VALUES(indice),
         actif = 1, geometrie_prete = 1, updated_at = NOW()`,
      [
        chapitre.chapter_id,
        `${PREFIXE}${i + 3}`,
        `Zone d'essai ${i + 3} (jamais montré)`,
        indice,
        JSON.stringify(polygone),
        x + 0.01,
        y + 0.01,
        10 + i,
      ],
    );
  }
  await initChassePagesForGame(db, Number(ctx.game.id));
}

async function retirerLesZones() {
  await db
    .execute(
      `DELETE p FROM gl_game_chasse_pages p
         INNER JOIN gl_chasse_zones z ON z.id = p.zone_id WHERE z.zone_key LIKE ?`,
      [`${PREFIXE}%`],
    )
    .catch(() => {});
  await db
    .execute('DELETE FROM gl_chasse_zones WHERE zone_key LIKE ?', [`${PREFIXE}%`])
    .catch(() => {});
}

test.describe('GL — lot tablette-2 : la fouille montre les indices ; tiroir et attente rangés', () => {
  let prof = null;
  test.afterEach(async ({ request }) => {
    await retirerLesZones();
    if (prof) {
      await request.put('/api/gl/admin/settings/gameplay.tenir_delai_debat_secondes', {
        headers: prof,
        data: { value: 8 },
      });
    }
    prof = null;
  });

  test('tablette : hors du tour, l’équipe relit ses indices ; la fouille se joue sans ouvrir le tiroir ; le tiroir est rangé', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    await ajouterDesZones(ctx);
    const gameId = Number(ctx.game.id);
    prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    for (const [cle, value] of Object.entries({
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
    })) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    // Le carnet servi : huit pages, toutes endormies.
    const carnet = await (await request.get(api('/chasse'), { headers: prof })).json();
    const attendus = carnet.pages.map((p, i) => `${i + 1}${p.indice}`);
    expect(attendus).toHaveLength(8);
    expect(carnet.pages.every((p) => p.etat === 'endormie')).toBe(true);

    // --- 1. Hors du tour : la tablette rejoint son équipe avant que le prof n'ouvre le tour ---
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await ouvrir(browser);
    const page = tablette.page;
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${licornes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    const moment = page.getByTestId('gl-tenir-moment');
    await expect(page.getByTestId('gl-tenir-moment-attente')).toContainText(
      'Le prof ouvre bientôt le tour.',
    );
    // La phrase d'attente ne se lit qu'une fois : le bandeau ne la répète plus.
    await expect(page.getByTestId('gl-tenir-phase')).toHaveCount(0);
    await expect(page.getByTestId('gl-tenir-bandeau')).not.toContainText('Le prof ouvre');
    await expect(page.getByText('Le prof ouvre bientôt le tour.')).toHaveCount(1);
    // Sous la carte d'attente, dans la colonne de droite : les indices à relire.
    const relire = page.getByTestId('gl-tenir-action').getByTestId('gl-tenir-relire');
    await expect(relire).toContainText('En attendant, relisez vos indices.');
    const aRelire = relire.getByTestId('gl-indices-caravane');
    await expect(aRelire).toHaveAttribute('data-taille', 'liste');
    await expect(aRelire.locator('li')).toHaveText(attendus);
    await expect(relire.getByRole('button')).toHaveCount(0);
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    let m = await mesures(page);
    expect(m.page.h, 'hors du tour, la page ne défile pas').toBeLessThanOrEqual(m.vue.h);
    expect(m.page.w).toBeLessThanOrEqual(m.vue.w);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/hors-tour.png` });
    // DEC-124 : Olu parle avant la liste à relire (une liste longue ne le pousse plus sous le pli).
    const bulle = page.getByTestId('gl-tenir-action').getByTestId('gl-olu-bulle').first();
    if (await bulle.count()) {
      const avant = await bulle.evaluate(
        (b, r) => !!(b.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING),
        await relire.elementHandle(),
      );
      expect(avant, 'la bulle d’Olu précède la liste à relire').toBe(true);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES_FINITIONS}/relire-1280x800.png` });
    await page.setViewportSize(TABLETTE.viewport);

    // --- 2. La fouille : les indices sont dans la carte du moment ---
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const fouiller = page.locator('[data-geste="fouiller"]').first();
    await attendre(page, (timeout) => expect(fouiller).toBeVisible({ timeout }));
    // Tour ouvert : plus rien à relire sous la carte, et pas encore d'indices dans la carte.
    await expect(page.getByTestId('gl-tenir-relire')).toHaveCount(0);
    await expect(page.getByTestId('gl-indices-caravane')).toHaveCount(0);
    await fouiller.click();
    // La carte passe en grand (`gl-carte-plein-cadre.spec.js`) ; refermée, la fouille continue dans
    // la carte du moment.
    await page.getByRole('button', { name: 'Fermer la grande carte' }).click();
    const carte = page.getByTestId('gl-tenir-maintenant');
    await expect(page.getByTestId('gl-tenir-fouilles')).toHaveText(
      'Touchez le paysage. · 2 fouilles',
    );
    // Dans l'ordre : la plaque, la phrase et le compte, les indices, « Arrêter de fouiller ».
    // L'image de la carte Job est semée : la plaque vient dans sa ligne, la vignette à sa gauche
    // (lot cartes-1, DEC-156).
    expect(await blocs(carte)).toEqual([
      'gl-tenir-role-ligne',
      'gl-tenir-fouilles',
      'gl-indices-caravane',
      'fouiller',
    ]);
    expect(await blocs(carte.getByTestId('gl-tenir-role-ligne'))).toEqual([
      'gl-tenir-carte-role',
      'gl-tenir-plaque-role',
    ]);
    // Les rôles du jour (lot roles-1) : la plaque ajoute le prénom de qui porte le rôle.
    await expect(page.getByTestId('gl-tenir-plaque-role')).toHaveText(
      /^Éclaireuse ou Éclaireur, à toi\s: \S.*$/,
    );
    const liste = carte.getByTestId('gl-indices-caravane');
    await expect(liste).toHaveAttribute('data-taille', 'carte');
    await expect(liste.locator('li')).toHaveText(attendus);
    await expect(carte).not.toContainText('là où l’indice vous mène');
    const arreter = carte.getByRole('button', { name: 'Arrêter de fouiller' });
    await expect(arreter).toBeVisible();
    // 1024 × 768 : huit indices dépassent — la liste défile dans la carte, jamais la page ; la
    // carte reste entière à l'écran, « Arrêter de fouiller » compris.
    m = await mesures(page);
    expect(m.page.h, 'en fouille, la page ne défile pas').toBeLessThanOrEqual(m.vue.h);
    expect(m.page.w).toBeLessThanOrEqual(m.vue.w);
    expect(m.basDeLaCarte, 'la carte de fouille est entière à l’écran').toBeLessThanOrEqual(
      m.vue.h,
    );
    const defilement = await liste.evaluate((el) => ({
      contenu: el.scrollHeight,
      fenetre: el.clientHeight,
      style: getComputedStyle(el).overflowY,
    }));
    expect(defilement.style).toBe('auto');
    expect(defilement.contenu, 'la liste défile dans la carte').toBeGreaterThan(defilement.fenetre);
    const boiteArreter = await arreter.boundingBox();
    expect(boiteArreter.y + boiteArreter.height).toBeLessThanOrEqual(m.vue.h);
    // Le dernier indice se lit en faisant défiler la liste, pas la page.
    await liste.locator('li').last().scrollIntoViewIfNeeded();
    await expect(liste.locator('li').last()).toBeInViewport();
    expect((await mesures(page)).page.h).toBeLessThanOrEqual(m.vue.h);
    await liste.evaluate((el) => el.scrollTo(0, 0));
    // Le tiroir est resté fermé.
    await expect(page.getByTestId('gl-tenir-tiroir')).toHaveCount(0);
    await expect(page.getByTestId('gl-tenir-tiroir-bouton')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/fouille-1024x768.png` });

    // Le même écran sur un téléphone : la page ne défile pas non plus.
    await page.setViewportSize(TELEPHONE);
    await page.waitForTimeout(600);
    await expect(liste.locator('li').first()).toBeVisible();
    const tel = await mesures(page);
    expect(tel.page.h, 'sur un téléphone, la page ne défile pas').toBeLessThanOrEqual(tel.vue.h);
    expect(tel.page.w).toBeLessThanOrEqual(tel.vue.w);
    // La feuille d'action est courte : la liste s'y fait petite, « Arrêter de fouiller » reste là.
    const boiteAuTelephone = await arreter.boundingBox();
    expect(
      boiteAuTelephone.y + boiteAuTelephone.height,
      'sur un téléphone, « Arrêter de fouiller » reste à l’écran',
    ).toBeLessThanOrEqual(tel.vue.h);
    await page.screenshot({ path: `${CAPTURES}/fouille-telephone-390x844.png` });
    await page.setViewportSize(TABLETTE.viewport);
    await page.waitForTimeout(600);

    // La fouille se joue : un toucher dans la zone d'exemple ouvre sa question — sans tiroir.
    await toucher(page, ZONE_1);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    await expect(page.getByTestId('gl-tenir-tiroir')).toHaveCount(0);
    const evts = await db.queryOne(
      "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'fouille'",
      [gameId],
    );
    expect(Number(evts.n), 'une fouille est jouée').toBeGreaterThanOrEqual(1);
    // On referme la question sans répondre : la carte revient aux gestes.
    await page.getByTestId('gl-tenir-question').getByRole('button', { name: 'Fermer' }).click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question');

    // --- 3. Le tiroir « L'équipe », rangé ---
    await page.getByTestId('gl-tenir-tiroir-bouton').click();
    const tiroir = page.getByRole('dialog', { name: 'L’équipe' });
    await expect(tiroir).toBeVisible();
    const corps = tiroir.locator('.gl-tenir-tiroir__corps');
    const ordre = (await blocs(corps)).filter((id) =>
      ['gl-tenir-cases-a-venir', 'gl-tenir-legende-plumes', 'gl-tenir-reserve'].includes(id),
    );
    expect(ordre).toEqual([
      'gl-tenir-cases-a-venir',
      'gl-tenir-legende-plumes',
      'gl-tenir-reserve',
    ]);
    // Les cases à venir : libellés entiers, deux lignes au plus, aucun point de suspension.
    const libelles = tiroir.locator('.gl-tenir-case__libelle');
    expect(await libelles.count()).toBeGreaterThan(0);
    const coupes = await libelles.evaluateAll((els) =>
      els
        .filter((el) => {
          const ligne = parseFloat(getComputedStyle(el).lineHeight) || 0;
          return el.scrollHeight > el.clientHeight + 1 || el.clientHeight > 2 * ligne + 2;
        })
        .map((el) => el.textContent),
    );
    expect(coupes, 'aucun libellé de case coupé ni sur plus de deux lignes').toEqual([]);
    await expect(tiroir.getByTestId('gl-tenir-cases-a-venir')).not.toContainText('…');
    // La légende des plumes : quatre puces, un mot chacune.
    const plumes = tiroir.getByTestId('gl-tenir-legende-plumes');
    await expect(plumes.getByRole('heading', { name: 'Les plumes de l’oiseau' })).toBeVisible();
    await expect(plumes.locator('li')).toHaveText(['froid', 'tiède', 'chaud', 'une page dort ici']);
    await expect(tiroir.getByTestId('gl-tenir-reserve')).toContainText('Réserve de la caravane');
    // Plus de carnet, plus d'indices, plus de phrase de rôle (DEC-106). La liste « Les rôles du
    // jour » (DEC-159, lot roles-1) y a sa place : « Secrétaire » n'est permis que dans ce bloc.
    await expect(tiroir.getByTestId('gl-tenir-tiroir-carnet')).toHaveCount(0);
    await expect(tiroir.getByTestId('gl-carnet-classe')).toHaveCount(0);
    await expect(tiroir).not.toContainText('Carnet de la caravane');
    await expect(tiroir).not.toContainText('dort sous les feuilles');
    await expect(tiroir).not.toContainText(/C['’]est le moment de/);
    const horsRolesDuJour = await tiroir.evaluate((el) => {
      const copie = el.cloneNode(true);
      copie.querySelectorAll('[data-testid="gl-tenir-tiroir-roles"]').forEach((n) => n.remove());
      return copie.textContent;
    });
    expect(horsRolesDuJour, 'aucune phrase de rôle hors de « Les rôles du jour »').not.toContain(
      'Secrétaire',
    );
    await expect(tiroir).not.toContainText(INTERDITS);
    await expect(tiroir.getByTestId('gl-tenir-changer-equipe')).toBeVisible();
    m = await mesures(page);
    expect(m.page.h, 'tiroir ouvert, la page ne défile pas').toBeLessThanOrEqual(m.vue.h);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPTURES}/tiroir-equipe.png` });
    await page.getByTestId('gl-tenir-tiroir-fermer').click();
    await expect(page.getByTestId('gl-tenir-tiroir')).toHaveCount(0);

    await tablette.context.close();
  });

  // Chantier « recette », lot tablette-5 (DEC-128) : après un « Pas encore » sur la question
  // d'une zone, la deuxième fouille de l'équipe au même endroit pose sa question (première ou
  // non) — la carte ne passe pas au geste suivant sans elle.
  test('tablette : une deuxième fouille sur la même zone pose sa question', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    for (const [cle, value] of Object.entries({
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
    })) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const tablette = await ouvrir(browser);
    const page = tablette.page;
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${licornes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const moment = page.getByTestId('gl-tenir-moment');
    const fouiller = page.locator('[data-geste="fouiller"]').first();
    await attendre(page, (timeout) => expect(fouiller).toBeVisible({ timeout }));
    // Un choix qui n'est pas la bonne réponse de la question posée par la dernière fouille (son
    // code est sur l'évènement `fouille`, DEC-128) : la question de secours n'est pas toujours
    // une question d'exemple.
    const mauvaiseReponse = async () => {
      const evt = await db.queryOne(
        "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'fouille' ORDER BY id DESC LIMIT 1",
        [gameId],
      );
      const code = JSON.parse(evt.payload_json).questionCode;
      const q = await db.queryOne(
        `SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
           FROM gl_qcm_questions WHERE question_code = ?`,
        [code],
      );
      const bonne = `choix_${String(q.reponse_correcte).toLowerCase()}`;
      return ['choix_a', 'choix_b', 'choix_c', 'choix_d', 'choix_e']
        .filter((c) => c !== bonne && String(q[c] || '').trim())
        .map((c) => String(q[c]).trim())[0];
    };

    // Première fouille : la question de la zone, puis une réponse qui n'est pas la bonne.
    await fouiller.click();
    await toucher(page, ZONE_1);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    const question = page.getByTestId('gl-tenir-question');
    await question
      .getByTestId('gl-tenir-choix')
      .filter({ hasText: await mauvaiseReponse() })
      .first()
      .click();
    await question.getByRole('button', { name: 'Répondre' }).click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await expect(page.getByTestId('gl-tenir-equipe')).toContainText('Pas encore');

    await page.getByRole('button', { name: 'Continuer' }).click();

    // Deuxième fouille, au même endroit : une question s'affiche encore.
    await expect(fouiller).toBeVisible({ timeout: 20_000 });
    await fouiller.click();
    await toucher(page, ZONE_1);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 20_000 });
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    const fouilles = await db.queryAll(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'fouille' ORDER BY id",
      [gameId],
    );
    expect(fouilles).toHaveLength(2);
    // Rien ne la referme après coup : la question reste jusqu’à la réponse.
    await page.waitForTimeout(1500);
    await expect(moment).toHaveAttribute('data-etat', 'question');
    await expect(page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    await question
      .getByTestId('gl-tenir-choix')
      .filter({ hasText: await mauvaiseReponse() })
      .first()
      .click();
    await question.getByRole('button', { name: 'Répondre' }).click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 20_000 });

    // Tour suivant : la réponse de la fouille se perd en route (le serveur l'a jouée, la
    // connexion coupe avant la réponse ; l'app renvoie, la version d'état refuse). La question
    // se reprend quand même, depuis le carnet relu.
    await poster('/tenir/tour/phase', { phase: 'souffle', dort: true });
    await poster('/tenir/tour/phase', { phase: 'clos' });
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await attendre(page, (timeout) => expect(fouiller).toBeVisible({ timeout }));
    await page.route(
      '**/chasse/fouiller',
      async (route) => {
        await route.fetch();
        await route.abort('connectionreset');
      },
      { times: 1 },
    );
    await fouiller.click();
    await toucher(page, ZONE_1);
    await expect(moment).toHaveAttribute('data-etat', 'question', { timeout: 30_000 });
    await expect(page.getByTestId('gl-tenir-question')).toHaveCount(1);
    const jouees = await db.queryAll(
      "SELECT id FROM gl_game_events WHERE game_id = ? AND event_type = 'fouille'",
      [gameId],
    );
    expect(jouees, 'la fouille perdue est jouée une fois, pas deux').toHaveLength(3);

    await tablette.context.close();
  });
});
