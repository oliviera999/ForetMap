'use strict';

/**
 * Corpus « Tenir à deux » (`data/gl/tenir/*.json`) — job CI « Contenu pédagogique ».
 *
 * Contrôles STATIQUES (toujours) : comptes attendus, 8/8/10/10 zones, une question de lecture
 * par zone, chaque sort du § 10 présent avec fenêtre et limite, aucune chaîne interdite, et
 * **au moins 8 zones par plateau avec géométrie** (les 36 polygones sont posés : 28 inline,
 * tracés sur les fonds de plateau de production, planches `docs/captures/tenir-v2/zones-plateau-N.jpg`,
 * 8 par `polygone_ref`). Une zone redessinée dans l'éditeur (Contenus → Chapitres → Zones de
 * chasse, « Exporter le JSON ») doit rester ≥ 3 points dans [0,1]. Chaque contrôle tombe sous
 * son propre nom, sans bloquer le job `test`.
 *
 * Contrôles EN BASE (`--dry-run` du chargeur, termes secrets, codes) : seulement si la base
 * porte les chapitres de plateau 1-4 (production / fixture locale) — une base neuve de CI ne
 * les a pas, le test le dit et passe.
 */

require('../helpers/setup');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const DIR = path.join(__dirname, '..', '..', 'data', 'gl', 'tenir');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'));
const { isValidPolygon } = require('../../lib/glTenirImport');
const { findForbiddenString } = require('../../lib/shared/glGardeFousCore');

const EXPECTED = {
  'chasse-zones': ['zones', 36],
  'questions-lecture': ['questions', 36],
  peripeties: ['peripeties', 32],
  missions: ['missions', 20],
  // 15 badges + « Bon rangeur » (ensemble unifié, M21).
  badges: ['badges', 16],
  // 77 lignes de commentaire + 25 « première fois » (ensemble unifié, M8 ; « les comptes »,
  // dite par la tablette d'équipe, depuis le chantier « écrans de séance » ; « la sonde »,
  // chantier « décisions », lot moteur-4) + 4 erreurs du plateau 1 (olu-78 à olu-81) + 3 lignes
  // de l'oiseau (olu-oiseau-02 à 04) — chantier « décisions », lot contenu-1.
  'olu-lignes': ['lignes', 109],
  parures: ['parures', 12],
  sorts: ['sorts', 25],
};

test('comptes attendus par fichier', () => {
  for (const [name, [key, count]] of Object.entries(EXPECTED)) {
    const json = readJson(name);
    assert.ok(json.format, `${name}: clé format`);
    assert.equal(json[key].length, count, `${name}.${key}`);
  }
  const titres = readJson('titres');
  assert.equal(titres.missions.length, 20);
  assert.equal(Object.keys(titres.honneurs).length, 4);
  assert.equal(Object.keys(titres.sceaux_peuple).length, 2);
  const passeur = readJson('passeur-plateau4');
  assert.deepEqual(
    Object.entries(passeur.plateaux).map(([k, v]) => `${k}:${v.pages.length}`),
    // Plateau 1 (décision du 23/11, lot contenu-2) : cinq pages dans l'ordre du récit, sans
    // `ep-I-colonne` (page de la zone cz-p1-04) ni `ep-VI-02` (son texte écrit le cri de l'oiseau).
    ['1:5', '2:7', '3:9', '4:7'],
  );
  assert.deepEqual(
    passeur.plateaux['1'].pages.map((p) => p.feuillet_code),
    ['ep-V-01', 'ep-I-sem', 'ep-V-02', 'ep-V-03', 'ep-seuil-1'],
  );
  // Ensemble unifié (M23) : la Plume est sortie du grimoire du voyageur.
  assert.deepEqual(
    readJson('sorts').voyageur.map((v) => v.code),
    ['seconde_chance', 'loupe', 'memoire', 'flair', 'messager'],
  );
});

