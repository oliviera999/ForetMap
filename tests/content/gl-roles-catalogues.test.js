'use strict';

/**
 * Gnomes & Licornes — les rôles du tour dans les catalogues (décision du 24/11/2026, chantier
 * G&L « décisions », lot moteur-2).
 *
 * Les deux gestes du tour se sont échangés : l'Éclaireuse ou l'Éclaireur fouille, l'Opératrice
 * ou l'Opérateur répond à la question de case, et les dés restent à la ou au Gestionnaire.
 * Deux règles tiennent ici, sur `data/gl/tenir/peripeties.json` et `missions.json` **seulement**
 * (les lignes d'Olu suivent au lot moteur-4) :
 *
 * 1. aucune péripétie ne fait lancer les dés par un autre rôle que la ou le Gestionnaire ;
 * 2. aucun nom de rôle au masculin seul : toujours la forme double, jamais de point médian.
 *
 * Ce test porte sur des **textes** de catalogue : il vit avec le contenu, dans l'étape CI
 * « Contenu pédagogique ». Contrôle statique, sans base.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const TENIR = path.join(__dirname, '..', '..', 'data', 'gl', 'tenir');
const lire = (...p) => JSON.parse(fs.readFileSync(path.join(TENIR, ...p), 'utf8'));

const peripeties = lire('peripeties.json').peripeties;
const missions = lire('missions.json').missions;

/** Un nom de rôle, à n'importe quel genre. */
const ROLE_RE =
  /op[ée]rat(?:eur|rice)|[ée]claireu(?:r|se)|gestionnaire|secr[ée]taire|assistante?/giu;

