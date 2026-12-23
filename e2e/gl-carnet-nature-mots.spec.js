const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const { lirePageEntiere } = require('./fixtures/gl-page.fixture');

// Chantier G&L « interface joueurs », lot compte-3 (DEC-113, DEC-118) — le carnet, la
// validation, la nature, les mots, sur le compte d'un élève, à 1 280 × 800 :
// - « Le carnet » : « Les pages de la caravane » (un compteur à un seul sens), « Mes pages »
//   (titre seul, « Une page dort encore » sans titre, « {k} pages lues », sous-onglets d'ordre) ;
// - « La nature » : « Les animaux », « Les plantes », « Les champignons », noms entiers, aucun
//   nom latin sur une vignette ; « Les biomes » : « Le milieu de vie », « Les êtres vivants qui
//   y vivent », aucun bouton de validation ;
// - « Mon journal » vide : « ton journal », « le prof », « J'ai lu ».
// Captures : docs/captures/gl-interface/compte-3/.

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER = 'docs/captures/gl-interface/compte-3';

const ESPECES = [
  ['E2EC3A1', 'faune', 'Mammifères', 'Okapi', 'Okapia johnstoni'],
  ['E2EC3A2', 'faune', 'Mammifères', "Gorille des plaines de l'Ouest", 'Gorilla gorilla gorilla'],
  ['E2EC3A3', 'faune', 'Mammifères', 'Pangolin géant', 'Smutsia gigantea'],
  ['E2EC3P1', 'flore', 'Arbres', 'Fromager', 'Ceiba pentandra'],
  ['E2EC3C1', 'flore', 'Champignons', 'Termitomyces', 'Termitomyces titanicus'],
];

const BIOTOPE = [
  '## Le biotope — milieu de vie',
  "### Jungle d'Afrique centrale",
  "Il pleut presque chaque jour sur l'équateur.",
  '### Savane',
  "Deux saisons seulement se partagent l'année.",
].join('\n');
const BIOCENOSE = [
  '## La biocénose — communauté du vivant',
  "### Jungle d'Afrique centrale",
  'Sous les grands arbres, les okapis broutent les feuilles.',
  '### Savane',
  'Les herbes hautes nourrissent les antilopes.',
].join('\n');

