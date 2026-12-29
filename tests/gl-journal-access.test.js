'use strict';

/**
 * Qui lit « Mon journal » d'un joueur G&L (`lib/glJournalAccess.js`) : le joueur lui-même, et le
 * prof pour ses classes seulement (reliées à ses groupes ForêtMap, ou créées par lui), même quand
 * son profil ForêtMap a la vue globale. Seul l'administrateur du jeu les lit tous. Hors périmètre,
 * la réponse est celle d'un joueur inconnu.
 * Fixtures anonymes.
 */

require('./helpers/setup');
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { signAuthToken } = require('../middleware/requireTeacher');
const { ensureRbacBootstrap } = require('../lib/rbac');
const { getAbsolutePath } = require('../lib/uploads');
const { playerJournalUploadPrefix } = require('../lib/glPlayerJournal');
const {
  loadStaffJournalScope,
  journalClassWhere,
  canReadPlayerJournal,
} = require('../lib/glJournalAccess');
const { invalidateModulesCache } = require('../lib/glSettings');
const { issueProjectionToken } = require('../lib/glProjection');
const {
  createGlAdmin,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const BASE = '/api/gl/player-journal';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let seq = 0;

/**
 * Profil enseignant borné à ses groupes : `teacher.access` (sans lui, G&L refuse la session du
 * personnel) sous le rang 400, donc sans la vue globale des profils livrés `admin` et `prof`.
 */
const PROF_BORNE = `prof_borne_${stamp}`;
async function insertBoundedRole() {
  const res = await execute(
    "INSERT INTO roles (slug, display_name, `rank`, is_system) VALUES (?, 'Prof borné (test)', 350, 0)",
    [PROF_BORNE],
  );
  await execute(
    "INSERT INTO role_permissions (role_id, permission_key) VALUES (?, 'teacher.access')",
    [res.insertId],
  );
}

async function insertTeacher(roleSlug, { isActive = 1 } = {}) {
  seq += 1;
  const id = `prof-journal-${seq}-${stamp}`;
  await execute(
    `INSERT INTO users (id, user_type, email, pseudo, display_name, password_hash, auth_provider, is_active, created_at, updated_at)
     VALUES (?, 'teacher', ?, ?, ?, 'x', 'local', ?, NOW(), NOW())`,
    [id, `${id}@ecole.local`, id, `Prof ${seq}`, isActive],
  );
  const role = await queryOne('SELECT id FROM roles WHERE slug = ? LIMIT 1', [roleSlug]);
  await execute(
    `INSERT INTO user_roles (user_type, user_id, role_id, is_primary) VALUES ('teacher', ?, ?, 1)`,
    [id, role.id],
  );
  await execute('UPDATE users SET assigned_role_id = ? WHERE id = ?', [role.id, id]);
  return id;
}

async function insertGroup(label, parentId = null) {
  const id = `grp-journal-${label}-${stamp}`;
  await execute(
    `INSERT INTO \`groups\` (id, slug, name, kind, parent_group_id, is_active, created_at, updated_at)
     VALUES (?, ?, ?, 'class', ?, 1, NOW(), NOW())`,
    [id, id, `Groupe ${label} ${stamp}`, parentId],
  );
  return id;
}

const joinGroup = (userId, groupId) =>
  execute("INSERT INTO group_members (group_id, user_type, user_id) VALUES (?, 'teacher', ?)", [
    groupId,
    userId,
  ]);

/** Ligne staff G&L et son jeton. */
async function insertStaff(label, { role = 'mj', linkedTo = null } = {}) {
  const row = await createGlAdmin({ email: `staff.${label}.${stamp}@ecole.local`, role });
  if (linkedTo) {
    await execute('UPDATE gl_admins SET foretmap_user_id = ? WHERE id = ?', [linkedTo, row.id]);
  }
  const roleSlug = role === 'admin' ? 'gl_admin' : 'gl_mj';
  const token = await signAuthToken({
    product: 'gl',
    userType: 'gl_admin',
    userId: String(row.id),
    roleSlug,
    permissions: [],
    displayName: label,
    staffUserId: linkedTo,
  });
  return { id: Number(row.id), token, linkedTo };
}

async function insertClass(label, { createdBy, groupId = null }) {
  const res = await execute(
    `INSERT INTO gl_classes (name, school, created_by, foretmap_group_id, is_active, created_at, updated_at)
     VALUES (?, 'Ecole Test', ?, ?, 1, NOW(), NOW())`,
    [`Classe ${label} ${stamp}`, createdBy, groupId],
  );
  return Number(res.insertId);
}

async function insertPlayer(label, classId, options = {}) {
  // `linkedForetmapUserId: null` : pas de pont, la classe garde le groupe posé (ou non) ici.
  const row = await createGlPlayer({
    classId,
    pseudo: `joueur-${label}-${stamp}`,
    password: 'x',
    linkedForetmapUserId: null,
    ...options,
  });
  const token = await signAuthToken({
    product: 'gl',
    userType: 'gl_player',
    userId: String(row.id),
    roleSlug: 'gl_player',
    permissions: [],
    displayName: row.pseudo,
  });
  return { id: Number(row.id), token, pseudo: row.pseudo };
}

const postArticle = (player, body) =>
  request(app).post(`${BASE}/me/articles`).set(bearer(player.token)).send(body).expect(201);

const readJournal = (staffToken, playerId) =>
  request(app).get(`${BASE}/players/${playerId}`).set(bearer(staffToken));

const s = {}; // staff
const c = {}; // classes
const p = {}; // joueurs

before(async () => {
  await initSchema();
  await ensureRbacBootstrap();
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at)
     VALUES ('modules.player_journal_enabled', 'true', NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
  );
  invalidateModulesCache();

  await insertBoundedRole();
  const parent = await insertGroup('niveau');
  const child = await insertGroup('enfant', parent);
  const other = await insertGroup('autre');

  // Compte à l'origine des classes, comme en production : un seul créateur pour toutes.
  s.createur = await insertStaff('createur');

  const profClasse = await insertTeacher(PROF_BORNE);
  await joinGroup(profClasse, parent);
  s.profDuNiveau = await insertStaff('niveau', { linkedTo: profClasse });

  const autreProf = await insertTeacher(PROF_BORNE);
  await joinGroup(autreProf, other);
  s.profAutreClasse = await insertStaff('autre', { linkedTo: autreProf });

  // Vue globale dans ForêtMap : sans effet sur les journaux G&L.
  const profLivre = await insertTeacher('prof');
  await joinGroup(profLivre, other);
  s.profLivre = await insertStaff('livre', { linkedTo: profLivre });
  s.profLivreSansGroupe = await insertStaff('livre-sans-groupe', {
    linkedTo: await insertTeacher('prof'),
  });
  s.adminForetmapMj = await insertStaff('admin-foretmap', {
    linkedTo: await insertTeacher('admin'),
  });

  s.sansCompte = await insertStaff('sans-compte');
  s.admin = await insertStaff('admin', { role: 'admin' });

  c.enfant = await insertClass('enfant', { createdBy: s.createur.id, groupId: child });
  c.autre = await insertClass('autre', { createdBy: s.createur.id, groupId: other });
  c.sansGroupe = await insertClass('sans-groupe', { createdBy: s.createur.id });
  c.duSansCompte = await insertClass('du-sans-compte', { createdBy: s.sansCompte.id });

  p.enfant = await insertPlayer('enfant', c.enfant);
  p.autre = await insertPlayer('autre', c.autre);
  p.sansGroupe = await insertPlayer('sans-groupe', c.sansGroupe);
  p.duSansCompte = await insertPlayer('du-sans-compte', c.duSansCompte);
  p.inactif = await insertPlayer('inactif', c.enfant, { isActive: false });

  for (const key of ['enfant', 'autre', 'sansGroupe', 'duSansCompte']) {
    await postArticle(p[key], { title: `Titre ${key}`, bodyMarkdown: `Texte secret ${key}` });
  }
});

