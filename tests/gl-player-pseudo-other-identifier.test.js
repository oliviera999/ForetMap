'use strict';

// Audit G&L du 01/12/2026, A6 (b) : un pseudo de jeu égal au pseudo (ou à l'e-mail) d'un AUTRE
// compte `users` était accepté par quatre chemins — création et modification par le MJ, profil
// du joueur, import — et par la synchronisation Moodle. Il est désormais refusé (409 / erreur
// de ligne), sauf pour le compte lié du joueur ou le compte que le pont rapprocherait ; Moodle
// prend un suffixe (défaut du § 13.4, point 9).

require('./helpers/setup');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { app } = require('../server');
const database = require('../database');
const { initSchema, execute, queryOne } = database;
const { signAuthToken } = require('../middleware/requireTeacher');
const { createGlAdmin, createGlClass } = require('./helpers/glFixtures');
const { importPlayersFromRows } = require('../lib/gl/importPlayers');
const { isGlPseudoOtherAccountIdentifier } = require('../lib/glPlayerIdentity');
const { uniquePlayerPseudo } = require('../lib/moodle/gameAdapter');

const stamp = Date.now();
const PASSWORD = 'motdepasse-a6b';
let cls;
let adminToken;
let teacher;
let otherStudent;

async function insertUser({
  userType,
  pseudo,
  email = null,
  firstName = 'Pre',
  lastName = 'Nom',
  provider = 'local',
}) {
  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO users
      (id, user_type, email, pseudo, first_name, last_name, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'x', ?, 1, NOW(), NOW())`,
    [id, userType, email, pseudo, firstName, lastName, `${firstName} ${lastName}`, provider],
  );
  return { id, pseudo, email };
}

const createPlayer = (body) =>
  request(app)
    .post('/api/gl/admin/players')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      classId: cls.id,
      firstName: 'Lou',
      lastName: `A6-${stamp}`,
      password: PASSWORD,
      ...body,
    });

before(async () => {
  await initSchema();
  const admin = await createGlAdmin({ email: `a6b.mj.${stamp}@ecole.local` });
  cls = await createGlClass({ adminId: admin.id, name: `Classe A6b ${stamp}` });
  adminToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.players.manage'],
  });
  teacher = await insertUser({
    userType: 'teacher',
    pseudo: `prof-a6b-${stamp}`,
    email: `prof.a6b.${stamp}@ecole.local`,
  });
  otherStudent = await insertUser({
    userType: 'student',
    pseudo: `eleve-a6b-${stamp}`,
    firstName: 'Autre',
    lastName: 'Eleve',
  });
});

test('assistant : pseudo ou e-mail d’un autre compte, compte lié et compte rapproché exclus', async () => {
  assert.equal(await isGlPseudoOtherAccountIdentifier(teacher.pseudo), true);
  assert.equal(await isGlPseudoOtherAccountIdentifier(teacher.pseudo.toUpperCase()), true);
  assert.equal(await isGlPseudoOtherAccountIdentifier(teacher.email), true);
  assert.equal(
    await isGlPseudoOtherAccountIdentifier(teacher.pseudo, { ownUserId: teacher.id }),
    false,
  );
  assert.equal(
    await isGlPseudoOtherAccountIdentifier(teacher.pseudo, { reusableUserId: teacher.id }),
    false,
  );
  assert.equal(await isGlPseudoOtherAccountIdentifier(`libre-a6b-${stamp}`), false);
});

test('POST /players : pseudo d’un enseignant ou d’un autre élève → 409, rien créé', async () => {
  for (const pseudo of [teacher.pseudo, otherStudent.pseudo]) {
    const res = await createPlayer({ pseudo });
    assert.equal(res.status, 409, `${pseudo} : ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error, 'Pseudo déjà utilisé');
    const row = await queryOne('SELECT id FROM gl_players WHERE LOWER(pseudo) = LOWER(?)', [
      pseudo,
    ]);
    assert.ok(!row, 'aucun joueur créé');
  }
});

test('POST /players : rapprochement par pseudo, prénom et nom accepté', async () => {
  const miroir = await insertUser({
    userType: 'student',
    pseudo: `rapproche-a6b-${stamp}`,
    firstName: 'Lou',
    lastName: `A6-${stamp}`,
    provider: 'gl_bridge',
  });
  const res = await createPlayer({ pseudo: miroir.pseudo });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.reusedExisting, true);
  const row = await queryOne('SELECT linked_foretmap_user_id FROM gl_players WHERE pseudo = ?', [
    miroir.pseudo,
  ]);
  assert.equal(row.linked_foretmap_user_id, miroir.id);
});

