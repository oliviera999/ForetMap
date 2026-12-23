'use strict';

require('./helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const { initSchema, queryAll, queryOne } = db;
const {
  importChasseZones,
  importQuestionsLecture,
  importQcmFeedbacksZones,
  importSorts,
  importRecitPlanches,
  findForbiddenString,
  computeZoneGeometry,
  flattenTitres,
} = require('../lib/glTenirImport');
const { runImports } = require('../scripts/gl-import-tenir');
const { ensureTenirCorpus } = require('./helpers/glTenirFixtures');

const EXEMPLE = path.join(__dirname, '..', 'data', 'gl', 'tenir', 'exemple');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(EXEMPLE, `${name}.json`), 'utf8'));

let corpus;

before(async () => {
  await initSchema();
  corpus = await ensureTenirCorpus();
});

test('findForbiddenString : mots interdits à la frontière de mot, « Grise » sensible à la casse', () => {
  assert.equal(findForbiddenString('La ou le Gestionnaire relance'), null);
  assert.equal(findForbiddenString('une bande grise sur le chemin'), null);
  assert.equal(findForbiddenString('Quand la Grise arrive'), 'Grise');
  assert.equal(findForbiddenString('le corbeau se tait'), 'corbeau');
  assert.equal(findForbiddenString('Pas encore'), null);
  assert.equal(findForbiddenString('un faux pas'), 'faux');
  assert.equal(findForbiddenString('un monstre'), 'monstre');
});

test('computeZoneGeometry : centroïde et rang de la case la plus proche', () => {
  const markers = [
    { id: 1, x_pct: 10, y_pct: 10, order_index: 0 },
    { id: 2, x_pct: 50, y_pct: 50, order_index: 1 },
    { id: 3, x_pct: 90, y_pct: 90, order_index: 2 },
  ];
  const geo = computeZoneGeometry(
    [
      [0.4, 0.4],
      [0.6, 0.4],
      [0.6, 0.6],
      [0.4, 0.6],
    ],
    markers,
  );
  assert.equal(geo.geometriePrete, 1);
  assert.ok(Math.abs(geo.centre.x - 0.5) < 1e-9);
  assert.equal(geo.rangCase, 1);
  assert.equal(computeZoneGeometry(null, markers).geometriePrete, 0);
});

test('flattenTitres : chemins honneurs.<h>.<biome>, sceaux, missions.<n>, voyageur.<n>', () => {
  const rows = flattenTitres(readJson('titres'));
  assert.ok(rows.find((r) => r.code === 'honneurs.eclaireurs.tropiques' && r.plateau === 1));
  assert.ok(rows.find((r) => r.code === 'sceaux_peuple.mains.aride' && r.peuple === 'gnome'));
  assert.ok(rows.find((r) => r.code === 'missions.1'));
  assert.ok(rows.find((r) => r.code === 'voyageur.2'));
});

test('--dry-run n’écrit rien ; le jeu d’exemple passe entier', async () => {
  const before = await queryOne('SELECT COUNT(*) AS c FROM gl_chasse_zones');
  const reports = await runImports(db, { fichier: 'tous', dryRun: true, dossier: EXEMPLE });
  for (const rep of reports)
    assert.deepEqual(rep.errors, [], `${rep.fichier}: ${rep.errors.join(' | ')}`);
  const after = await queryOne('SELECT COUNT(*) AS c FROM gl_chasse_zones');
  assert.equal(Number(after.c), Number(before.c));
});

