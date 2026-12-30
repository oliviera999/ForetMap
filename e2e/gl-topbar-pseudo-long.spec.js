/**
 * Barre du haut, pseudo long (chantier « finitions », lot tablette-4, DEC-124).
 *
 * Un élève au pseudo de 32 caractères ouvre « La caravane » puis le Marché : c'est le pseudo
 * (et lui seul) qui se raccourcit, avec des points de suspension, son nom complet restant
 * lisible au survol et par un lecteur d'écran ; aucun libellé d'onglet n'est coupé ni ne passe
 * à la ligne, à 1024 × 768, 1280 × 800 et 390 × 844 (et 360 × 740, sans capture demandée).
 * Entre les deux (tablette debout, téléphone couché, 900 px) : tous les boutons de la barre sont
 * dans l'écran, à 44 px, et le nom se lit (B2, audit du 30/12/2026).
 *
 * Captures : docs/captures/gl-finitions/tablette-4/topbar-pseudo-long-<taille>.png.
 */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { mountGlSession } = require('./fixtures/gl.fixture');

const CAPTURES = 'docs/captures/gl-finitions/tablette-4';
const TAILLES = [
  { nom: '1024x768', width: 1024, height: 768 },
  { nom: '1280x800', width: 1280, height: 800 },
  { nom: '390x844', width: 390, height: 844 },
  { nom: '360x740', width: 360, height: 740 },
  { nom: '700x900', width: 700, height: 900, sansCapture: true },
  { nom: '768x1024', width: 768, height: 1024, sansCapture: true },
  { nom: '844x390', width: 844, height: 390, sansCapture: true },
  { nom: '900x800', width: 900, height: 800, sansCapture: true },
];

async function seedEleveAuPseudoLong() {
  const stamp = String(Date.now());
  const adminEmail = `e2e-topbar-mj-${stamp}@example.org`;
  await execute(
    'INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
    [adminEmail, 'MJ topbar', 'admin'],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [adminEmail]);
  await execute(
    'INSERT INTO gl_classes (name, school, created_by, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
    [`Classe topbar ${stamp}`, 'Lyautey', admin.id],
  );
  const cls = await queryOne('SELECT id FROM gl_classes WHERE name = ? LIMIT 1', [
    `Classe topbar ${stamp}`,
  ]);
  // 32 caractères exactement, unique d'une exécution à l'autre.
  const pseudo = `Bartholomeo-Licorne-${stamp}`.padEnd(32, 'x').slice(0, 32);
  expect(pseudo).toHaveLength(32);
  const hash = await bcrypt.hash('1234', 10);
  await execute(
    `INSERT INTO gl_players
      (class_id, first_name, last_name, pseudo, legacy_password_hash, is_active, health_points, power_points, created_at, updated_at)
     VALUES (?, 'Long', 'Pseudo', ?, ?, 1, 5, 5, NOW(), NOW())`,
    [cls.id, pseudo, hash],
  );
  const player = await queryOne('SELECT id FROM gl_players WHERE pseudo = ? LIMIT 1', [pseudo]);
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('gameplay.vitality_enabled', 'true', NOW()),
            ('modules.market_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  const token = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(player.id),
    roleSlug: 'gl_player',
    permissions: ['gl.read'],
    displayName: pseudo,
    classId: Number(cls.id),
  });
  return { token, pseudo, playerId: Number(player.id), classId: Number(cls.id) };
}

