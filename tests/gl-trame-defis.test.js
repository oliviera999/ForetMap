'use strict';

/**
 * « Tenir à deux », lot 3, § 8.4 — défis de la Trame : données de partie, API, récompenses.
 * - liste selon le peuple, le plateau et la progression ; les solutions ne quittent jamais le
 *   serveur ; sauvegarde stricte (409 `edit_conflict`) ; bornes d'un état ;
 * - récompense : à la première réussite d'une unité seulement, sous le plafond hebdomadaire de
 *   pages, jamais un feuillet de chasse, **aucune ressource** ;
 * - mode équipe (tablette hors tour, prof) : chaque membre présent est compté ;
 * - suivi du prof : tri alphabétique, export CSV.
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const {
  createTenirGame,
  importExempleChasse,
  ouvrirTourEnJeu,
  readPlayerBourses,
  setGlSetting,
  ouvrirTablette,
} = require('./helpers/glTenirFixtures');
const { runImports } = require('../scripts/gl-import-tenir');
const core = require('../lib/shared/glTrameCore');
const { createMetricContext } = require('../lib/glRewardsMetrics');
const { checkTenirInvariantsFromDb } = require('../lib/glTenirInvariants');
const { getGameplaySettings } = require('../lib/glSettings');
const { presentJournalEvent } = require('../lib/glJournalPresent');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
const lire = (nom) => JSON.parse(fs.readFileSync(path.join(EXEMPLE, `${nom}.json`), 'utf8'));
const RESEAUX = lire('trame-reseaux').reseaux;
const reseau = (biome) => RESEAUX.find((r) => r.biome === biome);

let ctx;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const api = (p) => `/api/gl/games/${ctx.game.id}${p}`;
const team = (i) => ctx.teams[i];
const membres = (i) => ctx.players.filter((p) => Number(p.teamId) === Number(team(i).id));
const lister = (token, q = '') =>
  request(app)
    .get(api(`/defis${q}`))
    .set(auth(token));
const ouvrir = (token, body) => request(app).post(api('/defis')).set(auth(token)).send(body);
const voir = (token, id) =>
  request(app)
    .get(api(`/defis/${id}`))
    .set(auth(token));
const sauver = (token, id, revision, etat) =>
  request(app)
    .put(api(`/defis/${id}`))
    .set(auth(token))
    .send({ revision, etat });

/** Une fin de niveau : les liens acceptés, une flèche vers un décomposeur, les plantes sans mangeur. */
function solution(biome, niveau) {
  const m = core.buildReseau(reseau(biome), niveau);
  const dec = m.decomposeurs[0];
  return [
    ...m.liens.map((l) => ({ de: l.de, vers: l.vers })),
    { de: m.cartes[0].code, vers: dec },
    ...m.cartes
      .filter((c) => c.role === 'producteur' && !m.liens.some((l) => l.de === c.code))
      .map((c) => ({ de: c.code, vers: dec })),
  ];
}

/** Placer, puis « Vérifier ensemble » (DEC-132) : la réussite ne se constate qu'à la vérification. */
async function reussir(token, type, unite, etat) {
  const cree = await ouvrir(token, { type, unite });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const pose = await sauver(token, cree.body.defi.id, cree.body.defi.revision, etat);
  assert.equal(pose.status, 200, JSON.stringify(pose.body));
  assert.equal(pose.body.defi.statut, 'en_cours', 'aucun verdict avant la vérification');
  const res = await sauver(token, cree.body.defi.id, pose.body.defi.revision, {
    ...etat,
    verifie: true,
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.defi.statut, 'reussi', JSON.stringify(res.body.defi).slice(0, 400));
  return res.body;
}

const sommeDesBourses = async () => {
  let total = 0;
  for (const p of ctx.players) {
    const b = await readPlayerBourses(p.id);
    total += b.health + b.power;
  }
  return total;
};
const mouvements = async () =>
  Number(
    (
      await db.queryOne('SELECT COUNT(*) AS n FROM gl_resource_ledger WHERE game_id = ?', [
        ctx.game.id,
      ])
    ).n,
  );

let gnome;
let autreGnome;
let licorne;
/** Rubrique d'une liste : le type, et la famille quand « ranger » en compte deux. */
const rubrique = (t) => (t.famille ? `${t.type}:${t.famille}` : t.type);
/** Les défis ouverts aux deux peuples (ensemble unifié, M21), à la suite de ceux du peuple. */
const COMMUNS = ['ranger:role', 'ranger:pays', 'adaptation'];

before(async () => {
  await db.initSchema();
  ctx = await createTenirGame({ stamp: Date.now(), plateau: 1 });
  await importExempleChasse(db, { game: ctx.game });
  for (const fichier of [
    'trame-reseaux',
    'trame-fils',
    'trame-reparer',
    'trame-ranger',
    'trame-adaptations',
  ]) {
    const [rep] = await runImports(db, { fichier, dossier: EXEMPLE });
    assert.deepEqual(rep.errors, [], fichier);
  }
  // Six pages de veillée du plateau 1, hors de toute zone de chasse : assez pour toutes les
  // réussites de la suite, sur une base neuve comme sur une base déjà servie (la lettre « d »
  // est réservée au test des pages tirables).
  for (const lettre of ['a', 'b', 'c', 'e', 'f', 'g']) {
    await db.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible, biome_slug,
          plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES (?, 'feuillet', ?, 'La forêt respire.', 'La forêt respire.', 'La forêt respire.', 'jungle_afc',
          1, 'boite', ?, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif', ordre_voyage = VALUES(ordre_voyage)`,
      [`trame-test-p1-${lettre}`, `Page de veillée ${lettre}`, -10 + lettre.charCodeAt(0) - 97],
    );
  }
  [gnome, autreGnome] = membres(0);
  [licorne] = membres(2);
  // La suite compte les pages une à une : limite de veillée à 2 (défaut : 4), rendue à la fin.
  await setGlSetting('gameplay.tenir_pages_par_semaine', 2);
});

after(async () => {
  await setGlSetting('gameplay.tenir_pages_par_semaine', 4);
});

test('liste : les défis de son peuple, sur les deux biomes du plateau, niveaux ouverts l’un après l’autre', async () => {
  const g = await lister(gnome.token);
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.actifs, true);
  assert.equal(g.body.mode, 'individuel');
  assert.deepEqual(g.body.types.map(rubrique), ['retisser', 'reparer', ...COMMUNS]);
  const retisser = g.body.defis.filter((d) => d.type === 'retisser');
  assert.deepEqual(
    retisser.map((d) => [d.unite, d.disponible]),
    [
      ['jungle_afc:5', true],
      ['jungle_afc:7', false],
      ['jungle_afc:9', false],
      ['jungle_afc:12', false],
      ['savane:5', true],
      ['savane:7', false],
      ['savane:9', false],
      ['savane:12', false],
    ],
  );
  assert.deepEqual(
    g.body.defis.filter((d) => d.type === 'reparer').map((d) => d.unite),
    ['p1'],
  );
  assert.deepEqual(g.body.pages, { utilisees: 0, plafond: 2 });
  const l = await lister(licorne.token);
  assert.deepEqual(l.body.types.map(rubrique), ['alteree', 'fils', ...COMMUNS]);
  assert.equal(l.body.defis.filter((d) => d.type === 'alteree').length, 6);
  // La liste ne dit rien des solutions.
  assert.ok(
    !/liens_acceptes|"liens"|"effets"|categorie/.test(
      JSON.stringify(g.body) + JSON.stringify(l.body),
    ),
  );
});