test('badges.json (hérité) : chaque badge relié au catalogue porte le titre du catalogue', () => {
  // Décision 5 (lot contenu-2) : une seule source, `lib/glRewardsCatalog.js`. `badges.json` est
  // hérité, non affiché ; ses noms suivent les titres du catalogue (formes doubles, décision 10).
  const { LEGACY_MAP } = require('../../lib/glRewardsBackfill');
  const { GL_REWARD_CATALOGUE } = require('../../lib/glRewardsCatalog');
  const titres = new Map(GL_REWARD_CATALOGUE.map((e) => [e.key, e.title]));
  const fichier = readJson('badges');
  assert.match(fichier.format, /HÉRITÉ, non affiché/);
  const ecarts = [];
  let relies = 0;
  for (const b of fichier.badges) {
    const lien = LEGACY_MAP[b.code];
    if (!lien) continue;
    relies += 1;
    const titre = titres.get(lien[0]);
    if (b.nom !== titre) ecarts.push(`${b.code} : « ${b.nom} » au lieu de « ${titre} »`);
  }
  assert.equal(relies, Object.keys(LEGACY_MAP).length, 'les dix codes reliés sont dans le fichier');
  assert.deepEqual(ecarts, []);
  for (const b of fichier.badges)
    assert.doesNotMatch(b.nom, /·/, `${b.code} : pas de point médian`);
});

test('Passeur : aucune page du plateau 1 n’est la page d’une zone active du plateau 1 (doublons des plateaux 2 à 4 listés)', (t) => {
  const passeur = readJson('passeur-plateau4');
  const zones = readJson('chasse-zones').zones.filter((z) => z.actif !== false);
  const doublons = {};
  for (const [plateau, bloc] of Object.entries(passeur.plateaux)) {
    const pagesDeZone = new Map(
      zones.filter((z) => String(z.plateau) === plateau).map((z) => [z.feuillet_code, z.zone_key]),
    );
    doublons[plateau] = bloc.pages
      .filter((p) => pagesDeZone.has(p.feuillet_code))
      .map((p) => `${p.feuillet_code} (zone ${pagesDeZone.get(p.feuillet_code)})`);
  }
  for (const plateau of ['2', '3', '4']) {
    t.diagnostic(`plateau ${plateau} : ${(doublons[plateau] || []).join(', ') || 'aucun doublon'}`);
  }
  assert.deepEqual(doublons['1'], []);
});

test('défis de case : 16 défis, 4 par plateau, complets, sans mot interdit ; lignes d’Olu des trois moments', () => {
  const fichier = readJson('defis-cases');
  assert.ok(fichier.format, 'clé format');
  assert.deepEqual(
    Object.entries(fichier.plateaux).map(([k, v]) => `${k}:${v.length}`),
    ['1:4', '2:4', '3:4', '4:4'],
  );
  const codes = new Set();
  for (const [plateau, liste] of Object.entries(fichier.plateaux)) {
    for (const d of liste) {
      assert.ok(!codes.has(d.code), `${d.code} en double`);
      codes.add(d.code);
      assert.match(d.code, new RegExp(`^d-p${plateau}-`), `${d.code} : préfixe du plateau`);
      for (const champ of ['titre', 'consigne', 'preparation', 'critere', 'notion']) {
        assert.ok(String(d[champ] || '').trim(), `${d.code}.${champ} vide`);
        assert.equal(findForbiddenString(d[champ]), null, `${d.code}.${champ}`);
      }
      assert.ok(d.titre.length <= 160, `${d.code} titre ≤ 160`);
      assert.ok(Number.isInteger(d.duree_s) && d.duree_s >= 10 && d.duree_s <= 3600, d.code);
    }
  }
  assert.equal(codes.size, 16);
  assert.equal(findForbiddenString(fichier.regle), null);
  // Olu : deux lignes par moment, tous biomes, sans variable ni mot interdit.
  const lignes = readJson('olu-lignes').lignes;
  for (const moment of ['defi_case_recu', 'defi_case_releve', 'defi_case_pas_encore']) {
    const du = lignes.filter((l) => l.moment === moment);
    assert.equal(du.length, 2, moment);
    for (const l of du) {
      assert.equal(findForbiddenString(l.texte), null, l.id);
      assert.equal(l.plateaux, undefined, `${l.id} : tous biomes`);
    }
  }
  assert.ok(
    lignes
      .filter((l) => l.moment === 'defi_case_pas_encore')
      .every((l) => /^Pas encore/.test(l.texte)),
    '« Pas encore », jamais « Non »',
  );
});

