'use strict';

/**
 * Audit G&L du 30/11, A8 — `DELETE /api/gl/auth/link-foretmap` n'est plus coupé en deux :
 * le compte miroir est créé d'abord, puis le lien basculé en un seul `UPDATE`, puis
 * l'appartenance au groupe retirée. Une panne à la création du miroir rend 500 sans rien
 * changer : le joueur reste lié à son compte élève et se reconnecte.
 */

require('./helpers/setup');
// Panne injectée : à poser AVANT de charger le serveur (la route lit la fonction au chargement).
const bridge = require('../lib/glGroupBridge');
const realUpsert = bridge.upsertForetmapUserForGlPlayer;
let panne = null;
bridge.upsertForetmapUserForGlPlayer = async (...args) => {
  if (panne === 'refus') return { ok: false, error: 'Panne injectée' };
  if (panne === 'exception') throw new Error('Panne injectée');
  return realUpsert(...args);
};

const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { createGlAdmin, createGlClass, createGlPlayer } = require('./helpers/glFixtures');

const stamp = `${Date.now()}-${process.pid}`;
let cls;
let serie = 0;

async function joueurLie() {
  serie += 1;
  const id = crypto.randomUUID();
  const fmPseudo = `a8_fm_${serie}_${stamp}`;
  await execute(
    `INSERT INTO users
      (id, user_type, email, pseudo, first_name, last_name, display_name, password_hash,
       auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'student', NULL, ?, 'Foret', 'Map', 'Foret Map', ?, 'local', 1, NOW(), NOW())`,
    [id, fmPseudo, await bcrypt.hash('mdp-eleve-a8', 10)],
  );
  await execute(
    `INSERT INTO group_members (group_id, user_id, user_type)
     VALUES (?, ?, 'student') ON DUPLICATE KEY UPDATE user_type = 'student'`,
    [cls.foretmap_group_id, id],
  );
  const pseudo = `a8_joueur_${serie}_${stamp}`;
  const player = await createGlPlayer({ classId: cls.id, pseudo, linkedForetmapUserId: id });
  const login = await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: pseudo, password: 'mdp-eleve-a8' });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  return { player, fmId: id, pseudo, token: login.body.authToken };
}

async function lien(playerId) {
  const row = await queryOne('SELECT linked_foretmap_user_id FROM gl_players WHERE id = ?', [
    playerId,
  ]);
  return row?.linked_foretmap_user_id == null ? null : String(row.linked_foretmap_user_id);
}

async function membreDuGroupe(userId) {
  return !!(await queryOne('SELECT 1 AS ok FROM group_members WHERE group_id = ? AND user_id = ?', [
    cls.foretmap_group_id,
    userId,
  ]));
}

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `a8.mj.${stamp}@ecole.local` });
  cls = await createGlClass({ adminId: admin.id, name: `Classe A8 ${stamp}` });
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('platform.allow_player_link_foretmap', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = 'true', updated_at = NOW()`,
  );
  // Le groupe ForetMap de la classe naît avec le premier compte rattaché.
  await createGlPlayer({ classId: cls.id, pseudo: `a8_amorce_${stamp}` });
  cls = await queryOne('SELECT * FROM gl_classes WHERE id = ?', [cls.id]);
  assert.ok(cls.foretmap_group_id, 'groupe ForetMap de la classe');
});

afterEach(() => {
  panne = null;
});

for (const mode of ['refus', 'exception']) {
  test(`panne à la création du miroir (${mode}) : 500, lien intact, reconnexion 200`, async () => {
    const { player, fmId, pseudo, token } = await joueurLie();
    panne = mode;
    const res = await request(app)
      .delete('/api/gl/auth/link-foretmap')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'mdp-eleve-a8' });
    panne = null;
    assert.equal(res.status, 500, JSON.stringify(res.body));

    assert.equal(await lien(player.id), fmId, 'le joueur reste lié à son compte élève');
    assert.ok(await membreDuGroupe(fmId), 'le compte élève reste dans le groupe de la classe');
    await request(app)
      .post('/api/gl/auth/login')
      .send({ identifier: pseudo, password: 'mdp-eleve-a8' })
      .expect(200);
  });
}

test('déliaison sans panne : miroir neuf lié, compte élève retiré du groupe', async () => {
  const { player, fmId, pseudo, token } = await joueurLie();
  const res = await request(app)
    .delete('/api/gl/auth/link-foretmap')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'mdp-eleve-a8' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.authToken);

  const nouveau = await lien(player.id);
  assert.ok(nouveau && nouveau !== fmId);
  const miroir = await queryOne('SELECT auth_provider FROM users WHERE id = ?', [nouveau]);
  assert.equal(miroir.auth_provider, 'gl_bridge');
  assert.equal(await membreDuGroupe(fmId), false);
  assert.ok(await membreDuGroupe(nouveau));
  await request(app)
    .get('/api/gl/auth/me')
    .set('Authorization', `Bearer ${res.body.authToken}`)
    .expect(200);
  await request(app)
    .post('/api/gl/auth/login')
    .send({ identifier: pseudo, password: 'mdp-eleve-a8' })
    .expect(200);
});