test('Retisser : classement de ses flèches, sauvegarde stricte, fin de niveau — sans jamais recevoir la solution', async () => {
  const bourses = await sommeDesBourses();
  const livre = await mouvements();
  const cree = await ouvrir(gnome.token, { type: 'retisser', unite: 'jungle_afc:5' });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const defi = cree.body.defi;
  assert.equal(defi.mode, 'individuel');
  assert.equal(defi.statut, 'en_cours');
  assert.equal(defi.revision, 0);
  assert.equal(defi.cartes.length, 5);
  assert.deepEqual(defi.fleches, []);
  assert.match(defi.critere, /chaque plante a une suite/);
  assert.equal(defi.liens, undefined, 'les liens acceptés restent au serveur');
  assert.ok(!JSON.stringify(defi).includes('pourquoi'));
  // Reprendre : même défi.
  const repris = await ouvrir(gnome.token, { type: 'retisser', unite: 'jungle_afc:5' });
  assert.equal(repris.body.defi.id, defi.id);

  // Vérifier sans aucune flèche : refusé (DEC-132), rien n'est écrit.
  const vide = await sauver(gnome.token, defi.id, 0, { fleches: [], verifie: true });
  assert.equal(vide.status, 409, JSON.stringify(vide.body));
  assert.equal(vide.body.code, 'DEFI_VERIFIER_INCOMPLET');
  assert.equal(vide.body.error, 'Placez toutes les cartes avant de vérifier.');

  // Une flèche à l'envers et une flèche non prévue : posées sans aucun verdict.
  const deuxFleches = [
    { de: 'SP0023', vers: 'SP0045' },
    { de: 'DEC', vers: 'SP0045' },
  ];
  const essai = await sauver(gnome.token, defi.id, 0, {
    fleches: [...deuxFleches, { de: 'SP0045', vers: 'INCONNUE' }],
    positions: { SP0045: { x: 250, y: 12.34 } },
    intrus: 'écarté',
    verdict: {
      n: 9,
      complet: true,
      fleches: [{ de: 'DEC', vers: 'SP0045', classement: 'trouvee' }],
    },
  });
  assert.equal(essai.status, 200, JSON.stringify(essai.body));
  assert.deepEqual(
    essai.body.defi.fleches.map((f) => [f.classement, f.message]),
    [
      ['posee', ''],
      ['posee', ''],
    ],
  );
  assert.equal(essai.body.defi.posees, 2);
  assert.equal(essai.body.defi.manquent, null);
  assert.equal(essai.body.defi.verifications, 0, 'le verdict de l’écran est ignoré');
  assert.deepEqual(essai.body.defi.positions, { SP0045: { x: 100, y: 12.3 } });
  assert.equal(essai.body.defi.revision, 1);
  assert.equal(essai.body.defi.complet, false);
  assert.equal(essai.body.reussite, null);

  // « Vérifier ensemble » : le sens s'explique, un lien non prévu reçoit « Pas encore. », et
  // le nombre de liens qui manquent est dit.
  const verifie = await sauver(gnome.token, defi.id, 1, { fleches: deuxFleches, verifie: true });
  assert.equal(verifie.status, 200, JSON.stringify(verifie.body));
  assert.deepEqual(
    verifie.body.defi.fleches.map((f) => f.classement),
    ['inversee', 'a_discuter'],
  );
  assert.equal(
    verifie.body.defi.fleches[0].message,
    'Regarde le sens : la flèche va de celui qui est mangé vers celui qui mange.',
  );
  assert.equal(verifie.body.defi.fleches[1].message, 'Pas encore.');
  assert.ok(verifie.body.defi.manquent >= 1);
  assert.equal(verifie.body.defi.verifications, 1);
  assert.equal(verifie.body.defi.statut, 'en_cours');

  // Révision dépassée (un autre appareil a enregistré) : 409, rien n'est écrit.
  const conflit = await sauver(gnome.token, defi.id, 0, { fleches: [] });
  assert.equal(conflit.status, 409, JSON.stringify(conflit.body));
  assert.equal(conflit.body.code, 'edit_conflict');
  assert.equal(conflit.body.revision, 2);
  const relu = (await voir(gnome.token, defi.id)).body.defi;
  assert.equal(relu.fleches.length, 2);
  assert.equal(relu.fleches[0].classement, 'inversee', 'le verdict se relit');
  const sansRevision = await request(app)
    .put(api(`/defis/${defi.id}`))
    .set(auth(gnome.token))
    .send({ etat: {} });
  assert.equal(sansRevision.status, 400);

  // Au plus 60 flèches gardées.
  const trop = [];
  for (const de of defi.cartes)
    for (const vers of defi.cartes) trop.push({ de: de.code, vers: vers.code });
  const borne = await sauver(gnome.token, defi.id, 2, { fleches: [...trop, ...trop, ...trop] });
  assert.ok(borne.body.defi.fleches.length <= 60);

  // La solution posée ne réussit pas seule : il faut vérifier.
  const posee = await sauver(gnome.token, defi.id, 3, { fleches: solution('jungle_afc', 5) });
  assert.equal(posee.body.defi.statut, 'en_cours');
  assert.equal(posee.body.defi.complet, false);
  assert.ok(posee.body.defi.fleches.every((f) => f.classement === 'posee'));
  const fin = await sauver(gnome.token, defi.id, 4, {
    fleches: solution('jungle_afc', 5),
    verifie: true,
  });
  assert.equal(fin.status, 200, JSON.stringify(fin.body));
  assert.equal(fin.body.defi.verifications, 2);
  assert.equal(fin.body.defi.manquent, 0);
  assert.equal(fin.body.defi.statut, 'reussi');
  assert.equal(fin.body.defi.complet, true);
  const { piste, lumiere, pageGagnee, ...reussite } = fin.body.reussite;
  assert.deepEqual(reussite, {
    premiere: true,
    page: true,
    pagesEpuisees: false,
    message: null,
  });
  // M20 : la réussite ouvre aussi une piste (une page endormie se révèle) ; en individuel, la
  // Lumière ne bouge pas.
  assert.equal(lumiere, 0);
  if (piste) {
    const zone = await db.queryOne(
      `SELECT p.etat FROM gl_game_chasse_pages p INNER JOIN gl_chasse_zones z ON z.id = p.zone_id
        WHERE p.game_id = ? AND z.zone_key = ?`,
      [ctx.game.id, piste],
    );
    assert.equal(zone.etat, 'revelee');
  }

  // Récompense : une page de veillée à son nom, hors zones de chasse ; aucune ressource.
  const ligne = await db.queryOne(
    'SELECT page_feuillet_code, mode FROM gl_trame_reussites WHERE game_id = ? AND player_id = ?',
    [ctx.game.id, gnome.id],
  );
  assert.ok(ligne.page_feuillet_code);
  // Chantier « pages » : la page gagnée est nommée à qui vient de réussir.
  const titre = await db.queryOne('SELECT titre FROM gl_lore_feuillets WHERE feuillet_code = ?', [
    ligne.page_feuillet_code,
  ]);
  assert.deepEqual(pageGagnee, { feuilletCode: ligne.page_feuillet_code, titre: titre.titre });
  const chasse = await db.queryOne(
    'SELECT COUNT(*) AS n FROM gl_chasse_zones WHERE feuillet_code = ?',
    [ligne.page_feuillet_code],
  );
  assert.equal(Number(chasse.n), 0, 'jamais un feuillet de chasse');
  const page = await db.queryOne(
    'SELECT discovered_source, discovered_by_player_id FROM gl_game_feuillet_states WHERE game_id = ? AND team_id = ? AND feuillet_code = ?',
    [ctx.game.id, team(0).id, ligne.page_feuillet_code],
  );
  assert.equal(page.discovered_source, 'defi');
  assert.equal(String(page.discovered_by_player_id), String(gnome.id));
  assert.equal(await sommeDesBourses(), bourses, 'aucun cœur, aucune gemme');
  assert.equal(await mouvements(), livre, 'aucun mouvement au grand livre');
  const inv = await checkTenirInvariantsFromDb(db, ctx.game.id, {
    settings: await getGameplaySettings(),
  });
  assert.deepEqual(inv.violations || [], []);

  // Évènement libellé, sans nom d'élève.
  const evt = await db.queryOne(
    "SELECT team_id, actor_id, payload_json FROM gl_game_events WHERE game_id = ? AND event_type = 'defi_trame_reussi' ORDER BY id DESC LIMIT 1",
    [ctx.game.id],
  );
  const payload = JSON.parse(evt.payload_json);
  assert.deepEqual(
    [payload.type, payload.unite, payload.mode],
    ['retisser', 'jungle_afc:5', 'individuel'],
  );
  const libelle = presentJournalEvent(
    { eventType: 'defi_trame_reussi', teamId: team(0).id, payload },
    {
      teamsById: { [team(0).id]: { id: team(0).id, name: 'Gnomes A' } },
      forPlayer: true,
      tenir: true,
    },
  );
  assert.match(libelle.body, /« Retisser » réussi/);
  assert.ok(!libelle.body.includes('joueur-'));

  // Enregistrer à nouveau un défi réussi ne récompense pas deux fois ; le niveau 7 s'ouvre.
  const encore = await sauver(gnome.token, defi.id, 5, {
    fleches: solution('jungle_afc', 5),
    verifie: true,
  });
  assert.equal(encore.body.reussite, null);
  const liste = await lister(gnome.token);
  const niveau7 = liste.body.defis.find((d) => d.unite === 'jungle_afc:7');
  assert.equal(niveau7.disponible, true);
  assert.equal(liste.body.defis.find((d) => d.unite === 'jungle_afc:5').statut, 'reussi');
  assert.deepEqual(liste.body.pages, { utilisees: 1, plafond: 2 });

  // Plus aucune page à donner dans ce chapitre : la liste le dit avant tout défi.
  const pool = await db.queryAll(
    "SELECT feuillet_code FROM gl_lore_feuillets WHERE statut = 'actif' AND type <> 'copiste'",
  );
  const codes = pool.map((p) => p.feuillet_code);
  const marques = codes.map(() => '?').join(', ');
  await db.execute(
    `UPDATE gl_lore_feuillets SET statut = 'brouillon' WHERE feuillet_code IN (${marques})`,
    codes,
  );
  try {
    assert.deepEqual((await lister(gnome.token)).body.pages, {
      utilisees: 1,
      plafond: 2,
      epuisees: true,
    });
  } finally {
    await db.execute(
      `UPDATE gl_lore_feuillets SET statut = 'actif' WHERE feuillet_code IN (${marques})`,
      codes,
    );
  }
});

test('plafond : la limite de veillée atteinte, la troisième unité compte, sans page', async () => {
  const deux = await reussir(gnome.token, 'retisser', 'jungle_afc:7', {
    fleches: solution('jungle_afc', 7),
  });
  assert.equal(deux.reussite.page, true);
  const trois = await reussir(gnome.token, 'retisser', 'savane:5', {
    fleches: solution('savane', 5),
  });
  assert.deepEqual(trois.reussite, {
    premiere: true,
    page: false,
    pageGagnee: null,
    pagesEpuisees: false,
    message: null,
    piste: null,
    lumiere: 0,
  });
  const pages = await db.queryOne(
    'SELECT COUNT(*) AS n FROM gl_trame_reussites WHERE player_id = ? AND page_feuillet_code IS NOT NULL',
    [gnome.id],
  );
  assert.equal(Number(pages.n), 2);
  // Trois unités : le badge Tisserand et le regard les comptent.
  assert.equal(await createMetricContext(db, gnome.id).value('trame_retisser'), 3);
  assert.equal(await createMetricContext(db, gnome.id).value('trame_alteree'), 0);
  const { TENIR_BADGE_SOURCES } = require('../lib/glTenirBadges');
  assert.equal(await TENIR_BADGE_SOURCES.defis_trame_retisser(db, gnome.id), 3);
  assert.equal(await TENIR_BADGE_SOURCES.defis_trame(db, gnome.id), 3);
  const moi = await request(app).get('/api/gl/voyageur/me').set(auth(gnome.token));
  if (moi.status === 200) {
    const source = moi.body.regards.proche.sources.find((s) => s.key === 'defi');
    assert.equal(source.count, 3, 'un point de regard par unité réussie');
  }
});

