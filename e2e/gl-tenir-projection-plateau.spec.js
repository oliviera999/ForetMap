const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier « projection », lot projection-4 — la projection « le plateau d'abord » (DEC-137,
// DEC-139, DEC-141, DEC-143, DEC-148). Le vidéoprojecteur de la salle n'est pas en HD : chaque
// écran se mesure d'abord en 1024 × 768 et 1280 × 800, puis en 1280 × 720 et 1920 × 1080.
//
// 1. Lecture seule (surface tablette, aucun compte du prof dans ce navigateur) : la page ne
//    défile pas, la colonne non plus ; la peinture couvre sa part de l'écran (`PARTS`) ;
//    sa boîte ne bouge pas d'un pixel entre l'ouverture du tour et un jet ; un seul Olu ; pendant
//    une question de zone posée sur une tablette, le plateau se floute sous une carte neutre,
//    jamais l'énoncé ; à la clôture, la carte « À la prochaine séance » sans moment fort dessus.
// 2. Pilotée (surface tableau, compte du prof dans ce navigateur) : les gestes de l'équipe font
//    1,2 fois le corps au moins ; pendant la fouille, les indices des pages les plus proches du
//    pion (trois au plus, DEC-191) dans la bande sous le plateau, tels que le serveur les choisit ;
//    à la fin de la fouille, ils partent ; le bouton
//    « Tenir » d'une question de lecture reste dans la fenêtre.
//
// Captures : docs/captures/gl-projection/projection-4/<écran>-<largeur>x<hauteur>.png.

const { questions: QUESTIONS_LECTURE } = require('../data/gl/tenir/questions-lecture.json');

const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-projection/projection-4';
/** Les quatre tailles, dans l'ordre de `DEC-143`. */
const TAILLES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
const nomTaille = (t) => `${t.width}x${t.height}`;
/** Une peinture au format des plateaux (1376 × 768), sans texte, à la place du repli du dépôt. */
const PEINTURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1376" height="768" viewBox="0 0 1376 768">
  <rect width="1376" height="768" fill="#e3f0dc"/>
  <path d="M0 500 C 260 430 450 590 700 510 S 1130 400 1376 480 V768 H0 Z" fill="#cfe5c4"/>
  <path d="M0 400 C 220 360 360 460 600 415 S 1060 310 1376 360" fill="none" stroke="#a9d3e6" stroke-width="40" stroke-linecap="round"/>
  <g fill="#9cc58f"><circle cx="180" cy="640" r="60"/><circle cx="1070" cy="620" r="64"/><circle cx="650" cy="680" r="52"/></g>
</svg>`;
/** Part de l'écran que la peinture couvre au moins (30/12/2026), en lecture seule et pilotée. */
const PARTS = {
  '1024x768': { lecture: 0.5, pilotee: 0.34 },
  '1280x800': { lecture: 0.52, pilotee: 0.5 },
  '1280x720': { lecture: 0.57, pilotee: 0.5 },
  '1920x1080': { lecture: 0.63, pilotee: 0.56 },
};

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
  await page.route('**/maps/map-foret.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: PEINTURE_SVG }),
  );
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

/** Ce que l'écran montre : la page, le plateau, la colonne, le corps, les Olu. */
async function mesures(page) {
  return page.evaluate(() => {
    const boite = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, bas: r.bottom, droite: r.right };
    };
    const cote = document.querySelector('.gl-projection__cote');
    return {
      vue: { w: window.innerWidth, h: window.innerHeight },
      page: {
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
      },
      plateau: boite('.gl-projection__board'),
      cote: boite('.gl-projection__cote'),
      coteDeborde: cote ? cote.scrollHeight - cote.clientHeight : null,
      corps: parseFloat(getComputedStyle(document.querySelector('.gl-projection')).fontSize),
      olus: document.querySelectorAll('[data-testid="gl-olu-bulle"]').length,
      ancienOlu: document.querySelectorAll('[data-testid="gl-projection-olu"]').length,
      faits: document.querySelectorAll('[data-testid="gl-projection-faits"]').length,
      titre: document.querySelectorAll('.gl-projection h1').length,
    };
  });
}

/** Les contrats de l'écran, à chaque taille (étape 1, étape 4, `DEC-139`). */
function verifier(m, taille, { plateau = true, mode = 'lecture' } = {}) {
  const nom = nomTaille(taille);
  expect(m.page.h, `${nom} : la page ne défile pas`).toBeLessThanOrEqual(m.vue.h);
  expect(m.page.w, `${nom} : rien ne déborde en largeur`).toBeLessThanOrEqual(m.vue.w);
  expect(m.corps, `${nom} : corps lisible`).toBeGreaterThanOrEqual(14);
  expect(m.corps).toBeLessThanOrEqual(32);
  expect(m.ancienOlu, `${nom} : l'ancien bloc d'Olu a disparu`).toBe(0);
  expect(m.olus, `${nom} : un seul Olu à l'écran`).toBeLessThanOrEqual(1);
  expect(m.titre, `${nom} : plus de titre du monde au bandeau`).toBe(0);
  if (!plateau) return;
  expect(m.faits, `${nom} : plus de pied « faits » pendant le tour`).toBe(0);
  expect(m.coteDeborde, `${nom} : la colonne ne défile pas`).toBeLessThanOrEqual(0);
  expect(m.plateau.bas, `${nom} : le plateau tient dans l'écran`).toBeLessThanOrEqual(m.vue.h);
  const partMin = PARTS[nom][mode];
  expect(
    (m.plateau.w * m.plateau.h) / (m.vue.w * m.vue.h),
    `${nom} : la peinture couvre ${partMin * 100} % de l'écran au moins`,
  ).toBeGreaterThanOrEqual(partMin);
}