test('erreurs d’Olu : au moins 6 au plateau 1 (une ligne « tous » compte pour chaque plateau)', (t) => {
  const erreurs = readJson('olu-lignes').lignes.filter((l) => l.moment === 'erreur');
  const auPlateau = (n) =>
    erreurs.filter(
      (l) => l.plateaux === 'tous' || (Array.isArray(l.plateaux) && l.plateaux.includes(n)),
    );
  for (const l of erreurs) {
    assert.ok(String(l.correction || '').trim(), `${l.id} : correction`);
    assert.equal(findForbiddenString(l.texte), null, `${l.id}.texte`);
    assert.equal(findForbiddenString(l.correction), null, `${l.id}.correction`);
  }
  const p1 = auPlateau(1);
  assert.ok(p1.length >= 6, `plateau 1 : ${p1.length} erreurs (${p1.map((l) => l.id).join(', ')})`);
  // Plateaux 2 à 4 : compte rendu sans seuil (diagnostic seulement).
  t.diagnostic(
    `erreurs d'Olu par plateau : ${[1, 2, 3, 4].map((n) => `${n}:${auPlateau(n).length}`).join(' ')}`,
  );
});

test('Olu et l’oiseau : cinq lignes au moment « oiseau », sans plateau ni variable', () => {
  const lignes = readJson('olu-lignes').lignes.filter((l) => l.moment === 'oiseau');
  assert.deepEqual(lignes.map((l) => l.id).sort(), [
    'olu-06',
    'olu-54',
    'olu-oiseau-02',
    'olu-oiseau-03',
    'olu-oiseau-04',
  ]);
  for (const l of lignes) {
    assert.equal(l.plateaux, undefined, `${l.id} : tous plateaux`);
    assert.deepEqual(l.variables, [], `${l.id} : sans variable`);
    assert.equal(findForbiddenString(l.texte), null, `${l.id}.texte`);
  }
});

test('zones : 8/8/10/10, ordre sans trou, une question de lecture par zone, codes uniques', () => {
  const zones = readJson('chasse-zones').zones;
  const byPlateau = {};
  for (const z of zones) (byPlateau[z.plateau] ||= []).push(z);
  assert.deepEqual(
    Object.values(byPlateau).map((l) => l.length),
    [8, 8, 10, 10],
  );
  for (const list of Object.values(byPlateau)) {
    const ordres = list.map((z) => z.ordre).sort((a, b) => a - b);
    assert.deepEqual(
      ordres,
      ordres.map((_, i) => i + 1),
    );
  }
  const codes = zones.map((z) => z.question_code);
  assert.equal(new Set(codes).size, 36, 'question_code unique sur les 36 zones');
  const questions = readJson('questions-lecture').questions;
  const qByZone = new Map(questions.map((q) => [q.zone_key, q]));
  for (const z of zones) {
    const q = qByZone.get(z.zone_key);
    assert.ok(q, `question de lecture ${z.zone_key}`);
    assert.equal(q.feuillet_code, z.feuillet_code);
    assert.ok(['A', 'B', 'C', 'D'].includes(q.reponse));
    assert.equal(new Set(Object.values(q.choix).map((c) => c.trim().toLowerCase())).size, 4);
    // Un retour commun « Pas encore », ou un retour propre à chacun des trois mauvais choix.
    const mauvaises = ['A', 'B', 'C', 'D'].filter((l) => l !== q.reponse);
    const retours = q.retours || {};
    if (q.feedback_incorrect != null) assert.match(q.feedback_incorrect, /^Pas encore/);
    else {
      assert.ok(
        mauvaises.every((l) => /^Pas encore/.test(String(retours[l] || ''))),
        `${z.zone_key} : sans retour commun, un retour par mauvais choix`,
      );
    }
    assert.ok(z.indice.length <= 120, `${z.zone_key} indice ≤ 120`);
  }
});