test('droits : défi de l’autre peuple, niveau fermé, défi d’un autre, mode équipe depuis un compte', async () => {
  const autrePeuple = await ouvrir(gnome.token, { type: 'alteree', unite: 'savane:SP0095' });
  assert.equal(autrePeuple.status, 403, JSON.stringify(autrePeuple.body));
  assert.equal(autrePeuple.body.code, 'DEFI_AUTRE_PEUPLE');
  const ferme = await ouvrir(gnome.token, { type: 'retisser', unite: 'savane:9' });
  assert.equal(ferme.status, 409);
  assert.equal(ferme.body.code, 'DEFI_NIVEAU_FERME');
  const inconnu = await ouvrir(gnome.token, { type: 'retisser', unite: 'taiga:5' });
  assert.equal(inconnu.status, 404);
  assert.equal((await ouvrir(gnome.token, { type: 'tricot', unite: 'p1' })).status, 400);
  const enEquipe = await ouvrir(gnome.token, { type: 'reparer', unite: 'p1', mode: 'equipe' });
  assert.equal(enEquipe.status, 403);
  assert.equal(enEquipe.body.code, 'DEFI_EQUIPE_RESERVE');

  const mien = (await lister(gnome.token)).body.defis.find((d) => d.unite === 'jungle_afc:5');
  const lecture = await voir(autreGnome.token, mien.defiId);
  assert.equal(lecture.status, 403);
  assert.equal(lecture.body.code, 'DEFI_AUTRE_PORTEUR');
  const ecriture = await sauver(autreGnome.token, mien.defiId, 0, { fleches: [] });
  assert.equal(ecriture.status, 403);
  // Le prof lit un défi individuel, mais ne le joue pas à la place de l'élève.
  assert.equal((await voir(ctx.adminToken, mien.defiId)).status, 200);
  assert.equal((await sauver(ctx.adminToken, mien.defiId, 0, { fleches: [] })).status, 403);
  assert.equal((await voir(gnome.token, 99999999)).status, 404);
  // Sans compte ni session : refusé.
  assert.equal((await request(app).get(api('/defis'))).status, 401);
});

test('La trame altérée : réseau déjà tissé, « Pas encore » sans la réponse, puis la cascade expliquée', async () => {
  const model = core.buildReseau(reseau('savane'), 9);
  const lion = model.cartes.find((c) => c.nom.startsWith('Lion')).code;
  const cree = await ouvrir(licorne.token, { type: 'alteree', unite: `savane:${lion}` });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const defi = cree.body.defi;
  assert.equal(defi.retiree, lion);
  assert.equal(defi.cartes.length, 9);
  assert.ok(defi.liens.length > 0, 'le réseau du niveau 9 est donné tissé');
  assert.equal(defi.verification, null);
  assert.ok(
    !/augmente|diminue|disparait/.test(JSON.stringify(defi)),
    'la cascade reste au serveur',
  );

  const attendu = core.cascade(model, lion).effets;
  const justes = Object.fromEntries(
    model.cartes.filter((c) => c.code !== lion).map((c) => [c.code, attendu[c.code] || 'rien']),
  );
  const zebre = model.cartes.find((c) => c.nom.startsWith('Zèbre')).code;
  // Sans « Vérifier », rien n'est jugé.
  const brouillon = await sauver(licorne.token, defi.id, 0, { predictions: justes });
  assert.equal(brouillon.body.defi.verification, null);
  assert.equal(brouillon.body.defi.statut, 'en_cours');
  // Vérifier avec une carte sans prédiction : refusé.
  const { [zebre]: _sansZebre, ...presqueTout } = justes;
  const incomplet = await sauver(licorne.token, defi.id, 1, {
    predictions: presqueTout,
    verifie: true,
  });
  assert.equal(incomplet.status, 409);
  assert.equal(incomplet.body.code, 'DEFI_VERIFIER_INCOMPLET');
  const presque = await sauver(licorne.token, defi.id, 1, {
    predictions: { ...justes, [zebre]: 'disparait' },
    verifie: true,
  });
  assert.equal(presque.body.defi.complet, false);
  const carte = presque.body.defi.verification.find((c) => c.code === zebre);
  assert.deepEqual(carte, { code: zebre, juste: false, message: 'Pas encore.' });
  // La carte fausse retourne à la pile ; les justes restent fixées, même si l'écran les change.
  assert.equal(presque.body.defi.predictions[zebre], undefined);
  assert.equal(presque.body.defi.pourAllerPlusLoin, null);
  const autre = model.cartes.find((c) => c.code !== lion && c.code !== zebre).code;
  const deplace = await sauver(licorne.token, defi.id, 2, {
    predictions: { ...justes, [autre]: justes[autre] === 'rien' ? 'augmente' : 'rien' },
  });
  assert.equal(deplace.body.defi.predictions[autre], justes[autre]);
  // Reposée, la carte fausse perd son verdict, et elle seule.
  assert.equal(
    deplace.body.defi.verification.find((c) => c.code === zebre),
    undefined,
    'le verdict de la carte reposée est effacé',
  );
  assert.ok(deplace.body.defi.verification.find((c) => c.code === autre)?.juste);
  assert.equal(deplace.body.defi.statut, 'en_cours');
  const fin = await sauver(licorne.token, defi.id, 3, { predictions: justes, verifie: true });
  assert.equal(fin.body.defi.statut, 'reussi');
  assert.ok(fin.body.defi.verification.every((c) => c.juste && c.message !== 'Pas encore.'));
  assert.match(fin.body.defi.pourAllerPlusLoin, /^Avec plus de /);
  assert.equal(fin.body.reussite.premiere, true);
  assert.equal(await createMetricContext(db, licorne.id).value('trame_alteree'), 1);
});

