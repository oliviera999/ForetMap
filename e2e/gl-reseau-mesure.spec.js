const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const db = require('../database');
const { createTenirGame, importExempleChasse } = require('../tests/helpers/glTenirFixtures');

// Chantier G&L « recette », lot reseau-1 (DEC-128) — mesure du réseau d'une séance « Tenir ».
//
// Hors de la suite par défaut : ne tourne qu'avec `GL_RESEAU_MESURE=1` (ni en CI, ni dans
// `e2e-full`). Une partie à quatre équipes ; une tablette d'équipe et la projection restent
// ouvertes une minute, puis un tour se joue (jet du prof, réponse de case, sonde, fouille sur la
// tablette ; jet depuis une seconde tablette). On relève :
// - les images des mascottes (`/api/visit/mascot-packs/:id/assets/…`) par écran : requêtes,
//   octets, doublons, requêtes par minute après le premier chargement ;
// - le délai entre la réponse d'un `POST` et la mise à jour visible de la carte du moment, et si
//   la carte remontre un geste déjà joué.
//
// Aucune interception de requête (`page.route`) : elle désactive le cache HTTP de Chromium et
// fausserait la mesure. Le réseau d'une salle de classe est simulé par CDP (latence, débit),
// réglable par `GL_RESEAU_LATENCE_MS` et `GL_RESEAU_DEBIT_KBITS`.
//
//   GL_RESEAU_MESURE=1 GL_RESEAU_MESURE_SERIE=avant \
//     flock /tmp/gl-recette-e2e.lock npx playwright test --project=chromium e2e/gl-reseau-mesure.spec.js
//
// Le résultat s'ajoute à `docs/prompts/gl-recette/rapports/reseau-1-mesures.json`, sous la clé de
// la série (`avant`, `apres`).

const ACTIF = process.env.GL_RESEAU_MESURE === '1';
const SERIE = String(process.env.GL_RESEAU_MESURE_SERIE || 'avant').trim() || 'avant';
const SORTIE =
  process.env.GL_RESEAU_MESURE_SORTIE || 'docs/prompts/gl-recette/rapports/reseau-1-mesures.json';
const FENETRE_MS = Number(process.env.GL_RESEAU_MESURE_FENETRE_MS || 60_000);
const LATENCE_MS = Number(process.env.GL_RESEAU_LATENCE_MS || 150);
const DEBIT_KBITS = Number(process.env.GL_RESEAU_DEBIT_KBITS || 8_000);
/** Durée de veille après un geste : la carte remontre-t-elle le geste joué ? */
const VEILLE_MS = 12_000;

const TABLETTE = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };
const TABLEAU = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const GL = { 'X-Foretmap-Product': 'gl' };
const IMAGES = '/api/visit/mascot-packs/';

/**
 * Un pack publié du studio, servi comme en prod par la route des images : copie d'un pack livré
 * (`gnome1`, `renard2-cut-spritesheet`), ses images posées dans `uploads/visit_mascot_packs/`.
 * Écrit en base et sur le disque, comme le ferait le studio (le catalogue G&L et la route des
 * images relisent la base : rien à périmer côté serveur).
 */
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
  const fichiers = new Set();
  for (const etat of Object.values(livre.stateFrames || {})) {
    for (const f of etat.files || []) fichiers.add(f);
  }
  for (const f of fichiers) fs.copyFileSync(path.join(dossierSource, f), path.join(dossier, f));
  const pack = { ...livre, id: catalogId, label, framesBase: `${IMAGES}${id}/assets/` };
  if (type) pack.type = type;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await db.execute(
    `INSERT INTO visit_mascot_packs (id, catalog_id, label, pack_json, is_published, visit_listed, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, ?, ?)`,
    [id, catalogId, label, JSON.stringify(pack), now, now],
  );
  return { id, catalogId, fichiers: fichiers.size, dossier };
}

async function retirerPack(pack) {
  await db.execute('DELETE FROM visit_mascot_packs WHERE id = ?', [pack.id]);
  fs.rmSync(pack.dossier, { recursive: true, force: true });
}

async function ouvrirEcran(browser, options, nom) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.setExtraHTTPHeaders(GL);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('gl_intro_seen', '1');
      performance.setResourceTimingBufferSize(100_000);
    } catch (_) {
      /* stockage ou tampon indisponible */
    }
  });
  // Réseau d'une salle de classe, sans toucher au cache (pas de `setCacheDisabled`).
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: LATENCE_MS,
    downloadThroughput: (DEBIT_KBITS * 1000) / 8,
    uploadThroughput: (DEBIT_KBITS * 1000) / 16,
  });
  return { nom, context, page };
}

