const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier G&L « projection », lot mascottes-2 (`DEC-164`) — les vraies mascottes partout.
//
// Avant toute session, la tablette qui ouvre le lien de classe n'a pas le catalogue des
// mascottes : elle montrait les silhouettes de repli. La route d'ouverture sert maintenant l'image
// d'idle de chaque mascotte (pack publié seulement) : le choix de l'équipe et l'attente montrent
// les pions peints ; « Mon sac » aussi, pour l'équipe en cours.
//
// Captures : docs/captures/gl-projection/mascottes-2/{avant,apres}-*.png. Les « avant » rejouent
// l'ancien écran en retirant `mascotImage` des réponses (l'ancien client ne le lisait pas).

const GL = { 'X-Foretmap-Product': 'gl' };
const IMAGES = '/api/visit/mascot-packs/';
const DOSSIER = 'docs/captures/gl-projection/mascottes-2';
const FORMATS = [
  ['tablette-1024x768', { width: 1024, height: 768 }],
  ['tablette-1280x800', { width: 1280, height: 800 }],
  ['telephone-390x844', { width: 390, height: 844 }],
];

/** Pack publié copié d'un pack livré, servi par la route des images comme en prod (`reseau-1`). */
async function packPublie({ modele, label, type }) {
  const source = await db.queryOne(
    'SELECT pack_json FROM visit_mascot_packs WHERE catalog_id = ? LIMIT 1',
    [modele],
  );
  expect(source, `pack livré ${modele}`).toBeTruthy();
  const livre = JSON.parse(source.pack_json);
  const id = crypto.randomUUID();
  const catalogId = `srv-${id}`;
  const dossierSource = path.join(__dirname, '..', 'public', livre.framesBase);
  const dossier = path.join(__dirname, '..', 'uploads', 'visit_mascot_packs', id);
  fs.mkdirSync(dossier, { recursive: true });
  for (const etat of Object.values(livre.stateFrames || {})) {
    for (const f of etat.files || []) {
      fs.copyFileSync(path.join(dossierSource, f), path.join(dossier, f));
    }
  }
  const pack = { ...livre, id: catalogId, label, framesBase: `${IMAGES}${id}/assets/`, type };
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await db.execute(
    `INSERT INTO visit_mascot_packs (id, catalog_id, label, pack_json, is_published, visit_listed, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, ?, ?)`,
    [id, catalogId, label, JSON.stringify(pack), now, now],
  );
  return { id, catalogId, dossier };
}

async function ouvrir(browser, viewport, { avant = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible */
    }
  });
  await servirPlateau(page);
  if (avant) {
    // L'écran d'avant : les réponses sans l'image servie avec l'équipe.
    const sansImage = async (route) => {
      const res = await route.fetch();
      const corps = await res.json();
      for (const t of corps.teams || []) delete t.mascotImage;
      if (corps.expedition) delete corps.expedition.mascotImage;
      await route.fulfill({ response: res, json: corps });
    };
    await page.route('**/api/gl/class-link/open', sansImage);
    await page.route('**/api/gl/voyageur/me', sansImage);
  }
  return { context, page };
}

/** Rendu de chaque avatar d'un conteneur, et images bien chargées. */
async function rendus(locator) {
  return locator.locator('.gl-mascot-avatar').evaluateAll((noeuds) =>
    noeuds.map((n) => {
      const img = n.querySelector('img');
      return {
        rendu: n.getAttribute('data-gl-mascot-render'),
        chargee: !!img && img.complete && img.naturalWidth > 0,
      };
    }),
  );
}

