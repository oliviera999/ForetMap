const { test, expect } = require('@playwright/test');
const {
  loginAsNewStudent,
  enableTeacherMode,
  disableTeacherMode,
  logoutToAuth,
  dismissProfilePromotionModalIfPresent,
  openVisitTab,
} = require('./fixtures/auth.fixture');
const {
  seedVisitMascotContent,
  cleanupVisitMascotContent,
  clearVisitMascotPositionStorage,
  waitForVisitN3EntranceMarker,
} = require('./fixtures/visit-api.fixture');

const {
  MAP_VIEW_MASCOT_MOVE_MS: VISIT_MAP_MASCOT_MOVE_MS,
  readMascotPct: readMascotPctOf,
} = require('./fixtures/mascot-motion.fixture');

const N3_ENTRANCE_Y_OFFSET = 5.5;
const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5qXg8AAAAASUVORK5CYII=';

async function readMascotPct(page) {
  // La Carte, gardée montée et cachée, a sa propre mascotte : viser celle de la Visite.
  return readMascotPctOf(page.locator('.visit-map-stage .visit-map-mascot').first());
}

/**
 * Clic dans le repère % du calque carte visite (même repère que `left`/`top` des repères).
 * @param {import('@playwright/test').Page} page
 * @param {number} xpPct
 * @param {number} ypPct
 */
async function clickVisitMapAtPct(page, xpPct, ypPct) {
  const fit = page.locator('.visit-map-stage').locator('.visit-map-fit-layer');
  await fit.waitFor({ state: 'visible' });
  const box = await fit.boundingBox();
  if (!box || box.width <= 0 || box.height <= 0) {
    throw new Error('visit-map-fit-layer sans taille exploitable');
  }
  /* `force` : le panneau lieu plein écran peut recouvrir le plan tant qu’un lieu reste sélectionné. */
  await fit.click({
    position: { x: (xpPct / 100) * box.width, y: (ypPct / 100) * box.height },
    force: true,
  });
}

/**
 * Attend un rendu mascotte mesurable (Rive, spritesheet ou sprite_cut).
 * @param {import('@playwright/test').Locator} stage
 */
async function expectVisitMascotPaintReady(stage) {
  await expect
    .poll(
      async () => {
        const inner = stage.locator('.visit-map-mascot-inner').first();
        return inner.evaluate((el) => {
          const riveShell = el.querySelector('.visit-map-mascot-rive-shell');
          if (riveShell) {
            const staticSvg = riveShell.querySelector('.visit-map-mascot-static svg');
            if (staticSvg) {
              const box = staticSvg.getBoundingClientRect();
              if (box.width > 2 && box.height > 2) return true;
            }
            const canvas = riveShell.querySelector('canvas');
            if (canvas) {
              const box = canvas.getBoundingClientRect();
              if (box.width > 2 && box.height > 2) return true;
            }
          }
          const sheetShell = el.querySelector('.visit-map-mascot-spritesheet-shell');
          if (sheetShell) {
            const sheetDiv = sheetShell.querySelector(
              '.visit-map-mascot-spritesheet, .visit-map-mascot-sprite-cut',
            );
            if (sheetDiv) {
              const box = sheetDiv.getBoundingClientRect();
              if (box.width > 2 && box.height > 2) return true;
            }
            const staticSvg = sheetShell.querySelector('.visit-map-mascot-static svg');
            if (staticSvg) {
              const box = staticSvg.getBoundingClientRect();
              if (box.width > 2 && box.height > 2) return true;
            }
          }
          return false;
        });
      },
      { timeout: 25_000 },
    )
    .toBe(true);
}

/**
 * Réponse OK de `GET /api/visit/content` (pour une carte donnée si `mapId` est fourni).
 * @param {import('@playwright/test').Page} page
 * @param {string} [mapId]
 */
function waitForVisitContentResponse(page, mapId = '', timeout = 45_000) {
  return page
    .waitForResponse(
      (r) =>
        r.url().includes('/api/visit/content') &&
        (!mapId || r.url().includes(`map_id=${encodeURIComponent(mapId)}`)) &&
        r.request().method() === 'GET' &&
        r.ok(),
      { timeout },
    )
    .catch(() => null);
}

