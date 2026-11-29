'use strict';

/**
 * Chantier G&L « décisions », lot contenu-5, étape 5.1 (décision I4 du 24/11/2026) : le lexique
 * du voyage ne montre à un élève que les termes de son monde ou des mondes déjà traversés
 * (`chapitre_scope` ≤ plateau le plus avancé de ses parties, hors brouillon). `tous`, `0` et
 * vide : tout le monde ; `fin` (et toute valeur non numérique) : le prof seul. Le prof voit
 * tout. La règle vaut pour la liste, l'index des liens, la fiche et ses termes liés.
 *
 * Étape 5.2 (décision QV5) : la fiche ne sert les notes d'auteur (`role_recit`,
 * `correspondance_reelle`, `source`) qu'au prof ; la liste et l'index ne les servent à personne.
 * Une tablette d'équipe (invité) est refusée par `requireGlAuth` (403 `guestBlocked`).
 */

require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { app } = require('../server');
const { initSchema, execute, queryOne } = require('../database');
const { invalidateGameplayCache } = require('../lib/glSettings');
const { signAuthToken } = require('../middleware/requireTeacher');
const { isLoreScopeOpenForPlateau } = require('../lib/glLoreGlossaryMatch');
const {
  createGlAdmin,
  createGlClass,
  createGlPlayer,
  createGlChapterWithMarker,
  createGlGameWithTeams,
  assignPlayerToGameTeam,
  signTokens,
} = require('./helpers/glFixtures');

const stamp = Date.now();
const suffix = String(stamp).slice(-8);

const TERMES = {
  grise: { code: `LMG${suffix}`, terme: `la Grise ${suffix}`, scope: '2' },
  silence: { code: `LMS${suffix}`, terme: `le Silence ${suffix}`, scope: '3' },
  detricotage: { code: `LMD${suffix}`, terme: `le Détricotage ${suffix}`, scope: '4' },
  effacement: { code: `LME${suffix}`, terme: `l'Effacement ${suffix}`, scope: '4' },
  zero: { code: `LMZ${suffix}`, terme: `la clairière ${suffix}`, scope: '0' },
  fin: { code: `LMF${suffix}`, terme: `l'étoile du soir ${suffix}`, scope: 'fin', niveau: 'cle' },
  tous: { code: `LMT${suffix}`, terme: `les visages ${suffix}`, scope: 'tous' },
};
const VISAGES = ['grise', 'silence', 'detricotage', 'effacement'];
const NOMS_VISAGES = ['Grise', 'Silence', 'Détricotage', 'Effacement'];
const CODES = Object.values(TERMES).map((t) => t.code);

// Notes d'auteur (contenu-5.2, décision QV5) : au prof seulement.
const NOTES = {
  role_recit: `Note de rôle ${suffix}`,
  correspondance_reelle: `Note de correspondance ${suffix}`,
  source: `Note de source ${suffix}`,
};

let adminToken = '';
let guestToken = '';
const playerTokens = {};
const chapterIds = [];
const gameIds = [];
let previousSpoiler;