test('Les fils cachés et Réparer : mêmes règles ; la leçon n’arrive qu’une fois les six espèces rangées', async () => {
  const fils = core.buildFils(lire('trame-fils').chapitres[0]);
  const f = await ouvrir(licorne.token, { type: 'fils', unite: 'p1' });
  assert.equal(f.status, 201, JSON.stringify(f.body));
  assert.equal(f.body.defi.cartes.length, 9);
  assert.equal(f.body.defi.liens, undefined);
  const inverse = await sauver(licorne.token, f.body.defi.id, 0, {
    fleches: [{ de: 'B', vers: 'A' }],
    verifie: true,
  });
  assert.equal(inverse.body.defi.fleches[0].classement, 'inversee');
  assert.match(inverse.body.defi.fleches[0].message, /de la cause vers son effet/);
  assert.equal(inverse.body.defi.manquent, fils.liens.length);
  const finFils = await sauver(licorne.token, f.body.defi.id, 1, {
    fleches: fils.liens.map((l) => ({ de: l.de, vers: l.vers })),
    verifie: true,
  });
  assert.equal(finFils.body.defi.statut, 'reussi');

  const ch = lire('trame-reparer').chapitres[0];
  const r = await ouvrir(autreGnome.token, { type: 'reparer', unite: 'p1' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const defi = r.body.defi;
  assert.equal(defi.aClasser.length, 6);
  assert.ok(
    defi.aClasser.every((e) => e.categorie === undefined),
    'les catégories restent au serveur',
  );
  // DEC-134 : chaque espèce à ranger est servie avec son indice.
  const indices = Object.fromEntries(ch.a_classer.map((e) => [e.code, e.indice]));
  assert.ok(defi.aClasser.every((e) => e.indice && e.indice === indices[e.code]));
  assert.equal(defi.lecon, null);
  assert.deepEqual(defi.especes, []);
  const bon = Object.fromEntries(ch.a_classer.map((e) => [e.code, e.categorie]));
  const premier = ch.a_classer[0].code;
  const faux = bon[premier] === 'pas_menace' ? 'fragile' : 'pas_menace';
  // Placer sans vérifier : aucun verdict, même tout juste.
  const place = await sauver(autreGnome.token, defi.id, 0, { rangement: bon });
  assert.equal(place.body.defi.rangementVerifie, null);
  assert.equal(place.body.defi.rangementComplet, false);
  assert.equal(place.body.defi.lecon, null);
  const mal = await sauver(autreGnome.token, defi.id, 1, {
    rangement: { ...bon, [premier]: faux },
    verifie: true,
  });
  assert.equal(mal.body.defi.rangementComplet, false);
  assert.equal(mal.body.defi.lecon, null);
  assert.equal(
    mal.body.defi.rangementVerifie.find((c) => c.code === premier).message,
    'Pas encore.',
  );
  assert.equal(mal.body.defi.rangement[premier], undefined, 'rendue à la pile');
  assert.equal(mal.body.defi.verifications, 1);
  const range = await sauver(autreGnome.token, defi.id, 2, { rangement: bon, verifie: true });
  assert.equal(range.body.defi.rangementComplet, true);
  assert.equal(range.body.defi.lecon, ch.lecon);
  assert.equal(range.body.defi.especes.length, ch.especes.length);
  assert.ok(
    range.body.defi.especes.every((e) => e.mesures === undefined),
    'mesures acceptées non servies',
  );
  assert.equal(range.body.defi.mesures.length, 11);
  assert.equal(range.body.defi.requises, 2);
  assert.equal(range.body.defi.statut, 'en_cours');
  const [e1, e2] = ch.especes;
  const etatFinal = {
    rangement: bon,
    leconLue: true,
    mesures: { [e1.code]: [e1.mesures[0]], [e2.code]: [e2.mesures[0]] },
    pourquoi: 'p'.repeat(400),
  };
  // Les mesures choisies ne réussissent pas seules : on les vérifie à leur tour.
  const choisies = await sauver(autreGnome.token, defi.id, 3, etatFinal);
  assert.equal(choisies.body.defi.statut, 'en_cours');
  assert.deepEqual(choisies.body.defi.mesuresVerifiees, []);
  const fin = await sauver(autreGnome.token, defi.id, 4, { ...etatFinal, verifie: true });
  assert.equal(fin.body.defi.statut, 'reussi');
  assert.equal(fin.body.defi.pourquoi.length, 280);

  // Lien entre les peuples : une espèce menacée signalée par une trame altérée réussie est
  // proposée en premier au prochain Réparer, et paraît dans « À réparer » du carnet. Aucun gain.
  const derniere = ch.especes[ch.especes.length - 1].code;
  await db.execute(
    `INSERT INTO gl_trame_reussites (game_id, player_id, team_id, type, unite, mode, semaine_iso, created_at)
     VALUES (?, ?, ?, 'alteree', ?, 'individuel', '2026-W01', NOW())`,
    [ctx.game.id, licorne.id, team(2).id, `jungle_afc:${derniere}`],
  );
  const relu = await voir(autreGnome.token, defi.id);
  assert.equal(relu.body.defi.especes[0].code, derniere);
  assert.equal(relu.body.defi.especes[0].signalee, true);
  const carnet = await request(app).get(api('/chasse')).set(auth(gnome.token));
  assert.equal(carnet.status, 200, JSON.stringify(carnet.body).slice(0, 200));
  assert.deepEqual(
    carnet.body.aReparer.map((e) => e.code),
    [derniere],
  );
  assert.deepEqual(
    (await lister(gnome.token)).body.aReparer.map((e) => e.code),
    [derniere],
  );
});

test('indices : gratuits, en échelle, sans effet sur la récompense', async () => {
  const cree = await ouvrir(autreGnome.token, { type: 'retisser', unite: 'jungle_afc:5' });
  const id = cree.body.defi.id;
  const demander = () =>
    request(app)
      .post(api(`/defis/${id}/indice`))
      .set(auth(autreGnome.token));
  const un = await demander();
  assert.equal(un.status, 200, JSON.stringify(un.body));
  assert.equal(un.body.indice.genre, 'consigne');
  assert.equal((await demander()).body.indice.genre, 'structure');
  assert.equal((await demander()).body.indice.genre, 'piste');
  const quatre = await demander();
  assert.equal(quatre.body.indice.genre, 'revelation');
  assert.ok(quatre.body.indice.lien.de && quatre.body.indice.lien.vers);
  assert.equal(quatre.body.indices, 4);
  // L'écran ne remet pas le compteur à zéro, et les indices ne retirent rien.
  const fin = await sauver(autreGnome.token, id, 0, {
    fleches: solution('jungle_afc', 5),
    indices: 0,
    verifie: true,
  });
  assert.equal(fin.body.defi.indices, 4);
  assert.equal(fin.body.reussite.premiere, true);
  assert.equal(fin.body.reussite.page, true);
  const autre = await request(app)
    .post(api(`/defis/${id}/indice`))
    .set(auth(gnome.token));
  assert.equal(autre.status, 403);
  // Altérée et Réparer ont leur propre échelle.
  const alteree = (await lister(licorne.token)).body.defis.find(
    (d) => d.type === 'alteree' && d.statut === 'reussi',
  );
  const aide = await request(app)
    .post(api(`/defis/${alteree.defiId}/indice`))
    .set(auth(licorne.token));
  assert.match(aide.body.indice.message, /la carte grisée a disparu/);
});

test('mode équipe : tablette hors tour ou prof ; chaque membre présent est compté', async () => {
  const equipe = team(1);
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: equipe.id });
  // Pendant un tour, les défis attendent.
  await ouvrirTourEnJeu(request, app, ctx);
  const liste = await lister(tablette.token);
  assert.equal(liste.status, 200, JSON.stringify(liste.body));
  assert.equal(liste.body.mode, 'equipe');
  assert.equal(liste.body.tourOuvert, true);
  const pendant = await ouvrir(tablette.token, { type: 'retisser', unite: 'jungle_afc:5' });
  assert.equal(pendant.status, 409, JSON.stringify(pendant.body));
  assert.equal(pendant.body.code, 'DEFI_TOUR_OUVERT');
  for (const body of [{ phase: 'souffle', dort: true }, { phase: 'clos' }]) {
    await request(app)
      .post(api('/tenir/tour/phase'))
      .set(auth(ctx.adminToken))
      .send(body)
      .expect(200);
  }
  const bourses = await sommeDesBourses();
  const cree = await ouvrir(tablette.token, { type: 'retisser', unite: 'jungle_afc:5' });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  assert.equal(cree.body.defi.mode, 'equipe');
  // Un élève de l'équipe ne joue pas le défi d'équipe depuis son compte ; une autre tablette non plus.
  const membre = membres(1)[0];
  assert.equal((await sauver(membre.token, cree.body.defi.id, 0, { fleches: [] })).status, 403);
  const autreTablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: team(0).id });
  assert.equal((await voir(autreTablette.token, cree.body.defi.id)).status, 403);
  const fin = await sauver(tablette.token, cree.body.defi.id, 0, {
    fleches: solution('jungle_afc', 5),
    verifie: true,
  });
  assert.equal(fin.status, 200, JSON.stringify(fin.body));
  assert.equal(fin.body.defi.statut, 'reussi');
  const lignes = await db.queryAll(
    "SELECT player_id, mode FROM gl_trame_reussites WHERE game_id = ? AND type = 'retisser' AND unite = 'jungle_afc:5' AND mode = 'equipe'",
    [ctx.game.id],
  );
  assert.deepEqual(
    lignes.map((l) => Number(l.player_id)).sort(),
    membres(1)
      .map((p) => Number(p.id))
      .sort(),
    'une ligne par membre présent',
  );
  const promises = await db.queryAll(
    "SELECT page_feuillet_code AS code FROM gl_trame_reussites WHERE game_id = ? AND type = 'retisser' AND unite = 'jungle_afc:5' AND mode = 'equipe' AND page_feuillet_code IS NOT NULL",
    [ctx.game.id],
  );
  if (promises.length) {
    const codes = promises.map((r) => String(r.code));
    assert.ok(codes.includes(fin.body.reussite.pageGagnee.feuilletCode), 'une page de l’équipe');
  } else assert.equal(fin.body.reussite.pageGagnee, null);
  assert.equal(await sommeDesBourses(), bourses, 'aucune ressource');
  // M20 : en mode équipe (la séance de Trame), la réussite ajoute 10 à la Lumière.
  assert.equal(fin.body.reussite.lumiere, 10);
  const lumiere = await db.queryOne('SELECT total FROM gl_game_lumiere WHERE game_id = ?', [
    ctx.game.id,
  ]);
  assert.ok(Number(lumiere?.total) >= 10, JSON.stringify(lumiere));

  // Le prof lance pour une équipe (teamId obligatoire) et joue le défi d'équipe.
  assert.equal((await ouvrir(ctx.adminToken, { type: 'fils', unite: 'p1' })).status, 400);
  const prof = await ouvrir(ctx.adminToken, { type: 'fils', unite: 'p1', teamId: team(3).id });
  assert.equal(prof.status, 201, JSON.stringify(prof.body));
  assert.equal(prof.body.defi.mode, 'equipe');
  const parLeProf = await sauver(ctx.adminToken, prof.body.defi.id, 0, {
    fleches: [
      { de: 'A', vers: 'B' },
      { de: 'C', vers: 'B' },
    ],
    verifie: true,
  });
  assert.equal(parLeProf.status, 200);
  assert.equal(parLeProf.body.defi.trouvees, 1);
  // En équipe, l'écran parle à l'équipe : « Regardez le sens », au « vous ».
  const aLEnvers = parLeProf.body.defi.fleches.find((f) => f.classement === 'inversee');
  if (aLEnvers) assert.match(aLEnvers.message, /^Regardez le sens/);
  const listeProf = await lister(ctx.adminToken, `?teamId=${team(3).id}`);
  assert.equal(listeProf.body.mode, 'equipe');
  assert.deepEqual(listeProf.body.types.map(rubrique), ['alteree', 'fils', ...COMMUNS]);
});

test('suivi du prof : tri alphabétique, unités et indices par élève, phrases à parcourir, export CSV', async () => {
  const eleve = await request(app).get(api('/defis/suivi')).set(auth(gnome.token));
  assert.equal(eleve.status, 403);
  const res = await request(app).get(api('/defis/suivi')).set(auth(ctx.adminToken));
  assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
  const noms = res.body.eleves.map((e) => e.nom);
  assert.deepEqual(
    noms,
    [...noms].sort((a, b) => a.localeCompare(b, 'fr')),
    'tri alphabétique',
  );
  assert.equal(res.body.eleves.length, ctx.players.length);
  const ligne = res.body.eleves.find((e) => e.playerId === Number(gnome.id));
  assert.deepEqual(ligne.defis.retisser.reussies, ['jungle_afc:5', 'jungle_afc:7', 'savane:5']);
  assert.equal(ligne.pages, 2);
  const aide = res.body.eleves.find((e) => e.playerId === Number(autreGnome.id));
  assert.equal(aide.defis.retisser.indices, 4);
  assert.equal(res.body.phrases.length, 1);
  assert.equal(res.body.phrases[0].texte.length, 280);
  assert.ok(!/"(?:rank|rang|classement|score|position)"/.test(JSON.stringify(res.body)));
  const csv = await request(app).get(api('/defis/suivi?format=csv')).set(auth(ctx.adminToken));
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  const lignes = csv.text.replace(/^﻿/, '').split('\n');
  assert.equal(lignes.length, ctx.players.length + 1);
  assert.match(lignes[0], /^Élève;Équipe;Retisser : unités réussies/);
});

