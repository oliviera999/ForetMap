'use strict';

/**
 * API du site externe buildiot (`routes/buildiot.js`) : CORS dédié, session par cookie
 * httpOnly et jeton court, droits élève et enseignant, validation, « dernier écrit gagne »,
 * isolement (G&L, jetons ForêtMap). Comptes fictifs, aucune donnée réelle.
 */

require('./helpers/setup');
const crypto = require('node:crypto');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { setAssignedRole, recomputeUserRole } = require('../lib/effectiveRole');
const { signAuthToken } = require('../middleware/requireTeacher');
const session = require('../lib/buildiot/session');
const {
  resolveBuildiotOrigins,
  isBuildiotOriginAllowed,
  isExternalSiteOrigin,
} = require('../lib/buildiot/cors');

const ORIGINE = 'https://buildiot.olution.test';
const ETRANGERE = 'https://attaquant.test';
const PROFIL = 'msp1';
const savedOrigins = process.env.FRONTEND_ORIGINS;
const created = [];
let eleve;
let prof;

async function creerCompte({ userType, roleSlug }) {
  const id = crypto.randomUUID();
  const stamp = crypto.randomUUID().slice(0, 8);
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, first_name, last_name, display_name, auth_provider, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'Camille', ?, ?, 'google', 1, NOW(), NOW())`,
    [id, userType, `bi.${stamp}@example.org`, `bi_${stamp}`, stamp, `Camille ${stamp}`],
  );
  if (roleSlug) {
    const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
    await setAssignedRole(id, role.id);
  }
  await recomputeUserRole(id);
  created.push(id);
  return { id, userType };
}

function jeton(compte, extra = {}) {
  return session.signerJetonAcces({ userId: compte.id, userType: compte.userType, ...extra });
}

/** Valeur du cookie de session telle que le rappel Google la poserait. */
function cookieSession(compte) {
  let valeur = null;
  session.poserCookieSession(
    {
      cookie: (_name, v) => {
        valeur = v;
      },
    },
    { userId: compte.id, userType: compte.userType },
  );
  return `${session.SESSION_COOKIE}=${valeur}`;
}

function etat(carte, extra = {}) {
  return {
    v: 1,
    profil: PROFIL,
    carte,
    depart: true,
    entree: 'j1',
    posees: ['R1', 'R2'],
    pasRecues: [],
    controles: { 'C1.0': true },
    maj: new Date(Date.now() - 60000).toISOString(),
    ...extra,
  };
}

const carteNeuve = () => `t${crypto.randomUUID().slice(0, 8)}`;

before(async () => {
  process.env.FRONTEND_ORIGINS = `https://foretmap.olution.test,${ORIGINE}`;
  await initSchema();
  eleve = await creerCompte({ userType: 'student' });
  prof = await creerCompte({ userType: 'teacher', roleSlug: 'prof' });
});

after(async () => {
  if (savedOrigins === undefined) delete process.env.FRONTEND_ORIGINS;
  else process.env.FRONTEND_ORIGINS = savedOrigins;
  await execute("DELETE FROM buildiot_avancement WHERE carte LIKE 't%'");
  if (created.length) {
    await execute(`DELETE FROM users WHERE id IN (${created.map(() => '?').join(', ')})`, created);
  }
});

// ------------------------------------------------------------------ CORS

test('origines buildiot : seulement les entrées « buildiot. » de FRONTEND_ORIGINS', () => {
  assert.deepEqual(resolveBuildiotOrigins(`https://gl.olution.info, ${ORIGINE}/, x`), [ORIGINE]);
  assert.equal(isExternalSiteOrigin('https://buildiot.olution.info'), true);
  assert.equal(isExternalSiteOrigin('https://gl.olution.info'), false);
  const prod = { origins: [ORIGINE], nodeEnv: 'production' };
  assert.equal(isBuildiotOriginAllowed(ORIGINE, prod), true);
  assert.equal(isBuildiotOriginAllowed('https://foretmap.olution.test', prod), false);
  assert.equal(isBuildiotOriginAllowed('http://localhost:8080', prod), false);
  assert.equal(isBuildiotOriginAllowed('', prod), false);
  // Hors production, le site servi en local est admis.
  assert.equal(isBuildiotOriginAllowed('http://localhost:8080', { origins: [] }), true);
});

test('pré-vérification : origine buildiot admise avec identifiants, origine étrangère refusée', async () => {
  const ok = await request(app)
    .options('/api/buildiot/avancement/msp1/7')
    .set('Origin', ORIGINE)
    .set('Access-Control-Request-Method', 'PUT')
    .expect(204);
  assert.equal(ok.headers['access-control-allow-origin'], ORIGINE);
  assert.equal(ok.headers['access-control-allow-credentials'], 'true');
  assert.match(ok.headers['access-control-allow-headers'], /Authorization/);
  const ko = await request(app)
    .options('/api/buildiot/avancement/msp1/7')
    .set('Origin', ETRANGERE)
    .set('Access-Control-Request-Method', 'PUT')
    .expect(403);
  assert.equal(ko.headers['access-control-allow-origin'], undefined);
});

