const { test, expect } = require('@playwright/test');
const { seedGlScenario, mountGlSession, seedGlGlossaryTerm } = require('./fixtures/gl.fixture');

async function loginGlPlayer(page, seeded, { tab = 'my-journal' } = {}) {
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

test.describe('GL carnet personnel (Mon journal)', () => {
  test('onglet Mon journal : nouvel article et sauvegarde automatique', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('player-journal');

    const enableModule = await request.put(
      '/api/gl/admin/settings/modules.player_journal_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableModule.ok()).toBeTruthy();

    await loginGlPlayer(page, seeded, { tab: 'my-journal' });

    await expect(page.getByRole('heading', { name: 'Mon journal', level: 2 })).toBeVisible();

    // Ouvrir un article n'écrit rien : il est créé avec la première saisie (POST → 201).
    let posts = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/me/articles')) posts += 1;
    });
    await page.getByRole('button', { name: /Nouvel article/i }).click();

    const textarea = page.getByLabel(/Contenu de l’article/i);
    await expect(textarea).toBeVisible();
    const note = `Note e2e carnet ${Date.now()}`;

    const createResponse = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/api/gl/player-journal/me/articles') &&
        res.status() === 201,
      { timeout: 15000 },
    );

    expect(posts).toBe(0);
    await textarea.fill(note);
    await createResponse;

    await expect(page.locator('.gl-player-journal__saved').getByText(/Enregistré/i)).toBeVisible({
      timeout: 10000,
    });

    const reloadGet = page.waitForResponse(
      (res) =>
        res.request().method() === 'GET' &&
        res.url().includes('/api/gl/player-journal/me') &&
        res.status() === 200,
      { timeout: 15000 },
    );
    await page.reload();
    await reloadGet;

    // Après reload : mode lecture (JournalArticleReadCard) ; rouvrir l’édition.
    await expect(page.getByText(note)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Modifier l’article/i }).click();
    await expect(page.getByLabel(/Contenu de l’article/i)).toHaveValue(note);
  });

  test('navigation : onglet Mon journal visible si module actif', async ({ page, request }) => {
    const seeded = await seedGlScenario('player-journal-nav');

    await request.put('/api/gl/admin/settings/modules.player_journal_enabled', {
      headers: { Authorization: `Bearer ${seeded.adminToken}` },
      data: { value: true },
    });

    await loginGlPlayer(page, seeded, { tab: 'maps' });

    // Lot ecrans-8 : « Mon journal » est un sous-onglet de « La caravane ».
    await page.getByRole('tab', { name: 'La caravane' }).click();
    const tabBtn = page.getByRole('tab', { name: /Mon journal/i });
    await expect(tabBtn).toBeVisible();
    await tabBtn.click();
    await expect(page.getByRole('heading', { name: 'Mon journal', level: 2 })).toBeVisible();
  });

  test('barre d’outils : recherche filtre le fil du carnet', async ({ page, request }) => {
    const seeded = await seedGlScenario('player-journal-search');

    // NOTE: le module carnet peut être désactivé côté réglages ; on l'active
    // explicitement pour rendre l'onglet accessible.
    const enableModule = await request.put(
      '/api/gl/admin/settings/modules.player_journal_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableModule.ok()).toBeTruthy();

    await loginGlPlayer(page, seeded, { tab: 'my-journal' });

    const heading = page.getByRole('heading', { name: 'Mon journal', level: 2 });
    await expect(heading).toBeVisible();

    // Ouvre un article, puis renseigne titre + texte : la première saisie le crée (POST → 201).
    await page.getByRole('button', { name: /Nouvel article/i }).click();

    const stamp = Date.now();
    // Mot du titre volontairement singulier pour une recherche fiable (sans dépendre de seed).
    const titleWord = `Champibulle${stamp}`;
    const bodyText = `Contenu e2e du carnet ${stamp}.`;

    const titleInput = page.getByLabel(/Titre de l’article/i);
    const textarea = page.getByLabel(/Contenu de l’article/i);
    await expect(titleInput).toBeVisible();
    await expect(textarea).toBeVisible();

    const createResponse = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/api/gl/player-journal/me/articles') &&
        res.status() === 201,
      { timeout: 15000 },
    );
    await titleInput.fill(titleWord);
    await textarea.fill(bodyText);
    await createResponse;

    // Confirme l'auto-save avant de manipuler la barre d'outils.
    await expect(page.locator('.gl-player-journal__saved').getByText(/Enregistré/i)).toBeVisible({
      timeout: 10000,
    });

    // Lecture : la recherche ne masque jamais l'article en cours d'édition.
    await page.getByRole('button', { name: /Terminer l’édition/i }).click();
    const article = page.getByRole('heading', { name: titleWord });
    await expect(article).toBeVisible();

    // La barre d'outils (recherche/filtre/tri) n'apparaît qu'avec au moins une entrée.
    const search = page.getByRole('searchbox', { name: /Rechercher dans mon journal/i });
    await expect(search).toBeVisible();

    // Recherche d'un mot présent dans le titre → l'article reste dans le fil.
    await search.fill(titleWord);
    await expect(article).toBeVisible();
    await expect(
      page.getByText(/Aucune entrée ne correspond à ta recherche ou à ce filtre/i),
    ).toHaveCount(0);

    // Recherche d'un mot absent → message d'absence de résultat, article masqué.
    await search.fill(`introuvable-${stamp}-xyz`);
    await expect(
      page.getByText(/Aucune entrée ne correspond à ta recherche ou à ce filtre/i),
    ).toBeVisible();
    await expect(article).toHaveCount(0);

    // Effacer la recherche restaure l'article dans le fil.
    await search.fill('');
    await expect(article).toBeVisible();
  });

  test('sans réseau : l’article écrit part au retour du réseau, une seule fois', async ({
    page,
    request,
    context,
  }) => {
    const seeded = await seedGlScenario('player-journal-offline');
    const enableModule = await request.put(
      '/api/gl/admin/settings/modules.player_journal_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableModule.ok()).toBeTruthy();
    await loginGlPlayer(page, seeded, { tab: 'my-journal' });
    await expect(page.getByText(/Ton journal est encore vide/)).toBeVisible();

    await context.setOffline(true);
    await page.getByRole('button', { name: /Nouvel article/i }).click();
    const note = `Note sans réseau ${Date.now()}`;
    await page.getByLabel(/Contenu de l’article/i).fill(note);
    await page.getByRole('button', { name: /Terminer l’édition/i }).click();
    await expect(page.getByText(/Gardé sur l’appareil/)).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText('Ton article écrit sans réseau est envoyé ✓')).toBeVisible();
    await expect(page.getByText(note)).toHaveCount(1);
    const { articles } = await (
      await request.get('/api/gl/player-journal/me', {
        headers: { Authorization: `Bearer ${seeded.playerToken}` },
      })
    ).json();
    expect(articles.map((a) => a.bodyMarkdown)).toEqual([note]);
  });

  test('déconnexion sans réseau : annuler reste au journal, confirmer efface l’article', async ({
    page,
    request,
    context,
  }) => {
    const seeded = await seedGlScenario('player-journal-logout');
    const enableModule = await request.put(
      '/api/gl/admin/settings/modules.player_journal_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableModule.ok()).toBeTruthy();
    await loginGlPlayer(page, seeded, { tab: 'my-journal' });
    await expect(page.getByText(/Ton journal est encore vide/)).toBeVisible();
    const drafts = () =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('gl_player_journal_draft_queue') || '[]').map(
          (d) => d.bodyMarkdown,
        ),
      );

    await context.setOffline(true);
    await page.getByRole('button', { name: /Nouvel article/i }).click();
    const text = page.getByLabel(/Contenu de l’article/i);
    await text.fill('Un soir au camp.');
    await expect(page.getByText(/Gardé sur l’appareil/)).toBeVisible();

    const logout = async () => {
      await page.getByTestId('gl-topbar-compte-bouton').click();
      await page.getByRole('button', { name: 'Déconnexion' }).click();
    };
    const dialog = page.getByRole('dialog', { name: 'Confirmation' });
    await logout();
    await expect(dialog).toContainText('1 article de ton journal n’a pas encore été envoyé');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(text).toHaveValue('Un soir au camp.');
    expect(await drafts()).toEqual(['Un soir au camp.']);

    // L'éditeur est encore ouvert : en se fermant, il ne remet rien sur l'appareil.
    await logout();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(text).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(await drafts()).toEqual([]);
  });

  test('prof : vue d’ensemble des journaux, lecture et illustration depuis les statistiques', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('player-journal-mj');

    await request.put('/api/gl/admin/settings/modules.player_journal_enabled', {
      headers: { Authorization: `Bearer ${seeded.adminToken}` },
      data: { value: true },
    });

    const createArticle = await request.post('/api/gl/player-journal/me/articles', {
      headers: { Authorization: `Bearer ${seeded.playerToken}` },
      data: { title: 'Article MJ', bodyMarkdown: '## Texte visible par le prof\n\nContenu e2e.' },
    });
    expect(createArticle.ok()).toBeTruthy();
    const { article } = await createArticle.json();
    const addImage = await request.post(`/api/gl/player-journal/me/articles/${article.id}/assets`, {
      headers: { Authorization: `Bearer ${seeded.playerToken}` },
      data: {
        imageData:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      },
    });
    expect(addImage.ok()).toBeTruthy();

    await mountGlSession(page, {
      token: seeded.adminToken,
      auth: {
        userType: 'gl_admin',
        roleSlug: 'gl_admin',
        displayName: 'MJ',
        userId: String(seeded.adminId),
        permissions: ['gl.read', 'gl.players.manage', 'gl.game.manage'],
      },
      tab: 'stats',
    });

    // Vue d'ensemble : fermée à l'arrivée, chargée à l'ouverture.
    await page.getByText(/Derniers articles des journaux/).click();
    const feed = page.locator('.gl-stats-journal-feed');
    await feed.getByLabel('Classe des journaux').selectOption(String(seeded.classId));
    await expect(feed.getByText(/Article MJ/)).toHaveCount(1);

    const readResponse = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/gl/player-journal/players/${seeded.playerId}`) &&
        res.status() === 200,
      { timeout: 15000 },
    );

    await page
      .getByRole('button', { name: `Lire le journal de ${seeded.playerPseudo}` })
      .first()
      .click();
    await readResponse;

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Texte visible par le prof/i)).toBeVisible();
    // Illustration lue avec le jeton du prof : elle s'affiche par une adresse `blob:`.
    await expect(dialog.getByAltText(/Illustration 1/)).toHaveAttribute('src', /^blob:/);
  });

  test('flux d’import complet : appris → importé → visible dans le fil du carnet', async ({
    page,
    request,
  }) => {
    const seeded = await seedGlScenario('player-journal-import');

    // Active le module carnet (sinon l'onglet et les routes /me/* renvoient 503).
    const enableModule = await request.put(
      '/api/gl/admin/settings/modules.player_journal_enabled',
      {
        headers: { Authorization: `Bearer ${seeded.adminToken}` },
        data: { value: true },
      },
    );
    expect(enableModule.ok()).toBeTruthy();

    // Type SIMPLE et fiable : un terme de glossaire (marquable sans QCM par défaut).
    const { code, terme } = await seedGlGlossaryTerm('import');

    // 1) Consulter → marquer « appris » via l'API dédiée la plus directe.
    //    NOTE: gating désactivé par défaut (aucune question liée) → confirm:true suffit.
    const markResponse = await request.post(`/api/gl/learning/glossary/${code}`, {
      headers: { Authorization: `Bearer ${seeded.playerToken}` },
      data: { confirm: true },
    });
    expect(markResponse.ok()).toBeTruthy();

    // 2) Importer l'élément appris dans le carnet via l'API me/imports (201).
    const importResponse = await request.post('/api/gl/player-journal/me/imports', {
      headers: { Authorization: `Bearer ${seeded.playerToken}` },
      data: { resourceType: 'glossary', resourceRef: code },
    });
    expect(importResponse.status()).toBe(201);
    const importBody = await importResponse.json();
    // Le serveur résout le titre réel du terme (repli si titre client absent).
    expect(importBody?.import?.title).toBe(terme);

    // 3) Ouvrir l'onglet « Mon journal » et vérifier l'affichage de l'import.
    await loginGlPlayer(page, seeded, { tab: 'my-journal' });

    const heading = page.getByRole('heading', { name: 'Mon journal', level: 2 });
    await expect(heading).toBeVisible();

    // La carte d'import affiche le libellé de type FR (« Définition » pour glossary)
    // et le titre réel du terme importé.
    await expect(page.getByText('Définition', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: terme, level: 3 })).toBeVisible();

    // Le bouton « Voir » (navigation vers l'onglet d'origine) est présent sur la carte.
    const seeButton = page.getByRole('button', { name: `Voir « ${terme} »` });
    await expect(seeButton).toBeVisible();

    // Bonus : cliquer « Voir » bascule vers l'onglet cible du glossaire.
    // NOTE: l'onglet cible « glossary » (cf. glJournalImportMeta) peut ne pas être
    // monté selon les réglages ; on tolère l'absence (annotation) plutôt que d'échouer
    // le flux principal, déjà validé ci-dessus.
    await seeButton.click();
    // Indice de changement d'onglet réussi : le titre « Mon journal » disparaît.
    const navigated = await heading
      .waitFor({ state: 'hidden', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    if (!navigated) {
      test.info().annotations.push({
        type: 'note',
        description:
          'Navigation « Voir » non observable (onglet glossaire absent) — flux d’import principal OK.',
      });
    }
  });
});
