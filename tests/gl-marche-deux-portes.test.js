'use strict';

/**
 * Le Marché à deux portes (`DEC-109`, lot compte-4 du chantier « interface joueurs »).
 *
 * Dans une classe qui joue « Tenir à deux », les annonces (« Je cherche / J'offre / Je
 * propose ») et l'échange à deux vivent derrière `gameplay.tenir_marche_annonces`, éteint par
 * défaut : le serveur en refuse la **création** (409 `MARCHE_ANNONCES_FERMEES`). Les dons et le
 * Comptoir marchent comme avant ; ce qui était déjà ouvert reste lisible et se clôt. Le jeu
 * classique (classe sans partie « Tenir ») garde sa place et ses échanges.
 */

require('./helpers/setup');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const db = require('../database');
const { initSchema, queryOne } = db;
const { runImports } = require('../scripts/gl-import-tenir');
const {
  DEFAULT_GAMEPLAY,
  TENIR_SETTING_KEYS,
  GL_SETTINGS_REGISTRY,
  validateGlSettingValue,
} = require('../lib/glSettings');
const { resolveTenirSettings, OVERRIDABLE_KEYS } = require('../lib/glTenir');
const { signAuthToken } = require('../middleware/requireTeacher');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');
const {
  createTenirGame,
  setGlSetting,
  readPlayerBourses,
  setPlayerBourses,
} = require('./helpers/glTenirFixtures');

const CLE = 'gameplay.tenir_marche_annonces';
const CODE = 'MARCHE_ANNONCES_FERMEES';
const MESSAGE = 'Le Marché se fait au Comptoir et par des dons.';
const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
const stamp = Date.now();

let ctx;
let a;
let b;
let c;
const auth = (p) => ({ Authorization: `Bearer ${p.token}` });

const annoncesDe = async (classId) =>
  Number(
    (
      await queryOne('SELECT COUNT(*) AS n FROM gl_market_annonces WHERE class_id = ?', [
        Number(classId),
      ])
    )?.n,
  ) || 0;
const echangesDe = async (classId) =>
  Number(
    (
      await queryOne('SELECT COUNT(*) AS n FROM gl_market_trades WHERE class_id = ?', [
        Number(classId),
      ])
    )?.n,
  ) || 0;

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ stamp });
  await runImports(db, { fichier: 'parures', dossier: EXEMPLE });
  // a et b dans des équipes différentes, c coéquipier de a.
  a = ctx.players[0];
  b = ctx.players[1];
  c = ctx.players[4];
  for (const p of [a, b, c]) await setPlayerBourses(p.id, 3, 5);
});

after(async () => {
  await setGlSetting(CLE, false);
});

test('le réglage : `gameplay.tenir_marche_annonces`, booléen, éteint par défaut, hors des surcharges de partie', () => {
  assert.equal(DEFAULT_GAMEPLAY.tenirMarcheAnnonces, false);
  assert.ok(TENIR_SETTING_KEYS.includes(CLE));
  const entree = GL_SETTINGS_REGISTRY ? GL_SETTINGS_REGISTRY[CLE] : null;
  if (entree) assert.equal(entree.type, 'boolean');
  assert.equal(validateGlSettingValue(CLE, true).value, true);
  assert.equal(validateGlSettingValue(CLE, false).value, false);
  assert.ok(validateGlSettingValue(CLE, 'oui').error, 'une valeur non booléenne est refusée');
  assert.equal(resolveTenirSettings(DEFAULT_GAMEPLAY, null).marche_annonces, false);
  assert.ok(
    !OVERRIDABLE_KEYS.includes('marche_annonces'),
    'réglage de la caravane, pas de la partie',
  );
  for (const fichier of ['reglages-defaut.json', 'exemple/reglages-defaut.json']) {
    const defauts = require(`../data/gl/tenir/${fichier}`).defaut;
    assert.equal(defauts.marche_annonces, false, fichier);
  }
});

