'use strict';

/**
 * Lien « mot de passe oublié » sous une base à l'heure locale (suite de l'audit du 20/12/2026).
 * `expires_at` est écrit en UTC (`timezone: 'Z'`) : comparé à `NOW()` sur un serveur à UTC+1,
 * un lien de 60 minutes était périmé dès sa création. Toutes les connexions de ce fichier sont
 * mises à +01:00, comme en production, puis remises au fuseau du serveur.
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { pool, initSchema, queryOne, execute } = require('../database');

// Posé avant la première connexion : l'instruction passe en tête de file de chacune.
const connexions = [];
function mettreAHeureLocale(conn) {
  connexions.push(conn);
  conn.query("SET time_zone = '+01:00'");
}
pool.pool.on('connection', mettreAHeureLocale);

const { app } = require('../server');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');
const {
  PASSWORD_RESET_TTL_MINUTES,
  createPasswordResetToken,
  hashResetToken,
} = require('../lib/passwordReset');

const uniq = crypto.randomUUID().slice(0, 8);
const comptes = {};

async function creerCompte(userType) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'local', 1, NOW(), NOW())`,
    [
      id,
      userType,
      `fuseau.${userType}.${uniq}@example.com`,
      `fuseau-${userType}-${uniq}`,
      `Fuseau ${userType}`,
      await bcrypt.hash('MotDePasse-Avant-1', 10),
    ],
  );
  return { tokenUserId: id, userId: id };
}

before(async () => {
  await initSchema();
  const { ecart } = await queryOne('SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS ecart');
  assert.equal(Number(ecart), 60, 'connexions du pool à +01:00');

  comptes.student = await creerCompte('student');
  comptes.teacher = await creerCompte('teacher');
  const admin = await createGlAdmin({ email: `mj.fuseau.${uniq}@example.com` });
  const classe = await createGlClass({ adminId: admin.id, name: `Classe fuseau ${uniq}` });
  const pseudo = `joueur-fuseau-${uniq}`;
  await createGlPlayer({ classId: classe.id, pseudo, password: 'MotDePasse-Avant-1' });
  const joueur = await queryOne(
    'SELECT id, linked_foretmap_user_id FROM gl_players WHERE pseudo = ?',
    [pseudo],
  );
  comptes.gl_player = { tokenUserId: joueur.id, userId: joueur.linked_foretmap_user_id };
});

after(async () => {
  pool.pool.off('connection', mettreAHeureLocale);
  for (const connexion of connexions) {
    const conn = connexion.promise();
    await conn.query('SET time_zone = DEFAULT');
    const [[{ remis }]] = await conn.query(
      'SELECT @@session.time_zone = @@global.time_zone AS remis',
    );
    assert.equal(Number(remis), 1, 'connexion remise au fuseau du serveur');
  }
});

/** Lien demandé il y a `minutes` : même écriture que `createPasswordResetToken` (Date → UTC). */
async function lienDemandeIlYA(type, minutes) {
  const token = await createPasswordResetToken(type, comptes[type].tokenUserId);
  if (minutes > 0) {
    await execute('UPDATE password_reset_tokens SET expires_at = ? WHERE token_hash = ?', [
      new Date(Date.now() + (PASSWORD_RESET_TTL_MINUTES - minutes) * 60_000),
      hashResetToken(token),
    ]);
  }
  return token;
}

const envoyer = (url, token, password) => request(app).post(url).send({ token, password });

async function motDePasseEstCeluiDe(type, password) {
  const { password_hash: hash } = await queryOne('SELECT password_hash FROM users WHERE id = ?', [
    comptes[type].userId,
  ]);
  return bcrypt.compare(password, hash);
}

const PARCOURS = [
  { nom: 'ForêtMap, élève', type: 'student', url: '/api/auth/reset-password' },
  { nom: 'ForêtMap, professeur', type: 'teacher', url: '/api/auth/teacher/reset-password' },
  { nom: 'G&L, joueur', type: 'gl_player', url: '/api/gl/auth/reset-password' },
  { nom: 'G&L, MJ ou admin', type: 'teacher', url: '/api/gl/auth/reset-password' },
];

for (const { nom, type, url } of PARCOURS) {
  test(`${nom} : un lien frais marche, une seule fois, même quand la base est à UTC+1`, async () => {
    const token = await lienDemandeIlYA(type, 0);
    const nouveau = `Nouveau-${crypto.randomUUID()}`;
    await envoyer(url, token, nouveau).expect(200);
    assert.equal(await motDePasseEstCeluiDe(type, nouveau), true);

    const rejoue = `Rejoue-${crypto.randomUUID()}`;
    const res = await envoyer(url, token, rejoue).expect(400);
    assert.equal(res.body.error, 'Token invalide ou expiré');
    assert.equal(await motDePasseEstCeluiDe(type, nouveau), true, 'mot de passe inchangé');
  });

  test(`${nom} : un lien demandé il y a une demi-heure marche encore`, async () => {
    const token = await lienDemandeIlYA(type, 30);
    const nouveau = `DemiHeure-${crypto.randomUUID()}`;
    await envoyer(url, token, nouveau).expect(200);
    assert.equal(await motDePasseEstCeluiDe(type, nouveau), true);
  });

  test(`${nom} : un lien vraiment expiré est refusé`, async () => {
    const token = await lienDemandeIlYA(type, PASSWORD_RESET_TTL_MINUTES + 1);
    const refuse = `Refuse-${crypto.randomUUID()}`;
    const res = await envoyer(url, token, refuse).expect(400);
    assert.equal(res.body.error, 'Token invalide ou expiré');
    assert.equal(await motDePasseEstCeluiDe(type, refuse), false);
  });
}

test('G&L : le plancher enseignant s’applique avant de consommer le lien, base à UTC+1', async () => {
  const url = '/api/gl/auth/reset-password';
  const token = await lienDemandeIlYA('teacher', 0);
  // 11 caractères : au-dessus du plancher joueur (8), sous celui des enseignants (12).
  const res = await envoyer(url, token, 'Abcdefgh-11').expect(400);
  assert.match(String(res.body.error), /min 12/);
  await envoyer(url, token, `Conforme-${crypto.randomUUID()}`).expect(200);
});