/**
 * Affiche la carte `mapId` dans la Visite, quelle que soit la forme du sélecteur : liste
 * déroulante au-delà de quatre cartes, boutons sinon (`VisitMapChrome.jsx`). Les boutons ne
 * portent que le libellé de la carte : la bonne est reconnue à l'URL de la requête de
 * contenu que son clic déclenche.
 * @param {import('@playwright/test').Page} page
 * @param {string} mapId
 * @param {import('@playwright/test').Response | null} firstContent première réponse de contenu
 */
async function selectVisitMap(page, mapId, firstContent) {
  const wanted = `map_id=${encodeURIComponent(mapId)}`;
  const switcher = page.locator('.visit-map-switch');
  /* Une seule carte : pas de sélecteur du tout. */
  await switcher
    .first()
    .waitFor({ state: 'visible', timeout: 5_000 })
    .catch(() => null);
  const select = switcher.getByRole('combobox', { name: 'Sélection de carte visite' });
  if (await select.isVisible().catch(() => false)) {
    if ((await select.inputValue()) === mapId) return;
    const contentReady = waitForVisitContentResponse(page, mapId);
    await select.selectOption(mapId);
    await contentReady;
    return;
  }
  if (firstContent && firstContent.url().includes(wanted)) return;
  const buttons = switcher.getByRole('button');
  const count = await buttons.count();
  let initial = -1;
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    const isCurrent = /\bbtn-primary\b/.test((await button.getAttribute('class')) || '');
    if (isCurrent) {
      initial = i;
    } else {
      const contentReady = waitForVisitContentResponse(page, '', 15_000);
      await button.click();
      const response = await contentReady;
      if (response && response.url().includes(wanted)) return;
    }
  }
  /* Aucune autre carte ne répond à `mapId` : c'était celle affichée au départ. */
  if (initial >= 0 && count > 1) await buttons.nth(initial).click();
}

async function openVisitMap(page, mapId = 'n3') {
  await clearVisitMascotPositionStorage(page, mapId);
  /*
   * L'écoute est posée AVANT l'ouverture de l'onglet. Posée après (ancienne forme), elle
   * manquait la réponse, déjà passée, et attendait pour rien ses 45 s — erreur avalée par
   * le `catch`. Chaque test perdait ainsi 45 s sur les 120 s de son `beforeEach`, d'où des
   * dépassements de délai dès que la machine ralentissait.
   */
  const firstContent = waitForVisitContentResponse(page);
  await openVisitTab(page);
  await expect(page.locator('.visit-view')).toBeVisible({ timeout: 30_000 });
  const stageImg = page.locator('.visit-map-stage img.visit-map-img');
  const stageShown = stageImg.waitFor({ state: 'visible', timeout: 45_000 }).catch(() => null);
  /* Plan déjà affiché = contenu déjà reçu : l'attente d'une réponse n'est jamais bloquante. */
  const first = await Promise.race([firstContent, stageShown.then(() => null)]);
  if (mapId) await selectVisitMap(page, mapId, first);
  if (mapId === 'n3') {
    await waitForVisitN3EntranceMarker(page, mapId);
  }
  const stage = page.locator('.visit-map-stage');
  await expect(stage).toBeVisible({ timeout: 30_000 });
  await expect(stage.locator('img.visit-map-img')).toBeVisible({ timeout: 20_000 });
  /* Le conteneur .visit-map-mascot est volontairement en 0×0 (ancrage %) : Playwright le voit « hidden ». */
  await expect(stage.locator('.visit-map-mascot')).toBeAttached();
  await expect(stage.locator('.visit-map-mascot-inner')).toBeVisible({ timeout: 25_000 });
  await expectVisitMascotPaintReady(stage);
  return stage;
}

