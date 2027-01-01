const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Les peuples se voient (01/01/2027) : le mot du peuple sur la ligne de la case ;
// la phrase du peuple sur la carte d'une case Trame, avec le texte le plus long ; Olu annonce la
// cachette que des Licornes révèlent, sur la tablette et à la projection.
//
// Captures : docs/captures/gl-projection/peuples/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-projection/peuples';
const TAILLES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
const nomTaille = (t) => `${t.width}x${t.height}`;
/** La phrase de case Trame la plus longue des quatre mondes (« Raviver la garrigue »). */
const PHRASE_LONGUE = 'Licornes : vous nommez leurs couleurs perdues, elles reviennent';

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

async function monterPartie(request, surface) {
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  await importExempleChasse(db, { game: ctx.game });
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const api = (chemin) => `/api/gl/games/${ctx.game.id}${chemin}`;
  const poster = async (chemin, data = {}, headers = prof) => {
    const res = await request.post(api(chemin), { headers, data });
    expect(res.ok(), `${chemin} : ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const reglage = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: prof,
    data: { value: true },
  });
  expect(reglage.ok(), await reglage.text()).toBeTruthy();
  const profil = await request.put(api('/tenir/profil'), {
    headers: prof,
    data: { profil: 'complet', overrides: { surface, des_mode: 'serveur' } },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();
  return { ctx, prof, api, poster };
}

/** Ce qui dépasse ou se coupe dans la colonne des équipes. */
async function debords(page) {
  return page.evaluate(() => {
    const out = [];
    const cote = document.querySelector('.gl-projection__cote');
    const liste = document.querySelector('.gl-projection__teams');
    if (cote.scrollHeight > cote.clientHeight) out.push('la colonne défile');
    if (liste.scrollHeight > liste.clientHeight + 1) out.push('la liste des équipes est coupée');
    const bas = cote.getBoundingClientRect().bottom;
    for (const li of document.querySelectorAll('.gl-projection__team')) {
      const r = li.getBoundingClientRect();
      const nom = li.querySelector('.gl-projection__team-nom');
      const cas = li.querySelector('.gl-projection__team-case');
      const n = nom.firstElementChild.getBoundingClientRect();
      // Le texte lui-même : la boîte de la case peut s'effacer (`display: contents`).
      const plage = document.createRange();
      plage.selectNodeContents(cas);
      const mot = cas.querySelector('.gl-projection__team-peuple');
      if (mot && mot.getBoundingClientRect().width <= 5) plage.setStartAfter(mot);
      const c = plage.getBoundingClientRect();
      const carte = li.querySelector('.gl-projection__team-carte')?.getBoundingClientRect();
      if (carte && c.right > carte.left + 1) out.push(`${li.textContent} : case sous la carte Job`);
      const qui = nom.textContent;
      if (r.bottom > bas + 1) out.push(`${qui} : sous la colonne`);
      const fouilles = li.querySelector('.gl-projection__team-pictos')?.getBoundingClientRect();
      if (fouilles && (fouilles.right > r.right + 1 || fouilles.bottom > r.bottom + 1))
        out.push(`${qui} : pictogrammes coupés`);
      // 3 px de jeu en hauteur : la boîte d’une ligne dépasse un peu ses lettres.
      if (c.right > r.right + 1 || c.bottom > r.bottom + 3 || c.top < r.top - 3)
        out.push(`${qui} : case coupée (${Math.round(c.right - r.right)} px)`);
      if (n.bottom > r.bottom + 1 || n.top < r.top - 1) out.push(`${qui} : nom coupé`);
      if (n.right > c.left + 1 && n.bottom > c.top + 1 && n.top < c.bottom - 1)
        out.push(`${qui} : le nom touche la case`);
    }
    if (document.documentElement.scrollHeight > window.innerHeight) out.push('la page défile');
    return out;
  });
}

test.describe('GL — les peuples se voient', () => {
  // Pilotée, le mot ne se montre que là où il ne coupe aucun nom : cinq équipes au plus, en 16:10 ou
  // 16:9, dès 760 px de haut. À huit équipes, la colonne débordait déjà en 1024 × 768 (lecture) et en 1280 (pilotée) :
  // ce test contrôle alors chaque équipe, pas le reste de la colonne.
  for (const nombre of [5, 6, 8]) {
    test(`${nombre} équipes : le peuple se lit à côté de la case, aucun nom n’est coupé`, async ({
      browser,
      request,
    }) => {
      test.setTimeout(240_000);
      const { ctx, poster } = await monterPartie(request, 'tableau');
      const enPlus = [
        ['Les Racines', 'gnome', '#4d7c0f'],
        ['Les Crinières', 'unicorn', '#7e22ce'],
        ['Les Mousses', 'gnome', '#a3e635'],
        ['Les Lucioles', 'unicorn', '#f0abfc'],
      ].slice(0, nombre - 4);
      for (const [name, type, color] of enPlus) {
        await db.execute(
          'INSERT INTO gl_teams (game_id, name, type, color, position_marker_id) VALUES (?, ?, ?, ?, ?)',
          [ctx.game.id, name, type, color, ctx.markers[10].id],
        );
      }
      await poster('/tenir/tour/ouvrir');
      await poster('/tenir/tour/phase', { phase: 'jeu' });
      const jeton = await poster('/projection-token');
      const url = jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`;
      const problemes = [];
      const mesurer = async (page, mode) => {
        await expect(page.locator('.gl-projection__team')).toHaveCount(nombre, { timeout: 30_000 });
        // Le mot est toujours dans la ligne, au moins pour un lecteur d'écran.
        for (const texte of await page.locator('.gl-projection__team-case').allTextContents()) {
          expect(texte).toMatch(/^(Gnomes|Licornes) · (case \d+|au camp)$/);
        }
        for (const taille of TAILLES) {
          const nom = nomTaille(taille);
          await page.setViewportSize(taille);
          await page.waitForTimeout(500);
          const vus = await page
            .locator('.gl-projection__team-peuple')
            .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 5).length);
          const montre =
            mode === 'lecture' || (nombre <= 5 && taille.width > 1024 && taille.height >= 760);
          expect(vus, `${mode} ${nom} : mots du peuple visibles`).toBe(montre ? nombre : 0);
          for (const p of await debords(page)) {
            if (nombre === 8 && p === 'la colonne défile') continue;
            problemes.push(`${mode} ${nom} : ${p}`);
          }
          await page.screenshot({ path: `${CAPTURES}/${nombre}-equipes-${mode}-${nom}.png` });
        }
      };

      const seule = await browser.newContext({ viewport: TAILLES[0], deviceScaleFactor: 1 });
      const lecture = await seule.newPage();
      await preparer(lecture);
      await lecture.goto(url);
      await mesurer(lecture, 'lecture');
      await seule.close();

      const poste = await browser.newContext({ viewport: TAILLES[3], deviceScaleFactor: 1 });
      const consolePage = await poste.newPage();
      await preparer(consolePage);
      await mountGlSession(consolePage, {
        token: ctx.adminToken,
        auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
        tab: 'mj',
      });
      await expect(consolePage.getByRole('heading', { name: 'Console du prof' })).toBeVisible();
      const pilotee = await poste.newPage();
      await preparer(pilotee);
      await pilotee.goto(url);
      await expect(pilotee.getByTestId('gl-projection-commande')).toBeVisible({ timeout: 30_000 });
      await mesurer(pilotee, 'pilotee');
      await poste.close();
      expect(problemes).toEqual([]);
    });
  }

  test('case Trame : la phrase la plus longue tient sur la carte ; Olu annonce la cachette révélée', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const { ctx, api, poster } = await monterPartie(request, 'tablette');
    const licornes = ctx.teams.find((t) => t.type === 'unicorn');
    const eleve = ctx.players.find((p) => p.teamId === Number(licornes.id));
    const trame = await db.queryOne(
      "SELECT id, event_config_json AS c FROM gl_chapter_markers WHERE chapter_id = ? AND label = 'Trame 1' LIMIT 1",
      [ctx.chapter.id],
    );
    const brut = typeof trame.c === 'string' ? trame.c : JSON.stringify(trame.c);
    const config = JSON.parse(brut);
    config.effects = {
      gnome: { ...config.effects?.gnome, label: 'Gnomes : vos mains le renouent → +1 gemme.' },
      unicorn: { ...config.effects?.unicorn, label: `${PHRASE_LONGUE} → +1 gemme.` },
    };
    const ecrire = (valeur) =>
      db.execute('UPDATE gl_chapter_markers SET event_config_json = ? WHERE id = ?', [
        valeur,
        trame.id,
      ]);
    const contexte = await browser.newContext({ viewport: TAILLES[0], deviceScaleFactor: 1 });
    try {
      await ecrire(JSON.stringify(config));
      await poster('/tenir/tour/ouvrir');
      await poster('/tenir/tour/phase', { phase: 'jeu' });
      const jeton = await poster('/projection-token');
      const page = await contexte.newPage();
      await preparer(page);
      await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
      await expect(page.getByTestId('gl-projection-board')).toBeVisible({ timeout: 30_000 });
      // La première lecture du journal ne montre rien : le jet part une fois le tour affiché.
      await expect(page.getByTestId('gl-projection-tour')).toContainText('À vous de jouer');
      await expect(page.getByTestId('gl-projection-carte-case')).toHaveCount(0);

      // --- La case Trame ---------------------------------------------------------------------
      await poster('/tenir/lancer', {
        mode: 'libre',
        teamId: licornes.id,
        cases: 2,
        motif: 'peuples (e2e)',
      });
      await expect(page.getByTestId('gl-projection-carte-case-effet')).toHaveText(
        `Case Trame : +1 gemme pour chaque membre de l’équipe. ${PHRASE_LONGUE}.`,
        { timeout: 20_000 },
      );
      for (const taille of TAILLES) {
        await page.setViewportSize(taille);
        await page.waitForTimeout(400);
        const m = await page.evaluate(() => {
          const carte = document.querySelector('.gl-projection-carte-case__carte');
          const c = carte.getBoundingClientRect();
          const p = document
            .querySelector('[data-testid="gl-projection-board"]')
            .getBoundingClientRect();
          return {
            coupe: carte.scrollHeight - carte.clientHeight,
            dehors: Math.max(
              c.bottom - p.bottom,
              p.top - c.top,
              c.right - p.right,
              p.left - c.left,
            ),
          };
        });
        expect(m.coupe, `${nomTaille(taille)} : texte entier`).toBeLessThanOrEqual(1);
        expect(m.dehors, `${nomTaille(taille)} : carte dans le plateau`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: `${CAPTURES}/carte-trame-${nomTaille(taille)}.png` });
      }
      const journal = await request.get(`/api/gl/journal/games/${ctx.game.id}?limit=50`, {
        headers: { Authorization: `Bearer ${eleve.token}`, ...GL },
      });
      expect(journal.ok(), await journal.text()).toBeTruthy();
      expect(JSON.stringify(await journal.json())).toContain(PHRASE_LONGUE);

      // --- Une fouille « pas encore » des Licornes, depuis leur compte ------------------------
      const compte = await browser.newContext({ viewport: TAILLES[1], deviceScaleFactor: 1 });
      const tablette = await compte.newPage();
      await preparer(tablette);
      await mountGlSession(tablette, {
        token: eleve.token,
        auth: { userType: 'gl_player', roleSlug: 'gl_player', displayName: eleve.pseudo },
        tab: 'game',
      });
      await expect(tablette.getByTestId('gl-tenir-equipe')).toBeVisible({ timeout: 30_000 });
      const entetes = { Authorization: `Bearer ${eleve.token}`, ...GL };
      const zone = await db.queryOne(
        `SELECT centre_x AS x, centre_y AS y FROM gl_chasse_zones
          WHERE chapter_id = ? AND actif = 1 AND centre_x IS NOT NULL ORDER BY ordre, id LIMIT 1`,
        [ctx.chapter.id],
      );
      const fouille = await poster(
        '/chasse/fouiller',
        { x: Number(zone.x), y: Number(zone.y) },
        entetes,
      );
      expect(fouille.verdict).toBe('zone');
      const q = await db.queryOne('SELECT * FROM gl_qcm_questions WHERE question_code = ?', [
        fouille.question.questionCode,
      ]);
      const juste = q[`choix_${String(q.reponse_correcte).toLowerCase()}`];
      const reponse = await poster(
        '/chasse/repondre',
        {
          presentationToken: fouille.question.presentationToken,
          questionCode: fouille.question.questionCode,
          choiceId: fouille.question.choices.find((c) => c.text !== juste).id,
        },
        entetes,
      );
      expect(reponse.etat).toBe('revelee');
      await page.setViewportSize(TAILLES[1]);
      await expect(page.getByTestId('gl-olu-bulle')).toContainText('vos yeux de Licornes', {
        timeout: 20_000,
      });
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${CAPTURES}/olu-projection-1280x800.png` });
      await expect(tablette.getByTestId('gl-olu-bulle')).toContainText('vos yeux de Licornes', {
        timeout: 20_000,
      });
      await tablette.waitForTimeout(700);
      await tablette.screenshot({ path: `${CAPTURES}/olu-tablette-1280x800.png` });
      await compte.close();
    } finally {
      await ecrire(brut);
      await contexte.close();
    }
  });
});
