const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Les pions du plateau, à la bonne taille et nets : la hauteur du personnage visible (et non celle
// de son image, bordée de vide) est la même d'un pack à l'autre, ses pieds au même niveau ; au
// repos, ni filtre ni agrandissement animé, les deux causes mesurées du flou.

const GL = { 'X-Foretmap-Product': 'gl' };
const IMAGE = 256;
/** Le personnage dans son image : [gauche, haut, largeur, hauteur], aux marges très différentes. */
const DESSINS = [
  [73, 39, 110, 204],
  [70, 90, 90, 120],
];

async function packPublie([x, y, l, h]) {
  const id = crypto.randomUUID();
  const catalogId = `srv-${id}`;
  const dossier = path.join(__dirname, '..', 'uploads', 'visit_mascot_packs', id);
  fs.mkdirSync(dossier, { recursive: true });
  const corps = await sharp({
    create: { width: l, height: h, channels: 4, background: '#1e3a8a' },
  })
    .png()
    .toBuffer();
  await sharp({
    create: {
      width: IMAGE,
      height: IMAGE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: corps, left: x, top: y }])
    .png()
    .toFile(path.join(dossier, 'idle_00.png'));
  const pack = {
    mascotPackVersion: 1,
    id: catalogId,
    label: 'Pion mesuré',
    renderer: 'sprite_cut',
    framesBase: `/api/visit/mascot-packs/${id}/assets/`,
    frameWidth: IMAGE,
    frameHeight: IMAGE,
    pixelated: false,
    fallbackSilhouette: 'gnome',
    type: 'gnome',
    stateFrames: { idle: { files: ['idle_00.png'], fps: 1 } },
  };
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await db.execute(
    `INSERT INTO visit_mascot_packs (id, catalog_id, label, pack_json, is_published, visit_listed, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, ?, ?)`,
    [id, catalogId, pack.label, JSON.stringify(pack), now, now],
  );
  return { id, catalogId, dossier };
}

test('pions : même hauteur de personnage d’un pack à l’autre, pieds alignés, nets au repos', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 4 });
  const [joueur] = ctx.players;
  const equipes = [...new Set(ctx.players.map((p) => Number(p.teamId)))].slice(0, 2);
  const packs = [];
  try {
    for (const dessin of DESSINS) packs.push(await packPublie(dessin));
    for (const [i, id] of equipes.entries()) {
      await db.execute('UPDATE gl_teams SET mascot_id = ? WHERE id = ?', [packs[i].catalogId, id]);
    }
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    for (const cle of ['gameplay.tenir_enabled', 'modules.table_de_jeu_enabled']) {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value: true },
      });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
    const contexte = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page = await contexte.newPage();
    await page.setExtraHTTPHeaders(GL);
    await servirPlateau(page);
    await mountGlSession(page, {
      token: joueur.token,
      auth: {
        userType: 'gl_player',
        roleSlug: 'gl_player',
        userId: String(joueur.id),
        teamId: joueur.teamId,
        displayName: joueur.pseudo,
        permissions: ['gl.read', 'gl.action.request'],
      },
      tab: 'maps',
    });
    const pion = (id) => page.locator(`[data-gl-board-mascot][data-team-id="${id}"]`);
    for (const id of equipes) {
      await expect(pion(id).locator('.visit-map-mascot-sprite-cut img')).toBeVisible({
        timeout: 30_000,
      });
    }
    const mesures = [];
    for (const [i, id] of equipes.entries()) {
      const [, y, , h] = DESSINS[i];
      mesures.push(
        await pion(id).evaluate(
          (el, [haut, hauteur, image]) => {
            const img = el
              .querySelector('.visit-map-mascot-sprite-cut img')
              .getBoundingClientRect();
            const shell = el.querySelector('.visit-map-mascot-spritesheet-shell');
            const boite = shell.getBoundingClientRect();
            const k = img.height / image;
            const plateau = document.querySelector('.gl-board-fit-layer').getBoundingClientRect();
            const css = getComputedStyle(shell);
            return {
              personnage: hauteur * k,
              pion: boite.height,
              pieds: img.top + (haut + hauteur) * k - boite.bottom,
              part: (hauteur * k) / plateau.width,
              filtre: css.filter,
              animation: css.animationName,
              filtreParent: getComputedStyle(shell.parentElement).filter,
            };
          },
          [y, h, IMAGE],
        ),
      );
    }
    for (const m of mesures) {
      expect(Math.abs(m.personnage - m.pion), 'le personnage remplit le pion').toBeLessThan(1.5);
      expect(Math.abs(m.pieds), 'les pieds sur la ligne du bas').toBeLessThan(1.5);
      // Avant : 7,4 % de la largeur du plateau pour les packs de prod.
      expect(m.part, 'hauteur du personnage').toBeGreaterThan(0.088);
      expect([m.filtre, m.filtreParent, m.animation]).toEqual(['none', 'none', 'none']);
    }

    // Zoomé comme le grand plateau d'un téléphone : le pion s'arrête à sa borne
    // (`zoomMaxDuPion`), le nom à × 1,35.
    const tailles = () =>
      page.evaluate((id) => {
        const el = document.querySelector(`[data-gl-board-mascot][data-team-id="${id}"]`);
        const haut = (s) => (s ? s.getBoundingClientRect().height : 0);
        return {
          carte: haut(document.querySelector('.gl-board-fit-layer')),
          pion: haut(el.querySelector('.visit-map-mascot-spritesheet-shell')),
          nom: haut(document.querySelector('.gl-board-mascot__tissu--nom')),
          borne: Number(getComputedStyle(el).getPropertyValue('--gl-pion-zoom-max')),
          echelle: Number(getComputedStyle(el).getPropertyValue('--gl-zoom')) || 1,
        };
      }, equipes[0]);
    const repos = await tailles();
    const cadre = await page.locator('.gl-board').boundingBox();
    await page.mouse.move(cadre.x + cadre.width / 2, cadre.y + cadre.height / 2);
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, -200);
        return (await tailles()).carte / repos.carte;
      })
      .toBeGreaterThan(4);
    const zoom = await tailles();
    const attendu = zoom.borne / Math.min(zoom.borne, repos.echelle);
    expect(zoom.borne).toBeGreaterThanOrEqual(1.2);
    expect(Math.abs(zoom.pion / repos.pion - attendu)).toBeLessThan(0.1);
    // La carte rognée est déjà agrandie au repos : le nom peut avoir atteint sa borne.
    const nomAttendu = 1.35 / Math.min(1.35, repos.echelle);
    expect(Math.abs(zoom.nom / repos.nom - nomAttendu)).toBeLessThan(0.15);
    await contexte.close();
  } finally {
    for (const { id, dossier } of packs) {
      await db.execute('DELETE FROM visit_mascot_packs WHERE id = ?', [id]);
      fs.rmSync(dossier, { recursive: true, force: true });
    }
  }
});
