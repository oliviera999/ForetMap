const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const {
  createTenirGame,
  ensureFeuillet,
  importExempleChasse,
} = require('../tests/helpers/glTenirFixtures');
const { runImports } = require('../scripts/gl-import-tenir');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { feuilleDeLecture, lirePageEntiere } = require('./fixtures/gl-page.fixture');

// Chantier G&L « pages », lot regles-1 — le parcours complet d'une page, sur une partie neuve du
// plateau 1, au tableau, d'un bout à l'autre et sans rien poser en base une fois le tour ouvert :
//
//  1. le prof ouvre le premier tour : les planches passent à la projection ;
//  2. au tableau, une équipe trouve une page ; le voile avance ; la page du Passeur entre dans
//     les quatre carnets ; le tour se clôt ;
//  3. un élève ouvre « Mon sac » sur son téléphone : une page l'attend, il la dénoue, la déroule,
//     garde une phrase ; il valide une fiche, gagne une page, l'offre à la caravane ;
//  4. un élève de l'autre peuple lit la page offerte, tient la page trouvée, garde la même phrase ;
//  5. au tour suivant, la projection montre cette phrase.
//
// Le texte des pages est celui du corpus (instantané du banc) ; les deux zones sont d'exemple.
// Captures : docs/captures/gl-pages/regles-1/*.jpg.

const GL = { 'X-Foretmap-Product': 'gl' };
const CAPTURES = 'docs/captures/gl-pages/regles-1';
const TELEPHONE = { width: 390, height: 844 };
const DONNEES = path.join(__dirname, '..', 'data', 'gl');
const CORPUS = JSON.parse(
  fs.readFileSync(path.join(DONNEES, 'sim', 'contenu-prod-2026-11-07.json'), 'utf8'),
).tables.gl_lore_feuillets;

const PROLOGUE = ['ep-IV-01', 'ep-IV-08'];
const PAGE_DU_PASSEUR = 'ep-V-01';
const PAGE_DE_LA_FICHE = 'ep-I-02';
const ESPECE = { code: 'E2EPARC1', nom: 'Rollier du parcours' };

/** Une page du corpus, telle que Sélène l'a écrite. Rend son titre. */
async function semerPage(code, liaison = {}) {
  await ensureFeuillet(code, 1, 'savane', { modeApparition: 'boite' });
  const ligne = CORPUS.rows.find((r) => r[0] === code);
  const champs = { liasse: null, titre: null, incipit: null, texte: null, texte_accessible: null };
  for (const cle of Object.keys(champs)) champs[cle] = ligne[CORPUS.columns.indexOf(cle)];
  Object.assign(champs, liaison);
  const cles = Object.keys(champs);
  await db.execute(
    `UPDATE gl_lore_feuillets SET ${cles.map((c) => `${c} = ?`).join(', ')} WHERE feuillet_code = ?`,
    [...cles.map((c) => champs[c]), code],
  );
  return champs.titre;
}

async function nouvelEcran(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible */
    }
  });
  await servirPlateau(page);
  return page;
}

async function capturer(page, nom) {
  await page.waitForTimeout(500);
  const { width, height } = page.viewportSize();
  await page.screenshot({
    path: `${CAPTURES}/${nom}-${width}x${height}.jpg`,
    type: 'jpeg',
    quality: 72,
    animations: 'disabled',
  });
}

const sessionDe = (eleve, tab) => ({
  token: eleve.token,
  auth: {
    userType: 'gl_player',
    roleSlug: 'gl_player',
    displayName: eleve.pseudo,
    userId: String(eleve.id),
    teamId: Number(eleve.teamId),
  },
  tab,
});