/** Une page aussi longue que la plus longue de la prod : 1 178 caractères, cinq paragraphes. */
const PAGE_LA_PLUS_LONGUE = (() => {
  const phrase =
    'La source coule sous la mousse, puis entre deux pierres, et la berge garde la trace des bêtes. ';
  const texte = [3, 2, 3, 2, 2].map((n) => phrase.repeat(n).trim()).join('\n\n');
  const fin = ' Voilà la fin.';
  return `${texte.padEnd(1178 - fin.length, ' une feuille tombe').slice(0, 1178 - fin.length)}${fin}`;
})();

const ZONE_LUE = 'cz-p1-02';

async function ecrireLaPage({ texte, titre, signature, question, choix_json, reponse }) {
  await db.execute(
    `UPDATE gl_lore_feuillets f INNER JOIN gl_chasse_zones z ON z.feuillet_code = f.feuillet_code
        SET f.texte = ?, f.titre = ?, f.signature = ?
      WHERE z.zone_key = ?`,
    [texte, titre, signature, ZONE_LUE],
  );
  await db.execute(
    'UPDATE gl_tenir_questions_lecture SET question = ?, choix_json = ?, reponse = ? WHERE zone_key = ?',
    [question, choix_json, reponse, ZONE_LUE],
  );
}

/**
 * La question de lecture la plus longue du catalogue, et la page la plus longue, sur une zone.
 * Rend la page et la question d'origine : la base sert aux autres scénarios.
 */
async function poserLaPageLaPlusLongue() {
  expect(PAGE_LA_PLUS_LONGUE).toHaveLength(1178);
  const origine = await db.queryOne(
    `SELECT f.texte, f.titre, f.signature, q.question, q.choix_json, q.reponse
       FROM gl_chasse_zones z
       INNER JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code
       INNER JOIN gl_tenir_questions_lecture q ON q.zone_key = z.zone_key
      WHERE z.zone_key = ?`,
    [ZONE_LUE],
  );
  const longueur = (q) => [q.question, ...Object.values(q.choix)].join('').length;
  const q = [...QUESTIONS_LECTURE].sort((a, b) => longueur(b) - longueur(a))[0];
  await ecrireLaPage({
    texte: PAGE_LA_PLUS_LONGUE,
    titre: 'Le moteur dans la nuit',
    signature: '— S.',
    question: q.question,
    choix_json: JSON.stringify(q.choix),
    reponse: q.reponse,
  });
  return origine;
}

/** Le corps du texte de la page avant les deux colonnes (px), à toute taille : jamais moins. */
const CORPS_DE_PAGE = 18.7;

