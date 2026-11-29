'use strict';

/**
 * Grimoire v2 « Tenir à deux » réglé depuis l'interface (Contenus → Sortilèges) :
 * `GET|PUT /api/gl/admin/spells/:code/tenir`, `POST …/tenir/revenir-fichier`, protection du
 * réglage contre la synchronisation de `sorts.json` (migration 392).
 */

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const db = require('../database');
const { app } = require('../server');
const { initSchema, execute, queryOne } = db;
const { signAuthToken } = require('../middleware/requireTeacher');
const { importSorts } = require('../lib/glTenirImport');
const { buildTenirSpellUpdate } = require('../lib/glSpellTenirEdit');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const SORTS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'sorts.json'), 'utf8'),
);
const CODE = 'SL036'; // Farce : effet automatique simple (mascotte_danse)
const fileEntry = SORTS.sorts.find((s) => s.code === CODE);

const stamp = Date.now();
const legacyCode = `SL8${String(stamp).slice(-3)}`;
let token = '';

function auth(req) {
  return req.set('Authorization', `Bearer ${token}`);
}

before(async () => {
  await initSchema();
  await ensureTenirCorpus();
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
  const email = `spells.tenir.${stamp}@ecole.local`;
  await execute(
    `INSERT INTO gl_admins (email, display_name, role, is_active, created_at, updated_at)
     VALUES (?, 'MJ grimoire', 'admin', 1, NOW(), NOW())
     ON DUPLICATE KEY UPDATE is_active = 1, updated_at = NOW()`,
    [email],
  );
  const admin = await queryOne('SELECT id FROM gl_admins WHERE email = ? LIMIT 1', [email]);
  token = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(admin.id),
    roleSlug: 'gl_admin',
    permissions: ['gl.read', 'gl.content.manage'],
  });
});

after(async () => {
  await execute('UPDATE gl_spells SET modifie_interface_at = NULL WHERE spell_code = ?', [CODE]);
  await importSorts(db, SORTS);
  await execute('DELETE FROM gl_spells WHERE spell_code = ?', [legacyCode]);
});

test('buildTenirSpellUpdate : mêmes règles que le chargeur, colonnes dérivées', () => {
  const current = {
    spell_code: CODE,
    nom: 'Farce',
    famille: 'commun',
    peuple: 'any',
    cout: 1,
    ressource: 'gemmes',
    fenetre: 'jeu',
    limite_json: '{"par":"seance","n":1,"portee":"equipe"}',
    cible: null,
    execution: 'auto',
    effet_court: 'La mascotte danse.',
    effet_auto_json: '{"type":"mascotte_danse","duree_s":10}',
    statut: 'officiel',
  };
  const ok = buildTenirSpellUpdate({ cout: 3, peuple: 'gnome', execution: 'prof' }, current);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.row.cout, 3);
  assert.equal(ok.row.cout_gemmes, 3);
  assert.equal(ok.row.caster_kind, 'gnome');
  assert.equal(ok.row.approval_mode, 'mj_required');
  assert.equal(ok.row.limite_json, current.limite_json, 'champ absent = valeur gardée');

  const bad = buildTenirSpellUpdate(
    {
      fenetre: 'nulle_part',
      cout: -1,
      limite: { par: 'siecle', n: 0, portee: 'equipe' },
      effet_auto_json: '{"type":"inconnu"}',
      ressource: 'coeurs',
    },
    current,
  );
  const msg = bad.errors.join(' | ');
  assert.match(msg, /fenêtre inconnue/);
  assert.match(msg, /coût invalide/);
  assert.match(msg, /limite\.par inconnu/);
  assert.match(msg, /limite\.n/);
  assert.match(msg, /effet_auto_json invalide/);
  assert.match(msg, /non réglable.*ressource/);
  assert.equal(bad.row, null);

  const json = buildTenirSpellUpdate({ effet_auto_json: '{pas du json' }, current);
  assert.match(json.errors.join(' | '), /JSON illisible/);
  const interdit = buildTenirSpellUpdate({ effet_court: 'Le corbeau passe.' }, current);
  assert.match(interdit.errors.join(' | '), /chaîne interdite/);
  const emoji = buildTenirSpellUpdate({ emoji: 'corbeau' }, current);
  assert.match(emoji.errors.join(' | '), /chaîne interdite.*emoji/);

  // Garde-fous hors schéma : aucune ressource créée, aucune attaque.
  const heritage = buildTenirSpellUpdate(
    { cout: 1, effet_auto_json: { type: 'heritage', montant: 5 } },
    current,
  );
  assert.match(heritage.errors.join(' | '), /aucune ressource créée/);
  const heritageOk = buildTenirSpellUpdate(
    { cout: 3, effet_auto_json: { type: 'heritage', montant: 3 } },
    current,
  );
  assert.deepEqual(heritageOk.errors, []);
  const bourrasque = buildTenirSpellUpdate(
    { effet_auto_json: { type: 'move_delta_cible', delta: -3 } },
    current,
  );
  assert.match(bourrasque.errors.join(' | '), /vers l'avant/);
});