test('export CSV du suivi : un nom ou une équipe qui commence par = ou @ est neutralisé (P12)', () => {
  const { suiviCsv } = require('../lib/glTrameDefis');
  const defis = Object.fromEntries(core.TRAME_TYPES.map((t) => [t, { reussies: [], indices: 0 }]));
  const csv = suiviCsv({
    eleves: [{ nom: '=HYPERLINK("http://x";"y")', equipe: '@SOMME(A1)', defis, pages: 0 }],
  });
  const [, ligne] = csv.split('\n');
  const cellules = ligne.split(';');
  assert.equal(
    cellules[0],
    `"'=HYPERLINK(""http://x""`,
    'nom préfixé d’une apostrophe, puis guillemets',
  );
  assert.ok(ligne.includes(`;'@SOMME(A1);`), ligne);
  assert.ok(ligne.endsWith(';0'), 'les nombres produits par le code ne sont pas préfixés');
});

test('réglages : défis fermés, défis ouverts aux deux peuples, mode équipe fermé', async () => {
  const profil = (overrides) =>
    request(app)
      .put(api('/tenir/profil'))
      .set(auth(ctx.adminToken))
      .send({ profil: 'complet', overrides: { surface: 'tablette', ...overrides } })
      .expect(200);
  await profil({ defis_par_peuple: false });
  assert.deepEqual((await lister(gnome.token)).body.types.map(rubrique), [
    'retisser',
    'reparer',
    'alteree',
    'fils',
    ...COMMUNS,
  ]);
  await profil({ defis_mode_equipe: false });
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: team(1).id });
  const equipe = await ouvrir(tablette.token, { type: 'reparer', unite: 'p1' });
  assert.equal(equipe.status, 409, JSON.stringify(equipe.body));
  assert.equal(equipe.body.code, 'DEFIS_EQUIPE_FERMES');
  await profil({ defis: false });
  const liste = await lister(gnome.token);
  assert.equal(liste.body.actifs, false);
  assert.deepEqual(liste.body.defis, []);
  const ferme = await ouvrir(gnome.token, { type: 'retisser', unite: 'jungle_afc:9' });
  assert.equal(ferme.status, 409);
  assert.equal(ferme.body.code, 'DEFIS_FERMES');
  await profil({});
});