/** Mots d'un texte : minuscules, sans accents, mots entiers (lettres et chiffres). */
const motsSansAccents = (texte) =>
  String(texte || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

test('questions de lecture : la piste d’un « pas encore » dit où relire, sans donner la réponse', () => {
  const failures = [];
  for (const q of readJson('questions-lecture').questions) {
    const dejaDansLaQuestion = new Set(motsSansAccents(q.question));
    const motsReponse = new Set(
      motsSansAccents(q.choix[q.reponse]).filter(
        (m) => m.length >= 6 && !dejaDansLaQuestion.has(m),
      ),
    );
    const pistes = [q.feedback_incorrect, ...Object.values(q.retours || {})].filter(Boolean);
    for (const piste of pistes) {
      for (const mot of motsSansAccents(piste)) {
        if (motsReponse.has(mot)) failures.push(`${q.zone_key} : la piste dit « ${mot} »`);
      }
    }
  }
  assert.deepEqual(failures, []);
  // Constat du 24/11 : la rose de Jéricho ne « reverdit » pas (sa page dit qu'elle est morte), et
  // le Silence n'a pas de « ruse » (il n'est jamais personnifié).
  const brut = fs.readFileSync(path.join(DIR, 'questions-lecture.json'), 'utf8').toLowerCase();
  for (const interdit of ['reverdit', 'sa ruse']) {
    assert.ok(!brut.includes(interdit), `questions-lecture.json contient « ${interdit} »`);
  }
});

test('grimoire v2 : chaque sort du § 10 présent avec fenêtre, limite et ouverture', () => {
  const sorts = readJson('sorts');
  const expected = [
    'SL002',
    'SL005',
    'SL036',
    'SL033',
    'SL037',
    'SL038',
    'SL039',
    'SL040',
    'SL041',
    'SL042',
    'SL043',
    'SL044',
    'SL045',
    'SL004',
    'SL021',
    'SL006',
    'SL007',
    'SL046',
    'SL047',
    'SL010',
    'SL027',
    'SL048',
    'SL049',
    'SL018',
    'SL050',
  ];
  const byCode = new Map(sorts.sorts.map((s) => [s.code, s]));
  for (const code of expected) {
    const s = byCode.get(code);
    assert.ok(s, code);
    assert.ok(sorts.vocabulaire.fenetre[s.fenetre], `${code} fenêtre`);
    if (code !== 'SL050') assert.ok(s.limite && s.limite.par && s.limite.portee, `${code} limite`);
    assert.ok(['auto', 'prof'].includes(s.execution));
    if (s.execution === 'auto') assert.ok(s.effet_auto_json, `${code} effet auto`);
  }
  // Ensemble unifié (M6) : 19 sorts au catalogue, 18 ouverts par défaut (Relance, SL005, reste
  // actif et lié à ses chapitres : c'est le réglage `tenir_relance` qui l'éteint, décision du
  // 29/11/2026) ; les sorts retirés restent au fichier, `actif: false`, et ne sont ouverts à
  // aucun chapitre.
  const retires = ['SL033', 'SL038', 'SL041', 'SL006', 'SL007', 'SL050'];
  const ouverts = Object.values(sorts.ouverture_par_chapitre).flat();
  for (const code of expected) {
    if (retires.includes(code)) {
      assert.equal(byCode.get(code).actif, false, `${code} sorti du grimoire`);
      assert.ok(!ouverts.includes(code), `${code} ouvert nulle part`);
    } else {
      assert.ok(ouverts.includes(code), `${code} ouvert à un chapitre`);
    }
  }
  assert.equal(ouverts.length, 19, 'grimoire à 19 sorts');
  // Relance : au catalogue, actif, ouvert au chapitre 1 ; éteint par son réglage, pas par le fichier.
  const escalier = require('../../lib/shared/glTenirEscalierCore');
  assert.notEqual(byCode.get('SL005').actif, false, 'Relance reste actif');
  assert.ok(sorts.ouverture_par_chapitre['1'].includes('SL005'), 'Relance reste lié au chapitre 1');
  const eteints = Object.keys(escalier.SORTS_A_REGLAGE);
  assert.deepEqual(eteints, ['SL005']);
  assert.equal(
    ouverts.filter((code) => !eteints.includes(code)).length,
    18,
    '18 ouverts par défaut',
  );
  assert.equal(
    require('../../data/gl/tenir/reglages-defaut.json').defaut[escalier.SORTS_A_REGLAGE.SL005],
    false,
    'réglage `relance` éteint par défaut',
  );
  // L'escalier du chapitre 1 ouvre exactement les sorts du chapitre 1, ni plus ni moins.
  assert.deepEqual(
    [...escalier.ESCALIER_SORTS].sort(),
    [...sorts.ouverture_par_chapitre['1']].sort(),
    'sorts de l’escalier = ouverture du chapitre 1',
  );
  assert.equal(escalier.seanceDuSort('SL005'), escalier.ESCALIER_DERNIERE_SEANCE);
});

test('aucune chaîne interdite dans un champ visible des élèves', () => {
  const failures = [];
  const check = (where, value) => {
    const found = findForbiddenString(value);
    if (found) failures.push(`${where} : « ${found} »`);
  };
  for (const z of readJson('chasse-zones').zones) check(`zone ${z.zone_key} indice`, z.indice);
  for (const q of readJson('questions-lecture').questions) {
    check(`question ${q.zone_key}`, q.question);
    for (const [k, v] of Object.entries(q.choix)) check(`question ${q.zone_key} choix ${k}`, v);
    check(`question ${q.zone_key} feedback`, q.feedback_correct);
    check(`question ${q.zone_key} feedback`, q.feedback_incorrect);
  }
  for (const p of readJson('peripeties').peripeties) check(`péripétie ${p.id}`, p.texte);
  for (const l of readJson('olu-lignes').lignes) {
    check(`Olu ${l.id}`, l.texte);
    check(`Olu ${l.id} correction`, l.correction);
  }
  for (const p of readJson('parures').parures) {
    check(`parure ${p.code}`, p.nom);
    check(`parure ${p.code}`, p.description);
  }
  for (const b of readJson('badges').badges) {
    check(`badge ${b.code}`, b.nom);
    check(`badge ${b.code}`, b.critere);
  }
  const titres = readJson('titres');
  for (const fam of ['honneurs', 'sceaux_peuple']) {
    for (const [h, entry] of Object.entries(titres[fam])) {
      for (const biome of ['tropiques', 'aride', 'tempere', 'grands_froids'])
        check(`${fam}.${h}.${biome}`, entry[biome]);
    }
  }
  for (const t of titres.missions) check('titre de mission', t);
  for (const m of readJson('missions').missions)
    check(`mission ${m.id} titre_sceau`, m.titre_sceau);
  for (const s of readJson('sorts').sorts) {
    check(`sort ${s.code} nom`, s.nom);
    check(`sort ${s.code} effet`, s.effet_court);
  }
  for (const [plateau, entry] of Object.entries(readJson('passeur-plateau4').plateaux)) {
    for (const page of entry.pages)
      if (!page.avertissement) check(`passeur p${plateau} ${page.feuillet_code} titre`, page.titre);
  }
  assert.deepEqual(failures, []);
});

test('géométrie : au moins 8 zones par plateau avec polygone (inline ou polygone_ref), chaque polygone ≥ 3 points dans [0,1]', () => {
  const zones = readJson('chasse-zones').zones;
  const catalog = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '..', '..', 'src', 'gl', 'data', 'zones_feuillets.json'),
      'utf8',
    ),
  ).zones;
  const refs = new Map(catalog.map((z) => [z.zone_id, z]));
  const ready = {};
  const sansGeometrie = [];
  for (const z of zones) {
    const ok =
      isValidPolygon(z.polygone) ||
      (z.polygone_ref && isValidPolygon(refs.get(z.polygone_ref)?.polygone));
    ready[z.plateau] = (ready[z.plateau] || 0) + (ok ? 1 : 0);
    if (!ok) sansGeometrie.push(z.zone_key);
  }
  assert.deepEqual(
    sansGeometrie,
    [],
    `Zones sans polygone valide (≥ 3 points dans [0,1], inline ou polygone_ref) : ${sansGeometrie.join(', ')}`,
  );
  const missing = [1, 2, 3, 4].filter((p) => (ready[p] || 0) < 8);
  assert.deepEqual(
    missing,
    [],
    `Plateaux sans 8 zones dessinées : ${missing.map((p) => `p${p} (${ready[p] || 0}/8)`).join(', ')} — dessiner les polygones dans l'éditeur « Zones de chasse » puis exporter chasse-zones.json.`,
  );
});