test('éteint (défaut) : créer une annonce ou un échange à deux → 409 MARCHE_ANNONCES_FERMEES, rien n’est écrit', async () => {
  const avant = { annonces: await annoncesDe(ctx.cls.id), echanges: await echangesDe(ctx.cls.id) };

  for (const body of [
    { type: 'cherche', cherche: { gemmes: 1 } },
    { type: 'offre', offre: { gemmes: 1 } },
    { type: 'propose', cherche: { gemmes: 1 }, offre: { gemmes: 1 } },
  ]) {
    const res = await request(app).post('/api/gl/market/annonces').set(auth(a)).send(body);
    assert.equal(res.status, 409, JSON.stringify(res.body));
    assert.equal(res.body.code, CODE);
    assert.equal(res.body.error, MESSAGE);
  }

  const echange = await request(app)
    .post('/api/gl/market/trades')
    .set(auth(a))
    .send({ peerPlayerId: b.id });
  assert.equal(echange.status, 409, JSON.stringify(echange.body));
  assert.equal(echange.body.code, CODE);
  assert.equal(echange.body.error, MESSAGE);

  assert.deepEqual(
    { annonces: await annoncesDe(ctx.cls.id), echanges: await echangesDe(ctx.cls.id) },
    avant,
    'ni annonce ni échange créés',
  );

  // L'écran l'apprend du serveur : la place et l'échange à deux ne sont pas proposés.
  const liste = await request(app).get('/api/gl/market/annonces').set(auth(a));
  assert.equal(liste.status, 200, JSON.stringify(liste.body));
  assert.equal(liste.body.annoncesOuvertes, false);
  assert.deepEqual(liste.body.items, []);
});

test('éteint : les dons et le Comptoir marchent comme avant', async () => {
  await setPlayerBourses(a.id, 3, 6);
  await setPlayerBourses(b.id, 3, 2);
  const don = await request(app)
    .post('/api/gl/market/dons')
    .set(auth(a))
    .send({ receveurId: b.id, gemmes: 2 });
  assert.equal(don.status, 201, JSON.stringify(don.body));
  assert.deepEqual(don.body, { ok: true, partiel: false });
  assert.equal((await readPlayerBourses(a.id)).power, 4);
  assert.equal((await readPlayerBourses(b.id)).power, 4);

  const camarades = await request(app).get('/api/gl/market/classmates').set(auth(a));
  assert.equal(camarades.status, 200);
  assert.ok(camarades.body.items.some((m) => m.id === b.id));

  await setPlayerBourses(a.id, 3, 8);
  const comptoir = await request(app).get('/api/gl/market/parures').set(auth(a));
  assert.equal(comptoir.status, 200, JSON.stringify(comptoir.body));
  const parure = comptoir.body.catalogue.find((p) => p.disponible);
  assert.ok(parure, 'une parure disponible au Comptoir');
  const achat = await request(app)
    .post(`/api/gl/market/parures/${parure.code}/acheter`)
    .set(auth(a))
    .send({});
  assert.equal(achat.status, 201, JSON.stringify(achat.body));
  assert.equal((await readPlayerBourses(a.id)).power, 8 - Number(parure.prix));
});