/** La page du soir, de la toile du sac à la phrase gardée. Rend la phrase. */
async function lireLaPageDuSoir(page) {
  await expect(page.getByTestId('gl-pages-neuves')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('gl-page-du-soir').getByRole('button', { name: 'L’ouvrir' }).click();
  const feuille = await lirePageEntiere(page);
  const phrase = feuille.locator('[data-phrase="1"]').first();
  const texte = (await phrase.innerText()).trim();
  await phrase.click();
  await expect(feuille.getByText('Gardée dans ton carnet.')).toBeVisible();
  return texte;
}

test.describe('G&L — le parcours complet d’une page, au tableau', () => {
  test.afterEach(async () => {
    await db.execute('DELETE FROM gl_species WHERE species_code = ?', [ESPECE.code]);
    await db.execute('DELETE FROM gl_tenir_passeur_pages WHERE feuillet_code = ?', [
      PAGE_DU_PASSEUR,
    ]);
    await db.execute('UPDATE gl_lore_feuillets SET lien_canal = NULL WHERE feuillet_code = ?', [
      PAGE_DE_LA_FICHE,
    ]);
  });

  test('de l’ouverture du tour à la phrase gardée du tour suivant', async ({
    browser,
    request,
  }) => {
    test.setTimeout(420_000);
    fs.mkdirSync(CAPTURES, { recursive: true });

    // --- La partie neuve ------------------------------------------------------------------------
    for (const code of PROLOGUE) await semerPage(code);
    const titreDuPasseur = await semerPage(PAGE_DU_PASSEUR);
    const titreDeLaFiche = await semerPage(PAGE_DE_LA_FICHE, {
      lien_canal: 'espece_pays',
      lien_pays: 1,
      lien_ordre_recit: 1,
    });
    await db.execute(
      `INSERT INTO gl_tenir_passeur_pages (plateau, ordre, feuillet_code, titre, actif)
       VALUES (1, 1, ?, ?, 1) ON DUPLICATE KEY UPDATE feuillet_code = VALUES(feuillet_code), actif = 1`,
      [PAGE_DU_PASSEUR, titreDuPasseur],
    );
    await db.execute(
      `INSERT INTO gl_species (species_code, biome_slug, type, groupe, nom_commun, role_ecologique, statut)
       VALUES (?, 'jungle_afc', 'faune', 'Oiseaux', ?, 'Il chasse des insectes en vol.', 'actif')
       ON DUPLICATE KEY UPDATE statut = 'actif'`,
      [ESPECE.code, ESPECE.nom],
    );
    const [planches] = await runImports(db, {
      fichier: 'recit-planches',
      dossier: path.join(DONNEES, 'tenir'),
    });
    expect(planches.errors).toEqual([]);

    const ctx = await createTenirGame({
      stamp: Date.now(),
      plateau: 1,
      playerCount: 8,
      overrides: { escalier: true, escalier_pas: 1 },
    });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (p) => `/api/gl/games/${gameId}${p}`;
    const poster = async (p, data = {}) => {
      const res = await request.post(api(p), { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const lireTour = async () => (await request.get(api('/tenir/tour'), { headers: prof })).json();
    const regler = async (cle, value) => {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), `${cle} : ${await res.text()}`).toBeTruthy();
    };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.lore_carnet_enabled',
      'modules.table_de_jeu_enabled',
      'modules.voyageur_enabled',
    ]) {
      await regler(cle, true);
    }
    await regler('gameplay.tenir_delai_debat_secondes', 0);
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: {
        profil: 'complet',
        overrides: { surface: 'tableau', des_mode: 'physique', escalier: true },
      },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    // Le prof ouvre d'avance les deux marches suivantes : faire tenir, et le voile.
    await poster('/tenir/escalier/suite');
    await poster('/tenir/escalier/suite');

    // --- 1. Le premier tour s'ouvre : les planches passent ----------------------------------------
    const jeton = await poster('/projection-token');
    const projection = await nouvelEcran(browser, { width: 1024, height: 768 });
    await projection.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    await expect(projection.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });

    const console_ = await nouvelEcran(browser, { width: 1280, height: 800 });
    await mountGlSession(console_, {
      token: ctx.adminToken,
      auth: { userType: 'gl_admin', roleSlug: 'gl_admin', displayName: 'MJ e2e' },
      tab: 'mj',
    });
    await console_
      .locator('tr', { hasText: ctx.game.name })
      .getByRole('button', { name: 'Ouvrir' })
      .click();
    await console_.getByRole('button', { name: 'Ouvrir le tour' }).click();

    const recit = projection.getByTestId('gl-recit');
    await expect(recit).toBeVisible({ timeout: 30_000 });
    await capturer(projection, '1-projection-les-planches');
    await expect(async () => {
      if (await recit.count()) await projection.getByTestId('gl-recit-suite').click();
      await expect(recit).toHaveCount(0, { timeout: 700 });
    }).toPass({ timeout: 30_000 });
    await expect(projection.getByTestId('gl-moment-fort')).toContainText('Tour 1');

    // --- 2. Au tableau : une page trouvée, le voile, la page du Passeur ----------------------------
    await console_.getByRole('button', { name: 'Passer en jeu' }).click();
    const bloc = console_.getByTestId('gl-tour-equipe-active');
    await expect(bloc).toBeVisible({ timeout: 30_000 });
    const ordre = (await lireTour()).round.ordre.map(Number);
    const equipe = (id) => ctx.teams.find((t) => Number(t.id) === Number(id));
    const trouveuse = equipe(ordre[0]);
    await expect(bloc.getByRole('heading', { level: 3 })).toHaveText(
      `Équipe active : ${trouveuse.name}`,
    );
    const gros = bloc.locator('.gl-tenir-moment__gros');
    await expect(gros).toHaveAttribute('data-geste', 'lancer');
    await gros.click();
    await bloc.getByLabel('Dé 1').selectOption('1');
    await bloc.getByLabel('Dé 2').selectOption('2'); // « Étape » : ni question ni effet.
    await bloc.getByRole('button', { name: 'Saisir le jet (3)' }).click();
    await expect(gros).toHaveAttribute('data-geste', 'fouiller', { timeout: 30_000 });
    // La page témoin a pâli à l'ouverture du voile : l'équipe cherche l'autre.
    const zone = await db.queryOne(
      `SELECT z.zone_key, z.centre_x, z.centre_y, z.question_code, f.titre
         FROM gl_game_chasse_pages p JOIN gl_chasse_zones z ON z.id = p.zone_id
         JOIN gl_lore_feuillets f ON f.feuillet_code = z.feuillet_code
        WHERE p.game_id = ? AND p.etat IN ('endormie', 'revelee') ORDER BY z.ordre LIMIT 1`,
      [gameId],
    );
    await gros.click();
    const plateau = bloc.getByTestId('gl-tenir-plateau');
    await expect(plateau).toHaveClass(/is-fouille/);
    await plateau.scrollIntoViewIfNeeded();
    await console_.waitForTimeout(800); // le plateau se cadre sur l'équipe
    const carte = await plateau.locator('.gl-board-fit-layer img').first().boundingBox();
    // Dans la zone, à l'écart des cases voisines : un repère prend le toucher pour lui.
    await console_.mouse.click(
      carte.x + carte.width * (Number(zone.centre_x) - 0.03),
      carte.y + carte.height * (Number(zone.centre_y) + 0.03),
    );
    const question = bloc.getByTestId('gl-tenir-question');
    await expect(question).toBeVisible();
    // Toutes les questions d'exemple ont la même bonne réponse (`tests/helpers/glTenirFixtures.js`).
    await question.getByTestId('gl-tenir-choix').filter({ hasText: 'La forêt respire' }).click();
    await question.locator('.gl-tenir-question__actions button').first().click();
    const etatDeLaPage = async () => {
      const c = await (await request.get(api('/chasse'), { headers: prof })).json();
      return c.pages.find((p) => p.zoneKey === zone.zone_key);
    };
    await expect
      .poll(etatDeLaPage, { timeout: 20_000 })
      .toMatchObject({ etat: 'trouvee', trouveePar: { id: Number(trouveuse.id) } });
    await capturer(console_, '2-tableau-page-trouvee');

    // La cloche approche : le prof passe les autres équipes, puis le voile avance.
    for (const id of ordre.slice(1)) {
      await poster('/tenir/tour/equipe-suivante', { passer: true });
      await expect(bloc.getByRole('heading', { level: 3 })).toHaveText(
        `Équipe active : ${equipe(id).name}`,
        { timeout: 30_000 },
      );
    }
    await console_
      .getByTestId('gl-tour-souffle')
      .getByRole('button', { name: 'Le voile avance' })
      .click();
    await expect
      .poll(async () => (await lireTour()).round.phase, { timeout: 20_000 })
      .toBe('souffle');
    await expect(console_.locator('.gl-tour-passeur')).toContainText(titreDuPasseur);
    const carnets = await db.queryAll(
      `SELECT team_id, status, discovered_source FROM gl_game_feuillet_states
        WHERE game_id = ? AND feuillet_code = ?`,
      [gameId, PAGE_DU_PASSEUR],
    );
    expect(carnets.map((c) => Number(c.team_id)).sort()).toEqual([...ordre].sort());
    for (const c of carnets) {
      expect(c).toMatchObject({ status: 'read', discovered_source: 'passeur' });
    }
    await console_.getByRole('button', { name: 'Clore le tour' }).first().click();
    await expect.poll(async () => (await lireTour()).round.phase, { timeout: 20_000 }).toBe('clos');

    // --- 3. Chez l'élève, sur téléphone ------------------------------------------------------------
    const eleve = ctx.players.find((p) => p.teamId === Number(trouveuse.id));
    const autre = ctx.players.find((p) => p.teamType !== trouveuse.type);
    const tel = await nouvelEcran(browser, TELEPHONE);
    await mountGlSession(tel, sessionDe(eleve, 'seuil'));
    await expect(tel.getByTestId('gl-page-du-soir')).toBeVisible({ timeout: 30_000 });
    await tel.getByTestId('gl-page-du-soir').scrollIntoViewIfNeeded();
    await capturer(tel, '3-telephone-mon-sac');
    const phrase = await lireLaPageDuSoir(tel);
    await capturer(tel, '4-telephone-phrase-gardee');
    await feuilleDeLecture(tel).getByRole('button', { name: 'Fermer' }).click();

    // Une fiche validée donne une page ; il l'offre.
    await mountGlSession(tel, sessionDe(eleve, 'nature'));
    await tel
      .getByRole('tablist', { name: 'La nature' })
      .getByRole('tab', { name: 'Les espèces' })
      .click();
    await tel.locator('.gl-species-tile', { hasText: ESPECE.nom }).first().click();
    const fiche = tel.getByRole('dialog', { name: ESPECE.nom });
    await fiche.getByRole('button', { name: "J'ai lu" }).click();
    await tel.getByRole('checkbox', { name: /Je confirme avoir lu/ }).check();
    await tel.getByRole('button', { name: 'Confirmer' }).click();
    const gagnee = feuilleDeLecture(tel);
    await expect(gagnee).toContainText(titreDeLaFiche, { timeout: 20_000 });
    await capturer(tel, '5-telephone-page-gagnee');
    await lirePageEntiere(tel);
    await expect(gagnee).toContainText('Ta fiche mène à cette page.');
    await gagnee.getByRole('button', { name: 'Offrir à la caravane' }).click();
    await expect(gagnee.getByText('Offerte. Toute la caravane peut la lire.')).toBeVisible();
    await capturer(tel, '6-telephone-page-offerte');

    // --- 4. Un élève de l'autre peuple -------------------------------------------------------------
    const ami = await nouvelEcran(browser, TELEPHONE);
    await mountGlSession(ami, sessionDe(autre, 'seuil'));
    expect(await lireLaPageDuSoir(ami)).toBe(phrase);
    await mountGlSession(ami, sessionDe(autre, 'carnet'));
    await ami.getByRole('tab', { name: 'Mes pages' }).click();
    const mesPages = ami.locator('.gl-mes-pages');
    // La page du Passeur est là, déjà lue ; la page offerte dit de qui elle vient.
    await expect(mesPages.getByRole('button', { name: titreDuPasseur })).toBeVisible();
    await mesPages.getByRole('button', { name: titreDeLaFiche }).click();
    const offerte = await lirePageEntiere(ami);
    await expect(offerte.getByTestId('gl-page-provenance')).toHaveText(
      `Apportée par ${trouveuse.name}.`,
    );
    await expect(offerte.getByRole('button', { name: 'Offrir à la caravane' })).toHaveCount(0);
    await capturer(ami, '7-telephone-page-recue');
    await offerte.getByRole('button', { name: 'Plus tard' }).click();

    await ami.getByRole('tab', { name: 'Les pages de la caravane' }).click();
    await ami
      .getByTestId('gl-carnet-partie-a-tenir')
      .locator('li', { hasText: zone.titre })
      .getByRole('button', { name: 'Lire' })
      .click();
    const aTenir = await lirePageEntiere(ami);
    await aTenir.getByTestId('gl-tenir-choix').filter({ hasText: 'Que la forêt respire' }).click();
    await aTenir.getByRole('button', { name: 'Tenir' }).click();
    await expect
      .poll(etatDeLaPage, { timeout: 20_000 })
      .toMatchObject({ etat: 'tenue', tenuePar: { id: Number(autre.teamId) } });
    await capturer(ami, '8-telephone-page-tenue');

    // --- 5. Le tour suivant : la phrase gardée, à la projection -------------------------------------
    // La même projection : elle a déjà passé les planches, elle ne les rejoue pas.
    await console_.getByRole('button', { name: 'Ouvrir le tour' }).click({ timeout: 30_000 });
    const gardee = projection.getByTestId('gl-phrase-gardee');
    await expect(gardee).toContainText(phrase, { timeout: 30_000 });
    await expect(gardee).not.toContainText(new RegExp(`${eleve.pseudo}|${autre.pseudo}|\\d`));
    await capturer(projection, '9-projection-phrase-gardee');
  });
});
