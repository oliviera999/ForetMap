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
const { buildTenirSpellUpdate, updateTenirSpell } = require('../lib/glSpellTenirEdit');
const { effetPublic, compteAide } = require('../lib/glSpellEffects');
const { loadSpellsForChapterIds } = require('../lib/glChapterSpells');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const SORTS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'data', 'gl', 'tenir', 'sorts.json'), 'utf8'),
);
const CODE = 'SL036'; // Farce : effet automatique simple (mascotte_danse)
const fileEntry = SORTS.sorts.find((s) => s.code === CODE);

const stamp = Date.now();
const legacyCode = `SL8${String(stamp).slice(-3)}`;
let token = '';
const crees = [];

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
  for (const code of crees) {
    await execute('DELETE FROM gl_chapter_spells WHERE spell_code = ?', [code]);
    await execute('DELETE FROM gl_spells WHERE spell_code = ?', [code]);
  }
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

test('Progression (SL002), déplacement libre : l’éditeur garde prix de la case et plafond ; l’entrée copiée est complète', async () => {
  const libre = {
    type: 'move_delta',
    pas_libre: true,
    cout_par_case: 3,
    max_cases: 0,
    appliquer_case: false,
  };
  try {
    // Le garde-fou « déplacer une autre équipe se fait vers l'avant » ne vise pas Progression
    // (pion de sa propre équipe, en avant comme en arrière).
    const res = await auth(request(app).put('/api/gl/admin/spells/SL002/tenir'))
      .send({ cout: 3, effet_auto_json: libre })
      .expect(200);
    assert.deepEqual(res.body.spell.effet_auto_json, libre);
    assert.ok(res.body.spell.modifie_interface_at);
    // « Copier l'entrée sorts.json » : l'effet complet, avec ses trois champs.
    assert.deepEqual(res.body.entreeFichier.effet_auto_json, libre);
    assert.equal(res.body.entreeFichier.cout, 3);
    const row = await queryOne("SELECT effet_auto_json FROM gl_spells WHERE spell_code = 'SL002'");
    assert.deepEqual(JSON.parse(row.effet_auto_json), libre);
    // La part publique servie aux écrans porte le prix et le plafond.
    const chapitre = await queryOne(
      "SELECT chapter_id FROM gl_chapter_spells WHERE spell_code = 'SL002' LIMIT 1",
    );
    const servis = (await loadSpellsForChapterIds(db, [chapitre.chapter_id])).get(
      Number(chapitre.chapter_id),
    );
    assert.deepEqual(servis.find((x) => x.spell_code === 'SL002').effet_public, {
      type: 'move_delta',
      pas_libre: true,
      cout_par_case: 3,
      max_cases: 0,
    });
    // Mêmes règles que le chargeur : un déplacement libre sans prix, ou un plafond hors bornes.
    for (const mauvais of [
      { type: 'move_delta', pas_libre: true },
      { ...libre, max_cases: 21 },
      { ...libre, cout_par_case: 0 },
    ]) {
      const refus = await auth(request(app).put('/api/gl/admin/spells/SL002/tenir')).send({
        effet_auto_json: mauvais,
      });
      assert.equal(refus.status, 400, JSON.stringify(refus.body));
    }
    // L'ancienne forme (valeurs fixes) reste admise.
    await auth(request(app).put('/api/gl/admin/spells/SL002/tenir'))
      .send({ effet_auto_json: { type: 'move_delta', choix: [-1, 1], appliquer_case: false } })
      .expect(200);
  } finally {
    const back = await auth(
      request(app).post('/api/gl/admin/spells/SL002/tenir/revenir-fichier'),
    ).expect(200);
    assert.deepEqual(
      back.body.spell.effet_auto_json,
      SORTS.sorts.find((x) => x.code === 'SL002').effet_auto_json,
    );
  }
});

