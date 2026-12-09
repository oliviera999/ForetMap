const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../database');
const { execute, queryOne } = db;
const { runImports } = require('../scripts/gl-import-tenir');
const { createTenirGame, setPlayerBourses } = require('../tests/helpers/glTenirFixtures');
const { upsertGlSetting, getGameplaySettings } = require('../lib/glSettings');
const { signAuthToken } = require('../middleware/requireTeacher');
const { mountGlSession } = require('./fixtures/gl.fixture');
const bcrypt = require('bcryptjs');

async function seedGlMarketE2E(label) {
  const stamp = Date.now();
  const adminEmail = `e2e-market-mj-${label}-${stamp}@example.org`;
  await execute(
    'INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
    [adminEmail, `MJ ${label}`, 'admin'],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [adminEmail]);

  await execute(
    'INSERT INTO gl_classes (name, school, created_by, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
    [`Classe market ${label} ${stamp}`, 'Lyautey', admin.id],
  );
  const cls = await queryOne('SELECT id FROM gl_classes ORDER BY id DESC LIMIT 1');
  const hash = await bcrypt.hash('1234', 10);

  const pseudoA = `market-a-${label}-${stamp}`;
  const pseudoB = `market-b-${label}-${stamp}`;
  await execute(
    `INSERT INTO gl_players
      (class_id, first_name, last_name, pseudo, legacy_password_hash, is_active, health_points, power_points, created_at, updated_at)
     VALUES (?, 'A', 'Un', ?, ?, 1, 5, 5, NOW(), NOW()),
            (?, 'B', 'Deux', ?, ?, 1, 5, 5, NOW(), NOW())`,
    [cls.id, pseudoA, hash, cls.id, pseudoB, hash],
  );
  const playerA = await queryOne('SELECT id, pseudo FROM gl_players WHERE pseudo = ? LIMIT 1', [
    pseudoA,
  ]);
  const playerB = await queryOne('SELECT id, pseudo FROM gl_players WHERE pseudo = ? LIMIT 1', [
    pseudoB,
  ]);

  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.vitality_enabled', 'true', NOW()),
            ('modules.market_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );

  const classId = Number(cls.id);
  const tokenA = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(playerA.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
    displayName: playerA.pseudo,
    classId,
  });
  const tokenB = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(playerB.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
    displayName: playerB.pseudo,
    classId,
  });

  return {
    tokenA,
    tokenB,
    pseudoA,
    pseudoB,
    playerAId: Number(playerA.id),
    playerBId: Number(playerB.id),
    classId,
  };
}

function waitMarketPatch(page, pathPart) {
  return page.waitForResponse(
    (res) =>
      res.url().includes(pathPart) &&
      res.request().method() === 'PATCH' &&
      res.status() >= 200 &&
      res.status() < 300,
    { timeout: 15000 },
  );
}

async function loginGlPlayer(page, seeded, which) {
  const isA = which === 'A';
  await mountGlSession(page, {
    token: isA ? seeded.tokenA : seeded.tokenB,
    auth: {
      userType: 'gl_player',
      roleSlug: 'gl_player',
      displayName: isA ? seeded.pseudoA : seeded.pseudoB,
      userId: String(isA ? seeded.playerAId : seeded.playerBId),
      classId: seeded.classId,
    },
    tab: 'maps',
  });
}

/** Ouvre La caravane → Marché et vérifie l'encart des règles sur l'onglet affiché par défaut. */
async function openMarket(page) {
  await page.getByRole('tab', { name: /La caravane/i }).click();
  await page.getByRole('tab', { name: 'Marché' }).click();
  // Sur l'onglet par défaut (La place quand le Marché « Tenir à deux » est actif, les Échanges
  // sinon), l'encart « Comment fonctionne le marché ? » est visible.
  await expect(page.getByRole('note', { name: 'Règles du marché' })).toBeVisible();
  await expect(page.getByText('Comment fonctionne le marché ?')).toBeVisible();
}

/**
 * Passe sur les Échanges quand les sous-onglets du Marché existent (La place / Échanges /
 * Comptoir) ; sans eux, la vue Échanges est déjà la seule affichée.
 */
async function gotoEchanges(page) {
  const echanges = page.getByRole('tab', { name: 'Échanges' });
  if ((await echanges.count()) > 0) {
    await echanges.click();
    await expect(page.getByRole('note', { name: 'Règles du marché' })).toBeVisible();
  }
}