/** Horloge de la page (ms depuis l'epoch, à la précision de `performance.now`). */
function maintenant(page) {
  return page.evaluate(() => performance.timeOrigin + performance.now());
}

/** Toutes les images de mascottes chargées par la page (Resource Timing). */
function imagesDe(page) {
  return page.evaluate((prefixe) => {
    const origine = performance.timeOrigin;
    return performance
      .getEntriesByType('resource')
      .filter((e) => e.name.includes(prefixe))
      .map((e) => ({
        url: new URL(e.name).pathname,
        debut: Math.round(origine + e.startTime),
        duree: Math.round(e.duration),
        transfert: e.transferSize,
        corps: e.encodedBodySize,
      }));
  }, IMAGES);
}

/** Requêtes du temps réel (long-polling Engine.IO) : nombre, et durée médiane d'une requête. */
function tempsReelDe(page) {
  return page.evaluate(() => {
    const e = performance
      .getEntriesByType('resource')
      .filter((x) => x.name.includes('/socket.io/'));
    const durees = e.map((x) => x.duration).sort((a, b) => a - b);
    const minutes = Math.max(1 / 60, performance.now() / 60_000);
    return {
      requetes: e.length,
      parMinute: Math.round((e.length / minutes) * 10) / 10,
      dureeMedianeMs: durees.length ? Math.round(durees[Math.floor(durees.length / 2)]) : null,
    };
  });
}

/**
 * Résumé des images d'une fenêtre `[depuis, jusqua[` (epoch ms). Une entrée au transfert nul
 * vient du cache sans réseau ; un transfert plus petit que le corps est une revalidation (304) ;
 * sinon, l'image est repartie en entier.
 */
function resumer(entrees, depuis, jusqua) {
  const fenetre = entrees.filter((e) => e.debut >= depuis && e.debut < jusqua);
  const reseau = fenetre.filter((e) => e.transfert > 0);
  const complets = reseau.filter((e) => e.corps > 0 && e.transfert >= e.corps);
  const parFichier = new Map();
  for (const e of reseau) parFichier.set(e.url, (parFichier.get(e.url) || 0) + 1);
  const minutes = Math.max(1 / 60, (jusqua - depuis) / 60_000);
  return {
    dureeS: Math.round((jusqua - depuis) / 1000),
    entrees: fenetre.length,
    auReseau: reseau.length,
    completes: complets.length,
    revalidees: reseau.length - complets.length,
    depuisLeCache: fenetre.length - reseau.length,
    octets: reseau.reduce((s, e) => s + e.transfert, 0),
    fichiersDistincts: parFichier.size,
    doublons: reseau.length - parFichier.size,
    maxParFichier: Math.max(0, ...parFichier.values()),
    requetesParMinute: Math.round((reseau.length / minutes) * 10) / 10,
  };
}

/**
 * Veille de la carte du moment : toutes les 30 ms, `predicat` (texte de fonction évalué dans la
 * page) dit si la carte montre encore le geste joué. Rend une fonction d'arrêt qui renvoie la
 * chronologie `[[t, vrai|faux], …]`.
 */
async function veiller(page, predicat) {
  await page.evaluate((source) => {
    const test = new Function(`return (${source})();`);
    const w = window;
    w.__glVeille = { points: [] };
    w.__glVeille.timer = setInterval(() => {
      let vu = false;
      try {
        vu = !!test();
      } catch (_) {
        vu = false;
      }
      w.__glVeille.points.push([performance.timeOrigin + performance.now(), vu]);
    }, 30);
  }, predicat);
  return async () =>
    page.evaluate(() => {
      const w = window;
      clearInterval(w.__glVeille.timer);
      return w.__glVeille.points;
    });
}

/** Fin de la réponse d'un `POST` dont l'adresse contient `fragment` (epoch ms), la dernière. */
function finDuPost(page, fragment) {
  return page.evaluate((frag) => {
    const e = performance
      .getEntriesByType('resource')
      .filter((x) => x.name.includes(frag) && x.initiatorType === 'fetch')
      .pop();
    return e ? performance.timeOrigin + e.responseEnd : null;
  }, fragment);
}

/**
 * Délai entre la réponse et la carte à jour : depuis `t0`, dernier instant où la carte montrait
 * encore le geste joué (0 si elle ne l'a plus montré). `reaffiche` : le geste a disparu puis est
 * revenu (le défaut constaté le 15/12 : « Répondre à la question » après la réponse).
 */