test.describe.serial('mascotte visite (comportement carte)', () => {
  /** @type {{ n3: { zoneId: string, markerAId: string, markerBId: string, entranceId: string } } | null} */
  let seededIds = null;
  /** @type {string} */
  let teacherToken = '';
  /** @type {string} */
  let seededSuffix = '';
  /** @type {{ x_pct: number, y_pct: number }} */
  let entrancePct = { x_pct: 22, y_pct: 18 };

  test.beforeEach(async ({ page }) => {
    // [#54] beforeEach lourd (inscription + login + bascule prof + seed + nav +
    // peinture mascotte) : ses attentes internes vont jusqu'à 90s, > le timeout
    // test de 60s → timeout de hook flaky sous charge CI. On aligne le budget.
    test.setTimeout(120_000);
    seededIds = null;
    teacherToken = '';
    seededSuffix = '';
    entrancePct = { x_pct: 22, y_pct: 18 };
    if (
      await page
        .getByRole('button', { name: /Déconnexion/ })
        .isVisible({ timeout: 1500 })
        .catch(() => false)
    ) {
      await logoutToAuth(page);
    }
    const student = await loginAsNewStudent(page);
    await dismissProfilePromotionModalIfPresent(page);
    await enableTeacherMode(page);
    const seeded = await seedVisitMascotContent(page);
    teacherToken = seeded.token;
    seededSuffix = seeded.suffix;
    entrancePct = seeded.entrancePct || entrancePct;
    seededIds = { n3: seeded.n3 };
    await disableTeacherMode(page, student);
    await dismissProfilePromotionModalIfPresent(page);
    await clearVisitMascotPositionStorage(page, 'n3');
    await openVisitMap(page);
  });

  test.afterEach(async ({ page }) => {
    if (teacherToken && seededIds) {
      await cleanupVisitMascotContent(page, teacherToken, seededIds);
    }
  });

  test('mascotte visible sur le plan après contenu visite', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await expect(stage.locator('.visit-map-mascot')).toBeAttached();
    await expect(stage.locator('.visit-map-mascot-inner')).toBeVisible();
    const shell = stage
      .locator('.visit-map-mascot-rive-shell, .visit-map-mascot-spritesheet-shell')
      .first();
    await expect(shell).toBeVisible();
  });

  test('position initiale sous le repère entrée N3 (plan n3)', async ({ page }) => {
    const expectedY = entrancePct.y_pct + N3_ENTRANCE_Y_OFFSET;
    await expect
      .poll(
        async () => {
          const { xp, yp } = await readMascotPct(page);
          return Math.max(Math.abs(xp - entrancePct.x_pct), Math.abs(yp - expectedY));
        },
        { timeout: 20_000 },
      )
      .toBeLessThan(1.2);
  });

  test('clic repère déplace la mascotte vers les coordonnées du repère', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await stage
      .getByRole('button', { name: `E2E mascotte B ${seededSuffix}` })
      .click({ force: true });
    await expect
      .poll(
        async () => {
          const { xp, yp } = await readMascotPct(page);
          if (!Number.isFinite(xp) || !Number.isFinite(yp)) return 999;
          return Math.max(Math.abs(xp - 88), Math.abs(yp - 50));
        },
        { timeout: VISIT_MAP_MASCOT_MOVE_MS + 8_000 },
      )
      .toBeLessThan(1.2);
  });

  test('clic zone déplace la mascotte vers le centroïde', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await stage.scrollIntoViewIfNeeded();
    await clickVisitMapAtPct(page, 50, 45);
    await expect
      .poll(
        async () => {
          const { xp, yp } = await readMascotPct(page);
          if (!Number.isFinite(xp) || !Number.isFinite(yp)) return 999;
          return Math.max(Math.abs(xp - 50), Math.abs(yp - 45));
        },
        { timeout: VISIT_MAP_MASCOT_MOVE_MS + 8_000 },
      )
      .toBeLessThan(1.5);
  });

  test('clic fond libre (hors lieu) déplace la mascotte au point cliqué', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await stage.scrollIntoViewIfNeeded();
    /* Coin bas-droit hors zone seedée (centroïde 50,45) et hors repères (12/88, 50). */
    await clickVisitMapAtPct(page, 92, 88);
    await expect
      .poll(
        async () => {
          const { xp, yp } = await readMascotPct(page);
          if (!Number.isFinite(xp) || !Number.isFinite(yp)) return 999;
          return Math.max(Math.abs(xp - 92), Math.abs(yp - 88));
        },
        { timeout: VISIT_MAP_MASCOT_MOVE_MS + 8_000 },
      )
      .toBeLessThan(2);
  });

  test('marche : classe walking pendant le déplacement puis retrait', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    const mascot = stage.locator('.visit-map-mascot');
    /* Repères seedés (88,50) puis (12,50) : `moveVisitMapMascotTo` via boutons — pas le clic fond (backdrop si panneau ouvert). */
    await stage
      .getByRole('button', { name: `E2E mascotte B ${seededSuffix}` })
      .click({ force: true });
    await expect(mascot).toBeAttached();
    await page.getByTestId('visit-detail-panel').getByRole('button', { name: 'Fermer' }).click();
    await expect
      .poll(
        async () => {
          const { xp, yp } = await readMascotPct(page);
          return Math.max(Math.abs(xp - 88), Math.abs(yp - 50));
        },
        { timeout: VISIT_MAP_MASCOT_MOVE_MS + 8_000 },
      )
      .toBeLessThan(1.2);
    // La fiche se referme en fondu, puis la vue revient du zoom sur B : attendre que A soit
    // de nouveau à l'écran avant de le toucher.
    await expect(page.getByTestId('visit-detail-panel')).toBeHidden();
    const markerA = stage.getByRole('button', { name: `E2E mascotte A ${seededSuffix}` });
    await expect(markerA).toBeInViewport({ timeout: 5_000 });
    await markerA.click({ force: true });
    await expect
      .poll(async () => (await mascot.getAttribute('class')) || '', {
        timeout: VISIT_MAP_MASCOT_MOVE_MS + 8_000,
        intervals: [16, 32, 64, 128],
      })
      .toMatch(/visit-map-mascot--walking/);
    await expect(mascot).not.toHaveClass(/visit-map-mascot--walking/, {
      timeout: VISIT_MAP_MASCOT_MOVE_MS + 2_000,
    });
  });

  test('marquer vu déclenche état happy et bulle', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await stage
      .getByRole('button', { name: `E2E mascotte B ${seededSuffix}` })
      .click({ force: true });
    /* Panneau lieu pendant ou après le déplacement de la mascotte (zoom sur le lieu en parallèle). */
    await expect(
      page.getByRole('button', { name: /Marquer comme vu|Marqué comme vu/i }),
    ).toBeVisible({
      timeout: VISIT_MAP_MASCOT_MOVE_MS + 15_000,
    });
    await page.getByRole('button', { name: /Marquer comme vu|Marqué comme vu/i }).click();
    const mascot = page.locator('.visit-map-stage .visit-map-mascot');
    await expect(mascot).toHaveClass(/visit-map-mascot--happy/, { timeout: 2000 });
    await expect(page.locator('.visit-map-mascot-dialog')).toBeVisible({ timeout: 2000 });
  });

  test('ANIM-25 : zoom sur le lieu expose data-phase in puis hold', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    const fx = page.getByTestId('place-focus-fx');
    await stage
      .getByRole('button', { name: `E2E mascotte B ${seededSuffix}` })
      .click({ force: true });
    await expect(fx).toBeAttached({ timeout: 5_000 });
    await expect
      .poll(async () => (await fx.getAttribute('data-phase')) || '', { timeout: 5_000 })
      .toMatch(/^(in|hold)$/);
    await expect(fx).toHaveAttribute('data-phase', 'hold', { timeout: 3_000 });
    await expect(page.getByTestId('visit-detail-panel')).toBeVisible({
      timeout: VISIT_MAP_MASCOT_MOVE_MS + 10_000,
    });
  });
});

