'use strict';

// Les marges du copiste (chantier « décisions », lot contenu-6, étape 6.1) : quelles notes sont
// allumées. D'abord la fonction pure, sur des notes inventées ; puis la lecture, sur la base de
// test (les 41 notes et les 4 enveloppes y sont posées par la migration du lot contenu-4).
require('./helpers/setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../database');
const { initSchema, execute, queryAll } = db;
const marges = require('../lib/glCopisteMarges');
const { createGlGameWithTeams } = require('./helpers/glFixtures');
const {
  createTenirGame,
  ensureTenirCorpus,
  importExempleChasse,
} = require('./helpers/glTenirFixtures');

/** Notes inventées, à la répartition de l'année : 7, 8, 8, 10, 8 de juin, 4 enveloppes. */
function notesDeTest() {
  const notes = [];
  const pousser = (liasse, prefixe, n) => {
    for (let i = 1; i <= n; i += 1) {
      notes.push({ code: `${prefixe}-${String(i).padStart(2, '0')}`, liasse, ordre: i });
    }
  };
  pousser('copiste-p1', 'cop-p1', 7);
  pousser('copiste-p2', 'cop-p2', 8);
  pousser('copiste-p3', 'cop-p3', 8);
  pousser('copiste-p4', 'cop-p4', 10);
  pousser('copiste-juin', 'cop-juin', 8);
  for (let k = 1; k <= 4; k += 1) {
    notes.push({ code: `cop-env-${k}`, liasse: 'copiste-enveloppe', ordre: k });
  }
  // L'ordre d'arrivée ne compte pas : la fonction trie par rang.
  return notes.reverse();
}

const allumees = (parties) => [...marges.notesAllumees({ notes: notesDeTest(), parties })].sort();

test('aucune page tenue : aucune note', () => {
  assert.deepStrictEqual(allumees([{ plateau: 1, pagesTenues: 0 }]), []);
  assert.deepStrictEqual(allumees([]), []);
  assert.deepStrictEqual([...marges.notesAllumees()], []);
});

test('trois pages tenues au plateau 1 : les notes 1 à 3', () => {
  assert.deepStrictEqual(allumees([{ plateau: 1, pagesTenues: 3 }]), [
    'cop-p1-01',
    'cop-p1-02',
    'cop-p1-03',
  ]);
});

test('douze pages tenues au plateau 2 : les huit notes, pas une de plus', () => {
  const codes = allumees([{ plateau: 2, pagesTenues: 12 }]);
  assert.strictEqual(codes.length, 8);
  assert.ok(codes.every((c) => c.startsWith('cop-p2-')));
});

test('enveloppe ouverte avec deux pages : tout le monde, et l’enveloppe', () => {
  const codes = allumees([
    { plateau: 1, pagesTenues: 2, terminee: true, enveloppeOuverte: true },
    { plateau: 2, pagesTenues: 1 },
  ]);
  assert.deepStrictEqual(codes, [
    'cop-env-1',
    'cop-p1-01',
    'cop-p1-02',
    'cop-p1-03',
    'cop-p1-04',
    'cop-p1-05',
    'cop-p1-06',
    'cop-p1-07',
    'cop-p2-01',
  ]);
});

test('partie terminée sans enveloppe ouverte : seulement les notes des pages tenues', () => {
  assert.deepStrictEqual(allumees([{ plateau: 3, pagesTenues: 2, terminee: true }]), [
    'cop-p3-01',
    'cop-p3-02',
  ]);
});

test('double fond ouvert : juin ; plateau 4 terminé sans double fond : pas de juin', () => {
  const sans = allumees([{ plateau: 4, pagesTenues: 10, terminee: true, enveloppeOuverte: true }]);
  assert.ok(sans.includes('cop-env-4'));
  assert.ok(sans.includes('cop-p4-10'));
  assert.ok(!sans.some((c) => c.startsWith('cop-juin-')), 'la clôture n’ouvre pas juin');

  const avec = allumees([
    {
      plateau: 4,
      pagesTenues: 1,
      terminee: true,
      enveloppeOuverte: true,
      doubleFondOuvert: true,
    },
  ]);
  assert.strictEqual(avec.filter((c) => c.startsWith('cop-juin-')).length, 8);

  // Un double fond noté ailleurs qu'au plateau 4 n'ouvre rien.
  const ailleurs = allumees([{ plateau: 2, pagesTenues: 0, doubleFondOuvert: true }]);
  assert.deepStrictEqual(ailleurs, []);
});

