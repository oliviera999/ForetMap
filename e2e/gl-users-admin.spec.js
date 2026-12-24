const { test, expect } = require('@playwright/test');
const { seedGlScenario, mountGlSession } = require('./fixtures/gl.fixture');
const { signAuthToken } = require('../middleware/requireTeacher');
const { execute } = require('../database');

/**
 * T8 (audit G&L du 03/12) : la liste des joueurs n'est pas bornée et la base e2e en accumule
 * des milliers après `npm test` ; « Voir comme » sur la liste complète prenait 16 s. On filtre
 * l'écran sur la classe du scénario avant de cliquer (6 s sur 3 000 joueurs). Locator CSS et
 * non `getByLabel` : calculer les noms accessibles de 3 000 lignes coûte près d'une minute.
 */
async function filtrerSurClasse(page, classId) {
  const select = page
    .locator('label.gl-field')
    .filter({ hasText: 'Filtrer par classe' })
    .locator('select');
  const filtered = page.waitForResponse(
    (r) =>
      r.url().includes('/api/gl/admin/players?') &&
      r.url().includes(`classId=${classId}`) &&
      r.request().method() === 'GET',
    { timeout: 30_000 },
  );
  // On n'attend pas la ligne du joueur dans la liste complète (plus de 15 s sur 3 000 joueurs
  // en charge) : seulement que la classe du scénario soit proposée dans le filtre.
  await expect(select.locator(`option[value="${classId}"]`)).toBeAttached({ timeout: 30_000 });
  await select.selectOption(String(classId), { timeout: 15_000 });
  expect((await filtered).ok()).toBeTruthy();
}

/**
 * T8, suite : avant même de pouvoir filtrer, l'écran charge la liste complète (classes et joueurs
 * ensemble), ce qui dépasse parfois 30 s sur une base de 3 000 joueurs. Côté test seulement, la
 * requête non filtrée du premier chargement est bornée à la classe du scénario. La route et
 * l'écran ne changent pas (décision du 1er décembre : e2e seul).
 */
async function bornerLaListeDesJoueurs(page, classId) {
  await page.route(
    (url) => url.pathname === '/api/gl/admin/players' && !url.searchParams.has('classId'),
    (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('classId', String(classId));
      return route.continue({ url: url.toString() });
    },
  );
}

