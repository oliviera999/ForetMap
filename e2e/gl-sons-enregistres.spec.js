const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Les sons enregistrés (30/12/2026) dans un vrai navigateur : les fichiers se chargent au premier
// toucher, se décodent, et jouent au bon moment. Un espion note chaque source lancée ; un
// enregistrement se reconnaît à sa durée (le bruit calculé dure 1 s, une note est un oscillateur).

const GL = { 'X-Foretmap-Product': 'gl' };

function espionner() {
  localStorage.setItem('gl_intro_seen', '1');
  window.__sons = [];
  const noter = (quoi) => window.__sons.push({ quoi, a: performance.now() });
  const source = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function start(...args) {
    noter(this.buffer.duration === 1 ? 'bruit' : this.buffer.duration.toFixed(1));
    return source.apply(this, args);
  };
  const note = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function start(...args) {
    noter('note');
    return note.apply(this, args);
  };
  // Le moment où des cubes posés sont à l'écran.
  new MutationObserver(() => {
    const roule = document.querySelector('.gl-dice-cube.is-rolling');
    if (roule) window.__roule = performance.now();
  }).observe(document, { subtree: true, childList: true, attributes: true });
}

test('G&L — les sons enregistrés jouent sur la tablette, les dés quand ils se posent', async ({
  browser,
  request,
}) => {
  test.setTimeout(150_000);
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
  const gameId = Number(ctx.game.id);
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  const poster = async (path, data = {}) => {
    const res = await request.post(`/api/gl/games/${gameId}${path}`, { headers: prof, data });
    expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
  };
  const leve = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
    headers: prof,
    data: { value: true },
  });
  expect(leve.ok()).toBeTruthy();
  const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
    headers: prof,
    data: { profil: 'complet', overrides: { surface: 'tablette' } },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();
  await poster('/tenir/tour/ouvrir');
  await poster('/tenir/tour/phase', { phase: 'jeu' });
  const gnomes = ctx.teams.find((t) => t.type === 'gnome');
  const lien = await (
    await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
  ).json();
  const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');

  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const page = await context.newPage();
  const lus = [];
  page.on('response', (r) => {
    if (r.url().includes('/gl/sons/')) lus.push(r.status());
  });
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(espionner);
  await servirPlateau(page);
  try {
    await page.goto(`/?classe=${encodeURIComponent(jeton)}`);
    await page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
    await expect(page.getByTestId('gl-class-link-attente')).toBeVisible();
    await poster('/tenir/sessions/accepter-tout');
    await expect(page.getByTestId('gl-team-session')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('gl-tenir-plateau')).toBeVisible({ timeout: 20_000 });
    // Le premier toucher charge les quatorze fichiers, sans rien jouer.
    await page.mouse.click(4, 400);
    await expect.poll(() => lus.length, { timeout: 15_000 }).toBe(14);
    expect(new Set(lus)).toEqual(new Set([200]));
    await page.waitForTimeout(800);

    const evenement = async (type, payload) => {
      await page.evaluate(() => {
        window.__sons.length = 0;
      });
      await db.execute(
        `INSERT INTO gl_game_events (game_id, team_id, actor_type, actor_id, event_type, payload_json, created_at)
         VALUES (?, ?, 'system', NULL, ?, ?, NOW())`,
        [gameId, Number(gnomes.id), type, JSON.stringify(payload)],
      );
      // Le sablier du prof change : la tablette relit la partie (temps réel).
      const res = await request.put(`/api/gl/games/${gameId}/tenir/sablier`, {
        headers: prof,
        data: { secondes: 120 },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    };
    const joues = () => page.evaluate(() => window.__sons.map((s) => s.quoi));
    const attendus = (liste) => expect.poll(joues, { timeout: 45_000 }).toEqual(liste);

    await evenement('dice_roll', { mode: 'serveur', serverRoll: true, faces: [3, 4], total: 7 });
    await attendus(['0.4']);
    // Les cubes ont fini de rouler quand le bois sonne.
    const ecart = await page.evaluate(() => window.__sons[0].a - window.__roule);
    expect(ecart).toBeGreaterThan(300);
    await evenement('fouille', {});
    await attendus(['2.0']);
    await evenement('spell_cast', { spellCode: 'SL037', teamId: Number(gnomes.id) });
    await attendus(['1.5']);
    await evenement('page_trouvee', { rang: 3 });
    await attendus(['0.6', 'note']);
    // Un sort sans objet garde le son commun, calculé.
    await evenement('spell_cast', { spellCode: 'SL027', teamId: Number(gnomes.id) });
    await expect.poll(joues, { timeout: 45_000 }).toContain('note');
    expect((await joues()).filter((q) => q !== 'note' && q !== 'bruit')).toEqual([]);
  } finally {
    await context.close();
  }
});
