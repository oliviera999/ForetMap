const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');
const { mountGlSession } = require('./fixtures/gl.fixture');
const { servirPlateau } = require('./fixtures/gl-plateau.fixture');
const core = require('../lib/shared/glTrameCore');
const adaptations = require('../data/gl/tenir/trame-adaptations.json');

// Chantier G&L « décisions », lot moteur-5 — Trame, Lumière, appareils :
// - « Les fils de l'adaptation » : les cartes arrivent mélangées (décision 6 du 19/11). Deux
//   comptes d'élève ne voient pas le même ordre, un rechargement ne change rien, et relier
//   chaque carte à sa voisine ne donne aucun fil ;
// - la ligne d'Olu de la main (décision 4 du 19/11) : deux tablettes pour une même équipe ; la
//   première ouvre la question de la case et garde la main, Olu dit sur la seconde « Un seul
//   écran joue à la fois. », une fois dans la partie.
// Captures : docs/captures/gl-decisions/moteur-5/*.png.

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const GL = { 'X-Foretmap-Product': 'gl' };
const INTERDITS = /faux|raté|perdu|monstre|ennemi|attaque|poursui|classement|corbeau|krâ|kraa/i;
const CAPTURES = 'docs/captures/gl-decisions/moteur-5';
const BIOME = 'savane';
const LIGNE_DE_LA_MAIN =
  'Un seul écran joue à la fois. Vous voyez ce que fait votre camarade ; à la prochaine action, cet écran reprend la main.';

async function ouvrir(browser, options = TABLETTE) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
    } catch (_) {
      /* stockage indisponible : l'intro s'affichera */
    }
  });
  return { context, page };
}

/**
 * T10 (audit G&L du 03/12) : compte les accusés `gl:game:subscribed` reçus par une tablette, lus
 * dans les réponses du long-polling `GET /socket.io/` (aucun indicateur dans le DOM). Le compteur
 * est posé dès l'ouverture de la page et ne retient que le socket courant : chaque accusé est
 * rangé sous la session Engine.IO (`sid`) qui l'a reçu, et seule compte la dernière session vue.
 * `attendre` peut recharger la page (nouveau socket, nouveau `sid`) : l'accusé de l'ancienne page
 * ne compte plus, sans dépendre des évènements de navigation (un rechargement et un changement
 * d'URL par l'history API s'y ressemblent). `gameId` part en chaîne : le motif accepte les deux
 * formes et ne s'ancre pas sur la fin de trame.
 */
function compterLesAccuses(page, gameId) {
  const motif = new RegExp(`"gl:game:subscribed",\\{"gameId":"?${gameId}"?\\}`);
  const parSession = new Map();
  let sessionCourante = null;
  const sidDe = (url) => new URL(url).searchParams.get('sid');
  page.on('request', (req) => {
    if (!req.url().includes('/socket.io/')) return;
    const sid = sidDe(req.url());
    if (sid) sessionCourante = sid;
  });
  page.on('response', async (res) => {
    if (!res.url().includes('/socket.io/') || res.request().method() !== 'GET') return;
    const sid = sidDe(res.url());
    if (!sid) return;
    const corps = await res.text().catch(() => '');
    if (motif.test(corps)) parSession.set(sid, (parSession.get(sid) || 0) + 1);
  });
  return {
    get accuses() {
      return sessionCourante ? parSession.get(sessionCourante) || 0 : 0;
    },
  };
}

/** Recharge la page jusqu'à ce que l'attente passe (le temps réel peut tarder sous charge). */
async function attendre(page, verif, timeout = 60_000) {
  await expect(async () => {
    try {
      await verif(8_000);
    } catch (err) {
      await page.reload();
      throw err;
    }
  }).toPass({ timeout });
}