after(async () => {
  await execute(
    'DELETE ur FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id WHERE r.slug = ?',
    [PROF_BORNE],
  );
  await execute(
    'UPDATE users u INNER JOIN roles r ON r.id = u.assigned_role_id SET u.assigned_role_id = NULL WHERE r.slug = ?',
    [PROF_BORNE],
  );
  await execute('DELETE FROM roles WHERE slug = ?', [PROF_BORNE]);
  for (const player of Object.values(p)) {
    fs.rmSync(getAbsolutePath(playerJournalUploadPrefix(player.id)), {
      recursive: true,
      force: true,
    });
  }
});

describe('GET /players/:id — périmètre du prof', () => {
  /** Joueurs lisibles par compte ; tout le reste répond 404. */
  const LISIBLES = {
    admin: ['enfant', 'autre', 'sansGroupe', 'duSansCompte'],
    profLivre: ['autre'],
    profLivreSansGroupe: [],
    adminForetmapMj: [],
    createur: ['enfant', 'autre', 'sansGroupe'],
    profDuNiveau: ['enfant'],
    profAutreClasse: ['autre'],
    sansCompte: ['duSansCompte'],
  };

  for (const [staff, lisibles] of Object.entries(LISIBLES)) {
    test(`${staff} : lit ${lisibles.join(', ') || 'aucun journal'} et rien d’autre`, async () => {
      for (const player of ['enfant', 'autre', 'sansGroupe', 'duSansCompte']) {
        const res = await readJournal(s[staff].token, p[player].id);
        const attendu = lisibles.includes(player) ? 200 : 404;
        assert.equal(res.status, attendu, `${staff} → ${player}`);
        if (attendu === 200) {
          assert.equal(res.body.articles[0].bodyMarkdown, `Texte secret ${player}`);
        } else {
          assert.deepEqual(res.body, { error: 'Joueur introuvable' });
        }
      }
    });
  }

  test('hors périmètre et joueur inconnu : même réponse', async () => {
    const hors = await readJournal(s.profAutreClasse.token, p.enfant.id).expect(404);
    const inconnu = await readJournal(s.profAutreClasse.token, 999999999).expect(404);
    assert.deepEqual(hors.body, inconnu.body);
  });

  test('joueur désactivé : 404, même pour l’administrateur', async () => {
    await readJournal(s.admin.token, p.inactif.id).expect(404);
  });

  test('sans jeton, jeton ForêtMap, joueur : refusés', async () => {
    await request(app).get(`${BASE}/players/${p.enfant.id}`).expect(401);
    const teacher = await insertTeacher('admin');
    const foret = await signAuthToken({
      userType: 'teacher',
      userId: teacher,
      canonicalUserId: teacher,
      roleSlug: 'admin',
    });
    const res = await readJournal(foret, p.enfant.id);
    assert.ok([401, 403].includes(res.status), `jeton ForêtMap : ${res.status}`);
    await readJournal(p.autre.token, p.enfant.id).expect(403);
  });

  test('retirer le prof du groupe ferme la lecture tout de suite', async () => {
    const teacher = await insertTeacher(PROF_BORNE);
    const group = await insertGroup('passage');
    const staff = await insertStaff('passage', { linkedTo: teacher });
    const classId = await insertClass('passage', { createdBy: s.createur.id, groupId: group });
    const player = await insertPlayer('passage', classId);
    await readJournal(staff.token, player.id).expect(404);
    await joinGroup(teacher, group);
    await readJournal(staff.token, player.id).expect(200);
    await execute('DELETE FROM group_members WHERE user_id = ?', [teacher]);
    await readJournal(staff.token, player.id).expect(404);
  });
});