test('pages de veillée : ni page de route, ni page de l’oiseau, ni titre interdit, ni page vierge ; la note d’auteur ne sort pas', async () => {
  const defis = require('../lib/glTrameDefis');
  // Le mot interdit est composé ici : aucun fichier du dépôt ne le porte dans un titre.
  const oiseau = ['cor', 'beau'].join('');
  const pages = [
    ['trame-test-p1-oiseau', `Le ${oiseau} du matin`, 'boite', -104],
    ['trame-test-p1-route', 'Sur la route', 'carnet_route', -103],
    ['trame-test-p1-apporte', 'Une page apportée', 'corbeau', -102],
    ['trame-test-p1-d', 'Page de veillée d', 'boite', -101],
  ];
  for (const [code, titre, mode, ordre] of pages) {
    await db.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, titre, incipit, texte, texte_accessible, biome_slug,
          plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES (?, 'feuillet', ?, 'La forêt respire.', 'La forêt respire.', 'La forêt respire.', 'jungle_afc',
          1, ?, ?, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif', titre = VALUES(titre),
          mode_apparition = VALUES(mode_apparition), ordre_voyage = VALUES(ordre_voyage)`,
      [code, titre, mode, ordre],
    );
  }
  const tirables = (await defis.pagesTirables(db, ctx.game)).map((f) => String(f.feuillet_code));
  // Les trois premières du voyage sont écartées : la quatrième passe en tête.
  assert.equal(tirables[0], 'trame-test-p1-d');
  for (const code of ['trame-test-p1-oiseau', 'trame-test-p1-route', 'trame-test-p1-apporte']) {
    assert.ok(!tirables.includes(code), `${code} ne se gagne pas par un défi`);
  }
  // Chantier « pages » (DEC-165) : une page du prologue ou de la série des fiches a déjà sa voie.
  await db.execute(
    "UPDATE gl_lore_feuillets SET liasse = 'IV' WHERE feuillet_code = 'trame-test-p1-d'",
  );
  const sansPrologue = (await defis.pagesTirables(db, ctx.game)).map((f) => f.feuillet_code);
  assert.ok(!sansPrologue.includes('trame-test-p1-d'), 'prologue');
  await db.execute(
    "UPDATE gl_lore_feuillets SET liasse = NULL, lien_canal = 'espece_pays', lien_pays = 1 WHERE feuillet_code = 'trame-test-p1-d'",
  );
  const sansSerie = (await defis.pagesTirables(db, ctx.game)).map((f) => f.feuillet_code);
  assert.ok(!sansSerie.includes('trame-test-p1-d'), 'série des fiches');
  await db.execute(
    "UPDATE gl_lore_feuillets SET lien_canal = NULL, lien_pays = NULL WHERE feuillet_code = 'trame-test-p1-d'",
  );
  const chasse = await db.queryAll(
    'SELECT feuillet_code FROM gl_chasse_zones WHERE feuillet_code IS NOT NULL',
  );
  assert.ok(chasse.length > 0);
  for (const z of chasse) assert.ok(!tirables.includes(String(z.feuillet_code)));

  // Décision QV2 (24/11) : jamais une page vierge — ni par son type, ni par sa colonne `vierge`.
  const vierges = [
    ['trame-test-p1-vierge-type', 'vierge', 0, -106],
    ['trame-test-p1-vierge-colonne', 'feuillet', 1, -105],
  ];
  for (const [code, type, vierge, ordre] of vierges) {
    await db.execute(
      `INSERT INTO gl_lore_feuillets (feuillet_code, type, vierge, titre, incipit, texte, texte_accessible,
          biome_slug, plateau_number, mode_apparition, ordre_voyage, statut, created_at, updated_at)
       VALUES (?, ?, ?, 'Page blanche', '', '', '', 'jungle_afc', 1, 'boite', ?, 'actif', NOW(), NOW())
       ON DUPLICATE KEY UPDATE statut = 'actif', type = VALUES(type), vierge = VALUES(vierge),
          ordre_voyage = VALUES(ordre_voyage)`,
      [code, type, vierge, ordre],
    );
  }
  const { resolveChapterFeuilletPool } = require('../lib/glFeuilletChapterPool');
  const groupe = (await resolveChapterFeuilletPool(db, { chapterId: ctx.game.chapter_id })).map(
    (f) => String(f.feuillet_code),
  );
  const sansVierge = (await defis.pagesTirables(db, ctx.game)).map((f) => String(f.feuillet_code));
  for (const [code] of vierges) {
    // Elles sont bien du chapitre, et en tête du voyage : seul `pageTirable` les écarte.
    assert.ok(groupe.includes(code), `${code} est dans le groupe de pages du chapitre`);
    assert.ok(!sansVierge.includes(code), `${code} ne se gagne pas par un défi`);
  }
  assert.equal(sansVierge[0], 'trame-test-p1-d', 'la page tirable suivante passe en tête');
  assert.deepEqual(sansVierge, tirables, 'rien d’autre ne change');
  // Rangées : la suite du fichier ne les croise plus.
  await db.execute(
    "UPDATE gl_lore_feuillets SET statut = 'inactif' WHERE feuillet_code IN (?, ?)",
    vierges.map(([code]) => code),
  );

  // La note d'un réseau est une note d'auteur : elle peut citer un lien accepté.
  await db.execute("UPDATE gl_trame_reseaux SET note = ? WHERE biome = 'jungle_afc'", [
    'NOTE-AUTEUR : la flèche A vers B est juste.',
  ]);
  const [licorneB] = membres(3);
  const cree = await ouvrir(licorneB.token, { type: 'alteree', unite: 'jungle_afc:DEC' });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const lu = await voir(licorneB.token, cree.body.defi.id);
  for (const corps of [cree.body, lu.body]) {
    assert.ok(!JSON.stringify(corps).includes('NOTE-AUTEUR'), 'la note ne quitte pas le serveur');
    assert.equal('note' in corps.defi, false);
  }
  await db.execute("UPDATE gl_trame_reseaux SET note = NULL WHERE biome = 'jungle_afc'");

  // Carte retirée = décomposeurs : l'échelle d'indices parle des plantes, pas de « moins mangé ».
  const indice = () =>
    request(app)
      .post(api(`/defis/${cree.body.defi.id}/indice`))
      .set(auth(licorneB.token));
  await indice();
  const deux = await indice();
  assert.match(deux.body.indice.message, /transforment la matière morte/);
  const trois = await indice();
  assert.doesNotMatch(trois.body.indice.message, /moins mangé/);
});

test('fermer les défis en cours de séance arrête aussi un défi déjà ouvert ; une partie terminée n’en donne plus', async () => {
  const defis = require('../lib/glTrameDefis');
  const [licorneB] = membres(3);
  const cree = await ouvrir(licorneB.token, { type: 'alteree', unite: 'jungle_afc:DEC' });
  const id = cree.body.defi.id;
  const profil = (overrides) =>
    request(app)
      .put(api('/tenir/profil'))
      .set(auth(ctx.adminToken))
      .send({ profil: 'complet', overrides: { surface: 'tablette', ...overrides } })
      .expect(200);
  await profil({ defis: false });
  const sauve = await sauver(licorneB.token, id, cree.body.defi.revision, { predictions: {} });
  assert.equal(sauve.status, 409, JSON.stringify(sauve.body));
  assert.equal(sauve.body.code, 'DEFIS_FERMES');
  const aide = await request(app)
    .post(api(`/defis/${id}/indice`))
    .set(auth(licorneB.token));
  assert.equal(aide.status, 409);
  assert.equal(aide.body.code, 'DEFIS_FERMES');
  // La lecture reste permise : rien n'est perdu.
  assert.equal((await voir(licorneB.token, id)).status, 200);
  await profil({});
  const repris = await sauver(licorneB.token, id, cree.body.defi.revision, { predictions: {} });
  assert.equal(repris.status, 200, JSON.stringify(repris.body));

  const jouable = (game) =>
    defis.assertDefiJouable({
      game,
      resolved: {},
      teamType: 'gnome',
      mode: 'individuel',
      type: 'retisser',
    });
  assert.doesNotThrow(() => jouable({ status: 'live' }));
  assert.doesNotThrow(() => jouable({ status: 'paused' }));
  assert.throws(() => jouable({ status: 'ended' }), /DEFIS_FERMES/);
  // Audit du 30/11/2026, C15 : une partie en brouillon n'est pas démarrée, aucun défi ne s'y joue.
  assert.throws(() => jouable({ status: 'draft' }), /DEFIS_FERMES/);
});

test('partie en brouillon : défis fermés tant qu’elle n’a pas démarré (liste inactive, création 409)', async () => {
  const brouillon = await createTenirGame({ stamp: `${Date.now()}b`, plateau: 1, status: 'draft' });
  const [eleve] = brouillon.players.filter(
    (p) => Number(p.teamId) === Number(brouillon.teams[0].id),
  );
  const base = `/api/gl/games/${brouillon.game.id}/defis`;
  const liste = await request(app).get(base).set(auth(eleve.token));
  assert.equal(liste.status, 200, JSON.stringify(liste.body).slice(0, 300));
  assert.equal(liste.body.actifs, false);
  assert.deepEqual(liste.body.defis, []);
  const cree = await request(app)
    .post(base)
    .set(auth(eleve.token))
    .send({ type: 'retisser', unite: 'jungle_afc:5' });
  assert.equal(cree.status, 409, JSON.stringify(cree.body));
  assert.equal(cree.body.code, 'DEFIS_FERMES');
  const reussites = await db.queryOne(
    'SELECT COUNT(*) AS n FROM gl_trame_defis WHERE game_id = ?',
    [brouillon.game.id],
  );
  assert.equal(Number(reussites.n), 0, 'aucun défi créé');
});

test('une page décidée mais pas encore écrite au carnet est rattrapée à la lecture, une seule fois, sans ressource', async () => {
  const [licorneB] = membres(3);
  const teamId = Number(team(3).id);
  const avant = await sommeDesBourses();
  // Une réussite inscrite avec sa page, dont l'écriture au carnet a été interrompue.
  const cree = await ouvrir(licorneB.token, { type: 'fils', unite: 'p1' });
  await db.execute(
    `INSERT INTO gl_trame_reussites
       (game_id, player_id, team_id, type, unite, defi_id, mode, page_feuillet_code, semaine_iso, created_at)
     VALUES (?, ?, ?, 'fils', 'p1', ?, 'individuel', 'trame-test-p1-d', '1999-W01', NOW())`,
    [ctx.game.id, licorneB.id, teamId, cree.body.defi.id],
  );
  const etats = async () =>
    db.queryAll(
      `SELECT feuillet_code FROM gl_game_feuillet_states
        WHERE game_id = ? AND team_id = ? AND feuillet_code = 'trame-test-p1-d'
          AND (discovered_at IS NOT NULL OR status <> 'locked')`,
      [ctx.game.id, teamId],
    );
  assert.equal((await etats()).length, 0);
  assert.equal((await lister(licorneB.token)).status, 200);
  assert.equal((await etats()).length, 1, 'la page promise est au carnet de l’équipe');
  assert.equal((await lister(licorneB.token)).status, 200);
  assert.equal((await etats()).length, 1);
  const decouvertes = await db.queryAll(
    `SELECT id FROM gl_game_events
      WHERE game_id = ? AND team_id = ? AND event_type = 'feuillet_discovered'
        AND payload_json LIKE '%trame-test-p1-d%'`,
    [ctx.game.id, teamId],
  );
  assert.equal(decouvertes.length, 1, 'écrite une seule fois');
  assert.equal(await sommeDesBourses(), avant, 'aucune ressource');
});

// ---------------------------------------------------------------------
// Ensemble unifié (M21) : « Le bon rôle », « Le bon pays », « Les fils de l'adaptation »
// ---------------------------------------------------------------------

test('trois défis de plus, ouverts aux deux peuples, sur les biomes du plateau', async () => {
  const [licorneC] = membres(3);
  for (const eleve of [gnome, licorneC]) {
    const liste = (await lister(eleve.token)).body;
    assert.deepEqual(
      liste.defis.filter((d) => d.type === 'ranger').map((d) => [d.unite, d.libelle]),
      [
        ['role:jungle_afc', 'Le bon rôle'],
        ['role:savane', 'Le bon rôle'],
        ['pays:p1', 'Le bon pays'],
      ],
    );
    assert.deepEqual(
      liste.defis.filter((d) => d.type === 'adaptation').map((d) => d.unite),
      ['adaptation:jungle_afc', 'adaptation:savane'],
    );
    assert.ok(
      liste.defis.filter((d) => COMMUNS.includes(rubrique(d))).every((d) => d.disponible),
      'aucun niveau à ouvrir',
    );
    // La liste ne dit rien des solutions.
    assert.ok(!/categorie|pourquoi|"liens"|bilan/.test(JSON.stringify(liste)));
  }
  // Une unité d'un autre plateau, une unité mal écrite : inconnues.
  for (const [type, unite] of [
    ['ranger', 'role:toundra'],
    ['ranger', 'pays:p2'],
    ['ranger', 'savane'],
    ['adaptation', 'adaptation:taiga'],
    ['adaptation', 'p1'],
  ]) {
    const res = await ouvrir(gnome.token, { type, unite });
    assert.equal(res.status, 404, `${type} ${unite} : ${JSON.stringify(res.body)}`);
    assert.equal(res.body.code, 'DEFI_UNITE_INCONNUE');
  }
});

test('Le bon rôle : « Pas encore. » sans la réponse, le pourquoi d’une carte bien rangée, le bilan à la réussite', async () => {
  const [licorneC] = membres(3);
  const jeu = lire('trame-ranger').jeux.find((j) => j.code === 'role-savane');
  const avant = await sommeDesBourses();
  const cree = await ouvrir(licorneC.token, { type: 'ranger', unite: 'role:savane' });
  assert.equal(cree.status, 201, JSON.stringify(cree.body));
  const defi = cree.body.defi;
  assert.equal(defi.libelle, 'Le bon rôle');
  assert.equal(defi.titre, jeu.titre);
  assert.equal(defi.consigne, lire('trame-ranger').familles.role.consigne);
  assert.equal(defi.famille, 'role');
  assert.deepEqual(
    defi.categories.map((c) => c.code),
    ['producteur', 'consommateur', 'decomposeur'],
  );
  assert.equal(defi.cartes.length, jeu.cartes.length);
  assert.ok(
    defi.cartes.every((c) => c.categorie === undefined && c.pourquoi === undefined),
    'ni la catégorie ni le pourquoi ne sont servis',
  );
  assert.equal(defi.bilan, null);
  assert.deepEqual(defi.rangementVerifie, []);

  const [a, b] = jeu.cartes;
  const autre = ['producteur', 'consommateur', 'decomposeur'].find((c) => c !== b.categorie);
  const essai = await sauver(licorneC.token, defi.id, 0, {
    rangement: { [a.code]: a.categorie, [b.code]: autre, HORS: 'producteur' },
  });
  assert.equal(essai.status, 200, JSON.stringify(essai.body));
  assert.deepEqual(essai.body.defi.rangement, { [a.code]: a.categorie, [b.code]: autre });
  assert.deepEqual(essai.body.defi.rangementVerifie, [], 'aucun verdict avant de vérifier');
  // Vérifier avant que tout soit placé : refusé.
  const tropTot = await sauver(licorneC.token, defi.id, 1, {
    rangement: { [a.code]: a.categorie, [b.code]: autre },
    verifie: true,
  });
  assert.equal(tropTot.status, 409);
  assert.equal(tropTot.body.code, 'DEFI_VERIFIER_INCOMPLET');
  const juste = Object.fromEntries(jeu.cartes.map((c) => [c.code, c.categorie]));
  const verifie = await sauver(licorneC.token, defi.id, 1, {
    rangement: { ...juste, [b.code]: autre },
    verifie: true,
  });
  assert.equal(verifie.status, 200, JSON.stringify(verifie.body));
  const verdicts = verifie.body.defi.rangementVerifie;
  assert.deepEqual(
    verdicts.find((c) => c.code === a.code),
    { code: a.code, juste: true, message: a.pourquoi },
  );
  assert.deepEqual(
    verdicts.find((c) => c.code === b.code),
    { code: b.code, juste: false, message: 'Pas encore.' },
  );
  assert.equal(verifie.body.defi.rangement[b.code], undefined, 'rendue à la pile');
  assert.equal(verifie.body.defi.statut, 'en_cours');
  assert.equal(verifie.body.defi.bilan, null);
  assert.ok(
    !JSON.stringify(verifie.body).includes(b.pourquoi),
    'le pourquoi d’une carte mal rangée reste au serveur',
  );
  // Indices : comment chercher, jamais la colonne d'une carte.
  const indice = await request(app)
    .post(api(`/defis/${defi.id}/indice`))
    .set(auth(licorneC.token));
  assert.equal(indice.status, 200, JSON.stringify(indice.body));
  assert.match(indice.body.indice.message, /chaque être vivant a un rôle/);

  const fin = await sauver(licorneC.token, defi.id, 2, { rangement: juste, verifie: true });
  assert.equal(fin.body.defi.statut, 'reussi', JSON.stringify(fin.body.defi).slice(0, 300));
  assert.equal(fin.body.defi.bilan, jeu.bilan);
  assert.equal(fin.body.reussite.premiere, true);
  assert.equal(await sommeDesBourses(), avant, 'aucune ressource');
  assert.equal(await createMetricContext(db, licorneC.id).value('trame_ranger'), 1);
  const evt = await db.queryOne(
    `SELECT payload_json FROM gl_game_events
      WHERE game_id = ? AND event_type = 'defi_trame_reussi' ORDER BY id DESC LIMIT 1`,
    [ctx.game.id],
  );
  const payload = JSON.parse(evt.payload_json);
  assert.equal(payload.type, 'ranger');
  assert.equal(payload.libelle, 'Le bon rôle');
  assert.equal(payload.unite, 'role:savane');
});

test('Le bon pays : un indice par carte, les pays du registre des biomes ; Les fils de l’adaptation : du milieu vers l’espèce', async () => {
  const pays = lire('trame-ranger').jeux.find((j) => j.code === 'pays-p1');
  const p = await ouvrir(autreGnome.token, { type: 'ranger', unite: 'pays:p1' });
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.equal(p.body.defi.libelle, 'Le bon pays');
  assert.deepEqual(p.body.defi.categories, [
    { code: 'jungle_afc', nom: "Jungle d'Afrique centrale", aide: null },
    { code: 'savane', nom: 'Savane tropicale', aide: null },
  ]);
  assert.ok(
    p.body.defi.cartes.every((c) => c.indice),
    'un indice par carte',
  );
  const indice = await request(app)
    .post(api(`/defis/${p.body.defi.id}/indice`))
    .set(auth(autreGnome.token));
  assert.match(indice.body.indice.message, /l’indice dit comment elle vit/);
  const finPays = await sauver(autreGnome.token, p.body.defi.id, 0, {
    rangement: Object.fromEntries(pays.cartes.map((c) => [c.code, c.categorie])),
    verifie: true,
  });
  assert.equal(finPays.body.defi.statut, 'reussi');
  assert.equal(finPays.body.defi.bilan, pays.bilan);

  const adapt = core.buildAdaptation(lire('trame-adaptations').biomes[0]);
  const a = await ouvrir(autreGnome.token, { type: 'adaptation', unite: 'adaptation:jungle_afc' });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(a.body.defi.cartes.length, 9);
  assert.equal(a.body.defi.liens, undefined, 'les fils restent au serveur');
  assert.match(a.body.defi.consigne, /contrainte du milieu/);
  const [premier] = adapt.liens;
  const inverse = await sauver(autreGnome.token, a.body.defi.id, 0, {
    fleches: [{ de: premier.vers, vers: premier.de }],
    verifie: true,
  });
  assert.equal(inverse.body.defi.fleches[0].classement, 'inversee');
  assert.match(inverse.body.defi.fleches[0].message, /part du milieu/);
  const aide = await request(app)
    .post(api(`/defis/${a.body.defi.id}/indice`))
    .set(auth(autreGnome.token));
  assert.match(aide.body.indice.message, /part du milieu/);
  const finAdapt = await sauver(autreGnome.token, a.body.defi.id, 1, {
    fleches: adapt.liens.map((l) => ({ de: l.de, vers: l.vers })),
    verifie: true,
  });
  assert.equal(finAdapt.body.defi.statut, 'reussi');
  assert.match(finAdapt.body.defi.critere, /mène à l’espèce qui y répond/);
  // « Gardien des fils » avance avec les fils de l'adaptation ; « Bon rangeur » avec les pays.
  const mesures = createMetricContext(db, autreGnome.id);
  assert.ok((await mesures.value('trame_fils')) >= 1);
  assert.ok((await mesures.value('trame_ranger')) >= 1);
  // Le suivi du prof compte les deux types de plus.
  const suivi = await request(app).get(api('/defis/suivi')).set(auth(ctx.adminToken));
  const ligne = suivi.body.eleves.find((e) => e.playerId === Number(autreGnome.id));
  assert.deepEqual(ligne.defis.ranger.reussies, ['pays:p1']);
  assert.deepEqual(ligne.defis.adaptation.reussies, ['adaptation:jungle_afc']);
  const inv = await checkTenirInvariantsFromDb(db, ctx.game.id, {
    settings: await getGameplaySettings(),
  });
  assert.deepEqual(inv.violations || [], []);
});

test('une seule limite de veillée : une page tenue en veillée et une page gagnée par un défi partagent le compteur', async () => {
  const { isoWeekOf } = require('../lib/glTenir');
  const chasse = require('../lib/glChasse');
  const [, eleve] = membres(2);
  const semaine = isoWeekOf();
  const resolved = { pages_par_semaine: 2 };
  assert.deepEqual(await chasse.pagesDeLaSemaine(db, { playerId: eleve.id, resolved }), {
    utilisees: 0,
    plafond: 2,
    restantes: 2,
  });
  // Deux pages tenues en veillée cette semaine (une lecture sans gain ne compte pas).
  const zone = await db.queryOne('SELECT id FROM gl_chasse_zones ORDER BY id ASC LIMIT 1');
  for (const gain of [1, 1, 0]) {
    await db.execute(
      `INSERT INTO gl_game_chasse_ouvertures (game_id, zone_id, team_id, player_id, via, reussie, gain, semaine_iso, created_at)
       VALUES (?, ?, ?, ?, 'veillee', ?, ?, ?, NOW())`,
      [ctx.game.id, zone.id, team(2).id, eleve.id, gain, gain, semaine],
    );
  }
  assert.equal(await chasse.countPagesSemaine(db, eleve.id, semaine), 2);
  assert.deepEqual((await lister(eleve.token)).body.pages, { utilisees: 2, plafond: 2 });
  // Sa semaine est pleine : le défi réussi compte (regard, badge), sans page de plus.
  const fils = core.buildAdaptation(lire('trame-adaptations').biomes[1]);
  const fin = await reussir(eleve.token, 'adaptation', 'adaptation:savane', {
    fleches: fils.liens.map((l) => ({ de: l.de, vers: l.vers })),
  });
  assert.equal(fin.reussite.premiere, true);
  assert.equal(fin.reussite.page, false);
  assert.equal(await chasse.countPagesSemaine(db, eleve.id, semaine), 2);
  // Une limite remontée par le prof pour cette partie rouvre le compteur.
  assert.equal(
    (await chasse.pagesDeLaSemaine(db, { playerId: eleve.id, resolved: { pages_par_semaine: 5 } }))
      .restantes,
    3,
  );
  assert.equal(require('../lib/glTenir').resolvePagesParSemaine({}), 4, 'défaut');
  assert.equal(require('../lib/glTenir').resolvePagesParSemaine({ pages_par_semaine: 0 }), 0);
});

// ---------------------------------------------------------------------
// Chantier « décisions », lot moteur-5 : l'ordre servi des cartes (décision 6 du 19/11)
// ---------------------------------------------------------------------

const CATALOGUE = path.join(__dirname, '..', 'data', 'gl', 'tenir');
const lireCatalogue = (nom) =>
  JSON.parse(fs.readFileSync(path.join(CATALOGUE, `${nom}.json`), 'utf8'));

/** Paires de voisines (ovale : la dernière carte touche la première) qui sont un lien attendu. */
function voisinesLiees(ordre, liens) {
  const paires = new Set(liens.flatMap((l) => [`${l.de}>${l.vers}`, `${l.vers}>${l.de}`]));
  return ordre.filter((code, i) => paires.has(`${code}>${ordre[(i + 1) % ordre.length]}`)).length;
}

test('ordre servi (pur) : même graine, même ordre ; d’un élève à l’autre il change ; jamais deux cartes d’un lien attendu côte à côte', () => {
  const { ordreServi } = require('../lib/glTrameDefis');
  const adaptations = lireCatalogue('trame-adaptations').biomes;
  const jeux = [
    ...['jungle_afc', 'savane', 'sahara'].map((biome) => ({
      nom: `adaptation:${biome}`,
      model: core.buildAdaptation(adaptations.find((b) => b.biome === biome)),
    })),
    ...lireCatalogue('trame-fils').chapitres.map((ch) => ({
      nom: `fils:p${ch.plateau}`,
      model: core.buildFils(ch),
    })),
  ];
  for (const { nom, model } of jeux) {
    const codes = model.cartes.map((c) => c.code);
    // Le catalogue, lui, donne la solution par voisinage : c'est ce que le mélange corrige.
    assert.ok(voisinesLiees(codes, model.liens) >= 5, `${nom} : le catalogue range les fils`);
    const ordres = new Set();
    for (let eleve = 1; eleve <= 40; eleve += 1) {
      const graine = `7|${nom}|p${eleve}`;
      const ordre = ordreServi(codes, { graine, liens: model.liens });
      assert.deepEqual(ordreServi(codes, { graine, liens: model.liens }), ordre, nom);
      assert.deepEqual([...ordre].sort(), [...codes].sort(), `${nom} : les mêmes cartes`);
      assert.equal(voisinesLiees(ordre, model.liens), 0, `${nom} : ${ordre.join(' ')}`);
      ordres.add(ordre.join(' '));
    }
    assert.ok(ordres.size >= 30, `${nom} : ${ordres.size} ordres pour 40 élèves`);
    assert.ok(!ordres.has(codes.join(' ')), `${nom} : jamais l’ordre du catalogue`);
  }
  // La partie compte aussi dans la graine.
  const { model } = jeux[0];
  const codes = model.cartes.map((c) => c.code);
  const de = (graine) => ordreServi(codes, { graine, liens: model.liens }).join(' ');
  assert.notEqual(
    de('7|adaptation|adaptation:jungle_afc|p1'),
    de('8|adaptation|adaptation:jungle_afc|p1'),
  );
  // Cartes à ranger (aucun lien) : un mélange simple, stable, jamais l'ordre du catalogue.
  const six = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (let eleve = 1; eleve <= 40; eleve += 1) {
    const graine = `7|ranger|role:savane|p${eleve}`;
    const ordre = ordreServi(six, { graine });
    assert.deepEqual([...ordre].sort(), six);
    assert.notDeepEqual(ordre, six);
    assert.deepEqual(ordreServi(six, { graine }), ordre);
  }
  // Réseau trop dense pour séparer toutes les paires : l'ordre servi en garde le moins possible.
  const dense = [
    { de: 'a', vers: 'b' },
    { de: 'a', vers: 'c' },
    { de: 'a', vers: 'd' },
    { de: 'b', vers: 'c' },
  ];
  const serre = ordreServi(['a', 'b', 'c', 'd'], { graine: 'x', liens: dense });
  assert.equal(voisinesLiees(serre, dense), 2);
});

test('ordre servi (API) : les fils de l’adaptation arrivent mélangés, le même ordre au rechargement et sur les écrans d’une équipe, un autre d’un élève à l’autre', async () => {
  const adapt = core.buildAdaptation(lire('trame-adaptations').biomes[0]);
  const catalogue = adapt.cartes.map((c) => c.code);
  const unite = 'adaptation:jungle_afc';
  const ordreDe = (res) => res.body.defi.cartes.map((c) => c.code);
  const eleves = [...membres(0), ...membres(2), ...membres(3)];
  assert.ok(eleves.length >= 4, 'au moins quatre élèves');
  const ordres = [];
  for (const eleve of eleves) {
    const ouvert = await ouvrir(eleve.token, { type: 'adaptation', unite });
    assert.equal(ouvert.status, 201, JSON.stringify(ouvert.body));
    const ordre = ordreDe(ouvert);
    assert.deepEqual([...ordre].sort(), [...catalogue].sort());
    assert.equal(voisinesLiees(ordre, adapt.liens), 0, ordre.join(' '));
    assert.notDeepEqual(ordre, catalogue, 'pas l’ordre du catalogue');
    // Rechargement, puis reprise du défi : le même ordre.
    assert.deepEqual(ordreDe(await voir(eleve.token, ouvert.body.defi.id)), ordre);
    assert.deepEqual(ordreDe(await ouvrir(eleve.token, { type: 'adaptation', unite })), ordre);
    ordres.push(ordre.join(' '));
  }
  assert.ok(new Set(ordres).size > 1, `d’un élève à l’autre : ${ordres.join(' | ')}`);
  // Le serveur juge toujours contre les liens du catalogue, quel que soit l'ordre servi.
  const dernier = eleves[eleves.length - 1];
  const defi = (await ouvrir(dernier.token, { type: 'adaptation', unite })).body.defi;
  if (defi.statut !== 'reussi') {
    const fin = await sauver(dernier.token, defi.id, defi.revision, {
      fleches: adapt.liens.map((l) => ({ de: l.de, vers: l.vers })),
      verifie: true,
    });
    assert.equal(fin.body.defi.statut, 'reussi', JSON.stringify(fin.body).slice(0, 300));
    assert.equal(ordreDe(fin).join(' '), ordres[ordres.length - 1], 'réussi, le même ordre');
  }

  // Mode équipe : le prof et la tablette de l'équipe voient le même ordre (le porteur est l'équipe).
  const equipe = team(3);
  const parLeProf = await ouvrir(ctx.adminToken, { type: 'adaptation', unite, teamId: equipe.id });
  assert.equal(parLeProf.status, 201, JSON.stringify(parLeProf.body));
  assert.equal(parLeProf.body.defi.mode, 'equipe');
  const tablette = await ouvrirTablette({ gameId: ctx.game.id, teamId: equipe.id });
  const surTablette = await voir(tablette.token, parLeProf.body.defi.id);
  assert.equal(surTablette.status, 200, JSON.stringify(surTablette.body));
  assert.deepEqual(ordreDe(surTablette), ordreDe(parLeProf));
  assert.equal(voisinesLiees(ordreDe(parLeProf), adapt.liens), 0);

  // Les cartes à ranger arrivent mélangées elles aussi (le catalogue les écrit par catégorie).
  const role = lire('trame-ranger').jeux.find((j) => j.famille === 'role' && j.unite === 'savane');
  const codesRole = role.cartes.map((c) => c.code);
  for (const eleve of membres(2).slice(0, 2)) {
    const range = await ouvrir(eleve.token, { type: 'ranger', unite: 'role:savane' });
    assert.equal(range.status, 201, JSON.stringify(range.body));
    assert.deepEqual([...ordreDe(range)].sort(), [...codesRole].sort());
    assert.notDeepEqual(ordreDe(range), codesRole);
    assert.deepEqual(ordreDe(await voir(eleve.token, range.body.defi.id)), ordreDe(range));
  }
  // La trame altérée garde l'ordre du catalogue : son réseau est donné déjà tissé.
  const [licorneB] = membres(3);
  const alteree = await ouvrir(licorneB.token, { type: 'alteree', unite: 'jungle_afc:DEC' });
  assert.equal(alteree.status, 201, JSON.stringify(alteree.body));
  assert.deepEqual(
    ordreDe(alteree),
    core.buildReseau(reseau('jungle_afc'), core.TRAME_NIVEAU_ALTEREE).cartes.map((c) => c.code),
  );
});

// ---------------------------------------------------------------------
// Lot moteur-5 : la Trame apporte un palier de Lumière par chapitre au plus (décision 7 du 19/11)
// ---------------------------------------------------------------------

test('Lumière venue de la Trame : plafonnée au palier de la partie ; au plafond, la réussite d’équipe garde tout le reste', async () => {
  const { resolveTenirSettings } = require('../lib/glTenir');
  const partie = await db.queryOne('SELECT * FROM gl_games WHERE id = ?', [ctx.game.id]);
  const palier = Number(resolveTenirSettings(await getGameplaySettings(), partie).lumiere_palier);
  assert.ok(palier >= 10, `palier ${palier}`);
  const jauge = () =>
    db.queryOne('SELECT total, trame_total FROM gl_game_lumiere WHERE game_id = ?', [ctx.game.id]);
  // La réussite d'équipe du début de la suite a déjà compté ses 10.
  assert.equal(Number((await jauge()).trame_total), 10);
  // La classe est à 5 du plafond : la prochaine réussite d'équipe n'apporte que 5.
  await db.execute('UPDATE gl_game_lumiere SET total = 0, trame_total = ? WHERE game_id = ?', [
    palier - 5,
    ctx.game.id,
  ]);
  const equipe = team(3);
  const finir = async (type, unite, fleches) => {
    const ouvert = await ouvrir(ctx.adminToken, { type, unite, teamId: equipe.id });
    assert.equal(ouvert.status, 201, JSON.stringify(ouvert.body));
    const fin = await sauver(ctx.adminToken, ouvert.body.defi.id, ouvert.body.defi.revision, {
      fleches: fleches.map((l) => ({ de: l.de, vers: l.vers })),
      verifie: true,
    });
    assert.equal(fin.status, 200, JSON.stringify(fin.body));
    assert.equal(fin.body.defi.statut, 'reussi');
    return fin.body.reussite;
  };
  const adapt = core.buildAdaptation(lire('trame-adaptations').biomes[0]);
  const avant = await finir('adaptation', 'adaptation:jungle_afc', adapt.liens);
  assert.equal(avant.premiere, true);
  assert.equal(avant.lumiere, 5, 'l’ajout est coupé au plafond');
  assert.deepEqual(
    { total: Number((await jauge()).total), trame: Number((await jauge()).trame_total) },
    { total: 5, trame: palier },
  );
  // Au plafond : la réussite compte (première réussite, ligne par membre), sans Lumière.
  const evenements = async () =>
    Number(
      (
        await db.queryOne(
          "SELECT COUNT(*) AS n FROM gl_game_events WHERE game_id = ? AND event_type = 'lumiere_palier'",
          [ctx.game.id],
        )
      ).n,
    );
  const paliersAvant = await evenements();
  const fils = core.buildFils(lire('trame-fils').chapitres[0]);
  const apres = await finir('fils', 'p1', fils.liens);
  assert.equal(apres.premiere, true, 'la première réussite reste comptée');
  assert.equal(apres.lumiere, 0, 'plus de Lumière venue de la Trame dans ce chapitre');
  assert.deepEqual(
    { total: Number((await jauge()).total), trame: Number((await jauge()).trame_total) },
    { total: 5, trame: palier },
  );
  assert.equal(await evenements(), paliersAvant, 'aucun palier');
  const reussites = await db.queryAll(
    "SELECT player_id FROM gl_trame_reussites WHERE game_id = ? AND team_id = ? AND type = 'fils' AND unite = 'p1' AND mode = 'equipe'",
    [ctx.game.id, equipe.id],
  );
  assert.ok(reussites.length >= 1, 'la réussite d’équipe est inscrite');
});