test.describe('GL marché', () => {
  /**
   * L'échange de cœurs est derrière un drapeau, **désactivé par défaut**
   * (`gameplay.market_hearts_enabled`, cf. `lib/glSettings.js`) : sans lui le champ « Cœurs ❤️ »
   * n'est pas rendu du tout (`GLMarketView.jsx`) et le serveur refuse tout montant en cœurs
   * (`lib/glMarket.js`). Un scénario qui prétend échanger un cœur doit donc l'activer lui-même
   * — il attendait jusqu'ici une interface que personne ne sert par défaut.
   */
  let heartsWereEnabled = false;

  test.beforeAll(async () => {
    heartsWereEnabled = (await getGameplaySettings())?.marketHeartsEnabled === true;
    if (!heartsWereEnabled) await upsertGlSetting('gameplay.market_hearts_enabled', true);
  });

  test.afterAll(async () => {
    if (!heartsWereEnabled) await upsertGlSetting('gameplay.market_hearts_enabled', false);
  });

  test('disclaimer visible et échange 1 cœur contre 1 gemme', async ({ browser }) => {
    const seeded = await seedGlMarketE2E('flow');
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await loginGlPlayer(pageA, seeded, 'A');
    await loginGlPlayer(pageB, seeded, 'B');

    await openMarket(pageA);
    await gotoEchanges(pageA);

    await pageA.getByRole('button', { name: 'Proposer un échange' }).first().click();
    const offerPatchA = waitMarketPatch(pageA, '/offer');
    await pageA.getByLabel('Cœurs ❤️').fill('1');
    await pageA.getByLabel('Cœurs ❤️').blur();
    await offerPatchA;

    await openMarket(pageB);
    await gotoEchanges(pageB);
    await pageB.getByRole('button', { name: seeded.pseudoA }).click();
    await expect(
      pageB.getByRole('heading', { name: new RegExp(`Échange avec ${seeded.pseudoA}`, 'i') }),
    ).toBeVisible();

    const offerPatchB = waitMarketPatch(pageB, '/offer');
    await pageB.getByRole('spinbutton', { name: /^Gemmes/ }).fill('1');
    await pageB.getByRole('spinbutton', { name: /^Gemmes/ }).blur();
    await offerPatchB;

    const acceptPatchA = waitMarketPatch(pageA, '/accept');
    await pageA.getByLabel('J’accepte').click();
    await acceptPatchA;
    await expect(pageA.getByText('Les offres sont figées')).toBeVisible();

    await expect(pageB.getByText('L’autre joueur a accepté.')).toBeVisible({ timeout: 15000 });

    const acceptPatchB = waitMarketPatch(pageB, '/accept');
    await pageB.getByLabel('J’accepte').click();
    await acceptPatchB;
    await expect(pageB.getByText('terminé')).toBeVisible({ timeout: 15000 });

    await contextA.close();
    await contextB.close();
  });

  test('La place : encart repliable « Comment fonctionne le marché ? », légende du fieldset lisible (capture)', async ({
    browser,
  }) => {
    const seeded = await seedGlMarketE2E('place');
    const context = await browser.newContext({
      viewport: { width: 1024, height: 768 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await loginGlPlayer(page, seeded, 'A');
    await openMarket(page);

    const place = page.getByTestId('gl-market-place');
    test.skip((await place.count()) === 0, 'Marché « Tenir à deux » (La place) non servi');

    const note = page.getByRole('note', { name: 'Règles du marché' });
    await expect(note.locator('li')).toHaveCount(4);
    // La légende « Ce que je cherche » ne chevauche pas le premier champ du fieldset.
    const legend = place.locator('fieldset legend', { hasText: 'Ce que je cherche' });
    await expect(legend).toBeVisible();
    const legendBox = await legend.boundingBox();
    const firstField = place.locator('fieldset .gl-field').first();
    const fieldBox = await firstField.boundingBox();
    expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(fieldBox.y + 1);

    await page.screenshot({
      path: 'docs/captures/tenir-v2/marche-encart-regles.png',
      clip: { x: 0, y: 0, width: 1024, height: 768 },
    });

    // Repliable : le titre sert de poignée.
    await note.getByText('Comment fonctionne le marché ?').click();
    await expect(note.locator('li').first()).toBeHidden();
    await note.getByText('Comment fonctionne le marché ?').click();
    await expect(note.locator('li').first()).toBeVisible();

    await context.close();
  });
});

// Chantier G&L « interface joueurs », lot compte-4 (`DEC-109`) — le Marché à deux portes.
//
// Dans une classe qui joue « Tenir à deux », « La caravane → Le Marché » montre deux grandes
// cartes, « Donner » et « Le Comptoir » : ni onglets, ni formulaire d'annonce. La place et
// l'échange à deux ne reviennent (lien « Les annonces ») que si le prof allume
// `gameplay.tenir_marche_annonces`. Les deux scénarios du dessus jouent une classe sans partie
// « Tenir » (jeu classique) : le réglage ne les concerne pas.
// Captures : docs/captures/gl-interface/compte-4/*.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const DOSSIER_COMPTE_4 = 'docs/captures/gl-interface/compte-4';
const EXEMPLE_TENIR = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
const CLE_ANNONCES = 'gameplay.tenir_marche_annonces';

test.describe('GL — le Marché à deux portes (lot compte-4)', () => {
  test.describe.configure({ retries: 1 });

  /** Une classe « Tenir » en veillée (partie en cours, aucun tour ouvert) et son prof. */
  async function semer(request) {
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
    await runImports(db, { fichier: 'parures', dossier: EXEMPLE_TENIR });
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const regler = async (cle, value) => {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    };
    // Par l'API : le serveur e2e garde ses réglages en mémoire.
    await regler('gameplay.tenir_enabled', true);
    await regler('gameplay.vitality_enabled', true);
    await regler('modules.market_enabled', true);
    const eleve = ctx.players[0];
    await setPlayerBourses(eleve.id, 3, 6);
    return { ctx, regler, eleve };
  }

  async function ouvrirLeMarche(browser, eleve, viewport) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    await mountGlSession(page, {
      token: eleve.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        displayName: eleve.pseudo,
        userId: String(eleve.id),
        teamId: Number(eleve.teamId),
      },
      tab: 'market',
    });
    // Le sous-onglet du Marché n'existe qu'une fois les réglages chargés : on le touche.
    await page.getByRole('tab', { name: 'Le Marché' }).click();
    await expect(page.getByTestId('gl-marche-portes')).toBeVisible();
    return { context, page };
  }

  test('réglage éteint : deux cartes, « Donner » et « Le Comptoir », ni onglets ni formulaire (captures)', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    fs.mkdirSync(DOSSIER_COMPTE_4, { recursive: true });
    const { regler, eleve } = await semer(request);
    await regler(CLE_ANNONCES, false);

    const { context, page } = await ouvrirLeMarche(browser, eleve, { width: 1280, height: 800 });
    const portes = page.getByTestId('gl-marche-portes');
    await expect(portes.getByRole('button')).toHaveText(['Donner', 'Le Comptoir']);
    // Ni le troisième niveau d'onglets, ni le formulaire d'annonce, ni le lien des annonces.
    await expect(page.getByRole('tab', { name: 'La place' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Échanges' })).toHaveCount(0);
    await expect(page.getByLabel('Type')).toHaveCount(0);
    await expect(page.getByText('Publier une annonce')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Les annonces' })).toHaveCount(0);
    // L'encart : deux phrases, mot pour mot.
    const note = page.getByRole('note', { name: 'Règles du marché' });
    await expect(note.getByText('Comment fonctionne le marché ?')).toBeVisible();
    await expect(note.locator('p')).toHaveText([
      'Donner : ce que tu donnes part tout de suite.',
      'Le Comptoir : une parure achetée est à toi toute l’année.',
    ]);
    await page.screenshot({
      path: `${DOSSIER_COMPTE_4}/marche-deux-portes-1280x800.png`,
      clip: { x: 0, y: 0, width: 1280, height: 800 },
    });

    // « Donner » ouvre le don d'avant : une gemme à un membre de la caravane, aussitôt.
    await portes.getByRole('button', { name: 'Donner' }).click();
    const donner = page.getByTestId('gl-marche-donner');
    await expect(donner).toBeVisible();
    await expect(donner.getByRole('button', { name: 'Proposer un échange' })).toHaveCount(0);
    await donner.getByRole('button', { name: 'Don', exact: true }).first().click();
    const don = page.waitForResponse(
      (res) => res.url().includes('/api/gl/market/dons') && res.request().method() === 'POST',
    );
    await donner.getByRole('button', { name: 'Donner', exact: true }).click();
    expect((await don).status()).toBe(201);
    await expect(donner.getByLabel('Nature du don')).toHaveCount(0);

    // « Le Comptoir » ouvre les parures.
    await portes.getByRole('button', { name: 'Le Comptoir' }).click();
    await expect(page.getByTestId('gl-market-comptoir')).toBeVisible();
    await expect(donner).toHaveCount(0);

    // Le serveur rejoue le réglage : créer une annonce ou un échange à deux est refusé.
    const refus = await request.post('/api/gl/market/annonces', {
      headers: { Authorization: `Bearer ${eleve.token}`, ...GL },
      data: { type: 'cherche', cherche: { gemmes: 1 } },
    });
    expect(refus.status()).toBe(409);
    expect((await refus.json()).code).toBe('MARCHE_ANNONCES_FERMEES');
    await context.close();

    // Sur un téléphone : les deux cartes tiennent côte à côte, sans rien qui dépasse.
    const tel = await ouvrirLeMarche(browser, eleve, { width: 390, height: 844 });
    const cartes = tel.page.getByTestId('gl-marche-portes').getByRole('button');
    await expect(cartes).toHaveCount(2);
    // Mesuré une fois l'entrée en fondu terminée (l'écran arrive en glissant).
    await expect
      .poll(async () => {
        const [a, b] = [await cartes.nth(0).boundingBox(), await cartes.nth(1).boundingBox()];
        return Math.abs(a.y - b.y);
      })
      .toBeLessThan(1);
    for (const i of [0, 1]) {
      expect((await cartes.nth(i).boundingBox()).height).toBeGreaterThanOrEqual(48);
    }
    const deborde = await tel.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(deborde).toBe(false);
    await tel.page.screenshot({
      path: `${DOSSIER_COMPTE_4}/marche-390x844.png`,
      clip: { x: 0, y: 0, width: 390, height: 844 },
    });
    // La porte « Donner » ouverte, le don prêt à partir : cibles de 44 px au moins.
    await cartes.nth(0).click();
    const donnerTel = tel.page.getByTestId('gl-marche-donner');
    await donnerTel.getByRole('button', { name: 'Don', exact: true }).first().click();
    const envoyer = donnerTel.getByRole('button', { name: 'Donner', exact: true });
    await expect(envoyer).toBeVisible();
    expect((await envoyer.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await tel.page.screenshot({
      path: `${DOSSIER_COMPTE_4}/marche-donner-390x844.png`,
      clip: { x: 0, y: 0, width: 390, height: 844 },
    });
    await tel.context.close();
  });

  test('réglage allumé : le lien « Les annonces » rouvre la place et les échanges', async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const { regler, eleve } = await semer(request);
    await regler(CLE_ANNONCES, true);
    try {
      const { context, page } = await ouvrirLeMarche(browser, eleve, { width: 1280, height: 800 });
      // Les deux portes restent l'écran d'arrivée ; la place ne s'ouvre que par le lien.
      await expect(page.getByTestId('gl-market-place')).toHaveCount(0);
      const lien = page.getByRole('button', { name: 'Les annonces' });
      await expect(lien).toBeVisible();
      fs.mkdirSync(DOSSIER_COMPTE_4, { recursive: true });
      await page.screenshot({
        path: `${DOSSIER_COMPTE_4}/marche-annonces-allumees-1280x800.png`,
        clip: { x: 0, y: 0, width: 1280, height: 800 },
      });
      await lien.click();
      const place = page.getByTestId('gl-market-place');
      await expect(place).toBeVisible();
      await expect(page.getByRole('tab', { name: 'La place' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Échanges' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Comptoir' })).toHaveCount(0);

      // Publier une annonce « Je cherche » : elle paraît sur la place.
      await place.getByRole('spinbutton', { name: /^Gemmes/ }).fill('1');
      const publiee = page.waitForResponse(
        (res) => res.url().includes('/api/gl/market/annonces') && res.request().method() === 'POST',
      );
      await place.getByRole('button', { name: 'Publier' }).click();
      expect((await publiee).status()).toBe(201);
      await expect(place.locator('.gl-market-annonce')).toHaveCount(1);

      // Une porte referme les annonces.
      await page.getByTestId('gl-marche-portes').getByRole('button', { name: 'Donner' }).click();
      await expect(place).toHaveCount(0);
      await expect(page.getByTestId('gl-marche-donner')).toBeVisible();
      await context.close();
    } finally {
      await regler(CLE_ANNONCES, false);
    }
  });
});