test('chargement réel idempotent : deux passages = même base, rang_case et centroïde calculés', async () => {
  const first = await runImports(db, { fichier: 'tous', dryRun: false, dossier: EXEMPLE });
  for (const rep of first)
    assert.deepEqual(rep.errors, [], `${rep.fichier}: ${rep.errors.join(' | ')}`);
  const snapshot = async () => ({
    zones: await queryAll(
      'SELECT zone_key, rang_case, geometrie_prete, ROUND(centre_x, 4) AS cx, question_code, ordre, actif FROM gl_chasse_zones ORDER BY zone_key',
    ),
    questions: await queryAll(
      'SELECT zone_key, reponse, actif FROM gl_tenir_questions_lecture ORDER BY zone_key',
    ),
    sorts: await queryAll(
      'SELECT spell_code, statut, fenetre, peuple, execution FROM gl_spells WHERE tenir_v2 = 1 ORDER BY spell_code',
    ),
    badges: await queryAll('SELECT code, regle_type, seuil FROM gl_tenir_badges ORDER BY code'),
  });
  const a = await snapshot();
  const second = await runImports(db, { fichier: 'tous', dryRun: false, dossier: EXEMPLE });
  for (const rep of second) assert.deepEqual(rep.errors, []);
  const b = await snapshot();
  assert.deepEqual(a, b);
  const zone = a.zones.find((z) => z.zone_key === 'cz-p1-01');
  assert.equal(Number(zone.geometrie_prete), 1);
  assert.ok(Number.isInteger(Number(zone.rang_case)));
  assert.ok(Number(zone.cx) > 0);
  assert.equal(a.sorts.length, 25);
  // Défis de case (lot 2) : deux par plateau dans le jeu d'exemple, clé d'upsert `code`.
  const defis = await queryAll(
    "SELECT code, plateau, actif FROM gl_tenir_defis_cases WHERE code LIKE 'd-ex-%' ORDER BY code",
  );
  assert.equal(defis.length, 8);
  assert.ok(defis.every((d) => Number(d.actif) === 1));
  assert.deepEqual([...new Set(defis.map((d) => Number(d.plateau)))], [1, 2, 3, 4]);
  const spells = await queryAll(
    'SELECT spell_code FROM gl_chapter_spells WHERE chapter_id = ? ORDER BY spell_code',
    [corpus.chapters[1].chapter.id],
  );
  assert.ok(spells.some((s) => s.spell_code === 'SL002'));
  const ch2 = await queryAll('SELECT spell_code FROM gl_chapter_spells WHERE chapter_id = ?', [
    corpus.chapters[2].chapter.id,
  ]);
  // Lot 2 : la Boussole est `actif: false` — en base (`propose`, non lançable), rattachée à
  // aucun chapitre ; ses six cases à venir sont affichées gratuitement.
  assert.ok(!spells.some((s) => s.spell_code === 'SL038'));
  assert.ok(!ch2.some((s) => s.spell_code === 'SL038'), 'Boussole sortie du grimoire');
  const boussole = await queryAll(
    "SELECT statut FROM gl_spells WHERE spell_code = 'SL038' AND tenir_v2 = 1",
  );
  assert.equal(boussole[0]?.statut, 'propose');
  assert.ok(
    ch2.some((s) => s.spell_code === 'SL042'),
    'Sentier ouvre au chapitre 2',
  );
  assert.ok(
    ch2.some((s) => s.spell_code === 'SL002'),
    'ouverture cumulative',
  );
});

test('un chargement ne touche pas gl_game_chasse_pages ni les tables gl_game_*', async () => {
  const tables = await queryAll(
    "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'gl_game_%'",
  );
  const counts = {};
  for (const t of tables)
    counts[t.TABLE_NAME] = Number((await queryOne(`SELECT COUNT(*) AS c FROM ${t.TABLE_NAME}`)).c);
  await runImports(db, { fichier: 'tous', dryRun: false, dossier: EXEMPLE });
  for (const t of tables) {
    assert.equal(
      Number((await queryOne(`SELECT COUNT(*) AS c FROM ${t.TABLE_NAME}`)).c),
      counts[t.TABLE_NAME],
      t.TABLE_NAME,
    );
  }
});

test('refus : question inconnue, thème ≠ catégorie, indice > 120, ordre à trou, chaîne interdite, question en double', async () => {
  const base = readJson('chasse-zones');
  const bad = JSON.parse(JSON.stringify(base));
  bad.zones[0].question_code = 'QCM-INEXISTANTE';
  bad.zones[1].theme_secours = 'flore'; // la question 1 est faune
  bad.zones[2].indice = 'x'.repeat(121);
  bad.zones[3].ordre = 5;
  bad.zones[4].indice = 'Là où le corbeau dort';
  bad.zones[5].question_code = bad.zones[6].question_code;
  const rep = await importChasseZones(db, bad, { dryRun: true });
  assert.match(rep.errors.join('\n'), /QCM-INEXISTANTE introuvable/);
  assert.match(rep.errors.join('\n'), /theme_secours/);
  assert.match(rep.errors.join('\n'), /> 120/);
  assert.match(rep.errors.join('\n'), /trou/);
  assert.match(rep.errors.join('\n'), /chaîne interdite « corbeau »/);
  assert.match(rep.errors.join('\n'), /déjà utilisée/);
});

test('refus : polygone < 3 points, polygone_ref inconnu, feuillet d’un autre plateau', async () => {
  const bad = readJson('chasse-zones');
  bad.zones[0].polygone = [
    [0.1, 0.1],
    [0.2, 0.2],
  ];
  bad.zones[1].polygone = null;
  bad.zones[1].polygone_ref = 'zf-inconnue';
  bad.zones[2].feuillet_code = 'tenir-ex-p3-1';
  const rep = await importChasseZones(db, bad, { dryRun: true, catalog: [] });
  assert.match(rep.errors.join('\n'), /polygone invalide/);
  assert.match(rep.errors.join('\n'), /polygone_ref zf-inconnue inconnu/);
  assert.match(rep.errors.join('\n'), /autre plateau/);
});