test.describe('GL users admin flow', () => {
  test('MJ gère classes, joueurs, équipes et affectations', async ({ request, page }) => {
    const seeded = await seedGlScenario('users-admin');
    const adminManageToken = await signAuthToken({
      product: 'gl',
      userType: 'gl_admin',
      userId: String(seeded.adminId),
      roleSlug: 'gl_admin',
      permissions: [
        'gl.read',
        'gl.players.manage',
        'gl.game.manage',
        'gl.team.manage',
        'gl.event.emit',
      ],
    });

    await page.setExtraHTTPHeaders({ 'X-Foretmap-Product': 'gl' });
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    const classRes = await request.post('/api/gl/admin/classes', {
      headers: { Authorization: `Bearer ${adminManageToken}` },
      data: { name: `Classe UI ${Date.now()}`, school: 'Lyautey' },
    });
    expect(classRes.status()).toBe(201);
    const createdClass = await classRes.json();

    const playerRes = await request.post('/api/gl/admin/players', {
      headers: { Authorization: `Bearer ${adminManageToken}` },
      data: {
        classId: createdClass.id,
        firstName: 'Amina',
        lastName: 'Test',
        pseudo: `ui-player-${Date.now()}`,
        password: '12345678',
      },
    });
    expect(playerRes.status()).toBe(201);
    const createdPlayer = await playerRes.json();

    const chaptersRes = await request.get('/api/gl/chapters', {
      headers: { Authorization: `Bearer ${adminManageToken}` },
    });
    expect(chaptersRes.status()).toBe(200);
    const chapters = await chaptersRes.json();
    expect(chapters.length).toBeGreaterThan(0);

    const gameRes = await request.post('/api/gl/games', {
      headers: { Authorization: `Bearer ${adminManageToken}` },
      data: {
        classId: createdClass.id,
        chapterId: Number(chapters[0].id),
        name: 'Partie UI admin',
      },
    });
    expect(gameRes.status()).toBe(201);
    const game = await gameRes.json();
    const gameId = Number(game?.game?.id || 0);
    expect(gameId).toBeGreaterThan(0);

    const teamRes = await request.post(`/api/gl/games/${gameId}/teams`, {
      headers: { Authorization: `Bearer ${adminManageToken}` },
      data: {
        name: 'Equipe Admin UI',
        type: 'gnome',
        color: '#22c55e',
      },
    });
    expect(teamRes.status()).toBe(201);
    const team = await teamRes.json();

    const assignRes = await request.post(`/api/gl/games/${gameId}/roster/assign`, {
      headers: { Authorization: `Bearer ${adminManageToken}` },
      data: { playerId: Number(createdPlayer.id), teamId: Number(team.id) },
    });
    expect(assignRes.status()).toBe(200);

    const rosterRes = await request.get(`/api/gl/games/${gameId}/roster`, {
      headers: { Authorization: `Bearer ${adminManageToken}` },
    });
    expect(rosterRes.status()).toBe(200);
    const roster = await rosterRes.json();
    const found = roster.find((item) => Number(item.id) === Number(createdPlayer.id));
    expect(Number(found?.teamId || 0)).toBe(Number(team.id));
  });

  test('admin GL peut voir comme un joueur puis revenir à son compte', async ({ page }) => {
    const seeded = await seedGlScenario('impersonation');
    await bornerLaListeDesJoueurs(page, seeded.classId);

    await mountGlSession(page, {
      token: seeded.adminToken,
      auth: {
        product: 'gl',
        userType: 'gl_admin',
        userId: String(seeded.adminId),
        roleSlug: 'gl_admin',
        displayName: 'MJ impersonation',
        permissions: [
          'gl.read',
          'gl.players.manage',
          'gl.game.manage',
          'gl.team.manage',
          'gl.event.emit',
          'gl.settings.manage',
        ],
      },
      tab: 'users',
    });

    await expect(page.getByRole('heading', { name: 'Gestion utilisateurs' })).toBeVisible();
    const playersRes = await page.request.get('/api/gl/admin/players', {
      headers: { Authorization: `Bearer ${seeded.adminToken}` },
    });
    expect(playersRes.ok()).toBeTruthy();
    const players = await playersRes.json();
    expect(players.some((row) => row.pseudo === seeded.playerPseudo)).toBeTruthy();

    const playerRow = page
      .locator('tr, .gl-data-card')
      .filter({ hasText: seeded.playerPseudo })
      .first();
    await filtrerSurClasse(page, seeded.classId);
    await playerRow.scrollIntoViewIfNeeded();
    await expect(playerRow).toBeVisible({ timeout: 15_000 });
    const impersonateDone = page.waitForResponse(
      (r) =>
        r.url().includes('/api/gl/auth/admin/impersonate') &&
        r.request().method() === 'POST' &&
        !r.url().includes('/stop'),
      { timeout: 30_000 },
    );
    await playerRow.getByRole('button', { name: 'Voir comme' }).click({ timeout: 15_000 });
    const impersonateResp = await impersonateDone;
    expect(impersonateResp.ok()).toBeTruthy();

    await expect(page.getByText('Prise de contrôle (admin GL)')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Revenir à mon compte admin' })).toBeVisible();

    await page.getByRole('button', { name: 'Revenir à mon compte admin' }).click();
    await expect(page.getByText('Prise de contrôle (admin GL)')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toBeVisible();
  });

  test('MJ GL peut voir comme un joueur puis revenir à son compte MJ', async ({ page }) => {
    const seeded = await seedGlScenario('mj-impersonation');
    await execute('UPDATE gl_admins SET role = ? WHERE id = ?', ['mj', seeded.adminId]);
    const mjToken = await signAuthToken({
      product: 'gl',
      userType: 'gl_admin',
      userId: String(seeded.adminId),
      roleSlug: 'gl_mj',
      permissions: [
        'gl.read',
        'gl.players.manage',
        'gl.game.manage',
        'gl.team.manage',
        'gl.event.emit',
      ],
      displayName: 'MJ impersonation',
    });
    await bornerLaListeDesJoueurs(page, seeded.classId);

    await mountGlSession(page, {
      token: mjToken,
      auth: {
        product: 'gl',
        userType: 'gl_admin',
        userId: String(seeded.adminId),
        roleSlug: 'gl_mj',
        displayName: 'MJ impersonation',
        permissions: [
          'gl.read',
          'gl.players.manage',
          'gl.game.manage',
          'gl.team.manage',
          'gl.event.emit',
        ],
      },
      tab: 'users',
    });

    const playerRow = page
      .locator('tr, .gl-data-card')
      .filter({ hasText: seeded.playerPseudo })
      .first();
    await filtrerSurClasse(page, seeded.classId);
    await playerRow.scrollIntoViewIfNeeded();
    await expect(playerRow).toBeVisible({ timeout: 15_000 });
    const impersonateDone = page.waitForResponse(
      (r) =>
        r.url().includes('/api/gl/auth/admin/impersonate') &&
        r.request().method() === 'POST' &&
        !r.url().includes('/stop'),
      { timeout: 30_000 },
    );
    await playerRow.getByRole('button', { name: 'Voir comme' }).click({ timeout: 15_000 });
    expect((await impersonateDone).ok()).toBeTruthy();

    await expect(page.getByText('Prise de contrôle (MJ GL)')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Revenir à mon compte MJ' }).click();
    await expect(page.getByText('Prise de contrôle (MJ GL)')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toBeVisible();
  });

  test('staff GL peut passer en vue joueur aperçu puis revenir', async ({ page }) => {
    const seeded = await seedGlScenario('player-preview');

    await mountGlSession(page, {
      token: seeded.adminToken,
      auth: {
        product: 'gl',
        userType: 'gl_admin',
        userId: String(seeded.adminId),
        roleSlug: 'gl_admin',
        displayName: 'Admin preview',
        permissions: ['gl.read', 'gl.game.manage'],
      },
      tab: 'maps',
    });

    await page.getByRole('button', { name: 'Passer en vue joueur' }).click();
    await expect(page.getByText('Vue joueur (aperçu)')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Revenir au rôle normal' }).click();
    await expect(page.getByText('Vue joueur (aperçu)')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Console du prof' })).toBeVisible();
  });
});