/** Les formes doubles admises, avec leurs prépositions (« de l'… ou de l'… », « la ou le … »). */
const FORMES_DOUBLES = [
  /op[ée]ratrice ou (?:(?:de|à) )?l['’]op[ée]rateur/giu,
  /[ée]claireuse ou (?:(?:de|à) )?l['’][ée]claireur/giu,
  /assistante ou (?:(?:de|à) )?l['’]assistant(?!e)/giu,
  /\bla ou (?:le|du|au) (?:gestionnaire|secr[ée]taire)/giu,
];

/** Noms de rôle d'un texte qui ne sont pas dans une forme double. */
function rolesSansFormeDouble(texte) {
  let reste = String(texte ?? '');
  for (const forme of FORMES_DOUBLES) reste = reste.replace(forme, ' ');
  return reste.match(ROLE_RE) || [];
}

/** Le texte parle-t-il de lancer les dés ? (« lance », « relance », « avant de lancer ») */
const LANCER_RE = /(?<![\p{L}])(?:re)?lan(?:c|ç)\p{L}*/iu;

/**
 * Rôles autres que Gestionnaire nommés dans une phrase qui fait lancer les dés. Une phrase
 * voisine peut nommer un autre rôle pour un autre geste (« … la ou le Secrétaire le fait. »).
 */
function lanceursHorsGestionnaire(texte) {
  return String(texte ?? '')
    .split(/(?<=[.!?])\s+/u)
    .filter((phrase) => LANCER_RE.test(phrase))
    .flatMap((phrase) => phrase.match(ROLE_RE) || [])
    .filter((role) => !/^gestionnaire$/iu.test(role));
}

test('les deux contrôles voient les anciens textes (contrôle du contrôle)', () => {
  // Textes d'avant le 24/11 : ils doivent être relevés.
  assert.deepEqual(lanceursHorsGestionnaire("L'Opérateur relance de la main gauche."), [
    'Opérateur',
  ]);
  assert.deepEqual(
    lanceursHorsGestionnaire("L'Opératrice ou l'Opérateur lance les dés à genoux."),
    ['Opératrice', 'Opérateur'],
  );
  assert.deepEqual(rolesSansFormeDouble("Fouiller un endroit que l'Éclaireur a choisi."), [
    'Éclaireur',
  ]);
  assert.deepEqual(rolesSansFormeDouble("… par le Secrétaire d'une autre équipe."), ['Secrétaire']);
  assert.deepEqual(rolesSansFormeDouble('Le Gestionnaire lance les dés.'), ['Gestionnaire']);
  assert.deepEqual(rolesSansFormeDouble("L'Assistante jette un sort."), ['Assistante']);
  // Textes d'après : rien à relever.
  for (const texte of [
    "La ou le Gestionnaire relance de la main qui n'écrit pas.",
    "L'Éclaireuse ou l'Éclaireur désigne la fouille sans parler.",
    "… jusqu'à l'Opératrice ou l'Opérateur.",
    'C’est le moment de l’Assistante ou de l’Assistant.',
    'Avant de lancer, la ou le Gestionnaire compte. Si elle ou il ne veut pas, la ou le Secrétaire le fait.',
  ]) {
    assert.deepEqual(rolesSansFormeDouble(texte), [], texte);
    assert.deepEqual(lanceursHorsGestionnaire(texte), [], texte);
  }
});

test('péripéties : seuls la ou le Gestionnaire lancent les dés', () => {
  assert.ok(peripeties.length >= 30, 'catalogue des péripéties chargé');
  const ecarts = peripeties
    .map((p) => ({ id: p.id, roles: lanceursHorsGestionnaire(p.texte) }))
    .filter((p) => p.roles.length > 0);
  assert.deepEqual(ecarts, []);
  // Les sept péripéties qui confient les dés à quelqu'un nomment la ou le Gestionnaire.
  const auGestionnaire = peripeties
    .filter((p) => LANCER_RE.test(p.texte) && /\bla ou le Gestionnaire\b/iu.test(p.texte))
    .map((p) => p.id);
  assert.deepEqual(auGestionnaire, [
    'per-01',
    'per-06',
    'per-12',
    'per-19',
    'per-21',
    'per-28',
    'per-32',
  ]);
});

test('péripéties et missions : aucun nom de rôle au masculin seul, aucun point médian', () => {
  assert.ok(missions.length >= 20, 'catalogue des missions chargé');
  const ecarts = [];
  for (const [fichier, lignes] of [
    ['peripeties.json', peripeties],
    ['missions.json', missions],
  ]) {
    for (const ligne of lignes) {
      const seuls = rolesSansFormeDouble(ligne.texte);
      if (seuls.length > 0) ecarts.push(`${fichier} ${ligne.id} : ${seuls.join(', ')}`);
      if (/\p{L}·\p{L}/u.test(String(ligne.texte)))
        ecarts.push(`${fichier} ${ligne.id} : point médian`);
    }
  }
  assert.deepEqual(ecarts, []);
});

test('rôles échangés : la fouille à l’Éclaireuse ou l’Éclaireur, la réponse à l’Opératrice ou l’Opérateur', () => {
  const texte = (liste, id) => liste.find((l) => l.id === id)?.texte;
  // Les deux missions qui nomment un rôle (textes décidés le 24/11).
  assert.equal(
    texte(missions, 'mis-09'),
    "L'Éclaireuse ou l'Éclaireur fouille les yeux bandés : l'équipe la ou le guide de la voix jusqu'à l'endroit.",
  );
  assert.equal(
    texte(missions, 'mis-13'),
    "Trouver une page et la laisser lire par la ou le Secrétaire d'une autre équipe.",
  );
  // Dans les péripéties, l'Éclaireuse ou l'Éclaireur ne « tranche » jamais une réponse, et
  // l'Opératrice ou l'Opérateur ne désigne jamais une fouille.
  for (const p of peripeties) {
    if (/[ÉE]claireu/u.test(p.texte)) assert.doesNotMatch(p.texte, /tranche/u, p.id);
    if (/Op[ée]rat/u.test(p.texte)) assert.doesNotMatch(p.texte, /fouill/u, p.id);
  }
});

test('badge « trouveur » (catalogue hérité) : le critère ne nomme plus de rôle', () => {
  const ATTENDU = "Trois pages trouvées pendant un tour où l'élève fouillait pour son équipe.";
  for (const chemin of [['badges.json'], ['exemple', 'badges.json']]) {
    const badge = lire(...chemin).badges.find((b) => b.code === 'trouveur');
    assert.ok(badge, `${chemin.join('/')} : badge trouveur`);
    assert.equal(badge.critere, ATTENDU, chemin.join('/'));
    assert.deepEqual(rolesSansFormeDouble(badge.critere), []);
    // Le calcul ne change pas : l'élève saisi dans `operateurs_json` (clé historique).
    assert.equal(badge.regle?.source, 'pages_trouvees_operateur', chemin.join('/'));
  }
});