test('refus questions de lecture : réponse hors A-D, choix en double, feedback sans « Pas encore »', async () => {
  const bad = readJson('questions-lecture');
  bad.questions[0].reponse = 'E';
  bad.questions[1].choix.B = bad.questions[1].choix.A;
  bad.questions[2].feedback_incorrect = 'Non.';
  const rep = await importQuestionsLecture(db, bad, {
    dryRun: true,
    zones: readJson('chasse-zones'),
  });
  assert.match(rep.errors.join('\n'), /reponse hors A-D/);
  assert.match(rep.errors.join('\n'), /choix en double/);
  assert.match(rep.errors.join('\n'), /Pas encore/);
});

test('retours de zones : écrits si la colonne est vide ou commence par « Non », jamais sur une retouche', async (t) => {
  // Question jetable, hors de la numérotation des fixtures (`uq_gl_qcm_biome_cat_num`).
  const code = 'TEX-FBZ-01';
  await db.execute('DELETE FROM gl_qcm_questions WHERE question_code = ?', [code]);
  await db.execute(
    `INSERT INTO gl_qcm_questions (
       question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
       choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, niveau, statut,
       feedback_b, feedback_d, created_at, updated_at
     ) VALUES (?, 'jungle_afc', 'faune', 99001, 'Question jetable ?', 'La forêt respire',
       'Le sable chante', 'La neige écoute', 'La rivière compte', '', 'A', '6ème', 'actif',
       ?, ?, NOW(), NOW())`,
    [code, 'Non. Le sable ne chante pas ici.', 'Retouche de l’auteur.'],
  );
  t.after(() => db.execute('DELETE FROM gl_qcm_questions WHERE question_code = ?', [code]));
  const json = {
    format: 'gl.qcm.feedbacks/2',
    feedbacks: {
      [code]: {
        b: 'Le sable est loin de la forêt.',
        c: 'La neige tombe ailleurs.',
        d: 'Autre texte.',
      },
      'QCM-INCONNUE': { b: 'Rien à écrire.' },
    },
  };
  const rep = await importQcmFeedbacksZones(db, json, {});
  assert.equal(rep.refuse, false);
  assert.deepEqual(rep.errors, []);
  assert.equal(rep.upserted, 1);
  assert.equal(rep.ecartees, 1, 'question inconnue : écartée avec un avertissement');
  const lire = () =>
    queryOne(
      'SELECT feedback_a, feedback_b, feedback_c, feedback_d FROM gl_qcm_questions WHERE question_code = ?',
      [code],
    );
  assert.deepEqual(
    { ...(await lire()) },
    {
      feedback_a: null,
      feedback_b: 'Le sable est loin de la forêt.',
      feedback_c: 'La neige tombe ailleurs.',
      feedback_d: 'Retouche de l’auteur.',
    },
  );
  // Audit du 01/12/2026, C21 : un retour du fichier non écrit parce que la colonne est déjà
  // rédigée (autre texte) est signalé, sans erreur.
  const nonEcrit = `retours de ${code} : retour d non écrit, la colonne est déjà rédigée`;
  assert.deepEqual(
    rep.warnings.filter((w) => w.startsWith(`retours de ${code}`)),
    [nonEcrit],
    rep.warnings.join(' | '),
  );
  // Idempotent : rien n'est plus « d'origine », rien n'est réécrit. Les retours b et c, écrits
  // au premier passage, sont identiques au fichier : seul d reste signalé.
  const encore = await importQcmFeedbacksZones(db, json, {});
  assert.equal(encore.upserted, 0);
  assert.deepEqual(
    encore.warnings.filter((w) => w.startsWith(`retours de ${code}`)),
    [nonEcrit],
  );
  // Aussi en rapport à blanc et en strict, sans erreur ; un écart d'espaces ne compte pas.
  for (const opts of [{ dryRun: true }, { dryRun: true, strict: true }]) {
    const blanc = await importQcmFeedbacksZones(
      db,
      { feedbacks: { [code]: { b: '  Le sable est loin de la forêt. ', d: 'Autre texte.' } } },
      opts,
    );
    assert.deepEqual(blanc.errors, []);
    assert.equal(blanc.refuse, false);
    assert.deepEqual(blanc.warnings, [nonEcrit], JSON.stringify(opts));
  }

  // Refus de ligne : retour sur la bonne lettre, amorce « Non », chaîne interdite.
  const bad = await importQcmFeedbacksZones(
    db,
    { feedbacks: { [code]: { a: 'Bravo.', b: 'Non, pas du tout.', c: 'Le corbeau le sait.' } } },
    { dryRun: true, strict: true },
  );
  assert.equal(bad.refuse, true);
  assert.match(bad.errors.join('\n'), /bonne réponse/);
  assert.match(bad.errors.join('\n'), /commence par « Non »/);
  assert.match(bad.errors.join('\n'), /chaîne interdite/);
  const strict = await importQcmFeedbacksZones(
    db,
    { feedbacks: { 'QCM-INCONNUE': { b: 'Rien.' } } },
    { dryRun: true, strict: true },
  );
  assert.match(strict.errors.join('\n'), /question inconnue/);
});