test('plusieurs parties sur un même plateau : la plus avancée', () => {
  // Terminée d'abord, même avec moins de pages.
  assert.deepStrictEqual(
    allumees([
      { plateau: 1, gameId: 1, pagesTenues: 5 },
      { plateau: 1, gameId: 2, pagesTenues: 2, terminee: true },
    ]),
    ['cop-p1-01', 'cop-p1-02'],
  );
  // Aucune terminée : le plus de pages tenues.
  assert.strictEqual(
    allumees([
      { plateau: 1, gameId: 1, pagesTenues: 1 },
      { plateau: 1, gameId: 2, pagesTenues: 4 },
    ]).length,
    4,
  );
  // Deux terminées : celle dont le prof a ouvert l'enveloppe passe devant.
  const codes = allumees([
    { plateau: 1, gameId: 1, pagesTenues: 6, terminee: true },
    { plateau: 1, gameId: 2, pagesTenues: 1, terminee: true, enveloppeOuverte: true },
  ]);
  assert.strictEqual(codes.length, 8);
  assert.ok(codes.includes('cop-env-1'));
});

test('lireGestesDuProf : colonne NULL, JSON illisible, clé absente', () => {
  const rien = {
    enveloppeOuverte: false,
    doubleFondOuvert: false,
    enveloppeOuverteAt: null,
    doubleFondOuvertAt: null,
  };
  assert.deepStrictEqual(marges.lireGestesDuProf(null), rien);
  assert.deepStrictEqual(marges.lireGestesDuProf(''), rien);
  assert.deepStrictEqual(marges.lireGestesDuProf('{pas du json'), rien);
  assert.deepStrictEqual(marges.lireGestesDuProf('{"surface":"tablette"}'), rien);
  assert.deepStrictEqual(marges.lireGestesDuProf('{"copiste":"oui"}'), rien);
  const lu = marges.lireGestesDuProf(
    JSON.stringify({ copiste: { enveloppe_ouverte_at: '2026-11-24T10:00:00.000Z' } }),
  );
  assert.strictEqual(lu.enveloppeOuverte, true);
  assert.strictEqual(lu.doubleFondOuvert, false);
});

test('ce fichier n’écrit rien', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib', 'glCopisteMarges.js'), 'utf8');
  assert.doesNotMatch(source, /\b(INSERT|UPDATE|DELETE|REPLACE)\s/);
  assert.doesNotMatch(source, /\.execute\(/);
});

// ---------------------------------------------------------------------
// La lecture, sur la base
// ---------------------------------------------------------------------

const stamp = Date.now();
let ctx = null;
const zones = {};

async function tenirDesPages(gameId, plateau, combien, etat = 'tenue') {
  for (const zoneId of zones[plateau].slice(0, combien)) {
    await execute(
      `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, tenue_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE etat = VALUES(etat), tenue_at = NOW()`,
      [gameId, zoneId, etat],
    );
  }
}

async function autrePartie(plateau, status, nom) {
  const { chapters } = await ensureTenirCorpus();
  const { game } = await createGlGameWithTeams({
    classId: ctx.cls.id,
    chapterId: chapters[plateau].chapter.id,
    createdBy: ctx.admin.id,
    name: `Partie copiste ${nom} ${stamp}`,
    status,
    teams: [{ name: `Equipe ${nom}`, type: 'gnome' }],
  });
  await execute("UPDATE gl_games SET tenir_profil = 'complet' WHERE id = ?", [game.id]);
  return Number(game.id);
}

const liasse = (vue, nom) => vue.liasses.find((l) => l.liasse === nom);

before(async () => {
  await initSchema();
  ctx = await createTenirGame({ plateau: 1, playerCount: 2, stamp });
  await importExempleChasse(db);
  for (let p = 1; p <= 4; p += 1) {
    const rows = await queryAll(
      `SELECT z.id FROM gl_chasse_zones z
        INNER JOIN gl_chapters c ON c.id = z.chapter_id
        WHERE c.slug = ? ORDER BY z.ordre ASC, z.id ASC`,
      [`tenir-ex-plateau-${p}`],
    );
    zones[p] = rows.map((r) => Number(r.id));
  }
});

after(async () => {
  if (ctx) await execute('DELETE FROM gl_games WHERE class_id = ?', [ctx.cls.id]);
});