/** Mesures des onglets visibles (barre du haut et navigation du bas) et du pseudo. */
async function mesurer(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const onglets = [...document.querySelectorAll('[role="tab"]')]
      .filter((el) => el.closest('[role="banner"], .gl-bottom-nav'))
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const conteneur = el.closest('.gl-tabs, .gl-bottom-nav') || document.body;
        const c = conteneur.getBoundingClientRect();
        const libelle = el.querySelector('.gl-tab-label') || el;
        const lh = parseFloat(getComputedStyle(libelle).lineHeight) || 0;
        return {
          texte: (el.textContent || '').trim(),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          // Le libellé tient sur une ligne : sa hauteur ne dépasse pas une ligne et demie.
          uneLigne: lh ? libelle.getBoundingClientRect().height <= lh * 1.5 : true,
          // L'onglet entier est dans la partie visible de sa barre (pas coupé par un défilement).
          dansLaBarre: r.left >= c.left - 1 && r.right <= c.right + 1,
          dansLaVue: r.left >= -1 && r.right <= window.innerWidth + 1,
        };
      });
    const noms = [...document.querySelectorAll('[role="banner"] .gl-user-name')].map((el) => ({
      texte: el.textContent,
      visible: visible(el),
      tronque: el.scrollWidth > el.clientWidth,
      title: el.getAttribute('title') || el.closest('[title]')?.getAttribute('title') || '',
      label: el.closest('button')?.getAttribute('aria-label') || '',
      largeur: el.clientWidth,
    }));
    const boutons = [
      ...document.querySelectorAll('[role="banner"] button, .gl-bottom-nav [role="tab"]'),
    ]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          nom: el.getAttribute('aria-label') || el.textContent.trim(),
          dansLaVue: r.left >= -1 && r.right <= window.innerWidth + 1,
          cible: Math.round(Math.min(r.width, r.height)),
        };
      });
    return { onglets, noms, boutons };
  });
}

test.describe('GL barre du haut — pseudo long (DEC-124)', () => {
  test('le pseudo se raccourcit, aucun onglet ne se coupe (trois tailles, Marché)', async ({
    browser,
  }) => {
    const seeded = await seedEleveAuPseudoLong();
    fs.mkdirSync(path.resolve(CAPTURES), { recursive: true });
    for (const taille of TAILLES) {
      const context = await browser.newContext({
        viewport: { width: taille.width, height: taille.height },
      });
      const page = await context.newPage();
      await mountGlSession(page, {
        token: seeded.token,
        auth: {
          userType: 'gl_player',
          roleSlug: 'gl_player',
          displayName: seeded.pseudo,
          userId: String(seeded.playerId),
          classId: seeded.classId,
        },
        tab: 'maps',
      });
      await page.getByRole('tab', { name: /La caravane/i }).click();
      await page.getByRole('tab', { name: 'Marché' }).click();
      await expect(page.getByText('Comment fonctionne le marché ?')).toBeVisible();
      // La barre se mesure en haut de page (le clic sur un sous-onglet peut avoir fait défiler).
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(400);

      const m = await mesurer(page);
      expect(m.onglets.length, `${taille.nom} : des onglets visibles`).toBeGreaterThan(0);
      for (const o of m.onglets) {
        expect(o.scrollWidth, `${taille.nom} « ${o.texte} » coupé`).toBeLessThanOrEqual(
          o.clientWidth,
        );
        expect(o.uneLigne, `${taille.nom} « ${o.texte} » sur une ligne`).toBe(true);
        expect(o.dansLaBarre, `${taille.nom} « ${o.texte} » entier dans sa barre`).toBe(true);
        expect(o.dansLaVue, `${taille.nom} « ${o.texte} » entier dans l'écran`).toBe(true);
      }
      for (const b of m.boutons) {
        expect(b.dansLaVue, `${taille.nom} « ${b.nom} » dans l'écran`).toBe(true);
        expect(b.cible, `${taille.nom} « ${b.nom} » à 44 px`).toBeGreaterThanOrEqual(44);
      }
      expect(m.noms[0]?.largeur, `${taille.nom} : le nom se lit`).toBeGreaterThanOrEqual(80);
      // Le pseudo complet reste lisible : au survol (title) et par un lecteur d'écran.
      const nom = m.noms[0];
      expect(nom, `${taille.nom} : le pseudo est dans la barre`).toBeTruthy();
      expect(nom.texte).toBe(seeded.pseudo);
      if (nom.visible && nom.tronque) {
        expect(nom.title || nom.label, `${taille.nom} : nom complet au survol`).toContain(
          seeded.pseudo,
        );
      }
      if (!taille.sansCapture) {
        await page.screenshot({ path: `${CAPTURES}/topbar-pseudo-long-${taille.nom}.png` });
      }
      await context.close();
    }
  });
});