test('GET …/tenir : réglages de jeu et entrée au format du fichier', async () => {
  const res = await auth(request(app).get(`/api/gl/admin/spells/${CODE}/tenir`)).expect(200);
  assert.equal(res.body.spell.spell_code, CODE);
  assert.equal(res.body.spell.fenetre, fileEntry.fenetre);
  assert.deepEqual(res.body.spell.limite, fileEntry.limite);
  assert.deepEqual(res.body.spell.effet_auto_json, fileEntry.effet_auto_json);
  assert.equal(res.body.spell.modifie_interface_at, null);
  assert.equal(res.body.entreeFichier.code, CODE);
  assert.equal(res.body.entreeFichier.cout, fileEntry.cout);
});

test('PUT …/tenir refuse un réglage invalide sans rien écrire', async () => {
  const res = await auth(request(app).put(`/api/gl/admin/spells/${CODE}/tenir`))
    .send({ effet_auto_json: { type: 'move_delta', choix: [] }, cout: 4 })
    .expect(400);
  assert.ok(Array.isArray(res.body.details));
  assert.match(res.body.details.join(' | '), /move_delta/);
  const row = await queryOne(
    'SELECT cout, modifie_interface_at FROM gl_spells WHERE spell_code = ?',
    [CODE],
  );
  assert.equal(Number(row.cout), fileEntry.cout);
  assert.equal(row.modifie_interface_at, null);
});

test('PUT …/tenir règle le sort, la synchronisation le garde, « revenir » le remet', async () => {
  const res = await auth(request(app).put(`/api/gl/admin/spells/${CODE}/tenir`))
    .send({
      cout: 3,
      fenetre: 'avant_jet',
      limite: { par: 'tour', n: 2, portee: 'equipe' },
      effet_auto_json: { type: 'mascotte_danse', duree_s: 20 },
      effet_court: 'La mascotte danse plus longtemps.',
    })
    .expect(200);
  assert.equal(res.body.spell.cout, 3);
  assert.ok(res.body.spell.modifie_interface_at);
  assert.deepEqual(res.body.entreeFichier.limite, { par: 'tour', n: 2, portee: 'equipe' });

  const row = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(Number(row.cout_gemmes), 3);
  assert.equal(row.fenetre, 'avant_jet');
  assert.deepEqual(JSON.parse(row.effet_auto_json), { type: 'mascotte_danse', duree_s: 20 });

  // La synchronisation du fichier ne réécrit pas un sort réglé depuis l'interface.
  const rep = await importSorts(db, SORTS);
  assert.ok(rep.conserves >= 1);
  assert.ok(rep.warnings.some((w) => w.includes(`${CODE} conservé`)));
  const kept = await queryOne('SELECT cout, fenetre, statut FROM gl_spells WHERE spell_code = ?', [
    CODE,
  ]);
  assert.equal(Number(kept.cout), 3);
  assert.equal(kept.fenetre, 'avant_jet');
  assert.equal(kept.statut, 'officiel');

  // Même absent du fichier, il n'est pas repassé en `propose`.
  const sansLui = { ...SORTS, sorts: SORTS.sorts.filter((s) => s.code !== CODE) };
  await importSorts(db, sansLui);
  const still = await queryOne('SELECT statut FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(still.statut, 'officiel');

  const back = await auth(
    request(app).post(`/api/gl/admin/spells/${CODE}/tenir/revenir-fichier`),
  ).expect(200);
  assert.equal(back.body.spell.modifie_interface_at, null);
  assert.equal(back.body.spell.cout, fileEntry.cout);
  assert.equal(back.body.spell.fenetre, fileEntry.fenetre);
  assert.deepEqual(back.body.spell.effet_auto_json, fileEntry.effet_auto_json);
});

test('routes …/tenir : 409 hors grimoire v2 ; le CRUD historique refuse toujours un sort v2', async () => {
  await execute(
    `INSERT INTO gl_spells (spell_code, category_slug, nom, statut, created_at, updated_at)
     VALUES (?, 'vie', 'Sort historique', 'propose', NOW(), NOW())`,
    [legacyCode],
  );
  await auth(request(app).get(`/api/gl/admin/spells/${legacyCode}/tenir`)).expect(409);
  await auth(request(app).put(`/api/gl/admin/spells/${legacyCode}/tenir`))
    .send({ cout: 1 })
    .expect(409);
  await auth(request(app).post(`/api/gl/admin/spells/${legacyCode}/tenir/revenir-fichier`)).expect(
    409,
  );
  await auth(request(app).get('/api/gl/admin/spells/SL999/tenir')).expect(404);
  await auth(request(app).put(`/api/gl/admin/spells/${CODE}`))
    .send({ category_slug: 'mouvement', nom: 'Farce' })
    .expect(409);
});

test('routes …/tenir : permission gl.content.manage requise', async () => {
  await request(app).get(`/api/gl/admin/spells/${CODE}/tenir`).expect(401);
});