test('lecture : les 41 notes de l’année, rien d’allumé sans page tenue', async () => {
  assert.strictEqual(ctx.game.tenir_overrides_json, null, 'la colonne des surcharges est NULL');
  const vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.deepStrictEqual(vue.compteurs, { pagesSelene: 0, notesAllumees: 0, notesTotal: 41 });
  assert.deepStrictEqual(
    vue.liasses.map((l) => [l.liasse, l.notes.length]),
    [
      ['copiste-p1', 7],
      ['copiste-p2', 8],
      ['copiste-p3', 8],
      ['copiste-p4', 10],
      ['copiste-juin', 8],
    ],
  );
  assert.deepStrictEqual(
    vue.enveloppes.map((e) => [e.code, e.plateau, e.dessin, e.ouverte]),
    [
      ['cop-env-1', 1, 'baobab', false],
      ['cop-env-2', 2, 'dune', false],
      ['cop-env-3', 3, 'feuille', false],
      ['cop-env-4', 4, 'flocon', false],
    ],
  );
  assert.ok(vue.enveloppes[0].legende, 'la légende vient de data/gl/copiste/notes.json');
});

test('lecture : une page tenue allume « Le café » ; passée à un autre état, elle compte encore', async () => {
  await tenirDesPages(ctx.game.id, 1, 1);
  let vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.compteurs.pagesSelene, 1);
  assert.strictEqual(vue.compteurs.notesAllumees, 1);
  assert.strictEqual(liasse(vue, 'copiste-p1').notes[0].titre, 'Le café');
  assert.strictEqual(liasse(vue, 'copiste-p1').notes[0].allumee, true);
  assert.strictEqual(liasse(vue, 'copiste-p1').notes[1].allumee, false);

  await execute("UPDATE gl_game_chasse_pages SET etat = 'palie' WHERE game_id = ?", [ctx.game.id]);
  vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.compteurs.notesAllumees, 1, 'une note allumée le reste');
});

test('lecture : une partie en brouillon ne compte pas', async () => {
  const brouillon = await autrePartie(2, 'draft', 'brouillon');
  await tenirDesPages(brouillon, 2, 2);
  const vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.compteurs.pagesSelene, 1);
  assert.ok(liasse(vue, 'copiste-p2').notes.every((n) => !n.allumee));
  assert.ok(!vue.parties.some((p) => p.plateau === 2));
});

test('lecture : deux parties sur un plateau, la plus avancée ; la clôture n’ouvre rien', async () => {
  const seconde = await autrePartie(1, 'live', 'seconde');
  await tenirDesPages(seconde, 1, 2);
  let vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.parties.find((p) => p.plateau === 1).gameId, seconde);
  assert.strictEqual(vue.compteurs.notesAllumees, 2);

  // La première partie se termine : elle passe devant, avec sa seule page tenue.
  await execute("UPDATE gl_games SET status = 'ended' WHERE id = ?", [ctx.game.id]);
  vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.parties.find((p) => p.plateau === 1).gameId, Number(ctx.game.id));
  assert.strictEqual(vue.compteurs.notesAllumees, 1);
  assert.strictEqual(
    vue.enveloppes[0].ouverte,
    false,
    'terminer une partie n’ouvre pas l’enveloppe',
  );
});

test('lecture : l’enveloppe ouverte par le prof rend tout le monde ; une autre classe ne voit rien', async () => {
  await execute('UPDATE gl_games SET tenir_overrides_json = ? WHERE id = ?', [
    JSON.stringify({
      surface: 'tablette',
      copiste: { enveloppe_ouverte_at: '2026-11-24T10:00:00.000Z' },
    }),
    ctx.game.id,
  ]);
  const vue = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id });
  assert.strictEqual(vue.compteurs.notesAllumees, 7);
  assert.strictEqual(vue.enveloppes[0].ouverte, true);
  assert.strictEqual(vue.enveloppes[1].ouverte, false);

  const eleve = marges.presenterMarges(vue);
  assert.strictEqual(eleve.enveloppes[0].titre, 'Enveloppe « baobab »');
  assert.deepStrictEqual(eleve.enveloppes[1], { code: 'cop-env-2', plateau: 2, ouverte: false });
  assert.deepStrictEqual(liasse(eleve, 'copiste-p2').notes[0], {
    code: 'cop-p2-01',
    allumee: false,
  });
  assert.strictEqual(liasse(eleve, 'copiste-juin').titre, null, 'le double fond ne se dit pas');
  const staff = marges.presenterMarges(vue, { staff: true });
  assert.ok(liasse(staff, 'copiste-p2').notes[0].texte.length > 20);
  assert.strictEqual(liasse(staff, 'copiste-juin').titre, 'Sous le double fond');

  const ailleurs = await marges.chargerMargesDuCopiste(db, { classId: ctx.cls.id + 100000 });
  assert.deepStrictEqual(ailleurs.compteurs, { pagesSelene: 0, notesAllumees: 0, notesTotal: 41 });
});