/** Réglages posés par la route (le serveur e2e tourne dans un autre processus). */
async function reglerLaPartie(request, ctx, reglages, overrides) {
  const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
  for (const [cle, value] of reglages) {
    const res = await request.put(`/api/gl/admin/settings/${cle}`, {
      headers: prof,
      data: { value },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
  const profil = await request.put(`/api/gl/games/${ctx.game.id}/tenir/profil`, {
    headers: prof,
    data: { profil: 'complet', overrides },
  });
  expect(profil.ok(), await profil.text()).toBeTruthy();
  return prof;
}

/**
 * La veillée (chantier « recette », DEC-135) : les fils de l'adaptation sont dans le tiroir
 * « Autres défis » (ou sont le défi du soir).
 */
async function ouvrirAdaptation(page) {
  await expect(page.getByTestId('gl-defis')).toBeVisible();
  const bouton = page.getByTestId(`gl-defi-ouvrir-adaptation-adaptation:${BIOME}`);
  if (await bouton.count()) {
    const tiroir = page.getByTestId('gl-veillee-tiroir');
    if (!(await tiroir.evaluate((el) => el.open))) await tiroir.locator('summary').click();
    await bouton.click();
  } else {
    await page.getByTestId('gl-veillee-commencer').click();
  }
}

/** Codes des cartes d'un plateau de défi, dans l'ordre où l'écran les pose. */
async function ordreALEcran(page) {
  const ids = await page
    .getByTestId('gl-trame-board')
    .locator('[data-testid^="gl-trame-carte-"]')
    .evaluateAll((noeuds) => noeuds.map((n) => n.getAttribute('data-testid')));
  return [...new Set(ids.map((id) => id.replace('gl-trame-carte-', '')))];
}

/** Paires de voisines (ovale : la dernière carte touche la première) qui sont un fil attendu. */
function voisinesLiees(ordre, liens) {
  const paires = new Set(liens.flatMap((l) => [`${l.de}>${l.vers}`, `${l.vers}>${l.de}`]));
  return ordre.filter((code, i) => paires.has(`${code}>${ordre[(i + 1) % ordre.length]}`)).length;
}

test.describe('GL — lot moteur-5 : cartes mélangées, ligne d’Olu de la main', () => {
  test('fils de l’adaptation : deux comptes d’élève, deux ordres ; un rechargement ne change rien', async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await reglerLaPartie(request, ctx, [['gameplay.tenir_enabled', true]], {
      surface: 'tablette',
    });
    const modele = core.buildAdaptation(adaptations.biomes.find((b) => b.biome === BIOME));
    const catalogue = modele.cartes.map((c) => c.code);
    // Le catalogue range les fils l'un derrière l'autre : c'est ce que le mélange corrige.
    expect(voisinesLiees(catalogue, modele.liens)).toBeGreaterThanOrEqual(5);

    const ordres = [];
    // Trois élèves : les deux premiers sont capturés ; le troisième rend l'égalité de tous
    // les ordres impossible en pratique.
    for (const [i, eleve] of ctx.players.slice(0, 3).entries()) {
      const { context, page } = await ouvrir(browser);
      await mountGlSession(page, {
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
      await page.getByTestId('gl-defis-entree-bouton').click();
      await expect(page.getByTestId('gl-defis')).toBeVisible();
      await ouvrirAdaptation(page);
      const board = page.getByTestId('gl-trame-board');
      await expect(board).toBeVisible();
      await expect(board).toHaveAttribute('data-mode', 'plateau');
      const ordre = await ordreALEcran(page);
      expect([...ordre].sort()).toEqual([...catalogue].sort());
      expect(ordre, 'pas l’ordre du catalogue').not.toEqual(catalogue);
      expect(voisinesLiees(ordre, modele.liens), `voisines liées : ${ordre.join(' ')}`).toBe(0);
      await expect(page.getByTestId('gl-defi')).not.toContainText(INTERDITS);
      if (i < 2) {
        await board.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `${CAPTURES}/fils-adaptation-apres-eleve-${i + 1}-1024x768.png`,
        });
      }
      // Rechargement : le défi se rouvre sur le même ordre.
      await page.reload();
      await page.getByTestId('gl-defis-entree-bouton').click();
      await ouvrirAdaptation(page);
      await expect(page.getByTestId('gl-trame-board')).toBeVisible();
      expect(await ordreALEcran(page), 'le même ordre au rechargement').toEqual(ordre);
      ordres.push(ordre.join(' '));
      await context.close();
    }
    expect(new Set(ordres).size, `ordres : ${ordres.join(' | ')}`).toBeGreaterThan(1);
  });

  test('deux tablettes pour une équipe : à la première main gardée, Olu dit qu’un seul écran joue à la fois', async ({
    browser,
    request,
  }) => {
    test.setTimeout(300_000);
    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = await reglerLaPartie(
      request,
      ctx,
      [
        ['gameplay.tenir_enabled', true],
        ['gameplay.tenir_delai_debat_secondes', 0],
      ],
      { surface: 'tablette', des_mode: 'serveur' },
    );
    const api = (path) => `/api/gl/games/${gameId}${path}`;
    const poster = async (path, data = {}) => {
      const res = await request.post(api(path), { headers: prof, data });
      expect(res.ok(), `${path} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const mains = async () =>
      db.queryAll(
        "SELECT team_id, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'main_prise'",
        [gameId],
      );

    // Le tour : les Gnomes arrivent sur la case question du rang 5 (jet saisi par le prof).
    const gnomes = ctx.teams.find((t) => t.type === 'gnome');
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[3].id,
      gnomes.id,
    ]);
    await poster('/tenir/lancer', { mode: 'physique', teamId: gnomes.id, faces: [1, 1] });

    // Deux tablettes pour la même équipe, par le lien de la classe ; le prof les accepte.
    // Décision A17 : « Tout accepter » ne fait entrer que la première tablette d'une équipe
    // qui n'en a pas encore ; la seconde s'accepte une par une (T6, audit du 02/12).
    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jeton = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const accepterLaDemande = async () => {
      const res = await request.get(api('/tenir/sessions'), { headers: prof });
      expect(res.ok(), `/tenir/sessions : ${await res.text()}`).toBeTruthy();
      const { demandes } = await res.json();
      const demande = demandes.find((d) => d.teamId === Number(gnomes.id));
      expect(demande, `demande des Gnomes : ${JSON.stringify(demandes)}`).toBeTruthy();
      const ok = await poster(`/tenir/sessions/${demande.id}/accepter`);
      expect(ok.ok, 'demande acceptée').toBe(true);
    };
    const rejoindre = async ({ premiere }) => {
      const tablette = await ouvrir(browser);
      tablette.abonnement = compterLesAccuses(tablette.page, gameId);
      await servirPlateau(tablette.page);
      await tablette.page.goto(`/?classe=${encodeURIComponent(jeton)}`);
      await tablette.page.getByTestId(`gl-class-link-team-${gnomes.id}`).click();
      await expect(tablette.page.getByTestId('gl-class-link-attente')).toBeVisible();
      if (premiere) {
        const tout = await poster('/tenir/sessions/accepter-tout');
        expect(tout.acceptees, 'première tablette de l’équipe').toBe(1);
      } else {
        await accepterLaDemande();
      }
      await expect(tablette.page.getByTestId('gl-team-session')).toBeVisible();
      return tablette;
    };
    const une = await rejoindre({ premiere: true });
    const deux = await rejoindre({ premiere: false });
    const gros = une.page.locator('.gl-tenir-moment__gros');
    await attendre(une.page, (timeout) =>
      expect(gros).toHaveAttribute('data-geste', 'repondre', { timeout }),
    );
    // La seconde tablette est bien à l'écran de l'équipe, à l'écoute de la partie.
    await attendre(deux.page, (timeout) =>
      expect(deux.page.locator('.gl-tenir-moment__gros')).toHaveAttribute(
        'data-geste',
        'repondre',
        { timeout },
      ),
    );
    expect(await mains(), 'personne n’a encore pris la main').toHaveLength(0);
    // T10 : « Répondre » est lu par un GET au montage ; la seconde tablette ne voit la main prise
    // que si son socket est déjà dans la salle de la partie. On attend son accusé avant le clic.
    await expect
      .poll(() => deux.abonnement.accuses, {
        message: 'accusé gl:game:subscribed de la seconde tablette',
        timeout: 30_000,
      })
      .toBeGreaterThan(0);

    // La première tablette ouvre la question de la case : elle prend la main et la garde.
    await gros.click();
    await expect(une.page.getByTestId('gl-tenir-question')).toBeVisible();

    // Sur la seconde, Olu le dit — avec les mots du catalogue, sans un mot de plus.
    const bulle = deux.page.getByTestId('gl-olu-bulle');
    await expect(bulle).toContainText(LIGNE_DE_LA_MAIN, { timeout: 30_000 });
    await expect(deux.page.getByTestId('gl-tenir-moment')).toHaveAttribute(
      'data-etat',
      'main_ailleurs',
      { timeout: 20_000 },
    );
    await expect(deux.page.getByTestId('gl-tenir-equipe')).not.toContainText(INTERDITS);
    await deux.page.screenshot({
      path: `${CAPTURES}/olu-ligne-de-la-main-seconde-tablette-1024x768.png`,
    });
    await une.page.screenshot({
      path: `${CAPTURES}/olu-ligne-de-la-main-tablette-qui-joue-1024x768.png`,
    });

    // Une fois dans la partie : un seul évènement, qui porte la ligne, sans rien de privé.
    const evenements = await mains();
    expect(evenements).toHaveLength(1);
    expect(Number(evenements[0].team_id)).toBe(Number(gnomes.id));
    expect(JSON.parse(evenements[0].payload_json)).toMatchObject({
      geste: 'repondre',
      olu: [{ id: 'olu-pf-main' }],
    });
    const memoire = await db.queryAll(
      "SELECT team_id FROM gl_game_olu_premieres WHERE game_id = ? AND cle = 'main'",
      [gameId],
    );
    expect(memoire).toHaveLength(1);

    await une.context.close();
    await deux.context.close();
  });
});