test('effetPublic : type seul, plus les choix d’un déplacement ; compteAide par effet', () => {
  assert.deepEqual(effetPublic({ type: 'mentorat', consigne: 'x', critere_prof: 'secret' }), {
    type: 'mentorat',
  });
  assert.deepEqual(effetPublic({ type: 'move_delta', choix: [2] }), {
    type: 'move_delta',
    choix: [2],
  });
  assert.deepEqual(effetPublic({ kind: 'farce' }), { type: 'mascotte_danse' });
  assert.deepEqual(
    effetPublic({ type: 'move_delta', pas_libre: true, cout_par_case: 2, appliquer_case: false }),
    { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
  );
  assert.equal(effetPublic(null), null);
  assert.equal(compteAide('SL039', null), true);
  assert.equal(compteAide('SL099', { type: 'abri', compte_aide: true }), true);
  assert.equal(compteAide('SL099', { type: 'abri' }), false);
});

test('POST /admin/spells/tenir crée un sort de toute pièce, protégé de la synchronisation', async () => {
  await auth(request(app).post('/api/gl/admin/spells/tenir'))
    .send({ nom: '', cout: 1, fenetre: 'jeu', execution: 'auto' })
    .expect(400);

  const res = await auth(request(app).post('/api/gl/admin/spells/tenir'))
    .send({
      nom: 'Grand Pas',
      famille: 'commun',
      peuple: 'any',
      cout: 2,
      fenetre: 'avant_jet',
      limite: { par: 'seance', n: 1, portee: 'equipe' },
      execution: 'auto',
      effet_court: 'Ton équipe avance de deux cases.',
      effet_auto_json: { type: 'move_delta', choix: [2], appliquer_case: false },
    })
    .expect(201);
  const code = res.body.spell.spell_code;
  crees.push(code);
  assert.match(code, /^SL\d{3}$/);
  assert.equal(res.body.spell.category_slug, 'mouvement');
  assert.ok(res.body.spell.modifie_interface_at);
  const row = await queryOne('SELECT * FROM gl_spells WHERE spell_code = ?', [code]);
  assert.equal(Number(row.tenir_v2), 1);
  assert.equal(row.statut, 'officiel');
  assert.equal(row.approval_mode, 'auto');

  // Rattaché à un chapitre depuis l'écran Chapitres : la synchronisation garde le lien.
  const chap = await queryOne(
    'SELECT chapter_id FROM gl_chapter_spells WHERE spell_code = ? LIMIT 1',
    ['SL002'],
  );
  assert.ok(chap, 'un chapitre du corpus ouvre SL002');
  await execute(
    'INSERT INTO gl_chapter_spells (chapter_id, spell_code, order_index) VALUES (?, ?, 999)',
    [chap.chapter_id, code],
  );
  const rep = await importSorts(db, SORTS);
  assert.deepEqual(rep.errors, []);
  const lien = await queryOne(
    'SELECT 1 AS ok FROM gl_chapter_spells WHERE chapter_id = ? AND spell_code = ?',
    [chap.chapter_id, code],
  );
  assert.ok(lien, 'rattachement gardé');
  const kept = await queryOne('SELECT statut FROM gl_spells WHERE spell_code = ?', [code]);
  assert.equal(kept.statut, 'officiel', 'absent du fichier mais pas repassé en propose');

  // L'assistant reçoit la part publique de l'effet (et rien d'autre).
  const map = await loadSpellsForChapterIds(db, [chap.chapter_id]);
  const servi = map.get(Number(chap.chapter_id)).find((sp) => sp.spell_code === code);
  assert.deepEqual(servi.effet_public, { type: 'move_delta', choix: [2] });
  const mentorat = map.get(Number(chap.chapter_id)).find((sp) => sp.spell_code === 'SL027');
  if (mentorat) assert.deepEqual(Object.keys(mentorat.effet_public), ['type']);

  // Pas de « revenir au fichier » pour un sort qui n'y est pas.
  await auth(request(app).post(`/api/gl/admin/spells/${code}/tenir/revenir-fichier`)).expect(409);
});

// ---------------------------------------------------------------------
// Audit du 30/11/2026 : S16 (sort à 0 gemme refusé), S17 (créations simultanées)
// ---------------------------------------------------------------------

test('S16 — un coût de 0 est refusé (éditeur et chargeur), sauf la Lumière payée en cartes', async () => {
  const creation = await auth(request(app).post('/api/gl/admin/spells/tenir'))
    .send({
      nom: 'Pas gratuit',
      cout: 0,
      fenetre: 'jeu',
      execution: 'auto',
      effet_auto_json: { type: 'move_delta', choix: [1], appliquer_case: false },
    })
    .expect(400);
  assert.ok(Array.isArray(creation.body.details));
  assert.ok(
    creation.body.details.some((d) => /coût/.test(d)),
    creation.body.details.join(' | '),
  );

  const reglage = await auth(request(app).put(`/api/gl/admin/spells/${CODE}/tenir`))
    .send({ cout: 0 })
    .expect(400);
  assert.ok(
    reglage.body.details.some((d) => /coût/.test(d)),
    reglage.body.details.join(' | '),
  );
  const row = await queryOne('SELECT cout FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(Number(row.cout), fileEntry.cout, 'rien n’est écrit');

  // Chargeur : la même entrée à 0 gemme est écartée ; le fichier réel (Lumière à 0 carte)
  // s'importe toujours.
  const json = JSON.parse(JSON.stringify(SORTS));
  json.sorts.find((s) => s.code === CODE).cout = 0;
  const rep = await importSorts(db, json, { dryRun: true });
  assert.ok(
    rep.errors.some((e) => new RegExp(`sort ${CODE} : coût`).test(e)),
    rep.errors.join(' | '),
  );
  const lumiere = SORTS.sorts.find((s) => s.code === 'SL050');
  assert.equal(lumiere.cout, 0);
  assert.equal(lumiere.ressource, 'cartes');
  const reel = await importSorts(db, SORTS, { dryRun: true });
  assert.deepEqual(reel.errors, [], reel.errors.join(' | '));
});

test('S17 — quatre créations simultanées : aucune 500, quatre codes distincts', async () => {
  const corps = (i) => ({
    nom: `Pas parallèle ${i}`,
    famille: 'commun',
    peuple: 'any',
    cout: 1,
    fenetre: 'jeu',
    execution: 'auto',
    effet_auto_json: { type: 'move_delta', choix: [1], appliquer_case: false },
  });
  const reponses = await Promise.all(
    [1, 2, 3, 4].map((i) => auth(request(app).post('/api/gl/admin/spells/tenir')).send(corps(i))),
  );
  for (const r of reponses) {
    if (r.body?.spell?.spell_code) crees.push(r.body.spell.spell_code);
  }
  assert.deepEqual(
    reponses.map((r) => r.status),
    [201, 201, 201, 201],
    JSON.stringify(reponses.map((r) => r.body?.error)),
  );
  const codes = reponses.map((r) => r.body.spell.spell_code);
  assert.equal(new Set(codes).size, 4, codes.join(', '));
});

// ---------------------------------------------------------------------
// Audit du 01/12/2026 : S22 (marques « modifié depuis l'interface » relues dans la transaction)
// ---------------------------------------------------------------------

test('S22 — un réglage fait à l’écran entre la lecture de l’import et sa transaction est gardé', async () => {
  await execute('UPDATE gl_spells SET modifie_interface_at = NULL WHERE spell_code = ?', [CODE]);
  await importSorts(db, SORTS);
  const depart = await queryOne('SELECT cout FROM gl_spells WHERE spell_code = ?', [CODE]);
  assert.equal(Number(depart.cout), fileEntry.cout);

  // L'import a déjà lu les marques quand le MJ enregistre son réglage, juste avant que la
  // transaction d'écriture ne s'ouvre.
  let regle = null;
  const course = Object.create(db);
  course.withTransaction = async (fn) => {
    regle = await updateTenirSpell(db, CODE, { cout: fileEntry.cout + 2 });
    return db.withTransaction(fn);
  };
  const rep = await importSorts(course, SORTS);
  assert.equal(regle?.status, 200, JSON.stringify(regle));
  assert.deepEqual(rep.errors, [], rep.errors.join(' | '));
  const apres = await queryOne(
    'SELECT cout, modifie_interface_at FROM gl_spells WHERE spell_code = ?',
    [CODE],
  );
  assert.equal(Number(apres.cout), fileEntry.cout + 2, 'le réglage de l’écran n’est pas écrasé');
  assert.ok(apres.modifie_interface_at);
  assert.ok(
    rep.warnings.some((w) => w.includes(`${CODE} conservé`)),
    rep.warnings.join(' | '),
  );
  assert.ok(rep.conserves >= 1);

  // Rapport à blanc : la lecture hors transaction suffit.
  const blanc = await importSorts(db, SORTS, { dryRun: true });
  assert.ok(blanc.warnings.some((w) => w.includes(`${CODE} conservé`)));

  await execute('UPDATE gl_spells SET modifie_interface_at = NULL WHERE spell_code = ?', [CODE]);
  await importSorts(db, SORTS);
});
