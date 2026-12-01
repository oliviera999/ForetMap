'use strict';

/**
 * Audit G&L du 30/11, A6 (a) — un pseudo de jeu égal à l'identifiant de connexion (e-mail ou
 * pseudo du compte lié) d'un autre joueur ne masque plus ce dernier : `POST /api/gl/auth/login`
 * essaie le mot de passe sur chaque joueur candidat (trois au plus) avant le repli staff.
 * Aucune règle d'unicité nouvelle (§ 13.4 : la prévention reste à trancher).
 */

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');
const { initSchema } = require('../database');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');
const { findGlPlayerCandidatesByIdentifier } = require('../lib/glPlayerIdentity');

const stamp = `${Date.now()}-${process.pid}`;
const identifiant = `a6.${stamp}@ecole.local`;
let masque;
let masquant;

function login(identifier, password) {
  return request(app).post('/api/gl/auth/login').send({ identifier, password });
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `a6.mj.${stamp}@ecole.local` });
  const cls = await createGlClass({ adminId: admin.id, name: `Classe A6 ${stamp}` });
  // Le joueur « masqué » se connecte par l'e-mail de son compte lié…
  masque = await createGlPlayer({
    classId: cls.id,
    pseudo: `a6_masque_${stamp}`,
    email: identifiant,
    password: 'mdp-masque-a6',
  });
  // … qu'un autre joueur a pris comme pseudo de jeu (le pseudo de jeu primait seul).
  masquant = await createGlPlayer({
    classId: cls.id,
    pseudo: identifiant,
    password: 'mdp-masquant-a6',
  });
});

test('les deux joueurs sont candidats, le pseudo de jeu en tête', async () => {
  const candidats = await findGlPlayerCandidatesByIdentifier(identifiant);
  assert.deepEqual(
    candidats.map((p) => Number(p.id)),
    [Number(masquant.id), Number(masque.id)],
  );
});

test('le joueur masqué se connecte avec son e-mail et son mot de passe', async () => {
  const res = await login(identifiant, 'mdp-masque-a6');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(String(res.body.auth?.userId), String(masque.id));
});

test('le joueur au pseudo homonyme se connecte toujours', async () => {
  const res = await login(identifiant, 'mdp-masquant-a6');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(String(res.body.auth?.userId), String(masquant.id));
});

test('mauvais mot de passe : 401 générique', async () => {
  const res = await login(identifiant, 'mauvais-mdp-a6');
  assert.equal(res.status, 401);
  assert.equal(res.body.error, 'Identifiant ou mot de passe incorrect');
});
