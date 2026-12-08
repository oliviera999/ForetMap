// Lot contenu-3 (chantier G&L « décisions ») : page Histoire lue par une question.
// Figures légendées (scènes d'essai : fausses clés servies par interception, aucune image n'est
// versionnée), avertissement visible, mauvaise réponse (« Pas encore », piste, heure), délai
// écoulé (horloge simulée côté page, verrou expiré côté base), autre question, « Histoire lue ✓ ».
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { execute, queryOne } = require('../database');
const { seedGlScenario, mountGlSession } = require('./fixtures/gl.fixture');

const DATA = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'data', 'gl', 'histoire', 'histoire-chapitres.json'),
    'utf8',
  ),
);
const CAPTURES = path.join(__dirname, '..', 'docs', 'captures', 'gl-decisions', 'contenu-3');
const LETTERS = ['a', 'b', 'c', 'd', 'e'];

/** Scènes d'essai : toutes celles que citent les récits (portrait pour les aurores). */
function fakeKeys() {
  const keys = {};
  for (const c of DATA.chapitres) {
    for (const m of c.story_markdown.matchAll(/\]\(scene:([a-z0-9-]+)\)/g)) {
      const name = m[1];
      const n = name.startsWith('toundra-') ? 5 : c.plateau;
      keys[`recit_0${n}-chap${n}_${name}`] = { relativePath: `media-library/essai/${name}.svg` };
    }
  }
  return keys;
}

function fakeSvg(name) {
  const portrait = name === 'toundra-hiver-aurores';
  const [w, h] = portrait ? [768, 1152] : [1536, 1024];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#c9d8b6"/><text x="50%" y="50%" font-size="64" text-anchor="middle" fill="#3b4a2f">${name}</text></svg>`;
}

async function routeFakeMedia(page) {
  const keys = fakeKeys();
  await page.route('**/uploads/media-library/_keys.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(keys) }),
  );
  await page.route('**/uploads/media-library/essai/*.svg', (route) => {
    const name = path.basename(new URL(route.request().url()).pathname, '.svg');
    return route.fulfill({ contentType: 'image/svg+xml', body: fakeSvg(name) });
  });
}

async function useChapter(seeded, plateau) {
  const chapitre = DATA.chapitres.find((c) => c.plateau === plateau);
  const slug = `e2e-histoire-${plateau}-${Date.now()}`;
  await execute(
    `INSERT INTO gl_chapters (slug, title, plateau_number, story_markdown, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, 900, NOW(), NOW())`,
    [slug, `Histoire e2e ${plateau}`, plateau, chapitre.story_markdown],
  );
  const row = await queryOne('SELECT id FROM gl_chapters WHERE slug = ?', [slug]);
  await execute('UPDATE gl_games SET chapter_id = ? WHERE id = ?', [row.id, seeded.gameId]);
  return row.id;
}

async function setGating(request, adminToken, value) {
  const res = await request.put('/api/gl/admin/settings/gating.enabled', {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { value },
  });
  expect(res.ok()).toBeTruthy();
}

/**
 * Délai de la fiche en « Tenir à deux » : quand la mouture est active, il prime sur
 * `gating.retry_cooldown_hours` (`getGlGatingSiteSettings`). 3600 s = l'heure de la décision.
 */
async function setTenirDelay(request, adminToken, seconds) {
  const res = await request.put('/api/gl/admin/settings/gameplay.tenir_delai_fiche_secondes', {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { value: seconds },
  });
  expect(res.ok()).toBeTruthy();
}

/**
 * Le récit est un sous-onglet du carnet, soumis au module `journalEnabled` : la spec l'allume
 * elle-même au lieu de dépendre de ce qu'un autre test a laissé sur la base (audit 01/12 T2).
 */
let journalAvant = null;
async function setJournalModule(request, adminToken, value) {
  if (journalAvant === null) {
    const cfg = await request.get('/api/gl/auth/config');
    expect(cfg.ok()).toBeTruthy();
    journalAvant = (await cfg.json())?.modules?.journalEnabled !== false;
  }
  const res = await request.put('/api/gl/admin/settings/modules.journal_enabled', {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { value },
  });
  expect(res.ok()).toBeTruthy();
}

async function loginPlayer(page, seeded) {
  await mountGlSession(page, {
    token: seeded.playerToken,
    auth: {
      userType: 'gl_player',
      roleSlug: 'gl_player',
      displayName: seeded.playerPseudo,
      userId: String(seeded.playerId),
      teamId: seeded.teamId,
    },
    tab: 'history',
  });
}

/** Question affichée → { question du JSON, texte du bon choix, texte d'un mauvais choix }. */
async function readQuestion(page) {
  const text = (await page.locator('.learning-gating-quiz__question').innerText()).trim();
  const q = DATA.questions.find((x) => x.question === text);
  expect(q, `question inconnue : ${text}`).toBeTruthy();
  const good = q.reponse_correcte.toLowerCase();
  const bad = LETTERS.find((l) => l !== good);
  return { q, goodText: q[`choix_${good}`], badText: q[`choix_${bad}`], badLetter: bad };
}

async function choose(page, choiceText) {
  await page
    .locator('.learning-gating-quiz__choices label', { hasText: choiceText })
    .first()
    .click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
}

const createdChapters = [];
let seeded = null;