test('PUT /players/:id : pseudo d’un autre compte → 409 ; pseudo de son propre compte lié accepté', async () => {
  const created = await createPlayer({ pseudo: `put-a6b-${stamp}` });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  const linked = await queryOne(
    'SELECT linked_foretmap_user_id AS uid FROM gl_players WHERE id = ?',
    [id],
  );
  for (const pseudo of [teacher.pseudo, otherStudent.pseudo]) {
    const res = await request(app)
      .put(`/api/gl/admin/players/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pseudo });
    assert.equal(res.status, 409, `${pseudo} : ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error, 'Pseudo déjà utilisé');
  }
  // Son propre compte lié porte un autre pseudo : le reprendre comme pseudo de jeu est permis.
  await execute('UPDATE users SET pseudo = ? WHERE id = ?', [`perso-a6b-${stamp}`, linked.uid]);
  const own = await request(app)
    .put(`/api/gl/admin/players/${id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ pseudo: `perso-a6b-${stamp}` });
  assert.equal(own.status, 200, JSON.stringify(own.body));
  assert.equal(own.body.pseudo, `perso-a6b-${stamp}`);
});

test('PUT /players/:id : un pseudo existant inchangé reste accepté', async () => {
  // Joueur historique dont le pseudo de jeu égale déjà celui d'un autre compte.
  const created = await createPlayer({ pseudo: `histo-a6b-${stamp}` });
  const id = created.body.id;
  const histo = await insertUser({ userType: 'student', pseudo: `histo2-a6b-${stamp}` });
  await execute('UPDATE gl_players SET pseudo = ? WHERE id = ?', [histo.pseudo, id]);
  const res = await request(app)
    .put(`/api/gl/admin/players/${id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ pseudo: histo.pseudo, firstName: 'Lou' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
});

test('PATCH /api/gl/auth/me/profile : pseudo d’un autre compte → 409 ; le sien accepté', async () => {
  const created = await createPlayer({ pseudo: `profil-a6b-${stamp}` });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.id;
  const token = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(id),
    roleSlug: 'gl_player',
    permissions: ['gl.read', 'gl.action.request'],
    displayName: 'Profil',
  });
  const patch = (pseudo) =>
    request(app)
      .patch('/api/gl/auth/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, pseudo });
  for (const pseudo of [teacher.pseudo, otherStudent.pseudo]) {
    const res = await patch(pseudo);
    assert.equal(res.status, 409, `${pseudo} : ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error, 'Ce pseudo est déjà utilisé');
  }
  const linked = await queryOne(
    'SELECT linked_foretmap_user_id AS uid FROM gl_players WHERE id = ?',
    [id],
  );
  await execute('UPDATE users SET pseudo = ? WHERE id = ?', [`moi-a6b-${stamp}`, linked.uid]);
  const own = await patch(`moi-a6b-${stamp}`);
  assert.equal(own.status, 200, JSON.stringify(own.body));
});

test('import : pseudo d’un autre compte → erreur de ligne `pseudo` ; rapprochement accepté', async () => {
  const miroir = await insertUser({
    userType: 'student',
    pseudo: `import-rapproche-${stamp}`,
    firstName: 'Iris',
    lastName: `Imp-${stamp}`,
    provider: 'gl_bridge',
  });
  const row = (pseudo, firstName = 'Iris', lastName = `Imp-${stamp}`) => ({
    Prénom: firstName,
    Nom: lastName,
    Email: '',
    Pseudo: pseudo,
    'Mot de passe': '',
    Classe: cls.name,
  });
  const report = await importPlayersFromRows(
    [row(teacher.pseudo), row(otherStudent.pseudo), row(miroir.pseudo)],
    { dryRun: true },
  );
  assert.deepEqual(
    report.errors.map((e) => [e.row, e.field, e.error]),
    [
      [2, 'pseudo', 'Pseudo déjà utilisé'],
      [3, 'pseudo', 'Pseudo déjà utilisé'],
    ],
  );
  assert.equal(report.totals.valid, 1);
});

test('Moodle : un pseudo égal à l’identifiant d’un autre compte prend un suffixe', async () => {
  // Base dérivée du pseudo du compte du joueur : son propre compte n'est pas un « autre ».
  const own = await insertUser({ userType: 'student', pseudo: `moodle-a6b-${stamp}` });
  assert.equal(
    await uniquePlayerPseudo(database, own.pseudo, { ownUserId: own.id }),
    own.pseudo.toLowerCase(),
  );
  // A25 (audit du 02/12/2026) : le compte du joueur est obligatoire, plus de repli par pseudo.
  await assert.rejects(uniquePlayerPseudo(database, own.pseudo), /ownUserId requis/);
  // Base portée par un autre compte (l'enseignant) : suffixe.
  const pseudo = await uniquePlayerPseudo(database, teacher.pseudo, { ownUserId: own.id });
  assert.equal(pseudo, `${teacher.pseudo.toLowerCase()}-2`);
});

test('Moodle (A25) : compte sans pseudo, base `prénom.nom` portée par un autre compte → suffixe', async () => {
  // Un professeur au pseudo `jean.dupont…` ; l'élève Jean Dupont rapproché par Moodle n'a pas
  // de pseudo : sa base est `prénom.nom`. L'ancien repli retrouvait « son » compte par ce pseudo
  // — celui du professeur — et l'excluait : le même identifiant ouvrait deux comptes.
  const base = `jean.dupont-a25-${stamp}`;
  await insertUser({ userType: 'teacher', pseudo: base });
  const eleve = await insertUser({ userType: 'student', pseudo: null });
  assert.equal(await uniquePlayerPseudo(database, base, { ownUserId: eleve.id }), `${base}-2`);
});