/** La page lue, sa question et « Tenir », tels qu'ils se voient. */
async function mesurerLaPage(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.gl-projection-commande__page');
    const question = document.querySelector('.gl-projection-commande__lecture .gl-tenir-question');
    const choix = question.querySelector('.gl-tenir-question__choix');
    const tenir = [...question.querySelectorAll('button')].find((b) => b.textContent === 'Tenir');
    const boite = (e) => {
      const r = e.getBoundingClientRect();
      return { gauche: r.left, droite: r.right, haut: r.top, bas: r.bottom, l: r.width };
    };
    const dernier = [...el.querySelectorAll('p')].filter((x) => x.textContent.trim()).pop();
    return {
      page: boite(el),
      question: boite(question),
      tenir: boite(tenir),
      defile: el.scrollHeight - el.clientHeight,
      choix: choix.scrollHeight - choix.clientHeight,
      masque: getComputedStyle(el).maskImage,
      corps: parseFloat(getComputedStyle(el.querySelector('.gl-page-texte p')).fontSize),
      fin: dernier.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1,
    };
  });
}

/** Projection pilotée : la commande et une bande de lecture plus haute prennent leur place. */
const PILOTEE = { mode: 'pilotee' };

/** Mesure et capture l'écran aux quatre tailles ; rend la boîte du plateau à chaque taille. */
async function auxQuatreTailles(page, nom, opts = {}) {
  const boites = {};
  for (const taille of TAILLES) {
    await page.setViewportSize(taille);
    await page.waitForTimeout(700);
    const m = await mesures(page);
    verifier(m, taille, opts);
    boites[nomTaille(taille)] = m.plateau;
    await page.screenshot({ path: `${CAPTURES}/${nom}-${nomTaille(taille)}.png` });
  }
  return boites;
}

/** La boîte du plateau n'a pas bougé (un pixel de tolérance pour l'arrondi). */
function memeBoite(avant, apres, nom) {
  for (const k of ['x', 'y', 'w', 'h']) {
    expect(
      Math.abs(avant[k] - apres[k]),
      `${nom} : boîte du plateau stable (${k})`,
    ).toBeLessThanOrEqual(1);
  }
}

