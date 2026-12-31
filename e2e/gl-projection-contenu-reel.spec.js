/**
 * La projection avec un contenu réaliste (chantier « corrections visuelles », étape 4) : quatre
 * équipes dont une au nom de 23 caractères, cinq rôles avec prénoms, le chemin et les huit pages
 * d'un vrai plateau avec leurs vrais indices, trois pages à faire tenir, une peinture au rapport
 * des vraies. Un tour se joue, et chaque scène se mesure aux cinq tailles des vidéoprojecteurs :
 * aucun texte coupé, aucun bloc hors de l'écran, aucun recouvrement, et ce qui sert au moment
 * (indices proches, page à lire, consigne, équipe active) visible en entier.
 *
 * Captures : `CAPTURES_DIR=… npx playwright test e2e/gl-projection-contenu-reel.spec.js`
 * (`CAPTURES_PLATEAU` : une peinture locale à la place du dessin d'essai).
 */
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { execute, queryAll } = require('../database');
const { createPartieReelle, supprimerChapitreReel } = require('../tests/helpers/glContenuReel');
const QUESTIONS_LECTURE = require('../data/gl/tenir/questions-lecture.json');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { passerLeRecit } = require('./fixtures/gl-recit.fixture');
const { memeChoix } = require('./helpers/qcmAffiche');

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = process.env.CAPTURES_DIR || '';
const TAILLES = [
  [1024, 768],
  [1280, 720],
  [1280, 800],
  [1366, 768],
  [1920, 1080],
];
/** Une peinture d'essai au rapport des vraies (1376 × 768). */
const PEINTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="1376" height="768">
<rect width="1376" height="768" fill="#7da36b"/><path d="M0 520 Q400 380 760 540 T1376 470 V768 H0Z" fill="#4d7d57"/>
<circle cx="1120" cy="170" r="80" fill="#f0d790"/></svg>`;

/**
 * Relevé d'une scène (dans la page) : textes coupés, blocs hors de l'écran ou les uns sur les
 * autres. Rend une liste de phrases, vide quand tout va bien.
 */
function releverLaScene() {
  const racine = document.querySelector('[data-testid="gl-projection"]');
  const L = window.innerWidth;
  const H = window.innerHeight;
  const fautes = [];
  const nom = (el) =>
    `${el.dataset?.testid || el.className || el.tagName} « ${(el.textContent || '').trim().slice(0, 40)} »`;
  const visible = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 2 && r.height > 2;
  };
  // Le plateau a ses propres contrôles ; une question le couvre exprès.
  const hors = '.gl-projection__board, .gl-visually-hidden';
  // 1. Un texte coupé : chaque bout de texte tient dans tous ses ancêtres qui coupent, et à l'écran.
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  while (marcheur.nextNode()) {
    const noeud = marcheur.currentNode;
    const el = noeud.parentElement;
    if (!noeud.textContent.trim() || el.closest(hors) || !visible(el)) continue;
    const plage = document.createRange();
    plage.selectNodeContents(noeud);
    for (const r of plage.getClientRects()) {
      if (r.width < 1) continue;
      if (r.left < -1 || r.top < -1 || r.right > L + 1 || r.bottom > H + 1) {
        fautes.push(`hors de l'écran : ${nom(el)}`);
        break;
      }
      let coupe = null;
      for (let a = el; a && a !== racine.parentElement && !coupe; a = a.parentElement) {
        // Une surcouche (question) sort de la colonne exprès : la colonne ne la coupe pas.
        if (a.classList.contains('gl-projection__surcouche')) break;
        const style = getComputedStyle(a);
        if (style.overflow === 'visible' || style.display === 'contents') continue;
        const b = a.getBoundingClientRect();
        // 3 px de jeu : la boîte d'une ligne dépasse un peu ses lettres.
        if (
          r.left < b.left - 3 ||
          r.right > b.right + 3 ||
          r.top < b.top - 3 ||
          r.bottom > b.bottom + 3
        )
          coupe = a;
      }
      if (coupe) {
        fautes.push(`texte coupé : ${nom(el)} par ${coupe.className}`);
        break;
      }
    }
  }
  // 2. Boutons entiers à l'écran et dans la colonne.
  // En grand plateau, la colonne se défait (`display: contents`) : ses boutons sont au bandeau.
  const grand = racine.classList.contains('gl-projection--grand');
  const cote = document.querySelector('.gl-projection__cote').getBoundingClientRect();
  for (const b of racine.querySelectorAll('button')) {
    if (b.closest(hors) || !visible(b)) continue;
    const r = b.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > L + 1 || r.bottom > H + 1)
      fautes.push(`bouton hors de l'écran : ${nom(b)}`);
    if (!grand && b.closest('.gl-projection__cote') && !b.closest('.gl-projection__surcouche'))
      if (r.bottom > cote.bottom + 1) fautes.push(`bouton hors de la colonne : ${nom(b)}`);
  }
  // Le cadre de la commande, bord du bas compris, tient dans sa place.
  const commande = racine.querySelector('.gl-projection__pilotage > .gl-projection-commande');
  if (commande && visible(commande)) {
    const place = commande.parentElement.getBoundingClientRect();
    const reste = commande.getBoundingClientRect().bottom - place.bottom;
    if (reste > 1) fautes.push(`cadre de la commande coupé de ${Math.round(reste)} px`);
  }
  // 3. Deux blocs frères ne se recouvrent pas.
  const question = racine.querySelector('.gl-projection__surcouche');
  const blocs = [
    ...racine.querySelectorAll(
      '.gl-projection__banner, .gl-projection__board, .gl-projection__sous > *, ' +
        '.gl-projection__pilotage, .gl-projection__team, .gl-projection__lumiere, ' +
        '.gl-projection__chasse, .gl-projection__outils',
    ),
  ].filter((el) => visible(el) && !(question && el === question));
  blocs.forEach((a, i) => {
    for (const b of blocs.slice(i + 1)) {
      if (a.contains(b) || b.contains(a)) continue;
      const p = a.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      const l = Math.min(p.right, q.right) - Math.max(p.left, q.left);
      const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (l > 2 && h > 2)
        fautes.push(`recouvrement ${Math.round(l)}×${Math.round(h)} : ${nom(a)} et ${nom(b)}`);
    }
  });
  return [...new Set(fautes)];
}