test.describe.serial('mascotte visite (prefers-reduced-motion)', () => {
  /** @type {{ n3: { zoneId: string, markerAId: string, markerBId: string, entranceId: string } } | null} */
  let seededIds = null;
  let teacherToken = '';
  /** @type {string} */
  let seededSuffix = '';

  test.beforeEach(async ({ page }) => {
    // [#54] beforeEach lourd : budget aligné sur les attentes internes (cf. ci-dessus).
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    seededIds = null;
    teacherToken = '';
    seededSuffix = '';
    if (
      await page
        .getByRole('button', { name: /Déconnexion/ })
        .isVisible({ timeout: 1500 })
        .catch(() => false)
    ) {
      await logoutToAuth(page);
    }
    const student = await loginAsNewStudent(page);
    await dismissProfilePromotionModalIfPresent(page);
    await enableTeacherMode(page);
    const seeded = await seedVisitMascotContent(page);
    teacherToken = seeded.token;
    seededSuffix = seeded.suffix;
    seededIds = { n3: seeded.n3 };
    await disableTeacherMode(page, student);
    await dismissProfilePromotionModalIfPresent(page);
    await clearVisitMascotPositionStorage(page, 'n3');
    await openVisitMap(page);
  });

  test.afterEach(async ({ page }) => {
    if (teacherToken && seededIds) {
      await cleanupVisitMascotContent(page, teacherToken, seededIds);
    }
  });

  test('classe reduced-motion et pas de walking au clic lointain', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    const mascot = stage.locator('.visit-map-mascot');
    await expect(mascot).toHaveClass(/visit-map-mascot--reduced-motion/);
    await clickVisitMapAtPct(page, 88, 50);
    await expect(mascot).not.toHaveClass(/visit-map-mascot--walking/);
  });

  test('ANIM-25 : mouvement réduit — pas d effet place-focus-fx au clic lieu', async ({ page }) => {
    const stage = page.locator('.visit-map-stage');
    await stage
      .getByRole('button', { name: `E2E mascotte B ${seededSuffix}` })
      .click({ force: true });
    await expect(page.getByTestId('place-focus-fx')).toHaveCount(0);
    await expect(page.getByTestId('visit-detail-panel')).toBeVisible({ timeout: 8_000 });
  });
});