test.describe('GL — projection-4 : le plateau d’abord', () => {
  let pageDOrigine = null;
  test.afterEach(async () => {
    if (pageDOrigine) await ecrireLaPage(pageDOrigine);
    pageDOrigine = null;
  });

  test('lecture seule : grille, plateau stable, colonne sans défilement, flou sous carte neutre, fin de tour', async ({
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
    await regler(request, prof, { 'gameplay.tenir_enabled': true });
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    const jeton = await poster('/projection-token');
    const contexte = await browser.newContext({ viewport: TAILLES[0], deviceScaleFactor: 1 });
    const page = await contexte.newPage();
    await preparer(page);
    await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    const projection = page.getByTestId('gl-projection');
    await expect(projection).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('gl-projection-tour')).toContainText('Tour 1 · À vous de jouer');
    await expect(
      page.getByTestId('gl-projection-board').locator('.gl-board-fit-layer img').first(),
    ).toBeVisible();
    await expect(page.locator('.gl-projection__team')).toHaveCount(ctx.teams.length);
    // Le carnet en jetons : un par page, l'état en mots pour un lecteur d'écran.
    const jetons = page.getByTestId('gl-projection-jeton');
    expect(await jetons.count()).toBeGreaterThan(0);
    await expect(page.getByRole('img', { name: 'dort', exact: true }).first()).toBeAttached();
    await expect(projection).not.toContainText(INTERDITS);

    // --- Le tour ouvert ---------------------------------------------------------------------
    const avant = await auxQuatreTailles(page, 'tour-ouvert');

    // --- Un jet : la boîte du plateau ne bouge pas -------------------------------------------
    const [equipe] = ctx.teams;
    await poster('/tenir/lancer', {
      mode: 'libre',
      teamId: equipe.id,
      cases: 3,
      motif: 'projection-4 (e2e)',
    });
    await expect(page.locator(`.gl-projection__team[data-team-id="${equipe.id}"]`)).toContainText(
      'case 4',
      { timeout: 20_000 },
    );
    const apres = await auxQuatreTailles(page, 'jet');
    for (const taille of TAILLES) {
      memeBoite(avant[nomTaille(taille)], apres[nomTaille(taille)], nomTaille(taille));
    }

    // --- Une question de zone posée sur une tablette : flou et carte neutre (DEC-141) --------
    const zone = await db.queryOne(
      `SELECT z.centre_x AS x, z.centre_y AS y FROM gl_chasse_zones z
        WHERE z.chapter_id = ? AND z.actif = 1 AND z.centre_x IS NOT NULL
        ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    expect(zone, 'une zone de chasse au plateau 1').toBeTruthy();
    const fouille = await poster('/chasse/fouiller', {
      x: Number(zone.x),
      y: Number(zone.y),
      teamId: equipe.id,
    });
    expect(fouille.verdict).toBe('zone');
    const neutre = page.getByTestId('gl-projection-question-neutre');
    await expect(neutre).toBeVisible({ timeout: 20_000 });
    await expect(neutre).toContainText(`Question de la zone · ${equipe.name}`);
    await expect(neutre).toContainText(
      "L'équipe répond sur sa tablette. Parlez-en ensemble, puis choisissez.",
    );
    await expect(page.getByTestId('gl-projection-board')).toHaveClass(/is-question-ouverte/);
    const enonce = String(fouille.question?.question || '').trim();
    if (enonce) await expect(projection).not.toContainText(enonce);
    await auxQuatreTailles(page, 'question-zone');

    // --- Fin du tour : la carte « À la prochaine séance », aucun moment fort dessus ---------
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [1] });
    await poster('/tenir/tour/phase', { phase: 'clos' });
    const accroche = page.getByTestId('gl-projection-accroche');
    await expect(accroche).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('gl-moment-fort')).toHaveCount(0);
    await expect(accroche.getByTestId('gl-projection-voir-plateau')).toBeVisible();
    await auxQuatreTailles(page, 'fin-de-tour', { plateau: false });
    await expect(projection).not.toContainText(INTERDITS);
    await contexte.close();
  });

  test('pilotée : gestes à 1,3 em, indices pendant la fouille, « Tenir » dans la fenêtre', async ({
    browser,
    request,
  }) => {
    test.setTimeout(360_000);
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
    await regler(request, prof, {
      'gameplay.tenir_enabled': true,
      'gameplay.tenir_delai_debat_secondes': 0,
    });
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tableau', des_mode: 'physique' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const [gnomesA, gnomesB, licornesA] = ctx.teams;
    // Les Gnomes devant : Licornes A ouvre le tour. Une page trouvée par les Gnomes attend un
    // lecteur des Licornes.
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[8].id,
      gnomesA.id,
    ]);
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[7].id,
      gnomesB.id,
    ]);
    await request.get(api('/tenir'), { headers: prof });
    await db.execute(
      `UPDATE gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
          SET p.etat = 'trouvee', p.trouvee_par_team_id = ?, p.trouvee_at = NOW()
        WHERE p.game_id = ? AND z.zone_key = 'cz-p1-02'`,
      [gnomesB.id, gameId],
    );
    const ouvert = await poster('/tenir/tour/ouvrir');
    expect(Number(ouvert.ordre[0])).toBe(Number(licornesA.id));
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const jeton = await poster('/projection-token');

    // Le poste du prof : son compte dans ce navigateur, la projection dans un onglet.
    const poste = await browser.newContext({ viewport: TAILLES[3], deviceScaleFactor: 1 });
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
    await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    const projection = page.getByTestId('gl-projection');
    const commande = page.getByTestId('gl-projection-commande');
    await expect(page.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });
    await expect(commande).toHaveAttribute('data-geste', 'lancer', { timeout: 30_000 });
    // Les outils du prof, en petit, sous le carnet.
    await expect(
      page.getByTestId('gl-projection-outils').getByTestId('gl-projection-interrupteur'),
    ).toBeVisible();
    const avant = await auxQuatreTailles(page, 'pilotee-tour-ouvert', PILOTEE);

    // Le jet (1 + 2) : Licornes A s'arrête sur une étape, sans question.
    await page.setViewportSize(TAILLES[3]);
    await commande.getByLabel('Dé 1').selectOption('1');
    await commande.getByLabel('Dé 2').selectOption('2');
    await commande.getByRole('button', { name: 'Saisir le jet (3)' }).click();
    await expect
      .poll(async () => (await lireLeTour()).teams.find((t) => t.id === Number(licornesA.id)), {
        timeout: 20_000,
      })
      .toMatchObject({ pathIndex: 3, hasRolledDiceThisRound: true });
    const fouiller = commande.locator('button[data-geste="fouiller"]');
    await expect(fouiller).toBeVisible({ timeout: 40_000 });
    // Le déplacement s'est joué en grand (`gl-projection-grand-plateau.spec.js`) ; puis le plateau
    // retrouve sa place, au pixel près.
    await expect(projection).not.toHaveAttribute('data-grand', /./, { timeout: 40_000 });
    const apres = await auxQuatreTailles(page, 'pilotee-jet', PILOTEE);
    for (const taille of TAILLES) {
      memeBoite(avant[nomTaille(taille)], apres[nomTaille(taille)], nomTaille(taille));
      await page.setViewportSize(taille);
      await page.waitForTimeout(300);
      // Les gestes de l'équipe : 1,3 em, réellement appliqués (bug de spécificité corrigé).
      const tailles = await page.evaluate(() => {
        const corps = parseFloat(
          getComputedStyle(document.querySelector('.gl-projection')).fontSize,
        );
        const gestes = [...document.querySelectorAll('button[data-geste]')].map((b) =>
          parseFloat(getComputedStyle(b).fontSize),
        );
        return { corps, gestes };
      });
      expect(tailles.gestes.length).toBeGreaterThan(0);
      for (const g of tailles.gestes) {
        expect(g, `${nomTaille(taille)} : geste ≥ 1,2 × corps`).toBeGreaterThanOrEqual(
          tailles.corps * 1.2 - 0.01,
        );
      }
    }

    // « Pages à faire tenir » se touche dans la bande, après le jet (une ligne d'Olu passe devant,
    // le temps d'être lue).
    const bande = page.getByTestId('gl-projection-sous');
    await expect(bande.getByTestId('gl-projection-pages-en-attente')).toBeVisible({
      timeout: 40_000,
    });

    // --- La fouille : les indices servis, les plus proches du pion (trois au plus) ----------
    const carnet = await (await request.get(api('/chasse'), { headers: prof })).json();
    const attendus = (carnet.indicesProches || []).length;
    expect(attendus).toBeGreaterThan(0);
    expect(attendus).toBeLessThanOrEqual(3);
    await page.setViewportSize(TAILLES[3]);
    await fouiller.click();
    const indices = bande.getByTestId('gl-projection-indices');
    await expect(indices).toBeVisible({ timeout: 20_000 });
    await expect(indices.getByRole('heading')).toHaveText(
      ['Le dernier indice', 'Deux indices près de votre pion', 'Trois indices près de votre pion'][
        attendus - 1
      ],
    );
    await expect(indices.getByTestId('gl-projection-indice')).toHaveCount(attendus);
    await expect(page.getByTestId('gl-projection-board')).toHaveAttribute('data-armee', 'fouille');
    await auxQuatreTailles(page, 'pilotee-fouille', PILOTEE);
    await expect(projection).not.toContainText(INTERDITS);
    // Fin de la fouille : les indices partent.
    await page.setViewportSize(TAILLES[3]);
    await page.getByRole('button', { name: 'Arrêter de fouiller' }).click();
    await expect(indices).toHaveCount(0, { timeout: 20_000 });

    // --- La lecture d'une page : le texte entier à gauche, la question et « Tenir » à droite ----
    pageDOrigine = await poserLaPageLaPlusLongue();
    const aLire = page.getByTestId('gl-projection-page-a-lire');
    await expect(aLire).toBeVisible({ timeout: 40_000 });
    await aLire.click();
    await page
      .getByTestId('gl-projection-lecteurs')
      .getByRole('button', { name: licornesA.name, exact: true })
      .click();
    const lecture = page.getByTestId('gl-projection-commande-lecture');
    await expect(lecture).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('gl-projection-board')).toHaveClass(/is-question-ouverte/);
    const releves = [];
    for (const taille of TAILLES) {
      await page.setViewportSize(taille);
      await page.waitForTimeout(600);
      await page.screenshot({
        path: `docs/captures/gl-projection/page-entiere/${process.env.CAPTURES_ETAT || 'apres'}/lecture-${nomTaille(taille)}.png`,
      });
      releves.push([taille, await mesurerLaPage(page), await mesures(page)]);
    }
    for (const [taille, p, m] of releves) {
      const nom = nomTaille(taille);
      expect(p.fin, `${nom} : le texte va jusqu'à sa fin`).toBe(true);
      expect(p.defile, `${nom} : la page ne se coupe ni ne défile`).toBeLessThanOrEqual(0);
      expect(p.masque, `${nom} : aucun fondu`).toBe('none');
      expect(p.corps, `${nom} : aussi grand qu'avant`).toBeGreaterThanOrEqual(CORPS_DE_PAGE - 0.01);
      expect(p.page.droite, `${nom} : page à gauche`).toBeLessThanOrEqual(p.question.gauche);
      expect(p.page.l / (p.page.l + p.question.l), `${nom} : ~60 %`).toBeGreaterThan(0.54);
      expect(p.page.l / (p.page.l + p.question.l), `${nom} : ~60 %`).toBeLessThan(0.68);
      expect(p.choix, `${nom} : les choix ne défilent pas`).toBeLessThanOrEqual(0);
      expect(p.tenir.haut, `${nom} : « Tenir » dans la fenêtre`).toBeGreaterThanOrEqual(0);
      expect(p.tenir.bas, `${nom} : « Tenir » dans la fenêtre`).toBeLessThanOrEqual(taille.height);
      expect(p.tenir.droite, `${nom} : « Tenir » dans la fenêtre`).toBeLessThanOrEqual(
        taille.width,
      );
      expect(m.page.h, `${nom} : la fenêtre ne défile pas`).toBeLessThanOrEqual(m.vue.h);
      expect(m.page.w, `${nom} : la fenêtre ne défile pas`).toBeLessThanOrEqual(m.vue.w);
    }

    // L'arrivée : la page, puis la question ; rien du tout en mouvement réduit.
    const arrivees = () =>
      lecture.evaluate((el) =>
        [...el.children].map((e) => {
          const c = getComputedStyle(e);
          return `${c.animationName} ${c.animationDuration} ${c.animationDelay}`;
        }),
      );
    expect(await arrivees()).toEqual([
      'gl-lecture-page 0.35s 0s',
      'gl-lecture-question 0.35s 0.15s',
    ]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect((await arrivees()).map((t) => t.split(' ')[0])).toEqual(['none', 'none']);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Le réseau manque : le message se lit sur son papier, dans la fenêtre, et rien n'est perdu.
    await page.setViewportSize(TAILLES[0]);
    await page.route(/\/chasse\/.*tenir/, (route) => route.abort());
    await lecture.getByTestId('gl-tenir-choix').first().click();
    await lecture.getByRole('button', { name: 'Tenir' }).click();
    const message = page.locator('.gl-projection-commande__message');
    await expect(message).toBeVisible();
    const papier = await message.evaluate((el) => ({
      fond: getComputedStyle(el).backgroundColor,
      bas: el.getBoundingClientRect().bottom,
    }));
    expect(papier.fond).not.toBe('rgba(0, 0, 0, 0)');
    expect(papier.bas).toBeLessThanOrEqual(TAILLES[0].height);
    expect((await mesurerLaPage(page)).tenir.bas).toBeLessThanOrEqual(TAILLES[0].height);
    await page.unroute(/\/chasse\/.*tenir/);

    // Une réponse à revoir : le retour s'ajoute, « Tenir » reste dans la plus petite fenêtre.
    await page.setViewportSize(TAILLES[0]);
    await lecture.getByTestId('gl-tenir-choix').filter({ hasText: 'une couche de neige' }).click();
    await lecture.getByRole('button', { name: 'Tenir' }).click();
    await expect(lecture.locator('.gl-tenir-question__feedback')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(600);
    const apresErreur = await mesurerLaPage(page);
    expect(apresErreur.tenir.bas).toBeLessThanOrEqual(TAILLES[0].height);
    expect(apresErreur.defile).toBeLessThanOrEqual(0);

    // Un texte démesuré : le corps descend au plancher, puis la page défile, jamais le bouton.
    await page.evaluate(() => {
      const p = document.querySelector('.gl-projection-commande__page .gl-page-texte p');
      p.textContent = p.textContent.repeat(12);
      window.dispatchEvent(new Event('resize'));
    });
    const demesure = await mesurerLaPage(page);
    expect(demesure.corps).toBe(16);
    expect(demesure.defile).toBeGreaterThan(0);
    expect(demesure.page.bas).toBeLessThanOrEqual(TAILLES[0].height);
    expect(demesure.tenir.bas).toBeLessThanOrEqual(TAILLES[0].height);
    expect((await mesures(page)).page.h).toBeLessThanOrEqual(TAILLES[0].height);
    await lecture.getByRole('button', { name: 'Fermer' }).click();
    await expect(lecture).toHaveCount(0, { timeout: 20_000 });
    await poste.close();
  });
});