function analyser(points, t0) {
  const apres = points.filter(([t]) => t >= t0);
  let dernier = null;
  let disparu = false;
  let reaffiche = false;
  let dureeReaffichage = 0;
  for (let i = 0; i < apres.length; i += 1) {
    const [t, vu] = apres[i];
    if (vu) {
      dernier = t;
      if (disparu) {
        reaffiche = true;
        dureeReaffichage += i > 0 ? t - apres[i - 1][0] : 0;
      }
    } else {
      disparu = true;
    }
  }
  return {
    carteAJourMs: dernier == null ? 0 : Math.round(dernier - t0),
    reaffiche,
    reaffichageMs: Math.round(dureeReaffichage),
  };
}

/** Délai d'apparition : premier instant, après `t0`, où `predicat` devient vrai. */
function apparition(points, t0) {
  const p = points.find(([t, vu]) => t >= t0 && vu);
  return p ? Math.round(p[0] - t0) : null;
}

test.describe('GL — mesure du réseau d’une séance (lot reseau-1)', () => {
  test.skip(!ACTIF, 'mesure à la demande : GL_RESEAU_MESURE=1');

  test('une tablette et la projection une minute, puis un tour joué', async ({
    browser,
    request,
  }) => {
    test.setTimeout(600_000);
    const packs = [
      await packPublie({
        modele: 'gnome1',
        label: `Gnome mesure ${SERIE}`,
        type: 'gnome',
      }),
      await packPublie({
        modele: 'renard2-cut-spritesheet',
        label: `Licorne mesure ${SERIE}`,
        type: 'unicorn',
      }),
      await packPublie({
        modele: 'gnome1',
        label: `Oiseau mesure ${SERIE}`,
        type: null,
      }),
    ];

    const ctx = await createTenirGame({ stamp: Date.now(), plateau: 1, playerCount: 8 });
    await importExempleChasse(db, { game: ctx.game });
    const gameId = Number(ctx.game.id);
    const prof = { Authorization: `Bearer ${ctx.adminToken}`, ...GL };
    const api = (p) => `/api/gl/games/${gameId}${p}`;
    const poster = async (p, data = {}) => {
      const res = await request.post(api(p), { headers: prof, data });
      expect(res.ok(), `${p} : ${await res.text()}`).toBeTruthy();
      return res.json();
    };
    const regler = async (cle, value) => {
      const res = await request.put(`/api/gl/admin/settings/${cle}`, {
        headers: prof,
        data: { value },
      });
      expect(res.ok(), `${cle} : ${await res.text()}`).toBeTruthy();
    };
    await regler('gameplay.tenir_enabled', true);
    await regler('gameplay.tenir_delai_debat_secondes', 0);
    await regler('gameplay.oiseau_temoin_pack_id', packs[2].catalogId);
    const profil = await request.put(api('/tenir/profil'), {
      headers: prof,
      data: { profil: 'complet', overrides: { surface: 'tablette', des_mode: 'serveur' } },
    });
    expect(profil.ok(), await profil.text()).toBeTruthy();
    for (const t of ctx.teams) {
      const pack = t.type === 'gnome' ? packs[0] : packs[1];
      await db.execute('UPDATE gl_teams SET mascot_id = ? WHERE id = ?', [pack.catalogId, t.id]);
    }
    const gnomes = ctx.teams.filter((t) => t.type === 'gnome');
    const licornes = ctx.teams.filter((t) => t.type !== 'gnome');
    const equipeA = gnomes[0];
    const equipeB = licornes[0];

    const lien = await (
      await request.get(`/api/gl/classes/${ctx.cls.id}/lien`, { headers: prof })
    ).json();
    const jetonClasse = new URL(lien.url, 'http://gl.local/').searchParams.get('classe');
    const rejoindre = async (ecran, equipe) => {
      await ecran.page.goto(`/?classe=${encodeURIComponent(jetonClasse)}`);
      await ecran.page.getByTestId(`gl-class-link-team-${equipe.id}`).click();
      await expect(ecran.page.getByTestId('gl-class-link-attente')).toBeVisible();
      await poster('/tenir/sessions/accepter-tout');
      await expect(ecran.page.getByTestId('gl-team-session')).toBeVisible({ timeout: 60_000 });
    };

    // --- Ouverture : la tablette de l'équipe A et la projection ------------------------------
    const tablette = await ouvrirEcran(browser, TABLETTE, 'tablette');
    const ouvertureTablette = Date.now();
    await rejoindre(tablette, equipeA);
    const jetonProjection = await poster('/projection-token');
    const projection = await ouvrirEcran(browser, TABLEAU, 'projection');
    const ouvertureProjection = Date.now();
    await projection.page.goto(
      jetonProjection.url || `/?projection=${encodeURIComponent(jetonProjection.token)}`,
    );
    await expect(projection.page.getByTestId('gl-projection')).toBeVisible({ timeout: 60_000 });

    // Le tour s'ouvre : les pions s'animent sur les deux écrans.
    await poster('/tenir/tour/ouvrir');
    await poster('/tenir/tour/phase', { phase: 'jeu' });
    const gros = tablette.page.locator('.gl-tenir-moment__gros');
    await expect(gros).toHaveAttribute('data-geste', /.+/, { timeout: 60_000 });
    // Premier chargement : quinze secondes après l'ouverture du tour.
    await tablette.page.waitForTimeout(15_000);
    const debutFenetre = Date.now();
    await tablette.page.waitForTimeout(FENETRE_MS);
    const finFenetre = Date.now();

    // --- Un tour joué -------------------------------------------------------------------------
    const gestes = {};
    const moment = tablette.page.getByTestId('gl-tenir-moment');

    // 1. Le prof joue le jet de l'équipe A (rang 3, sous le voile : la case question du rang 5).
    await db.execute('UPDATE gl_teams SET position_marker_id = ? WHERE id = ?', [
      ctx.markers[3].id,
      equipeA.id,
    ]);
    await db.execute(
      `INSERT INTO gl_game_tenir_state (game_id, voile_position) VALUES (?, 5)
       ON DUPLICATE KEY UPDATE voile_position = 5`,
      [gameId],
    );
    let arreter = await veiller(
      tablette.page,
      '() => !!document.querySelector(\'.gl-tenir-moment__gros[data-geste="repondre"]\')',
    );
    await poster('/tenir/lancer', { mode: 'physique', teamId: equipeA.id, faces: [1, 1] });
    const t0Jet = Date.now();
    await expect(gros).toHaveAttribute('data-geste', 'repondre', { timeout: 60_000 });
    await tablette.page.waitForTimeout(500);
    gestes.jetDuProfVuSurLaTablette = { apparitionMs: apparition(await arreter(), t0Jet) };

    // 2. La réponse de case, sur la tablette.
    await gros.click();
    const carte = tablette.page.getByTestId('gl-tenir-question');
    await expect(carte).toBeVisible();
    const enonce = (await carte.locator('.gl-tenir-question__enonce').innerText()).trim();
    const row = await db.queryOne(
      `SELECT reponse_correcte, choix_a, choix_b, choix_c, choix_d, choix_e
         FROM gl_qcm_questions WHERE question = ? LIMIT 1`,
      [enonce],
    );
    const juste = String(row[`choix_${String(row.reponse_correcte).toLowerCase()}`] || '').trim();
    await carte.locator('label', { hasText: juste }).first().locator('input').check();
    const valider = carte.locator('.gl-tenir-question__actions button').first();
    await expect(valider).toBeEnabled({ timeout: 20_000 });
    arreter = await veiller(
      tablette.page,
      '() => !!document.querySelector(\'[data-testid="gl-tenir-moment"] [data-geste="repondre"]\')',
    );
    await valider.click();
    await expect(moment).not.toHaveAttribute('data-etat', 'question', { timeout: 30_000 });
    // « Continuer » dès qu'il paraît, comme un élève : c'est là que « Répondre » revenait.
    const continuer = tablette.page.getByTestId('gl-tenir-continuer');
    if (await continuer.isVisible().catch(() => false)) await continuer.click();
    await tablette.page.waitForTimeout(VEILLE_MS);
    gestes.reponseDeCase = analyser(await arreter(), await finDuPost(tablette.page, '/qcm/answer'));

    // 3. La sonde (une bonne réponse sous le voile en donne une).
    const plateau = tablette.page.getByTestId('gl-tenir-plateau');
    const toucherLePlateau = async () => {
      const image = await plateau.locator('.gl-board-fit-layer').first().boundingBox();
      await tablette.page.mouse.click(image.x + image.width * 0.36, image.y + image.height * 0.335);
    };
    const etat = await moment.getAttribute('data-etat');
    if (etat === 'sonde') {
      arreter = await veiller(
        tablette.page,
        "() => document.querySelector('[data-testid=\"gl-tenir-moment\"]')?.dataset.etat === 'sonde'",
      );
      await toucherLePlateau();
      await expect(moment).toHaveAttribute('data-etat', 'retour', { timeout: 30_000 });
      await tablette.page.waitForTimeout(1_000);
      gestes.sonde = analyser(await arreter(), await finDuPost(tablette.page, '/chasse/fouiller'));
      await tablette.page.getByTestId('gl-tenir-continuer').click();
    } else {
      gestes.sonde = { saute: `carte du moment « ${etat} »` };
    }

    // 4. Une fouille.
    const fouiller = tablette.page.locator('.gl-tenir-moment__gros[data-geste="fouiller"]');
    if (await fouiller.isVisible({ timeout: 20_000 }).catch(() => false)) {
      await fouiller.click();
      await expect(moment).toHaveClass(/is-fouille/, { timeout: 20_000 });
      arreter = await veiller(
        tablette.page,
        '() => !!document.querySelector(\'[data-testid="gl-tenir-moment"].is-fouille\')',
      );
      await toucherLePlateau();
      await tablette.page.waitForTimeout(VEILLE_MS / 2);
      gestes.fouille = analyser(
        await arreter(),
        await finDuPost(tablette.page, '/chasse/fouiller'),
      );
    } else {
      gestes.fouille = { saute: 'pas de geste « fouiller »' };
    }

    // 5. Le jet depuis la tablette de l'équipe B (dés tirés par l'application).
    const tabletteB = await ouvrirEcran(browser, TABLETTE, 'tabletteB');
    const ouvertureTabletteB = Date.now();
    await rejoindre(tabletteB, equipeB);
    const grosB = tabletteB.page.locator('.gl-tenir-moment__gros[data-geste="lancer"]');
    await expect(grosB).toBeVisible({ timeout: 60_000 });
    arreter = await veiller(
      tabletteB.page,
      "() => !!document.querySelector('[data-geste=\"lancer\"]') || [...document.querySelectorAll('button')].some((b) => /^Lancer \\d+ dés$/.test(b.textContent.trim()))",
    );
    await grosB.click();
    // Second écran « Lancer n dés » (retiré par le lot des-1) : on le touche s'il paraît.
    const lancerN = tabletteB.page
      .getByTestId('gl-tour-des')
      .getByRole('button', { name: /^Lancer \d+ dés$/ });
    if (await lancerN.isVisible({ timeout: 3_000 }).catch(() => false)) await lancerN.click();
    await tabletteB.page.waitForTimeout(VEILLE_MS);
    gestes.jetDeLaTablette = analyser(
      await arreter(),
      await finDuPost(tabletteB.page, '/tenir/lancer'),
    );
    const finTour = Date.now();

    // --- Relevé -------------------------------------------------------------------------------
    const ecrans = {};
    for (const [ecran, ouverture] of [
      [tablette, ouvertureTablette],
      [projection, ouvertureProjection],
      [tabletteB, ouvertureTabletteB],
    ]) {
      const entrees = await imagesDe(ecran.page);
      const fin = await maintenant(ecran.page);
      const premier = ecran === tabletteB ? ouverture + 15_000 : debutFenetre;
      ecrans[ecran.nom] = {
        chargement: resumer(entrees, ouverture - 5_000, premier),
        fenetre: ecran === tabletteB ? null : resumer(entrees, debutFenetre, finFenetre),
        tour: resumer(entrees, ecran === tabletteB ? premier : finFenetre, finTour + 1),
        total: resumer(entrees, ouverture - 5_000, fin + 1),
        tempsReel: await tempsReelDe(ecran.page),
      };
    }
    const enTetes = await request.get(packs[0] && `${IMAGES}${packs[0].id}/assets/cell-r0-c0.png`);
    const mesure = {
      date: new Date().toISOString(),
      reseauSimule: { latenceMs: LATENCE_MS, debitKbits: DEBIT_KBITS },
      fenetreS: Math.round(FENETRE_MS / 1000),
      packs: packs.map((p) => ({ fichiers: p.fichiers })),
      enTetesImage: {
        cacheControl: enTetes.headers()['cache-control'] || null,
        etag: enTetes.headers().etag ? 'oui' : 'non',
      },
      ecrans,
      gestes,
    };
    const fichier = path.join(__dirname, '..', SORTIE);
    let tout = {};
    try {
      tout = JSON.parse(fs.readFileSync(fichier, 'utf8'));
    } catch (_) {
      tout = {};
    }
    tout[SERIE] = mesure;
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    fs.writeFileSync(fichier, `${JSON.stringify(tout, null, 2)}\n`);
    console.log(JSON.stringify(mesure, null, 2));

    for (const ecran of [tablette, projection, tabletteB]) await ecran.context.close();
    await regler('gameplay.oiseau_temoin_pack_id', '');
    await regler('gameplay.tenir_delai_debat_secondes', 8);
    for (const p of packs) await retirerPack(p);
  });
});