describe('module lib/glJournalAccess', () => {
  test('portée : null hors staff, jamais « tout » par défaut', async () => {
    assert.equal(await loadStaffJournalScope(null), null);
    assert.equal(await loadStaffJournalScope({ userType: 'gl_player', userId: '1' }), null);
    assert.equal(await loadStaffJournalScope({ userType: 'gl_admin', userId: '999999999' }), null);
    assert.equal(
      await loadStaffJournalScope({ userType: 'gl_guest', userId: String(s.admin.id) }),
      null,
    );
    assert.deepEqual(journalClassWhere(null), { sql: '1 = 0', params: [] });
    assert.deepEqual(journalClassWhere({ all: true }), { sql: '1 = 1', params: [] });
  });

  test('compte ForêtMap désactivé : plus de groupes', async () => {
    const teacher = await insertTeacher('prof', { isActive: 0 });
    await joinGroup(teacher, await insertGroup('inactif'));
    const staff = await insertStaff('inactif', { linkedTo: teacher });
    const scope = await loadStaffJournalScope({ userType: 'gl_admin', userId: String(staff.id) });
    assert.deepEqual(scope, { all: false, adminId: staff.id, groupIds: [] });
  });

  test('le joueur lit le sien, pas celui d’un autre', async () => {
    const moi = { userType: 'gl_player', userId: String(p.enfant.id) };
    assert.equal(await canReadPlayerJournal(moi, p.enfant.id), true);
    assert.equal(await canReadPlayerJournal(moi, p.autre.id), false);
  });
});