test('refus sorts : fenêtre inconnue, effet auto invalide ; un sort v2 retiré du fichier passe en propose', async () => {
  const bad = readJson('sorts');
  bad.sorts[0].fenetre = 'quand_je_veux';
  bad.sorts[1].effet_auto_json = { type: 'inconnu' };
  const rep = await importSorts(db, bad, { dryRun: true });
  assert.match(rep.errors.join('\n'), /fenêtre inconnue/);
  assert.match(rep.errors.join('\n'), /effet_auto_json invalide/);

  const partial = readJson('sorts');
  partial.sorts = partial.sorts.filter((s) => s.code !== 'SL036');
  partial.ouverture_par_chapitre['1'] = partial.ouverture_par_chapitre['1'].filter(
    (c) => c !== 'SL036',
  );
  const ok = await importSorts(db, partial, { dryRun: false });
  assert.deepEqual(ok.errors, []);
  const farce = await queryOne("SELECT statut FROM gl_spells WHERE spell_code = 'SL036'");
  assert.equal(farce.statut, 'propose');
  await importSorts(db, readJson('sorts'), { dryRun: false });
  const back = await queryOne("SELECT statut FROM gl_spells WHERE spell_code = 'SL036'");
  assert.equal(back.statut, 'officiel');
});

test('planches du récit : écrites, la ligne fautive écartée, l’absente éteinte, rien en double', async () => {
  const lire = () =>
    queryAll(
      "SELECT code, plateau, moment, ordre, scene, feuillet_code, texte, actif FROM gl_tenir_recit_planches WHERE code LIKE 'rp-ex-%' ORDER BY code",
    );
  const base = readJson('recit-planches');
  const premier = await importRecitPlanches(db, base);
  assert.deepEqual(premier.errors, []);
  assert.equal(premier.upserted, base.planches.length);
  const a = await lire();
  assert.equal(a.length, base.planches.length);
  const page = a.find((r) => r.feuillet_code);
  assert.equal(page.scene, null, 'une page n’a pas de scène');
  assert.equal(page.texte, null, 'ni de texte à elle');
  await importRecitPlanches(db, base);
  assert.deepEqual(await lire(), a, 'rejouée : rien ne change');

  // Tolérant : une ligne écartée reste telle qu'elle était, une ligne retirée du fichier s'éteint.
  const autre = JSON.parse(JSON.stringify(base));
  const [fautive, , sansTexte] = autre.planches;
  fautive.feuillet_code = 'tenir-ex-p1-2';
  sansTexte.texte = '';
  const retiree = autre.planches.pop();
  const rep = await importRecitPlanches(db, autre);
  assert.match(rep.errors.join('\n'), /une scène ou une page, jamais les deux/);
  assert.match(rep.errors.join('\n'), /texte vide/);
  assert.equal(rep.ecartees, 2);
  assert.equal(rep.desactives, 1);
  const b = await lire();
  assert.equal(Number(b.find((r) => r.code === fautive.code).actif), 1);
  assert.equal(Number(b.find((r) => r.code === retiree.code).actif), 0);

  // Refus de ligne : mot interdit, page inconnue, moment inconnu ; strict : rien n'est écrit.
  const mauvais = JSON.parse(JSON.stringify(base));
  mauvais.planches[0].texte = 'Le corbeau attend.';
  mauvais.planches[1].feuillet_code = 'page-inconnue';
  mauvais.planches[2].moment = 'milieu';
  const refus = await importRecitPlanches(db, mauvais, { strict: true });
  assert.equal(refus.refuse, true);
  assert.equal(refus.upserted, 0);
  assert.match(refus.errors.join('\n'), /chaîne interdite « corbeau »/);
  assert.match(refus.errors.join('\n'), /page-inconnue introuvable/);
  assert.match(refus.errors.join('\n'), /moment « milieu » inconnu/);
  await importRecitPlanches(db, base);
});