test.describe('G&L — page Histoire « Marquer comme lu »', () => {
  test.beforeAll(async () => {
    fs.mkdirSync(CAPTURES, { recursive: true });
  });

  test.afterAll(async ({ request }) => {
    if (seeded) await setGating(request, seeded.adminToken, false);
    if (seeded) await setTenirDelay(request, seeded.adminToken, 0);
    if (seeded && journalAvant !== null) {
      await setJournalModule(request, seeded.adminToken, journalAvant);
    }
    if (seeded) {
      const first = await queryOne('SELECT id FROM gl_chapters ORDER BY order_index, id LIMIT 1');
      await execute('UPDATE gl_games SET chapter_id = ? WHERE id = ?', [first.id, seeded.gameId]);
    }
    for (const id of createdChapters) await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
  });

  test('élève : figures, avertissement, erreur annoncée, autre question après le délai', async ({
    page,
    request,
  }) => {
    seeded = await seedGlScenario('histoire');
    createdChapters.push(await useChapter(seeded, 1));
    await setJournalModule(request, seeded.adminToken, true);
    await setGating(request, seeded.adminToken, true);
    await setTenirDelay(request, seeded.adminToken, 3600);
    await routeFakeMedia(page);
    await page.clock.install();
    await page.setViewportSize({ width: 1024, height: 768 });
    await loginPlayer(page, seeded);

    const article = page.locator('article.gl-history');
    await expect(article.locator('figure.gl-history__figure').first()).toBeVisible({
      timeout: 20000,
    });
    await expect(article.locator('figcaption').first()).toHaveText(
      "Le point d'eau tari, au cœur de la jungle.",
    );
    const warning = page.getByTestId('learning-gating-warning');
    await expect(warning).toHaveText(
      '1 question sur ce que tu viens de lire. Si tu te trompes, tu pourras réessayer dans 1 heure.',
    );
    await page.screenshot({ path: path.join(CAPTURES, 'histoire-p1-1024.png') });
    await warning.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAPTURES, 'avertissement-sous-le-bouton.png') });

    // Mauvaise réponse : « Pas encore », la piste, l'heure.
    await page.getByRole('button', { name: /Marquer comme lu/ }).click();
    await page.getByRole('button', { name: 'Commencer' }).click();
    const first = await readQuestion(page);
    await choose(page, first.badText);
    const feedback = page.locator('.learning-gating-quiz__feedback--ko');
    await expect(page.locator('.learning-gating-quiz__verdict')).toHaveText('Pas encore.');
    await expect(feedback).toContainText(first.q[`feedback_${first.badLetter}`]);
    await expect(page.locator('.learning-gating-quiz__cooldown')).toHaveText(
      /^Relis le texte : tu pourras réessayer à \d{1,2} h \d{2}\.$/,
    );
    await page.screenshot({ path: path.join(CAPTURES, 'apres-une-mauvaise-reponse.png') });
    await page.getByRole('button', { name: 'Fermer' }).last().click();

    // Pendant le délai : la ligne remplace le bouton.
    await expect(page.getByTestId('learning-gating-locked')).toHaveText(
      /^Pas encore validé\. Tu pourras réessayer à \d{1,2} h \d{2}\.$/,
    );
    await expect(page.getByRole('button', { name: /Marquer comme lu/ })).toHaveCount(0);
    await page.screenshot({ path: path.join(CAPTURES, 'pendant-le-delai.png') });

    // Une heure plus tard : verrou expiré en base, horloge de la page avancée.
    await execute(
      `UPDATE gl_resource_gating_cooldowns
          SET locked_until = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)
        WHERE reader_user_type = 'gl_player' AND reader_user_id = ?
          AND resource_type = 'chapter_story' AND resource_ref = '1'`,
      [String(seeded.playerId)],
    );
    await page.clock.fastForward('01:01:00');
    const button = page.getByRole('button', { name: /Marquer comme lu/ });
    await expect(button).toBeVisible({ timeout: 15000 });
    await button.click();
    await page.getByRole('button', { name: 'Commencer' }).click();
    const second = await readQuestion(page);
    expect(second.q.question_code).not.toBe(first.q.question_code);
    await choose(page, second.goodText);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.getByText('Histoire lue ✓')).toBeVisible({ timeout: 15000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(CAPTURES, 'histoire-p1-390.png') });
  });

  test('plateau 4 : scènes de la toundra citées, figures côte à côte', async ({
    page,
    request,
  }) => {
    seeded = seeded || (await seedGlScenario('histoire-p4'));
    createdChapters.push(await useChapter(seeded, 4));
    await setJournalModule(request, seeded.adminToken, true);
    await setGating(request, seeded.adminToken, true);
    await routeFakeMedia(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await loginPlayer(page, seeded);
    const article = page.locator('article.gl-history');
    await expect(
      article.locator('img[data-scene-key="recit_05-chap5_toundra-hiver-aurores"]'),
    ).toBeVisible({
      timeout: 20000,
    });
    await expect(article.locator('.gl-history__figures').first()).toBeVisible();
    await expect(page.getByText('Images du chapitre')).toHaveCount(0);
    await page.screenshot({ path: path.join(CAPTURES, 'histoire-p4-1024.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(CAPTURES, 'histoire-p4-390.png') });
  });
});