describe('prise de contrôle : la règle suit le prof, pas le joueur emprunté', () => {
  const jetonDePrise = (staff, player) =>
    signAuthToken({
      product: 'gl',
      userType: 'gl_player',
      userId: String(player.id),
      roleSlug: 'gl_player',
      permissions: [],
      displayName: player.pseudo,
      impersonating: true,
      actorUserType: 'gl_admin',
      actorUserId: String(staff.id),
      actorRoleSlug: 'gl_mj',
      actorStaffUserId: staff.linkedTo ?? null,
    });

  test('prof sans droit sur la classe : journal fermé, liste des ajouts et reste du jeu ouverts', async () => {
    const token = await jetonDePrise(s.sansCompte, p.enfant);
    const refus = await request(app).get(`${BASE}/me`).set(bearer(token)).expect(403);
    assert.equal(refus.body.code, 'JOURNAL_OUT_OF_SCOPE');
    assert.ok(!JSON.stringify(refus.body).includes('secret'));
    const article = await queryOne(
      'SELECT id FROM gl_player_journal_articles WHERE player_id = ? LIMIT 1',
      [p.enfant.id],
    );
    // Un `PUT` sans texte renverrait le texte enregistré.
    await request(app)
      .put(`${BASE}/me/articles/${article.id}`)
      .set(bearer(token))
      .send({ title: 'x' })
      .expect(403);
    await request(app).get(`${BASE}/me/imports/refs`).set(bearer(token)).expect(200);
  });

  test('prof à vue globale ForêtMap, élève d’une autre classe : journal fermé', async () => {
    const token = await jetonDePrise(s.profLivre, p.enfant);
    await request(app).get(`${BASE}/me`).set(bearer(token)).expect(403);
    const ouvert = await jetonDePrise(s.profLivre, p.autre);
    await request(app).get(`${BASE}/me`).set(bearer(ouvert)).expect(200);
  });

  test('prof qui a créé la classe : journal ouvert', async () => {
    const token = await jetonDePrise(s.sansCompte, p.duSansCompte);
    const res = await request(app).get(`${BASE}/me`).set(bearer(token)).expect(200);
    assert.equal(res.body.articles.length, 1);
  });
});