test('allumé : la place et l’échange à deux reviennent ; éteint ensuite, ce qui était ouvert se lit et se clôt', async () => {
  await setGlSetting(CLE, true);
  for (const p of [a, b, c]) await setPlayerBourses(p.id, 3, 5);

  const ouverte = await request(app).get('/api/gl/market/annonces').set(auth(a));
  assert.equal(ouverte.body.annoncesOuvertes, true);

  const annonceA = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(a))
    .send({ type: 'cherche', cherche: { gemmes: 1 } });
  assert.equal(annonceA.status, 201, JSON.stringify(annonceA.body));
  const annonceB = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(b))
    .send({ type: 'offre', offre: { gemmes: 1 } });
  assert.equal(annonceB.status, 201, JSON.stringify(annonceB.body));
  const aAvecB = await request(app)
    .post('/api/gl/market/trades')
    .set(auth(a))
    .send({ peerPlayerId: b.id });
  assert.equal(aAvecB.status, 201, JSON.stringify(aAvecB.body));
  const aAvecC = await request(app)
    .post('/api/gl/market/trades')
    .set(auth(a))
    .send({ peerPlayerId: c.id });
  assert.equal(aAvecC.status, 201, JSON.stringify(aAvecC.body));

  // Le prof éteint le réglage : plus aucune création…
  await setGlSetting(CLE, false);
  const refusee = await request(app)
    .post('/api/gl/market/annonces')
    .set(auth(c))
    .send({ type: 'cherche', cherche: { gemmes: 1 } });
  assert.equal(refusee.status, 409);
  assert.equal(refusee.body.code, CODE);
  // … ni par la réponse à une annonce restée ouverte (elle ouvrirait un échange à deux).
  const reponse = await request(app)
    .post(`/api/gl/market/annonces/${annonceB.body.id}/repondre`)
    .set(auth(c));
  assert.equal(reponse.status, 409, JSON.stringify(reponse.body));
  assert.equal(reponse.body.code, CODE);
  assert.equal(reponse.body.error, MESSAGE);

  // Ce qui était ouvert reste lisible…
  const liste = await request(app).get('/api/gl/market/annonces').set(auth(c));
  assert.equal(liste.status, 200);
  assert.equal(liste.body.annoncesOuvertes, false);
  assert.deepEqual(
    liste.body.items.map((x) => x.id).sort(),
    [annonceA.body.id, annonceB.body.id].sort(),
  );
  const lu = await request(app).get(`/api/gl/market/trades/${aAvecB.body.id}`).set(auth(b));
  assert.equal(lu.status, 200, JSON.stringify(lu.body));
  const mesEchanges = await request(app).get('/api/gl/market/trades').set(auth(a));
  assert.equal(mesEchanges.status, 200);

  // … et se clôt : une annonce se retire, un échange s'annule, un autre se conclut.
  const retrait = await request(app)
    .delete(`/api/gl/market/annonces/${annonceA.body.id}`)
    .set(auth(a));
  assert.equal(retrait.status, 200, JSON.stringify(retrait.body));
  const annule = await request(app)
    .post(`/api/gl/market/trades/${aAvecC.body.id}/cancel`)
    .set(auth(c));
  assert.equal(annule.status, 200, JSON.stringify(annule.body));
  assert.equal(annule.body.status, 'cancelled');

  const offre = await request(app)
    .patch(`/api/gl/market/trades/${aAvecB.body.id}/offer`)
    .set(auth(a))
    .send({ offerHealth: 0, offerPower: 1, offerFeuillets: [] });
  assert.equal(offre.status, 200, JSON.stringify(offre.body));
  for (const p of [a, b]) {
    const accepte = await request(app)
      .patch(`/api/gl/market/trades/${aAvecB.body.id}/accept`)
      .set(auth(p))
      .send({ accepted: true });
    assert.equal(accepte.status, 200, JSON.stringify(accepte.body));
  }
  const conclu = await request(app).get(`/api/gl/market/trades/${aAvecB.body.id}`).set(auth(a));
  assert.equal(conclu.body.status, 'completed');
  assert.equal((await readPlayerBourses(a.id)).power, 4);
  assert.equal((await readPlayerBourses(b.id)).power, 6);
});

test('jeu classique (classe sans partie « Tenir ») : le réglage éteint ne ferme ni la place ni l’échange à deux', async () => {
  await setGlSetting(CLE, false);
  const admin = await createGlAdmin({
    email: `marche.classique.${stamp}@ecole.local`,
    displayName: 'MJ Marché classique',
  });
  const cls = await createGlClass({
    name: `Classe Marché classique ${stamp}`,
    school: 'Ecole Test',
    adminId: admin.id,
  });
  const joueurs = [];
  for (const lettre of ['x', 'y']) {
    const joueur = await createGlPlayer({
      classId: cls.id,
      pseudo: `joueur-${lettre}-${stamp}`,
      password: '1234',
      healthPoints: 3,
      powerPoints: 3,
    });
    joueurs.push({
      id: Number(joueur.id),
      token: await signAuthToken({
        product: 'gl',
        userType: 'gl_player',
        userId: String(joueur.id),
        roleSlug: 'gl_player',
        permissions: ['gl.read'],
        displayName: joueur.pseudo,
        classId: Number(cls.id),
      }),
    });
  }
  const [x, y] = joueurs;
  const liste = await request(app).get('/api/gl/market/annonces').set(auth(x));
  assert.equal(liste.status, 200, JSON.stringify(liste.body));
  assert.equal(liste.body.annoncesOuvertes, true);
  const echange = await request(app)
    .post('/api/gl/market/trades')
    .set(auth(x))
    .send({ peerPlayerId: y.id });
  assert.equal(echange.status, 201, JSON.stringify(echange.body));
});