test.describe('GL — le carnet, la nature, les mots (lot compte-3)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(DOSSIER, { recursive: true });
  });

  test('élève : « Le carnet », « La nature » et « Mon journal » avec les mots du chantier', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    for (const cle of [
      'gameplay.tenir_enabled',
      'modules.lore_carnet_enabled',
      'modules.journal_enabled',
      'modules.player_journal_enabled',
    ]) {
      const reponse = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(reponse.ok(), `${cle} : ${await reponse.text()}`).toBeTruthy();
    }

    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    const eleve = ctx.players.find((p) => Number(p.teamId) === Number(gnomes.id));

    // Les pages de la caravane : une page trouvée.
    const zone = await db.queryOne(
      `SELECT z.id FROM gl_chasse_zones z
        WHERE z.chapter_id = ? AND z.actif = 1 ORDER BY z.ordre, z.id LIMIT 1`,
      [ctx.chapter.id],
    );
    expect(zone, 'une zone de chasse au plateau 1').toBeTruthy();
    await db.execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, trouvee_par_team_id, trouvee_at, updated_at)
       VALUES (?, ?, 'trouvee', ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = 'trouvee', trouvee_par_team_id = VALUES(trouvee_par_team_id)`,
      [gameId, Number(zone.id), Number(gnomes.id)],
    );

    // Mes pages : une page lue, une page trouvée ; les autres pages des biomes dorment encore.
    await db.execute(
      `INSERT INTO gl_game_feuillet_states (game_id, team_id, feuillet_code, status, discovered_at, read_at)
       VALUES (?, ?, 'tenir-ex-p1-1', 'read', NOW(), NOW()), (?, ?, 'tenir-ex-p1-2', 'discovered', NOW(), NULL)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      [gameId, Number(gnomes.id), gameId, Number(gnomes.id)],
    );
    // Une page qui dort encore : son titre ne doit jamais s'afficher.
    await db.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible, biome_slug,
          plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES ('e2e-c3-dort', 'feuillet', 'Titre qui dort', 'La forêt respire.', 'La forêt respire.',
          'La forêt respire.', 'jungle_afc', 1, 'ancre_biome', 103, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif'`,
    );
    const dorment = await db.queryOne(
      `SELECT COUNT(*) AS n FROM gl_lore_feuillets
        WHERE statut = 'actif' AND type <> 'copiste' AND biome_slug IN ('jungle_afc', 'savane')
          AND feuillet_code NOT IN ('tenir-ex-p1-1', 'tenir-ex-p1-2')`,
    );
    await db.execute(
      "UPDATE gl_lore_feuillets SET ordre_voyage = 1030 WHERE feuillet_code = 'tenir-ex-p1-1'",
    );

    // La nature : des espèces du biome, et le texte des biomes au format des chapitres.
    for (const [code, type, groupe, nom, latin] of ESPECES) {
      await db.execute(
        `INSERT INTO gl_species (species_code, biome_slug, type, groupe, nom_commun, nom_scientifique, statut)
         VALUES (?, 'jungle_afc', ?, ?, ?, ?, 'actif')
         ON DUPLICATE KEY UPDATE biome_slug = 'jungle_afc', statut = 'actif'`,
        [code, type, groupe, nom, latin],
      );
    }
    const chapitreAvant = await db.queryOne(
      'SELECT biotope_markdown, biocenose_markdown FROM gl_chapters WHERE id = ?',
      [ctx.chapter.id],
    );
    await db.execute(
      'UPDATE gl_chapters SET biotope_markdown = ?, biocenose_markdown = ? WHERE id = ?',
      [BIOTOPE, BIOCENOSE, ctx.chapter.id],
    );

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      await page.setExtraHTTPHeaders(GL);
      await servirPlateau(page);
      const session = {
        token: eleve.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: eleve.pseudo,
          userId: String(eleve.id),
          teamId: Number(eleve.teamId),
        },
      };

      // --- « Le carnet » : trois sous-onglets -----------------------------------------------
      await mountGlSession(page, { ...session, tab: 'carnet' });
      const barre = page.getByRole('tablist', { name: 'Le carnet' });
      await expect(barre.getByRole('tab')).toHaveText([
        'Les pages de la caravane',
        'Mes pages',
        'Le récit',
      ]);

      await barre.getByRole('tab', { name: 'Les pages de la caravane' }).click();
      const classe = page.getByTestId('gl-carnet-classe');
      await expect(classe.getByRole('heading', { name: 'Les pages de la caravane' })).toBeVisible();
      await expect(page.getByTestId('gl-carnet-classe-compteur')).toHaveText(
        /^0 page tenue sur \d+ · 1 trouvée$/,
      );
      await expect(classe).not.toContainText('Carnet de la caravane');
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DOSSIER}/carnet-pages-caravane.png` });

      await barre.getByRole('tab', { name: 'Mes pages' }).click();
      await expect(page.getByRole('heading', { name: 'Le carnet' })).toBeVisible();
      await expect(page.getByTestId('gl-selene-pages-lues')).toHaveText('1 page lue');
      await expect(page.getByRole('group', { name: 'Ordre des pages' })).toBeVisible();
      const liste = page.locator('.gl-selene-carnet__list');
      await expect(
        liste.getByRole('button', { name: /Page d'exemple tenir-ex-p1-1/ }),
      ).toBeVisible();
      await expect(page.getByTestId('gl-selene-page-lue')).toHaveCount(1);
      await expect(page.getByTestId('gl-selene-page-dort')).toHaveCount(Number(dorment.n));
      await expect(page.getByTestId('gl-selene-page-dort').first()).toHaveText(
        'Une page dort encore',
      );
      await expect(liste).not.toContainText('Titre qui dort');
      const texteListe = await liste.innerText();
      // Ni code de tri ni émoji collé : les seuls chiffres sont ceux des titres d'exemple.
      expect(texteListe.replace(/tenir-ex-p1-\d/g, '')).not.toMatch(/\d/);
      expect(texteListe).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(texteListe).not.toMatch(/Non trouvé|Trouvé/);
      // Une page ouverte : la feuille de lecture ; lue en entier, on garde une phrase.
      await liste.getByRole('button', { name: /tenir-ex-p1-2/ }).click();
      const feuille = await lirePageEntiere(page);
      await expect(feuille.getByText('Touche la phrase que tu veux garder.')).toBeVisible();
      await expect(page.getByRole('button', { name: /J.ai lu|Marquer comme/ })).toHaveCount(0);
      await expect(feuille.getByRole('button', { name: 'Plus tard' })).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DOSSIER}/carnet-mes-pages.png` });
      await feuille.locator('[data-phrase="0"]').first().click();
      await expect(feuille.getByText('Gardée dans ton carnet.')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(feuille).toHaveCount(0);
      await expect(page.getByTestId('gl-selene-page-lue')).toHaveCount(2);

      await barre.getByRole('tab', { name: 'Le récit' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Le récit' })).toBeVisible();

      // --- « La nature » ----------------------------------------------------------------------
      await mountGlSession(page, { ...session, tab: 'nature' });
      const nature = page.getByRole('tablist', { name: 'La nature' });
      await nature.getByRole('tab', { name: 'Les biomes' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Les biomes' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Le milieu de vie' })).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Les êtres vivants qui y vivent' }),
      ).toBeVisible();
      const biomes = page.locator('.gl-ecosystems-view');
      await expect(biomes).not.toContainText(/biotope|biocénose/i);
      await expect(biomes.getByRole('button', { name: /J'ai lu|Marquer/ })).toHaveCount(0);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DOSSIER}/nature-biomes.png`, fullPage: true });

      await nature.getByRole('tab', { name: 'Les espèces' }).click();
      await expect(page.getByTestId('gl-species-famille-animaux')).toBeVisible();
      await expect(page.locator('.gl-species-catalog__section h3')).toHaveText([
        'Les animaux',
        'Les plantes',
        'Les champignons',
      ]);
      await expect(page.locator('.gl-species-catalog h4')).toHaveCount(0);
      await expect(page.locator('.gl-species-catalog')).not.toContainText('Okapia johnstoni');
      // Nom entier : la vignette ne coupe pas le nom (aucun débordement masqué).
      const nomLong = page.locator('.gl-species-tile__name', {
        hasText: "Gorille des plaines de l'Ouest",
      });
      await expect(nomLong).toBeVisible();
      const coupe = await nomLong.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(coupe).toBe(false);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DOSSIER}/nature-especes.png`, fullPage: true });

      // --- « Mon journal » vide -------------------------------------------------------------
      await mountGlSession(page, { ...session, tab: 'caravane' });
      await page
        .getByRole('tablist', { name: 'La caravane' })
        .getByRole('tab', { name: 'Mon journal' })
        .click();
      await expect(page.getByTestId('gl-journal-intro')).toHaveText(
        "Feuillette ton journal : ce que tu as écrit et ce que tu as lu. Écris ce que tu veux, ou ajoute une page, une espèce ou un mot que tu as lu. Le prof peut le lire pour t'accompagner.",
      );
      await expect(
        page.getByText('Ton journal est encore vide. Deux façons de le remplir :'),
      ).toBeVisible();
      const journal = page.locator('.gl-player-journal');
      await expect(journal).not.toContainText(/maître du jeu|Marquer comme|Ton carnet/);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DOSSIER}/journal-vide.png` });
    } finally {
      await context.close();
      await db.execute(
        "UPDATE gl_lore_feuillets SET ordre_voyage = 101 WHERE feuillet_code = 'tenir-ex-p1-1'",
      );
      await db.execute(
        'UPDATE gl_chapters SET biotope_markdown = ?, biocenose_markdown = ? WHERE id = ?',
        [chapitreAvant.biotope_markdown, chapitreAvant.biocenose_markdown, ctx.chapter.id],
      );
      await db.execute("DELETE FROM gl_lore_feuillets WHERE feuillet_code = 'e2e-c3-dort'");
      await db.execute(
        `DELETE FROM gl_species WHERE species_code IN (${ESPECES.map(() => '?').join(', ')})`,
        ESPECES.map((e) => e[0]),
      );
    }
  });
});
