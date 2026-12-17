const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame } = require('../tests/helpers/glTenirFixtures');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');

// Chantier « projection », lot case-1 — la carte de la case (DEC-138, DEC-143). Une équipe
// avance jusqu'à une case à effet (« Trame 1 » du jeu d'essai, une gemme) : la projection en
// lecture seule montre, accrochée à la case, son nom, sa description et l'effet écrit par le
// moteur ; la carte tient dans le plateau, l'anneau entoure la case, le pion reste visible.
// Mesuré en 1024 × 768, 1280 × 800, puis 1920 × 1080 (le vidéoprojecteur n'est pas en HD).
//
// Captures : docs/captures/gl-projection/case-1/carte-case-<largeur>x<hauteur>.png.

const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-projection/case-1';
const TAILLES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const nomTaille = (t) => `${t.width}x${t.height}`;

async function preparer(page) {
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera */
    }
  });
  await servirPlateau(page);
}

/** La carte, l'anneau, la case, le plateau et le pion de l'équipe, en pixels de la fenêtre. */
async function boites(page, { markerId, teamId }) {
  return page.evaluate(
    ({ markerId: m, teamId: t }) => {
      const boite = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          w: r.width,
          h: r.height,
        };
      };
      const plateau = document.querySelector('[data-testid="gl-projection-board"]');
      return {
        plateau: boite(plateau),
        carte: boite(document.querySelector('.gl-projection-carte-case__carte')),
        anneau: boite(document.querySelector('[data-testid="gl-projection-carte-case-anneau"]')),
        case: boite(plateau?.querySelector(`.gl-board [data-marker-id="${m}"]`)),
        pion: boite(plateau?.querySelector(`.gl-board-mascot[data-team-id="${t}"]`)),
        corps: parseFloat(getComputedStyle(document.querySelector('.gl-projection')).fontSize),
        titre: parseFloat(
          getComputedStyle(document.querySelector('[data-testid="gl-projection-carte-case-titre"]'))
            .fontSize,
        ),
      };
    },
    { markerId, teamId },
  );
}

const chevauche = (a, b) =>
  a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

test.describe('GL — case-1 : la carte de la case', () => {
  test('une équipe arrive sur une case à effet : carte lisible, accrochée à la case, pion visible', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const reglage = await request.put('/api/gl/admin/settings/gameplay.tenir_enabled', {
      headers: prof,
      data: { value: true },
    });
    expect(reglage.ok(), await reglage.text()).toBeTruthy();
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });

    // « Trame 1 », troisième case du chemin : une gemme à l'arrivée (effet du moteur).
    const trame = await db.queryOne(
      `SELECT id, label, description FROM gl_chapter_markers
        WHERE chapter_id = ? AND label = 'Trame 1' LIMIT 1`,
      [ctx.chapter.id],
    );
    expect(trame, 'la case « Trame 1 » du jeu d’essai').toBeTruthy();

    const jeton = await poster('/projection-token');
    const contexte = await browser.newContext({ viewport: TAILLES[0], deviceScaleFactor: 1 });
    const page = await contexte.newPage();
    await preparer(page);
    await page.goto(jeton.url || `/?projection=${encodeURIComponent(jeton.token)}`);
    await expect(page.getByTestId('gl-projection')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('gl-projection-tour')).toContainText('Tour 1 · À vous de jouer');
    // La première lecture ne montre rien.
    await expect(page.getByTestId('gl-projection-carte-case')).toHaveCount(0);

    const [equipe] = ctx.teams;
    await poster('/tenir/lancer', {
      mode: 'libre',
      teamId: equipe.id,
      cases: 2,
      motif: 'case-1 (e2e)',
    });
    const carte = page.getByTestId('gl-projection-carte-case');
    await expect(carte).toBeVisible({ timeout: 20_000 });
    await expect(carte).toHaveAttribute('data-marker-id', String(trame.id));
    await expect(page.getByTestId('gl-projection-carte-case-titre')).toHaveText(trame.label);
    await expect(page.getByTestId('gl-projection-carte-case-description')).toHaveText(
      trame.description,
    );
    // L'effet est celui que le moteur a écrit à l'arrivée, mot pour mot.
    const evenement = await db.queryOne(
      `SELECT payload_json FROM gl_game_events
        WHERE game_id = ? AND team_id = ? AND event_type = 'marker_effect'
        ORDER BY id DESC LIMIT 1`,
      [gameId, equipe.id],
    );
    const payload =
      typeof evenement?.payload_json === 'string'
        ? JSON.parse(evenement.payload_json)
        : evenement?.payload_json || {};
    const resume = String(payload.effectSummary || '').trim();
    if (resume) await expect(page.getByTestId('gl-projection-carte-case-effet')).toHaveText(resume);
    else await expect(page.getByTestId('gl-projection-carte-case-effet')).toHaveCount(0);
    await expect(carte).not.toContainText(INTERDITS);

    for (const taille of TAILLES) {
      await page.setViewportSize(taille);
      await page.waitForTimeout(600);
      const nom = nomTaille(taille);
      const b = await boites(page, { markerId: trame.id, teamId: equipe.id });
      expect(b.carte, `${nom} : la carte est là`).toBeTruthy();
      // Jamais hors du plateau.
      expect(b.carte.left, `${nom} : carte dans le plateau (gauche)`).toBeGreaterThanOrEqual(
        b.plateau.left - 1,
      );
      expect(b.carte.right, `${nom} : carte dans le plateau (droite)`).toBeLessThanOrEqual(
        b.plateau.right + 1,
      );
      expect(b.carte.top, `${nom} : carte dans le plateau (haut)`).toBeGreaterThanOrEqual(
        b.plateau.top - 1,
      );
      expect(b.carte.bottom, `${nom} : carte dans le plateau (bas)`).toBeLessThanOrEqual(
        b.plateau.bottom + 1,
      );
      // 18 em de large au plus ; titre à 1,3 em du corps.
      expect(b.carte.w, `${nom} : 18 em au plus`).toBeLessThanOrEqual(18 * b.corps + 1);
      expect(b.titre / b.corps, `${nom} : titre à 1,3 em`).toBeCloseTo(1.3, 1);
      // L'anneau entoure la case.
      if (b.case && b.anneau) {
        const cx = (b.case.left + b.case.right) / 2;
        const cy = (b.case.top + b.case.bottom) / 2;
        const ax = (b.anneau.left + b.anneau.right) / 2;
        const ay = (b.anneau.top + b.anneau.bottom) / 2;
        expect(Math.abs(cx - ax), `${nom} : anneau centré sur la case (x)`).toBeLessThanOrEqual(3);
        expect(Math.abs(cy - ay), `${nom} : anneau centré sur la case (y)`).toBeLessThanOrEqual(3);
        // Case dans la moitié gauche du plateau : la carte à droite.
        if (cx < (b.plateau.left + b.plateau.right) / 2) {
          expect(b.carte.left, `${nom} : carte à droite de la case`).toBeGreaterThan(cx);
        } else {
          expect(b.carte.right, `${nom} : carte à gauche de la case`).toBeLessThan(cx);
        }
      }
      // Le pion de l'équipe reste visible : la carte ne le couvre pas.
      expect(b.pion, `${nom} : le pion est sur le plateau`).toBeTruthy();
      expect(chevauche(b.carte, b.pion), `${nom} : la carte ne couvre pas le pion`).toBe(false);
      await page.screenshot({ path: `${CAPTURES}/carte-case-${nom}.png` });
    }

    // Huit secondes plus tard, la carte est partie d'elle-même.
    await expect(carte).toHaveCount(0, { timeout: 12_000 });
    await contexte.close();
  });
});