test.describe.serial('mascotte visite (sélecteur prof)', () => {
  /** @type {{ n3: { zoneId: string, markerAId: string, markerBId: string, entranceId: string } } | null} */
  let seededIds = null;
  let teacherToken = '';

  test.beforeEach(async ({ page }) => {
    // [#54] beforeEach lourd : budget aligné sur les attentes internes (cf. ci-dessus).
    test.setTimeout(120_000);
    seededIds = null;
    teacherToken = '';
    const student = await loginAsNewStudent(page);
    await dismissProfilePromotionModalIfPresent(page);
    await enableTeacherMode(page);
    const seeded = await seedVisitMascotContent(page);
    teacherToken = seeded.token;
    seededIds = { n3: seeded.n3 };
    await openVisitMap(page);
  });

  test.afterEach(async ({ page }) => {
    if (teacherToken && seededIds) {
      await cleanupVisitMascotContent(page, teacherToken, seededIds);
    }
  });

  /**
   * Depuis que « la mascotte de visite suit le compte » (CHANGELOG), le studio et le plan ont
   * **deux sources distinctes** : le sélecteur du studio est étiqueté « Choisir la mascotte à
   * prévisualiser » et n'écrit que le stockage local, que le plan d'un compte connecté ne lit
   * plus. La spec vérifiait l'inverse — qu'un choix au studio déteignait sur le plan — et
   * échouait donc sur une promesse volontairement retirée. Elle couvre maintenant les deux
   * mécanismes séparément.
   */
  test('studio Packs mascotte : le sélecteur pilote l’aperçu', async ({ page }) => {
    const openStudioPreview = async () => {
      await page.getByRole('button', { name: /Packs mascotte/i }).click();
      await expect(page.locator('.visit-mascot-pack-manager')).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: 'Nouveau brouillon' }).click();
      await expect(page.getByRole('tab', { name: 'Édition guidée' })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole('tab', { name: 'Aperçu global' }).click();
    };
    await openStudioPreview();
    const picker = page.locator('.visit-mascot-pack-manager .visit-mascot-picker select');
    await expect(picker).toBeVisible({ timeout: 15_000 });

    const CATALOGUE = [
      ['sprout-rive', 'sprout'],
      ['scrap-rive', 'scrap'],
      ['olu-spritesheet', 'olu'],
      ['tan-bird-spritesheet', 'tanBird'],
      ['fox-backpack-spritesheet', 'backpackFox'],
      ['renard2-cut-spritesheet', 'backpackFox2'],
    ];
    for (const [id] of CATALOGUE) {
      await expect(picker.locator(`option[value="${id}"]`)).toHaveCount(1);
    }

    const previewRoot = page.locator('.visit-mascot-pack-manager .visit-mascot-preview-card');
    for (const [id, shape] of CATALOGUE) {
      await picker.selectOption(id);
      await expect
        .poll(async () =>
          previewRoot
            .locator('.visit-mascot-preview-body [data-mascot-id]')
            .first()
            .getAttribute('data-mascot-id'),
        )
        .toBe(id);
      await expect
        .poll(async () =>
          previewRoot
            .locator('.visit-mascot-preview-body [data-mascot-shape]')
            .first()
            .getAttribute('data-mascot-shape'),
        )
        .toBe(shape);
    }

    // Le dernier sélectionné est découpé en images : le rendu doit changer de moteur.
    await expect
      .poll(async () =>
        previewRoot
          .locator('.visit-mascot-preview-body [data-renderer]')
          .first()
          .getAttribute('data-renderer'),
      )
      .toBe('sprite-cut');

    await expect(previewRoot.getByRole('button', { name: /Course/i })).toBeVisible();
    await expect(previewRoot.getByRole('button', { name: /Inspecte/i })).toBeVisible();
    await expect(previewRoot.getByRole('button', { name: /Lit la carte/i })).toBeVisible();
    await expect(previewRoot.getByRole('button', { name: /Célèbre/i })).toBeVisible();

    await previewRoot.getByRole('button', { name: /Course/i }).click();
    await expect
      .poll(async () =>
        previewRoot
          .locator('.visit-mascot-preview-body [data-mascot-state]')
          .first()
          .getAttribute('data-mascot-state'),
      )
      .toBe('running');
    await previewRoot.getByRole('button', { name: /Inspecte/i }).click();
    await expect
      .poll(async () =>
        previewRoot
          .locator('.visit-mascot-preview-body [data-mascot-state]')
          .first()
          .getAttribute('data-mascot-state'),
      )
      .toBe('inspect');
  });

  test('plan de visite : le sélecteur du plan change bien la mascotte affichée', async ({
    page,
  }) => {
    const stage = page.locator('.visit-map-stage');
    await expect(stage).toBeVisible({ timeout: 30_000 });

    const chooseOnPlan = async (label) => {
      await page.getByTestId('visit-mascot-picker').click();
      const menu = page.getByRole('menu', { name: 'Mascottes disponibles' });
      await expect(menu).toBeVisible({ timeout: 10_000 });
      await menu.getByRole('menuitemradio', { name: label }).click();
    };

    const first = await stage.locator('[data-mascot-id]').first().getAttribute('data-mascot-id');
    await chooseOnPlan(/Olu/i);
    await expect
      .poll(async () => stage.locator('[data-mascot-id]').first().getAttribute('data-mascot-id'))
      .toBe('olu-spritesheet');
    await expect
      .poll(async () =>
        stage.locator('[data-mascot-shape]').first().getAttribute('data-mascot-shape'),
      )
      .toBe('olu');
    expect(first).not.toBe('olu-spritesheet');

    // Un second choix : le plan suit, et le moteur de rendu change avec la mascotte.
    await chooseOnPlan(/Renard 2/i);
    await expect
      .poll(async () => stage.locator('[data-mascot-id]').first().getAttribute('data-mascot-id'))
      .toBe('renard2-cut-spritesheet');
    await expect
      .poll(async () => stage.locator('[data-renderer]').first().getAttribute('data-renderer'))
      .toBe('sprite-cut');
  });
});