async function setSpoiler(value) {
  await execute(
    `INSERT INTO gl_settings (\`key\`, value_json, updated_at) VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    ['gameplay.lore_spoiler_max_level', JSON.stringify(value)],
  );
  invalidateGameplayCache();
}

async function makeChapter(plateau) {
  const { chapter } = await createGlChapterWithMarker({ slug: `lmonde-p${plateau}-${stamp}` });
  await execute('UPDATE gl_chapters SET plateau_number = ? WHERE id = ?', [plateau, chapter.id]);
  chapterIds.push(chapter.id);
  return chapter.id;
}

async function makeGame({ classId, chapterId, adminId, status, players }) {
  const seed = await createGlGameWithTeams({
    classId,
    chapterId,
    createdBy: adminId,
    status,
    name: `Partie monde ${chapterId} ${status} ${stamp}`,
    teams: [{ name: 'Equipe monde', type: 'gnome' }],
  });
  gameIds.push(seed.game.id);
  for (const player of players) {
    await assignPlayerToGameTeam({
      gameId: seed.game.id,
      teamId: seed.teams[0].id,
      playerId: player.id,
    });
  }
}

before(async () => {
  await initSchema();
  const row = await queryOne(
    "SELECT value_json FROM gl_settings WHERE `key` = 'gameplay.lore_spoiler_max_level'",
  );
  previousSpoiler = row ? row.value_json : undefined;
  await setSpoiler('recit');

  const admin = await createGlAdmin({ email: `gl.monde.${stamp}@ecole.local` });
  const cls = await createGlClass({ name: `Classe monde ${stamp}`, adminId: admin.id });
  const p1 = await createGlPlayer({ classId: cls.id, pseudo: `monde-p1-${stamp}` });
  const p2 = await createGlPlayer({ classId: cls.id, pseudo: `monde-p2-${stamp}` });
  const p0 = await createGlPlayer({ classId: cls.id, pseudo: `monde-p0-${stamp}` });

  const c1 = await makeChapter(1);
  const c2 = await makeChapter(2);
  const c4 = await makeChapter(4);
  await makeGame({
    classId: cls.id,
    chapterId: c1,
    adminId: admin.id,
    status: 'ended',
    players: [p1, p2],
  });
  await makeGame({
    classId: cls.id,
    chapterId: c2,
    adminId: admin.id,
    status: 'live',
    players: [p2],
  });
  // Une partie en brouillon ne compte pas dans « le plateau le plus avancé ».
  await makeGame({
    classId: cls.id,
    chapterId: c4,
    adminId: admin.id,
    status: 'draft',
    players: [p1, p2],
  });

  for (const t of Object.values(TERMES)) {
    await execute(
      `INSERT INTO gl_lore_glossary_terms
         (lore_code, terme, categorie, niveau, definition_courte, definition_complete,
          role_recit, correspondance_reelle, source, chapitre_scope, statut)
       VALUES (?, ?, 'concept', ?, ?, ?, ?, ?, ?, ?, 'actif')`,
      [
        t.code,
        t.terme,
        t.niveau || 'recit',
        `Définition de ${t.terme}`,
        `Définition complète de ${t.terme}`,
        NOTES.role_recit,
        NOTES.correspondance_reelle,
        NOTES.source,
        t.scope,
      ],
    );
  }
  guestToken = await signAuthToken({
    product: 'gl',
    userType: 'gl_guest',
    userId: `guest-monde-${stamp}`,
    roleSlug: 'gl_observateur',
    permissions: ['gl.read'],
    displayName: 'Visiteur',
  });
  for (const key of [...VISAGES, 'zero', 'fin']) {
    await execute('INSERT INTO gl_lore_glossary_relations (from_code, to_code) VALUES (?, ?)', [
      TERMES.tous.code,
      TERMES[key].code,
    ]);
  }

  adminToken = (await signTokens({ adminId: admin.id })).adminToken;
  for (const [key, player] of Object.entries({ p0, p1, p2 })) {
    playerTokens[key] = (await signTokens({ playerId: player.id })).playerToken;
  }
});

after(async () => {
  await execute(
    `DELETE FROM gl_lore_glossary_relations WHERE from_code IN (${CODES.map(() => '?').join(',')})`,
    CODES,
  );
  await execute(
    `DELETE FROM gl_lore_glossary_terms WHERE lore_code IN (${CODES.map(() => '?').join(',')})`,
    CODES,
  );
  for (const id of gameIds) await execute('DELETE FROM gl_games WHERE id = ?', [id]);
  for (const id of chapterIds) await execute('DELETE FROM gl_chapters WHERE id = ?', [id]);
  if (previousSpoiler === undefined) {
    await execute("DELETE FROM gl_settings WHERE `key` = 'gameplay.lore_spoiler_max_level'");
  } else {
    await execute(
      "UPDATE gl_settings SET value_json = ? WHERE `key` = 'gameplay.lore_spoiler_max_level'",
      [previousSpoiler],
    );
  }
  invalidateGameplayCache();
});

function get(path, token) {
  return request(app).get(`/api/gl/lore${path}`).set('Authorization', `Bearer ${token}`);
}

/** Codes de ce test visibles dans la liste, l'index et les termes liés de la fiche `tous`. */
async function visibleCodes(token) {
  const list = await get('/glossary', token).expect(200);
  const index = await get('/glossary/link-index', token).expect(200);
  const fiche = await get(`/glossary/${TERMES.tous.code}`, token).expect(200);
  // La base de test partagée peut porter d'autres fiches : on ne lit que celles de ce test.
  const ours = (items) => items.filter((row) => CODES.includes(row.lore_code));
  const mine = (items) =>
    ours(items)
      .map((row) => row.lore_code)
      .sort();
  return {
    list: mine(list.body.items),
    index: mine(index.body.items),
    related: mine(fiche.body.relatedTerms),
    texte: JSON.stringify([
      ours(list.body.items),
      ours(index.body.items),
      ours(fiche.body.relatedTerms),
    ]),
  };
}

function codesOf(...keys) {
  return keys.map((k) => TERMES[k].code).sort();
}

test('isLoreScopeOpenForPlateau : tous / 0 / vide pour tous, fin pour personne, N ≤ plateau', () => {
  for (const scope of ['tous', 'TOUS', '0', '', null, undefined]) {
    assert.strictEqual(isLoreScopeOpenForPlateau(scope, null), true, String(scope));
  }
  assert.strictEqual(isLoreScopeOpenForPlateau('fin', 4), false);
  assert.strictEqual(isLoreScopeOpenForPlateau('MJ', 4), false);
  assert.strictEqual(isLoreScopeOpenForPlateau('2', null), false);
  assert.strictEqual(isLoreScopeOpenForPlateau('2', 1), false);
  assert.strictEqual(isLoreScopeOpenForPlateau('2', 2), true);
  assert.strictEqual(isLoreScopeOpenForPlateau('2', 3), true);
});

test('élève au plateau 1 : aucun visage dans la liste, l’index ni les termes liés', async () => {
  const seen = await visibleCodes(playerTokens.p1);
  const attendu = codesOf('zero', 'tous');
  assert.deepStrictEqual(seen.list, attendu);
  assert.deepStrictEqual(seen.index, attendu);
  assert.deepStrictEqual(seen.related, codesOf('zero'));
  for (const nom of NOMS_VISAGES) {
    assert.ok(!seen.texte.includes(nom), `« ${nom} » servi à un élève du plateau 1`);
  }
  // La fiche d'un visage à venir est refusée.
  await get(`/glossary/${TERMES.grise.code}`, playerTokens.p1).expect(403);
});

test('élève au plateau 2 : la Grise seulement, parmi les visages', async () => {
  const seen = await visibleCodes(playerTokens.p2);
  assert.deepStrictEqual(seen.list, codesOf('grise', 'zero', 'tous'));
  assert.deepStrictEqual(seen.index, codesOf('grise', 'zero', 'tous'));
  assert.deepStrictEqual(seen.related, codesOf('grise', 'zero'));
  await get(`/glossary/${TERMES.grise.code}`, playerTokens.p2).expect(200);
  await get(`/glossary/${TERMES.silence.code}`, playerTokens.p2).expect(403);
});

test('élève sans partie : aucun visage, la portée 0 reste visible', async () => {
  const seen = await visibleCodes(playerTokens.p0);
  assert.deepStrictEqual(seen.list, codesOf('zero', 'tous'));
  assert.deepStrictEqual(seen.index, codesOf('zero', 'tous'));
  assert.deepStrictEqual(seen.related, codesOf('zero'));
});

test('portée « fin » : visible du prof seul', async () => {
  await get(`/glossary/${TERMES.fin.code}`, playerTokens.p2).expect(403);
  const res = await get(`/glossary/${TERMES.fin.code}`, adminToken).expect(200);
  assert.strictEqual(res.body.term.lore_code, TERMES.fin.code);
});

test('prof : tous les termes, partout', async () => {
  const seen = await visibleCodes(adminToken);
  assert.deepStrictEqual(seen.list, [...CODES].sort());
  assert.deepStrictEqual(seen.index, [...CODES].sort());
  assert.deepStrictEqual(seen.related, codesOf(...VISAGES, 'zero', 'fin'));
});

const CHAMPS_NOTES = ['role_recit', 'correspondance_reelle', 'source'];

test('fiche (QV5) : un élève la reçoit sans les notes d’auteur', async () => {
  const res = await get(`/glossary/${TERMES.tous.code}`, playerTokens.p1).expect(200);
  for (const champ of CHAMPS_NOTES) {
    assert.ok(!(champ in res.body.term), `« ${champ} » servi à un élève`);
  }
  assert.strictEqual(res.body.term.definition_courte, `Définition de ${TERMES.tous.terme}`);
  assert.strictEqual(
    res.body.term.definition_complete,
    `Définition complète de ${TERMES.tous.terme}`,
  );
  assert.ok(!JSON.stringify(res.body).includes('Note de'), 'une note d’auteur a fui');
});

test('fiche (QV5) : le prof reçoit les notes d’auteur', async () => {
  const res = await get(`/glossary/${TERMES.tous.code}`, adminToken).expect(200);
  for (const champ of CHAMPS_NOTES) assert.strictEqual(res.body.term[champ], NOTES[champ]);
});

test('liste et index (QV5) : aucune note d’auteur, pour personne', async () => {
  for (const token of [adminToken, playerTokens.p2]) {
    const list = await get('/glossary', token).expect(200);
    const index = await get('/glossary/link-index', token).expect(200);
    assert.ok(!JSON.stringify([list.body, index.body]).includes('Note de'));
  }
});

test('tablette d’équipe / invité : le lexique lui est refusé (403 guestBlocked)', async () => {
  for (const path of ['/glossary', '/glossary/link-index', `/glossary/${TERMES.tous.code}`]) {
    const res = await get(path, guestToken).expect(403);
    assert.strictEqual(res.body.guestBlocked, true, path);
  }
});
