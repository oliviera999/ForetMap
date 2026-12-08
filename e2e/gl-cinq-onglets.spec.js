const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { seedGlScenario, mountGlSession } = require('./fixtures/gl.fixture');

// Lot ecrans-8 (chantier G&L « décisions ») — la navigation d'un élève : cinq onglets dans l'ordre
// du parcours, « Comprendre le jeu » à la place du « ? », et la table de correspondance des
// anciens identifiants d'onglet (onglet mémorisé avant ce lot). Captures en replis (aucune image).

const DOSSIER = path.join(__dirname, '..', 'docs', 'captures', 'gl-decisions', 'ecrans-8');

async function ouvrirCompteEleve(page, seeded, tab) {
  await mountGlSession(page, {
    token: seeded.playerToken,
    auth: {
      userType: 'gl_player',
      roleSlug: 'gl_player',
      displayName: seeded.playerPseudo,
      userId: String(seeded.playerId),
      teamId: seeded.teamId,
    },
    tab,
  });
}

test.describe('G&L — cinq onglets et « Comprendre le jeu »', () => {
  test.beforeAll(() => {
    fs.mkdirSync(DOSSIER, { recursive: true });
  });

  test('élève : cinq onglets sans emoji, « Comprendre le jeu » ouvre les règles', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('cinq-onglets');
    for (const cle of ['modules.voyageur_enabled', 'modules.player_journal_enabled']) {
      const reponse = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      });
      expect(reponse.ok()).toBeTruthy();
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await ouvrirCompteEleve(page, seeded, 'seuil');

    const barre = page.getByRole('tablist', { name: 'Navigation Gnomes et Licornes' });
    await expect(barre.getByRole('tab')).toHaveText([
      'Mon sac',
      'Le chemin',
      'Le carnet',
      'La nature',
      'La caravane',
    ]);
    await expect(barre.getByRole('tab', { name: 'Mon sac' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page
      .getByRole('banner')
      .screenshot({ path: path.join(DOSSIER, 'barre-cinq-onglets.png') });

    // Les sous-onglets de « La nature » portent leurs nouveaux noms.
    await barre.getByRole('tab', { name: 'La nature' }).click();
    await expect(page.getByRole('tablist', { name: 'La nature' }).getByRole('tab')).toHaveText([
      'Les biomes',
      'Les espèces',
      'Les mots',
    ]);

    // « Comprendre le jeu » : le bouton du dock, à la place du « ? ».
    const comprendre = page.getByRole('button', { name: 'Comprendre le jeu' });
    await expect(comprendre).toBeVisible();
    await comprendre.click();
    const panneau = page.getByRole('dialog', { name: 'Comprendre le jeu' });
    await expect(panneau).toBeVisible();
    for (const entree of ['Le monde', 'Les règles']) {
      await expect(panneau.getByRole('button', { name: entree })).toBeVisible();
    }
    await panneau.screenshot({ path: path.join(DOSSIER, 'comprendre-le-jeu.png') });
    await panneau.getByRole('button', { name: 'Les règles' }).click();
    await expect(panneau).toBeHidden();
    const pages = page.getByRole('tablist', { name: 'Comprendre le jeu' });
    await expect(pages.getByRole('tab', { name: 'Les règles' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // Hors de la barre : aucun des cinq onglets n'est en surbrillance.
    await expect(barre.locator('[aria-selected="true"]')).toHaveCount(0);

    // Retour par la barre.
    await barre.getByRole('tab', { name: 'La caravane' }).click();
    await expect(page.getByRole('tablist', { name: 'La caravane' })).toBeVisible();
    await expect(
      page.getByRole('tablist', { name: 'La caravane' }).getByRole('tab', { name: 'Mon journal' }),
    ).toBeVisible();
  });

  test('onglet mémorisé avant ce lot : chaque ancien identifiant ouvre un écran', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('cinq-onglets-anciens');
    for (const cle of ['modules.voyageur_enabled', 'modules.lore_carnet_enabled']) {
      const reponse = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      });
      expect(reponse.ok()).toBeTruthy();
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const barre = page.getByRole('tablist', { name: 'Navigation Gnomes et Licornes' });

    // « L'aventure » → Le carnet.
    await ouvrirCompteEleve(page, seeded, 'adventure');
    await expect(barre.getByRole('tab', { name: 'Le carnet' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('tablist', { name: 'Le carnet' })).toBeVisible();

    // « Sortilèges » et « Journal » → Mon sac.
    for (const ancien of ['spells', 'journal']) {
      await ouvrirCompteEleve(page, seeded, ancien);
      await expect(page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    }

    // « Statistiques » → Mon sac, et « Ma bourse et mes progrès » s'ouvre.
    await ouvrirCompteEleve(page, seeded, 'stats');
    const bourse = page.getByRole('dialog', { name: 'Ma bourse et mes progrès' });
    await expect(bourse).toBeVisible();
    await expect(barre.getByRole('tab', { name: 'Mon sac' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // « Le monde G&L » et « Tutoriels » → Comprendre le jeu.
    await ouvrirCompteEleve(page, seeded, 'monde-gl');
    await expect(
      page
        .getByRole('tablist', { name: 'Comprendre le jeu' })
        .getByRole('tab', { name: 'Le monde' }),
    ).toHaveAttribute('aria-selected', 'true');
    await ouvrirCompteEleve(page, seeded, 'tutorials');
    await expect(
      page
        .getByRole('tablist', { name: 'Comprendre le jeu' })
        .getByRole('tab', { name: 'Les règles' }),
    ).toHaveAttribute('aria-selected', 'true');

    // Un identifiant inconnu → l'accueil de l'élève.
    await ouvrirCompteEleve(page, seeded, 'onglet-fantome');
    await expect(page.getByRole('main')).not.toBeEmpty();
    await expect(page.locator('.gl-main-inner > *').first()).toBeVisible();
  });

  test('téléphone : les cinq onglets en bas, sans « Plus » (capture)', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('cinq-onglets-telephone');
    const reponse = await request.put('/api/gl/admin/settings/modules.voyageur_enabled', {
      headers: { Authorization: `Bearer ${seeded.adminToken}` },
      data: { value: true },
    });
    expect(reponse.ok()).toBeTruthy();
    await page.setViewportSize({ width: 390, height: 844 });
    await ouvrirCompteEleve(page, seeded, 'seuil');
    const barreDuBas = page.locator('.gl-bottom-nav');
    // DEC-111 (lot compte-1) : les cinq onglets, sans « Plus » ; les commandes en haut.
    await expect(barreDuBas.getByRole('tab')).toHaveText([
      'Mon sac',
      'Le chemin',
      'Le carnet',
      'La nature',
      'La caravane',
    ]);
    await expect(page.getByRole('button', { name: /Plus d'onglets/ })).toHaveCount(0);
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'Comprendre le jeu' }),
    ).toBeVisible();
    await expect(page.locator('.fm-floating-dock')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Mon sac', level: 2 })).toBeVisible();
    await page.screenshot({ path: path.join(DOSSIER, 'barre-telephone.png') });
    await page.screenshot({
      path: 'docs/captures/gl-interface/compte-1/telephone-barre-390x844.png',
    });
    // En 360 px, les cinq tiennent encore (libellé sur deux lignes permis).
    await page.setViewportSize({ width: 360, height: 780 });
    const boites = await barreDuBas.getByRole('tab').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { gauche: r.left, droite: r.right, haut: r.top, bas: r.bottom };
      }),
    );
    expect(boites).toHaveLength(5);
    for (const b of boites) {
      expect(b.gauche).toBeGreaterThanOrEqual(0);
      expect(b.droite).toBeLessThanOrEqual(360);
      expect(b.bas - b.haut).toBeGreaterThanOrEqual(44);
    }
    // Aucun défilement horizontal de la page.
    const deborde = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(deborde).toBe(false);
    // Chaque libellé est lu en entier (deux lignes au plus), icône peinte comprise, dans la barre.
    for (const largeur of [360, 390]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      const libelles = await barreDuBas.locator('.gl-tab-label').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          const nav = el.closest('.gl-bottom-nav').getBoundingClientRect();
          return {
            texte: el.textContent,
            coupe: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
            dehors: r.bottom > nav.bottom + 0.5 || r.top < nav.top - 0.5,
          };
        }),
      );
      for (const l of libelles) {
        expect(l.coupe, `« ${l.texte} » coupé en ${largeur} px`).toBe(false);
        expect(l.dehors, `« ${l.texte} » hors de la barre en ${largeur} px`).toBe(false);
      }
    }
  });
});