test.afterAll(supprimerChapitreReel);

test('la projection, un tour au contenu réel, aux cinq tailles', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const ctx = await createPartieReelle({});
  const id = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const api = (p) => `/api/gl/games/${id}${p}`;
  const poster = async (p, data = {}) => {
    const r = await request.post(api(p), { headers: prof, data });
    expect(r.ok(), `${p} ${await r.text()}`).toBeTruthy();
    return r.json();
  };
  const lireTour = async () => (await request.get(api('/tenir/tour'), { headers: prof })).json();
  await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: prof,
    data: { value: true },
  });
  const profil = await request.put(api('/tenir/profil'), {
    headers: prof,
    data: { profil: 'complet', overrides: { surface: 'tableau', des_mode: 'serveur' } },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();
  await poster('/tenir/tour/ouvrir');
  await poster('/tenir/tour/phase', { phase: 'jeu' });
  const jeton = await poster('/projection-token');

  const poste = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce',
  });
  const image = process.env.CAPTURES_PLATEAU;
  const preparer = async (page) => {
    page.setDefaultTimeout(20_000);
    await page.setExtraHTTPHeaders(GL);
    await page.route('**/maps/map-foret.svg', (r) =>
      r.fulfill(
        image
          ? { contentType: 'image/jpeg', body: fs.readFileSync(image) }
          : { contentType: 'image/svg+xml', body: PEINTURE },
      ),
    );
    await passerLeRecit(page);
  };
  // Le compte du prof, connecté dans ce navigateur : la projection est pilotée.
  const console_ = await poste.newPage();
  await preparer(console_);
  await mountGlSession(console_, {
    token: ctx.adminToken,
    auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
    tab: 'mj',
  });
  const page = await poste.newPage();
  await preparer(page);
  await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
  const commande = page.getByTestId('gl-projection-commande');
  await expect(commande).toBeVisible({ timeout: 40_000 });

  const bilan = [];
  const tailleDuPlateau = {};
  /** Mesure la scène aux cinq tailles ; `voir` : sélecteurs qui doivent être entiers à l'écran. */
  const mesurer = async (scene, voir = []) => {
    for (const [width, height] of TAILLES) {
      const taille = `${width}x${height}`;
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      for (const faute of await page.evaluate(releverLaScene)) {
        bilan.push(`${scene} · ${taille} · ${faute}`);
      }
      // Pendant la fouille, le plateau est en grand : l'équipe active se lit au bandeau seul.
      const grand = (await page.getByTestId('gl-projection').getAttribute('data-grand')) || '';
      for (const selecteur of [
        '[data-testid="gl-projection-action"]',
        ...(grand ? [] : ['.gl-projection__team.is-active']),
        ...voir,
      ]) {
        const cibles = page.locator(selecteur);
        const n = await cibles.count();
        if (!n) bilan.push(`${scene} · ${taille} · absent : ${selecteur}`);
        for (let i = 0; i < n; i += 1) {
          const b = await cibles.nth(i).boundingBox();
          if (!b || b.x < 0 || b.y < 0 || b.x + b.width > width + 1 || b.y + b.height > height + 1)
            bilan.push(`${scene} · ${taille} · pas entier à l'écran : ${selecteur}`);
        }
      }
      // Au repos, la taille du plateau ne change pas pendant le tour.
      if (grand !== (scene === '3-fouille' ? 'fouille' : ''))
        bilan.push(`${scene} · ${taille} · grand plateau : « ${grand} »`);
      const b = await page.getByTestId('gl-projection-board').boundingBox();
      const boite = `${Math.round(b.width)}x${Math.round(b.height)}`;
      if (!grand) tailleDuPlateau[taille] ||= boite;
      if (!grand && tailleDuPlateau[taille] !== boite)
        bilan.push(
          `${scene} · ${taille} · le plateau passe de ${tailleDuPlateau[taille]} à ${boite}`,
        );
      if (CAPTURES) {
        fs.mkdirSync(CAPTURES, { recursive: true });
        await page.screenshot({
          path: path.join(CAPTURES, `${scene}-${taille}.jpg`),
          type: 'jpeg',
          quality: 80,
        });
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });
  };

  await test.step('avant les dés', async () => {
    await expect(commande.locator('[data-geste="lancer"]')).toBeVisible();
    await mesurer('1-lancer', ['[data-geste="lancer"]']);
  });

  await test.step('après le jet : « Pages à faire tenir »', async () => {
    const active = (await lireTour()).round.equipeActiveId;
    await poster('/tenir/lancer', { mode: 'physique', teamId: active, faces: [1, 1] });
    await expect(commande.locator('button[data-geste="fouiller"]')).toBeVisible();
    await expect(page.getByTestId('gl-projection-page-a-lire')).toHaveCount(3, { timeout: 40_000 });
    // Le déplacement se montre en grand, puis la mise en page revient.
    await expect(page.getByTestId('gl-projection')).not.toHaveAttribute('data-grand', /./, {
      timeout: 20_000,
    });
    await mesurer('2-apres-jet', ['[data-testid="gl-projection-page-a-lire"]']);
  });

  await test.step('le nom des sons du milieu ne charge plus l’écran', async () => {
    await expect(page.getByTestId('gl-projection')).not.toContainText(/Les sons d|calao|♪/i);
  });

  await test.step('huit pages attendent : elles tiennent toutes dans la bande', async () => {
    const avant = await queryAll(
      'SELECT zone_id, etat, trouvee_par_team_id FROM gl_game_chasse_pages WHERE game_id = ?',
      [id],
    );
    const licorne = ctx.teams.find((t) => t.type !== 'gnome').id;
    await execute(
      "UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = COALESCE(trouvee_par_team_id, ?), trouvee_at = NOW() WHERE game_id = ?",
      [licorne, id],
    );
    await page.reload();
    const aLire = page.getByTestId('gl-projection-page-a-lire');
    await expect(aLire).toHaveCount(8, { timeout: 40_000 });
    await mesurer('2b-huit-pages', ['[data-testid="gl-projection-page-a-lire"]']);
    await commande.locator('button[data-geste="lire"]').click();
    await expect(aLire).toHaveCount(7);
    await mesurer('2c-sept-pages-a-choisir', ['[data-testid="gl-projection-page-a-lire"]']);
    // Six pages : trois par rang.
    await execute(
      "UPDATE gl_game_chasse_pages SET etat = 'endormie' WHERE game_id = ? ORDER BY zone_id LIMIT 2",
      [id],
    );
    await page.reload();
    await expect(aLire).toHaveCount(6, { timeout: 40_000 });
    await mesurer('2d-six-pages', ['[data-testid="gl-projection-page-a-lire"]']);
    for (const p of avant) {
      await execute(
        'UPDATE gl_game_chasse_pages SET etat = ?, trouvee_par_team_id = ? WHERE game_id = ? AND zone_id = ?',
        [p.etat, p.trouvee_par_team_id, id, p.zone_id],
      );
    }
    await page.reload();
    await expect(aLire).toHaveCount(3, { timeout: 40_000 });
  });

  await test.step('la fouille : trois indices près du pion', async () => {
    await commande.locator('button[data-geste="fouiller"]').click();
    await expect(page.getByTestId('gl-projection-indice')).toHaveCount(3);
    await mesurer('3-fouille', ['[data-testid="gl-projection-indice"]']);
    // Le corps lu du fond de la salle : 17 px en 1 280 × 720, 20 px en 1 280 × 800.
    for (const [hauteur, corps] of [
      [720, 17],
      [800, 20],
    ]) {
      await page.setViewportSize({ width: 1280, height: hauteur });
      const px = await page
        .getByTestId('gl-projection-indice')
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(px).toBeGreaterThanOrEqual(corps);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await commande.getByRole('button', { name: 'Arrêter de fouiller' }).click();
  });

  await test.step('« Lire une page » : l’équipe choisit parmi celles de l’autre peuple', async () => {
    const lire = commande.locator('button[data-geste="lire"]');
    await expect(lire).toContainText('2 pages');
    await lire.click();
    await expect(page.getByRole('heading', { name: 'Quelle page lisez-vous ?' })).toBeVisible();
    const titres = page.getByTestId('gl-projection-page-a-lire');
    await expect(titres).toHaveCount(2);
    await mesurer('4-choisir-la-page', [
      '[data-testid="gl-projection-page-a-lire"]',
      '[data-geste="lire"]',
      '[data-geste="fini"]',
    ]);
    await titres.first().click();
    // Un toucher suffit : pas de « Quelle équipe la lit ? », l'équipe active lit.
    const lecture = page.getByTestId('gl-projection-commande-lecture');
    await expect(lecture).toContainText('Les Lanternes de mousse');
    await expect(page.getByTestId('gl-projection-lecteurs')).toHaveCount(0);
    await mesurer('5-lecture', ['[data-testid="gl-projection-commande-lecture"]']);
    await expect(page.getByTestId('gl-projection-action')).toContainText('répondez à la question');
    // L'écran pose des espaces insécables devant la ponctuation ; le fichier, des ordinaires.
    const texte = (await lecture.innerText()).replace(/\u00a0/g, ' ');
    const q = QUESTIONS_LECTURE.questions.find((x) => texte.includes(x.question));
    await lecture.getByTestId('gl-tenir-choix').filter({ hasText: q.choix[q.reponse] }).click();
    await lecture.getByRole('button', { name: 'Tenir' }).click();
    // Le retour se lit dans la bande, sans pousser les gestes hors de la colonne.
    await expect(page.getByTestId('gl-projection-retour')).toBeVisible();
    await mesurer('6-page-tenue', ['[data-testid="gl-projection-retour"]', '[data-geste="fini"]']);
  });

  await test.step('la question de case : due, posée, reprise après un rechargement', async () => {
    const fini = commande.locator('button[data-geste="fini"]');
    await fini.click();
    // Il reste des fouilles : le premier toucher le dit, le second (posé) passe la main.
    await expect(fini).toHaveText('Finir quand même');
    await page.waitForTimeout(1_100);
    await fini.click();
    await expect(commande.locator('[data-geste="lancer"]')).toBeVisible();
    const active = (await lireTour()).round.equipeActiveId;
    // Le plateau ne reste en grand que quelques secondes : on le guette dès avant le lancer, à chaque
    // image. Après les vérifications d'à côté, une machine chargée arrivait trop tard.
    const enGrand = page.waitForFunction(
      () =>
        document.querySelector('[data-testid="gl-projection"]')?.dataset.grand === 'deplacement',
      null,
      { timeout: 20_000 },
    );
    await poster('/tenir/lancer', { mode: 'physique', teamId: active, faces: [1, 2] });
    await enGrand;
    const repondre = commande.locator('button[data-geste="repondre"]');
    await expect(repondre).toBeVisible();
    await expect(page.getByTestId('gl-projection-action')).toContainText('répondez à la question');
    // « Répondre » est là dès le déplacement ; la suite se mesure une fois la mise en page revenue.
    await expect(page.getByTestId('gl-projection')).not.toHaveAttribute('data-grand', /./, {
      timeout: 20_000,
    });
    await mesurer('7-question-due', ['[data-geste="repondre"]']);
    await repondre.click();
    const choix = commande.getByTestId('gl-tenir-choix');
    await expect(choix.first()).toBeVisible();
    await mesurer('8-question-posee', ['[data-testid="gl-tenir-choix"]']);
    await page.reload();
    const reprendre = commande.getByRole('button', { name: 'Reprendre la question' });
    await expect(reprendre).toBeVisible();
    await mesurer('9-reprendre', ['[data-geste="reprendre"]']);
    await reprendre.click();
    await expect(choix.first()).toBeVisible();
  });

  await test.step('un coup de main : l’autre peuple répond, l’équipe avance d’une case', async () => {
    const choix = commande.getByTestId('gl-tenir-choix');
    const rangDuPion = async (equipe) =>
      Number(
        (
          await queryAll(
            `SELECT m.order_index AS rang FROM gl_teams t
               INNER JOIN gl_chapter_markers m ON m.id = t.position_marker_id WHERE t.id = ?`,
            [equipe],
          )
        )[0].rang,
      );
    // La question posée, relue en base : la lettre juste et les textes des choix.
    const [evt] = await queryAll(
      "SELECT payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'marker_question_presented' ORDER BY id DESC LIMIT 1",
      [id],
    );
    const payload =
      typeof evt.payload_json === 'string' ? JSON.parse(evt.payload_json) : evt.payload_json;
    const [q] = await queryAll('SELECT * FROM gl_qcm_questions WHERE question_code = ?', [
      payload.questionCode,
    ]);
    const juste = String(q[`choix_${q.reponse_correcte.toLowerCase()}`]).trim();
    const textes = (await choix.allInnerTexts()).map((t) => t.trim());
    const essai = textes.find((t) => !memeChoix(t, juste));
    const active = (await lireTour()).round.equipeActiveId;
    // Les rangs d'une case ne se suivent pas toujours : la case suivante est lue en base.
    const [suivante] = await queryAll(
      `SELECT MIN(m.order_index) AS rang FROM gl_chapter_markers m
         INNER JOIN gl_games g ON g.chapter_id = m.chapter_id
        WHERE g.id = ? AND m.order_index > ?`,
      [id, await rangDuPion(active)],
    );
    await choix.filter({ hasText: essai }).click();
    const valider = commande.getByRole('button', { name: 'Valider' });
    await expect(valider).toBeEnabled({ timeout: 15_000 });
    await valider.click();
    await expect(commande.getByRole('heading', { name: 'Un coup de main ?' })).toBeVisible();
    await expect(page.getByTestId('gl-projection-action')).toContainText('un coup de main');
    await mesurer('10-coup-de-main', [
      '.gl-coup-de-main__equipe',
      '.gl-coup-de-main__phrase',
      '.gl-coup-de-main__non',
    ]);
    // Une projection rechargée le propose toujours.
    await page.reload();
    await commande.locator('.gl-coup-de-main__equipe').first().click();
    await expect(choix).toHaveCount(textes.length - 1);
    await expect(choix.filter({ hasText: essai })).toHaveCount(0);
    await expect(page.getByTestId('gl-projection-action')).toContainText('répondez à la question');
    await mesurer('11-coup-de-main-question', ['[data-testid="gl-tenir-choix"]']);
    await choix.filter({ hasText: juste }).click();
    await expect(valider).toBeEnabled({ timeout: 15_000 });
    await valider.click();
    await expect(choix).toHaveCount(0);
    await expect.poll(() => rangDuPion(active)).toBe(Number(suivante.rang));
    await expect(commande.locator('button[data-geste="fouiller"]')).toBeVisible();
  });

  await test.step('« Le voile avance » reste sur le plateau, jamais sur la ligne d’Olu', async () => {
    await poster('/tenir/tour/phase', { phase: 'souffle', faces: [3], dort: false });
    const ruban = page.locator('[data-moment="voile"]');
    await expect(ruban).toBeVisible({ timeout: 40_000 });
    // Le bandeau ne reste que 2 s : une copie se mesure aux cinq tailles.
    await ruban.evaluate((el) => {
      const copie = el.cloneNode(true);
      copie.dataset.moment = 'essai';
      el.parentElement.append(copie);
    });
    for (const [width, height] of TAILLES) {
      await page.setViewportSize({ width, height });
      const b = await page.locator('[data-moment="essai"] > *').boundingBox();
      const p = await page.getByTestId('gl-projection-board').boundingBox();
      if (
        b.x < p.x ||
        b.y < p.y ||
        b.x + b.width > p.x + p.width ||
        b.y + b.height > p.y + p.height
      )
        bilan.push(`voile · ${width}x${height} · le ruban sort du plateau`);
    }
  });

  expect(bilan, bilan.join('\n')).toEqual([]);
  await poste.close();
});