test.describe('pack mascotte serveur (GUI)', () => {
  test('ouvre le studio depuis l’onglet Packs mascotte (prof)', async ({ page }) => {
    const student = await loginAsNewStudent(page);
    await dismissProfilePromotionModalIfPresent(page);
    await enableTeacherMode(page);
    await seedVisitMascotContent(page);
    await page.getByRole('button', { name: /Packs mascotte/i }).click();
    await expect(page.locator('.visit-mascot-pack-manager')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Packs mascotte (visite)' })).toBeVisible();
  });

  test('brouillon mascotte: upload + assignation + save + publish + usage en visite', async ({
    page,
  }) => {
    const student = await loginAsNewStudent(page);
    await dismissProfilePromotionModalIfPresent(page);
    await enableTeacherMode(page);
    await seedVisitMascotContent(page);

    await page.getByRole('button', { name: /Packs mascotte/i }).click();
    await expect(page.locator('.visit-mascot-pack-manager')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Nouveau brouillon' }).click();

    await expect(
      page
        .locator(
          '.visit-mascot-pack-manager aside button[aria-label^="Ouvrir le pack"][aria-pressed="true"]',
        )
        .first(),
    ).toBeVisible({ timeout: 20_000 });
    const packLabel = `Pack e2e ${Date.now()}`;
    await page.getByPlaceholder('Nom du pack').fill(packLabel);

    const uploadInput = page.locator('.mascot-pack-wysiwyg__library input[type="file"]').first();
    const uploadName = `idle-${Date.now()}.png`;
    await uploadInput.setInputFiles({
      name: uploadName,
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_B64, 'base64'),
    });
    const mediaThumb = page.locator('.mascot-pack-wysiwyg__asset-thumb').first();
    await expect(mediaThumb).toBeVisible({ timeout: 15_000 });
    await mediaThumb.click();

    const walkingState = page
      .locator('.mascot-pack-wysiwyg__state')
      .filter({ hasText: '(walking)' })
      .first();
    await expect(walkingState).toBeVisible({ timeout: 15_000 });
    const walkingToggle = walkingState.locator('summary input[type="checkbox"]');
    await walkingToggle.check();
    await walkingState.getByLabel('URLs absolues (srcs) — dev / blob').check();
    await walkingState.getByRole('button', { name: '+ URL' }).click();
    const srcField = walkingState.getByPlaceholder('https://… ou blob:…').first();
    const srcUrl = `data:image/png;base64,${TINY_PNG_B64}`;
    await srcField.fill(srcUrl);

    await page.getByRole('button', { name: 'Enregistrer sur le serveur' }).click();
    await page.getByRole('button', { name: 'Publier', exact: true }).click();

    await expect
      .poll(
        async () => {
          const contentByMap = {};
          for (const mapId of ['foret', 'n3']) {
            const res = await page.request.get(`/api/visit/content?map_id=${mapId}`);
            if (!res.ok()) return false;
            contentByMap[mapId] = await res.json();
          }
          const allPublished = ['foret', 'n3'].flatMap((mapId) =>
            Array.isArray(contentByMap[mapId]?.mascot_catalog)
              ? contentByMap[mapId].mascot_catalog
              : [],
          );
          return allPublished.some((p) => p.label === packLabel);
        },
        { timeout: 20_000, intervals: [500, 1000, 1500, 2000] },
      )
      .toBeTruthy();

    const contentByMap = {};
    for (const mapId of ['foret', 'n3']) {
      const res = await page.request.get(`/api/visit/content?map_id=${mapId}`);
      expect(res.ok()).toBeTruthy();
      contentByMap[mapId] = await res.json();
    }
    const allPublished = ['foret', 'n3'].flatMap((mapId) =>
      Array.isArray(contentByMap[mapId]?.mascot_catalog) ? contentByMap[mapId].mascot_catalog : [],
    );
    const publishedPack = allPublished.find((p) => p.label === packLabel);
    expect(!!publishedPack).toBeTruthy();
    const catalogId = String(publishedPack?.catalog_id || '');
    expect(catalogId.startsWith('srv-')).toBeTruthy();

    await page.getByRole('tab', { name: 'Aperçu global' }).click();
    const studioPicker = page
      .locator('.visit-mascot-pack-manager .visit-mascot-picker select')
      .first();
    await expect(studioPicker).toBeVisible({ timeout: 20_000 });
    await studioPicker.selectOption(catalogId);
    await expect
      .poll(async () =>
        page
          .locator('.visit-mascot-pack-manager .visit-mascot-preview-body [data-mascot-id]')
          .first()
          .getAttribute('data-mascot-id'),
      )
      .toBe(catalogId);

    await page.getByRole('button', { name: 'Visite', exact: true }).click();
    const visitPicker = page.getByTestId('visit-mascot-picker').first();
    await expect(visitPicker).toBeVisible({ timeout: 20_000 });
    await visitPicker.click();
    const visitOption = packLabel
      ? page.getByRole('menuitemradio', { name: packLabel })
      : page.locator('.visit-mascot-picker__option').first();
    if ((await visitOption.count()) > 0) {
      await visitOption.click();
      await expect
        .poll(async () =>
          page.locator('.visit-map-stage [data-mascot-id]').first().getAttribute('data-mascot-id'),
        )
        .toBe(catalogId);
    }
  });
});