test('GET /etat : public, CORS buildiot, pas d’en-tête pour une origine étrangère', async () => {
  const res = await request(app).get('/api/buildiot/etat').set('Origin', ORIGINE).expect(200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.v, 1);
  assert.equal(typeof res.body.google, 'boolean');
  assert.equal(res.headers['access-control-allow-origin'], ORIGINE);
  const autre = await request(app).get('/api/buildiot/etat').set('Origin', ETRANGERE).expect(200);
  assert.equal(autre.headers['access-control-allow-origin'], undefined);
});

test('écriture depuis une origine étrangère : 403 avant toute lecture du jeton', async () => {
  await request(app)
    .put('/api/buildiot/avancement/msp1/7')
    .set('Origin', ETRANGERE)
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .send({ etat: etat('7') })
    .expect(403);
});

test('isolement produit : l’API n’existe pas sur l’hôte G&L', async () => {
  await request(app).get('/api/buildiot/etat').set('X-Foretmap-Product', 'gl').expect(404);
});

// ------------------------------------------------------------------ session

test('POST /session exige l’origine buildiot (cookie réservé au site)', async () => {
  await request(app).post('/api/buildiot/session').expect(403);
  await request(app).post('/api/buildiot/session').set('Origin', ETRANGERE).expect(403);
});

test('POST /session sans cookie : non connecté (200, pas d’erreur réseau côté site)', async () => {
  const res = await request(app).post('/api/buildiot/session').set('Origin', ORIGINE).expect(200);
  assert.deepEqual(res.body, { connecte: false });
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('POST /session avec cookie : jeton court dans le corps, prénom et droit enseignant', async () => {
  const res = await request(app)
    .post('/api/buildiot/session')
    .set('Origin', ORIGINE)
    .set('Cookie', cookieSession(eleve))
    .expect(200);
  assert.equal(res.body.connecte, true);
  assert.equal(res.body.expireDans, session.ACCESS_TTL_SECONDS);
  assert.deepEqual(res.body.utilisateur, { prenom: 'Camille', enseignant: false });
  assert.ok(session.lireJetonAcces(res.body.jeton));
  const p = await request(app)
    .post('/api/buildiot/session')
    .set('Origin', ORIGINE)
    .set('Cookie', cookieSession(prof))
    .expect(200);
  assert.equal(p.body.utilisateur.enseignant, true);
});

test('cookie révoqué (mot de passe changé) : non connecté et cookie effacé', async () => {
  const compte = await creerCompte({ userType: 'student' });
  const cookie = cookieSession(compte);
  await execute('UPDATE users SET token_epoch = token_epoch + 1 WHERE id = ?', [compte.id]);
  const res = await request(app)
    .post('/api/buildiot/session')
    .set('Origin', ORIGINE)
    .set('Cookie', cookie)
    .expect(200);
  assert.equal(res.body.connecte, false);
  assert.ok(String(res.headers['set-cookie']).includes(`${session.SESSION_COOKIE}=;`));
});

test('DELETE /session efface les cookies', async () => {
  const res = await request(app)
    .delete('/api/buildiot/session')
    .set('Origin', ORIGINE)
    .set('Cookie', cookieSession(eleve))
    .expect(200);
  assert.deepEqual(res.body, { ok: true });
  const cookies = String(res.headers['set-cookie']);
  assert.ok(cookies.includes(`${session.SESSION_COOKIE}=;`));
  assert.ok(cookies.includes('Path=/api/buildiot/session'));
});

// ------------------------------------------------------------------ jetons et isolement

test('sans jeton, jeton ForêtMap ou jeton faux : 401', async () => {
  await request(app).get('/api/buildiot/avancement/msp1/7').expect(401);
  const foret = await signAuthToken({ userType: 'student', userId: eleve.id });
  await request(app)
    .get('/api/buildiot/avancement/msp1/7')
    .set('Authorization', `Bearer ${foret}`)
    .expect(401);
  await request(app)
    .get('/api/buildiot/avancement/msp1/7')
    .set('Authorization', 'Bearer abc.def.ghi')
    .expect(401);
});

test('un jeton buildiot n’ouvre aucune autre route de ForêtMap', async () => {
  await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .expect(401);
});

test('jeton d’un compte désactivé : 401', async () => {
  const compte = await creerCompte({ userType: 'student' });
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [compte.id]);
  const res = await request(app)
    .get('/api/buildiot/avancement/msp1/7')
    .set('Authorization', `Bearer ${jeton(compte)}`)
    .expect(401);
  assert.equal(res.body.code, 'SESSION_REVOKED');
});

// ------------------------------------------------------------------ avancement

test('carte inconnue : état nul', async () => {
  const res = await request(app)
    .get(`/api/buildiot/avancement/${PROFIL}/${carteNeuve()}`)
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .expect(200);
  assert.deepEqual(res.body, { etat: null });
});

test('enregistrer puis relire ; seul l’auteur de la dernière mise à jour est gardé', async () => {
  const carte = carteNeuve();
  const e = etat(carte, { nom: 'jamais stocké' });
  const put = await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .send({ etat: e })
    .expect(200);
  assert.equal(put.body.applique, true);
  assert.equal(put.body.etat.nom, undefined);
  const get = await request(app)
    .get(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set('Authorization', `Bearer ${jeton(prof)}`)
    .expect(200);
  assert.deepEqual(get.body.etat.posees, ['R1', 'R2']);
  const row = await queryOne(
    'SELECT etat_json, maj_par FROM buildiot_avancement WHERE profil = ? AND carte = ?',
    [PROFIL, carte],
  );
  assert.equal(row.maj_par, eleve.id);
  assert.ok(!row.etat_json.includes('Camille'));
  assert.ok(!row.etat_json.includes(eleve.id));
});

test('dernier écrit gagne : un état plus ancien est refusé (409) avec l’état gardé', async () => {
  const carte = carteNeuve();
  const recent = new Date(Date.now() - 1000).toISOString();
  const ancien = new Date(Date.now() - 50000).toISOString();
  const auth = { Authorization: `Bearer ${jeton(eleve)}` };
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['R1', 'R2', 'R3'], maj: recent }) })
    .expect(200);
  const vieux = await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['R1'], maj: ancien }) })
    .expect(409);
  assert.equal(vieux.body.applique, false);
  assert.deepEqual(vieux.body.etat.posees, ['R1', 'R2', 'R3']);
  // Renvoi identique (nouvel essai réseau) : accepté, sans effet.
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['R1', 'R2', 'R3'], maj: recent }) })
    .expect(200);
  // Plus récent (annulation d'une pose) : appliqué, même par un autre compte.
  const annule = await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set('Authorization', `Bearer ${jeton(prof)}`)
    .send({ etat: etat(carte, { posees: ['R1', 'R2'], maj: new Date().toISOString() }) })
    .expect(200);
  assert.deepEqual(annule.body.etat.posees, ['R1', 'R2']);
  const row = await queryOne(
    'SELECT maj_par FROM buildiot_avancement WHERE profil = ? AND carte = ?',
    [PROFIL, carte],
  );
  assert.equal(row.maj_par, prof.id);
});