test('en base : --dry-run du chargeur sur le jeu réel (codes, termes secrets) si les plateaux 1-4 existent', async (t) => {
  const db = require('../../database');
  await db.initSchema();
  // Les chapitres d'exemple des tests de code (`tenir-ex-plateau-N`) ne portent pas le corpus réel.
  // Il faut un chapitre réel par plateau (1 à 4) : les chapitres éphémères des autres suites ne
  // couvrent que les plateaux 1-2 et ne portent pas le corpus.
  const plateaux = await db.queryOne(
    "SELECT COUNT(DISTINCT plateau_number) AS c FROM gl_chapters WHERE plateau_number BETWEEN 1 AND 4 AND slug NOT LIKE 'tenir-ex-%' AND slug NOT LIKE 'ch-concu-%' AND slug NOT LIKE 'fst-%' AND slug NOT LIKE 'locks-ch-%'",
  );
  if (Number(plateaux?.c || 0) < 4) {
    t.diagnostic('Base sans chapitres de plateau 1-4 (base neuve) : contrôle en base sauté');
    return;
  }
  const { runImports } = require('../../scripts/gl-import-tenir');
  const reports = await runImports(db, { fichier: 'tous', dryRun: true, dossier: DIR });
  // `qcm-feedbacks-zones.json` suit les questions de zone réécrites en prod les 23 et 24/11 (elles
  // ne vivent qu'en base). Sur une base construite depuis le dépôt (anciens énoncés), le chargeur
  // signale « … est la bonne réponse » pour ces six questions, et seulement pour elles : c'est
  // attendu (lot contenu-1). Toute autre erreur fait échouer le test.
  const ATTENDUES_SANS_REECRITURES = [
    'QCM0069',
    'QCM0251',
    'QCM0436',
    'QCM0195',
    'QCM0369',
    'QCM0138',
  ];
  const temoin = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, '..', 'fixtures', 'gl-questions-zones-p2-p4.json'),
      'utf8',
    ),
  ).find((q) => q.question_code === 'QCM0009');
  const enBase = await db.queryOne(
    "SELECT question FROM gl_qcm_questions WHERE question_code = 'QCM0009' LIMIT 1",
  );
  const sansReecritures = String(enBase?.question || '').trim() !== temoin.question.trim();
  const attendue = (rep, err) =>
    sansReecritures &&
    rep.fichier === 'qcm-feedbacks-zones' &&
    ATTENDUES_SANS_REECRITURES.some((code) =>
      new RegExp(`^retours de ${code} : [a-e] est la bonne réponse`).test(err),
    );
  for (const rep of reports) {
    const ecartees = rep.errors.filter((err) => attendue(rep, err));
    if (ecartees.length) {
      t.diagnostic(
        `base sans les réécritures des 23 et 24/11 : ${ecartees.length} écarts attendus`,
      );
    }
    const errors = rep.errors.filter((err) => !attendue(rep, err));
    assert.deepEqual(errors, [], `${rep.fichier}: ${errors.join(' | ')}`);
  }
});