describe('GET /assets/:id/file — image servie par une route qui contrôle les droits', () => {
  let asset;
  let articleId;

  before(async () => {
    const created = await postArticle(p.enfant, { bodyMarkdown: 'Avec image' });
    articleId = created.body.article.id;
    const up = await request(app)
      .post(`${BASE}/me/articles/${articleId}/assets`)
      .set(bearer(p.enfant.token))
      .send({ imageData: PNG_BASE64 })
      .expect(201);
    asset = up.body.asset;
  });

  test('adresse de route, sans signature ni chemin du fichier', () => {
    assert.equal(asset.url, `${BASE}/assets/${asset.id}/file`);
    assert.ok(!JSON.stringify(asset).includes('/uploads/'));
  });

  test('propriétaire et prof du périmètre : 200, jamais gardée en cache', async () => {
    for (const token of [p.enfant.token, s.profDuNiveau.token, s.admin.token]) {
      const res = await request(app).get(asset.url).set(bearer(token)).expect(200);
      assert.equal(res.headers['content-type'], 'image/png');
      assert.match(res.headers['cache-control'], /no-store/);
    }
  });

  test('autre joueur, prof d’une autre classe, prof sans compte lié : 404 comme une image inconnue', async () => {
    for (const token of [p.autre.token, s.profAutreClasse.token, s.sansCompte.token]) {
      const res = await request(app).get(asset.url).set(bearer(token)).expect(404);
      assert.deepEqual(res.body, { error: 'Illustration introuvable' });
    }
    await request(app).get(`${BASE}/assets/999999999/file`).set(bearer(p.enfant.token)).expect(404);
    await request(app).get(`${BASE}/assets/abc/file`).set(bearer(p.enfant.token)).expect(400);
  });

  test('sans jeton : 401 ; accès direct au fichier : 403, signature ou non', async () => {
    await request(app).get(asset.url).expect(401);
    const row = await queryOne(
      'SELECT asset_path FROM gl_player_journal_article_assets WHERE id = ?',
      [asset.id],
    );
    await request(app).get(`/uploads/${row.asset_path}`).expect(403);
    await request(app).get(`/uploads/${row.asset_path}?exp=9999999999&sig=abc`).expect(403);
  });

  test('image citée dans le texte : enregistrée sans adresse de route, relue par la route', async () => {
    const tag = `<img src="${asset.url}" alt="Ma mare" />`;
    const res = await request(app)
      .put(`${BASE}/me/articles/${articleId}`)
      .set(bearer(p.enfant.token))
      .send({ bodyMarkdown: `Vu.\n\n${tag}` })
      .expect(200);
    assert.equal(res.body.article.bodyMarkdown, `Vu.\n\n${tag}`);
    const row = await queryOne(
      `SELECT a.body_markdown, x.asset_path FROM gl_player_journal_articles a
         JOIN gl_player_journal_article_assets x ON x.article_id = a.id WHERE a.id = ?`,
      [articleId],
    );
    assert.equal(
      row.body_markdown,
      `Vu.\n\n<img src="/uploads/${row.asset_path}" alt="Ma mare" />`,
    );
  });

  test('ancien texte (`/uploads/…` ou adresse signée) : lisible par la route et réenregistrable', async () => {
    const { asset_path: rel } = await queryOne(
      'SELECT asset_path FROM gl_player_journal_article_assets WHERE id = ?',
      [asset.id],
    );
    const ancien = `![a](/uploads/${rel}?exp=1&sig=abc) <img src="/uploads/${rel}?exp=1&amp;sig=abc">`;
    await execute('UPDATE gl_player_journal_articles SET body_markdown = ? WHERE id = ?', [
      ancien,
      articleId,
    ]);
    const lu = await readJournal(s.profDuNiveau.token, p.enfant.id).expect(200);
    const corps = lu.body.articles.find((a) => a.id === articleId).bodyMarkdown;
    assert.equal(corps, `![a](${asset.url}) <img src="${asset.url}">`);
    assert.ok(!JSON.stringify(lu.body).includes('/uploads/'));
    const re = await request(app)
      .put(`${BASE}/me/articles/${articleId}`)
      .set(bearer(p.enfant.token))
      .send({ bodyMarkdown: corps })
      .expect(200);
    assert.equal(re.body.article.bodyMarkdown, corps);
  });

  test('un joueur ne peut pas citer l’image d’un autre', async () => {
    const { asset_path: rel } = await queryOne(
      'SELECT asset_path FROM gl_player_journal_article_assets WHERE id = ?',
      [asset.id],
    );
    const res = await postArticle(p.autre, {
      bodyMarkdown: `A<img src="${asset.url}">B![x](${asset.url})C<img src="/uploads/${rel}">D`,
    });
    assert.equal(res.body.article.bodyMarkdown, 'ABCD');
  });
});