test('horloge trop en avance : 400, l’état déjà gardé ne change pas', async () => {
  const carte = carteNeuve();
  const auth = { Authorization: `Bearer ${jeton(eleve)}` };
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['R1', 'R2', 'R3'] }) })
    .expect(200);
  const futur = new Date(Date.now() + 3 * 60 * 1000).toISOString();
  const refus = await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['R1'], maj: futur }) })
    .expect(400);
  assert.match(refus.body.error, /horloge/);
  const get = await request(app)
    .get(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .expect(200);
  assert.deepEqual(get.body.etat.posees, ['R1', 'R2', 'R3']);
});

test('validation : état invalide 400, carte de l’état différente de l’adresse 400', async () => {
  const carte = carteNeuve();
  const auth = { Authorization: `Bearer ${jeton(eleve)}` };
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat(carte, { posees: ['<b>'] }) })
    .expect(400);
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({ etat: etat('autre') })
    .expect(400);
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set(auth)
    .send({})
    .expect(400);
  await request(app).get('/api/buildiot/avancement/MSP1!/7').set(auth).expect(400);
});

// ------------------------------------------------------------------ vue enseignant

test('vue enseignant : refusée à un élève, ouverte à un compte teacher.access', async () => {
  const carte = carteNeuve();
  await request(app)
    .put(`/api/buildiot/avancement/${PROFIL}/${carte}`)
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .send({ etat: etat(carte) })
    .expect(200);
  await request(app)
    .get('/api/buildiot/cartes')
    .set('Authorization', `Bearer ${jeton(eleve)}`)
    .expect(403);
  const res = await request(app)
    .get(`/api/buildiot/cartes?profil=${PROFIL}`)
    .set('Authorization', `Bearer ${jeton(prof)}`)
    .expect(200);
  const ligne = res.body.cartes.find((c) => c.carte === carte);
  assert.ok(ligne);
  assert.equal(ligne.profil, PROFIL);
  assert.equal(ligne.maj, ligne.etat.maj);
  // Aucun auteur exposé dans la vue.
  assert.equal('maj_par' in ligne, false);
  await request(app)
    .get('/api/buildiot/cartes?profil=MSP1!')
    .set('Authorization', `Bearer ${jeton(prof)}`)
    .expect(400);
});