test.describe('GL — les vraies mascottes partout (lot mascottes-2)', () => {
  test('choix de l’équipe, attente et « Mon sac » : mascottes peintes', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    fs.mkdirSync(DOSSIER, { recursive: true });
    const ctx = await createTenirGame({ plateau: 1, playerCount: 8, stamp: Date.now() });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const regler = async (cle, value) => {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    };
    await regler('gameplay.tenir_enabled', true);
    await regler('modules.voyageur_enabled', true);
    await regler('modules.table_de_jeu_enabled', true);
    const profil = await request.put(`/api/gl/games/${gameId}/tenir/profil`, {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();

    const packs = [];
    try {
      for (const [i, t] of ctx.teams.entries()) {
        const pack = await packPublie(
          t.type === 'unicorn'
            ? { modele: 'renard2-cut-spritesheet', label: `Licorne peinte ${i}`, type: 'unicorn' }
            : { modele: 'gnome1', label: `Gnome peint ${i}`, type: 'gnome' },
        );
        packs.push(pack);
        await db.execute('UPDATE gl_teams SET mascot_id = ? WHERE id = ?', [pack.catalogId, t.id]);
      }
      const lien = await (
        await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
      ).json();
      const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');

      for (const avant of [true, false]) {
        const prefixe = avant ? 'avant' : 'apres';
        for (const [nom, viewport] of FORMATS) {
          const t = await ouvrir(browser, viewport, { avant });
          await t.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
          const grille = t.page.locator('.gl-class-link__grid');
          await expect(grille.locator('.gl-mascot-avatar')).toHaveCount(ctx.teams.length);
          if (!avant) {
            await expect
              .poll(async () =>
                (await rendus(grille)).every((r) => r.rendu === 'pack' && r.chargee),
              )
              .toBe(true);
          } else {
            expect((await rendus(grille)).every((r) => r.rendu === 'fallback')).toBe(true);
          }
          await t.page.screenshot({ path: `${DOSSIER}/${prefixe}-choix-${nom}.png` });
          if (nom === 'tablette-1024x768') {
            await t.page.getByTestId(`gl-class-link-team-${ctx.teams[0].id}`).click();
            const attente = t.page.getByTestId('gl-class-link-attente');
            await expect(attente).toBeVisible();
            if (!avant) {
              await expect
                .poll(async () =>
                  (await rendus(attente)).map((r) => r.rendu === 'pack' && r.chargee),
                )
                .toEqual([true]);
            }
            await t.page.screenshot({ path: `${DOSSIER}/${prefixe}-attente-${nom}.png` });
          }
          await t.context.close();
        }
      }

      // « Mon sac » : la mascotte de l'équipe en cours.
      const eleve = ctx.players.find((p) => Number(p.teamId) === Number(ctx.teams[0].id));
      for (const avant of [true, false]) {
        const prefixe = avant ? 'avant' : 'apres';
        const t = await ouvrir(browser, { width: 1024, height: 768 }, { avant });
        await mountGlSession(t.page, {
          token: eleve.token,
          auth: {
            userType: 'gl_player',
            roleSlug: 'gl_player',
            displayName: eleve.pseudo,
            userId: String(eleve.id),
            teamId: Number(eleve.teamId),
          },
          tab: 'seuil',
        });
        const carte = t.page.getByTestId('gl-seuil-carte-expedition');
        await expect(carte.locator('.gl-mascot-avatar')).toHaveCount(1);
        if (!avant) {
          await expect
            .poll(async () => (await rendus(carte)).map((r) => r.rendu === 'pack' && r.chargee))
            .toEqual([true]);
        }
        // Rendu constaté de l'écran d'avant, pour le rapport.
        console.log(`mon-sac ${prefixe} :`, JSON.stringify(await rendus(carte)));
        await carte.scrollIntoViewIfNeeded();
        await t.page.screenshot({ path: `${DOSSIER}/${prefixe}-mon-sac-tablette-1024x768.png` });
        await t.context.close();
      }
    } finally {
      for (const p of packs) {
        await db.execute('DELETE FROM visit_mascot_packs WHERE id = ?', [p.id]);
        fs.rmSync(p.dossier, { recursive: true, force: true });
      }
    }
  });
});