describe('GET /feed — vue d’ensemble du prof', () => {
  const feed = (token, query = '') => request(app).get(`${BASE}/feed${query}`).set(bearer(token));
  const auteurs = (res) => new Set(res.body.articles.map((a) => a.playerId));

  test('borné au périmètre, sans article vide, du plus récent au plus ancien', async () => {
    await postArticle(p.enfant, { bodyMarkdown: '' });
    await postArticle(p.enfant, { title: '  ', bodyMarkdown: ' \n ' });
    const res = await feed(s.profDuNiveau.token).expect(200);
    assert.deepEqual(auteurs(res), new Set([p.enfant.id]));
    assert.deepEqual(
      res.body.classes.map((k) => k.id),
      [c.enfant],
    );
    assert.ok(res.body.articles.every((a) => a.title || a.excerpt || a.assetCount > 0));
    const ids = res.body.articles.map((a) => a.id);
    assert.deepEqual(
      ids,
      [...ids].sort((a, b) => b - a),
    );
  });

  test('prof à vue globale ForêtMap : ses classes seulement', async () => {
    const res = await feed(s.profLivre.token).expect(200);
    assert.deepEqual(auteurs(res), new Set([p.autre.id]));
    await feed(s.profLivre.token, `?class_id=${c.enfant}`).expect(403);
  });

  test('filtre par classe ; classe hors périmètre refusée', async () => {
    const res = await feed(s.createur.token, `?class_id=${c.autre}`).expect(200);
    assert.deepEqual(auteurs(res), new Set([p.autre.id]));
    assert.ok(res.body.classes.length >= 3, 'la liste des classes ne suit pas le filtre');
    await feed(s.profDuNiveau.token, `?class_id=${c.autre}`).expect(403);
    await feed(s.profDuNiveau.token, '?class_id=abc').expect(400);
  });

  test('extrait en texte : ni balise, ni adresse d’image', async () => {
    const res = await feed(s.profDuNiveau.token).expect(200);
    const texte = JSON.stringify(res.body);
    assert.ok(!texte.includes('/uploads/') && !texte.includes('/assets/') && !texte.includes('<'));
  });

  test('100 articles au plus', async () => {
    const classId = await insertClass('cent', { createdBy: s.createur.id });
    const player = await insertPlayer('cent', classId);
    await execute(
      `INSERT INTO gl_player_journal_articles (player_id, title, body_markdown) VALUES ${Array(105).fill('(?, ?, ?)').join(', ')}`,
      Array.from({ length: 105 }, (_, i) => [player.id, `n° ${i}`, 'texte']).flat(),
    );
    const res = await feed(s.createur.token, `?class_id=${classId}`).expect(200);
    assert.equal(res.body.articles.length, 100);
  });

  test('prof sans classe lisible : vide ; joueur, projection, sans jeton : refusés', async () => {
    const vide = await insertStaff('vide');
    const res = await feed(vide.token).expect(200);
    assert.deepEqual(res.body, { articles: [], classes: [] });
    await feed(p.enfant.token).expect(403);
    await request(app).get(`${BASE}/feed`).expect(401);

    const { chapter } = await createGlChapterWithMarker({ slug: `journal-acces-${stamp}` });
    const { game } = await createGlGameWithTeams({
      classId: c.enfant,
      chapterId: chapter.id,
      createdBy: s.createur.id,
    });
    const projection = await issueProjectionToken(
      { queryOne, execute },
      { gameId: game.id, issuedBy: null },
    );
    await feed(projection.token).expect(403);
    await readJournal(projection.token, p.enfant.id).expect(403);
  });
});

test('GET /api/gl/stats/class — dit quels journaux le prof peut ouvrir', async () => {
  const lire = (staff, classId) =>
    request(app).get(`/api/gl/stats/class?class_id=${classId}`).set(bearer(staff.token));
  const oui = await lire(s.profDuNiveau, c.enfant).expect(200);
  assert.ok(oui.body.players.length > 0);
  assert.ok(oui.body.players.every((row) => row.journal_readable === true));
  const non = await lire(s.profDuNiveau, c.autre).expect(200);
  assert.ok(non.body.players.length > 0, 'les statistiques restent ouvertes');
  assert.ok(non.body.players.every((row) => row.journal_readable === false));
});
