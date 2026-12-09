'use strict';

/**
 * Gnomes & Licornes — les textes des sorts lus par un élève (`DEC-115`, chantier G&L
 * « interface joueurs », lot textes-1).
 *
 * `effet_court` s'affiche tel quel sur la carte d'un sort. Trois règles, sur les sorts
 * **servis** (`officiel` : `actif` absent ou vrai dans `data/gl/tenir/sorts.json`) :
 *
 * 1. aucun identifiant interne (nom de réglage, état `revelee`, code) ;
 * 2. un sort de portée `equipe` parle à l'équipe (« vous », « votre ») ou à personne, jamais
 *    « tu » ;
 * 3. un sort de portée `eleve` ne dit pas « vous ».
 *
 * Les sorts `propose` (`actif: false`) ne sont pas servis : ils restent hors du test.
 * Contrôle statique, sans base (étape CI « Contenu pédagogique »).
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const FICHIER = path.join(__dirname, '..', '..', 'data', 'gl', 'tenir', 'sorts.json');
const sorts = JSON.parse(fs.readFileSync(FICHIER, 'utf8')).sorts;

/** Même règle que l'import : un sort est `officiel` sauf `actif: false`. */
const officiels = sorts.filter((s) => s.actif !== false);
const portee = (s) => s?.limite?.portee || null;

const IDENTIFIANT_INTERNE = /\b[a-z]+_[a-z_]+\b/;
const MOTS_INTERNES = [/réglage/i, /revelee/i, /\(réglage/i];
const TUTOIEMENT = /\b(tu|toi|ton|ta|tes)\b/i;
const VOUVOIEMENT = /\b(vous|votre|vos)\b/i;

test('le catalogue sert des sorts officiels de chaque portée', () => {
  assert.ok(officiels.length >= 10, 'au moins dix sorts officiels');
  assert.ok(officiels.some((s) => portee(s) === 'equipe'));
  assert.ok(officiels.some((s) => portee(s) === 'eleve'));
});

test('aucun effet_court officiel ne montre un identifiant interne', () => {
  for (const s of officiels) {
    const texte = String(s.effet_court || '');
    assert.ok(texte.trim(), `${s.code} : effet_court vide`);
    assert.doesNotMatch(texte, IDENTIFIANT_INTERNE, `${s.code} : identifiant interne`);
    for (const motif of MOTS_INTERNES) {
      assert.doesNotMatch(texte, motif, `${s.code} : ${motif}`);
    }
  }
});

test('un sort de portée equipe parle à l’équipe, jamais à un seul élève', () => {
  for (const s of officiels.filter((x) => portee(x) === 'equipe')) {
    assert.doesNotMatch(
      String(s.effet_court),
      TUTOIEMENT,
      `${s.code} : « tu » dans un sort d'équipe`,
    );
  }
});

test('un sort de portée eleve ne vouvoie pas', () => {
  for (const s of officiels.filter((x) => portee(x) === 'eleve')) {
    assert.doesNotMatch(
      String(s.effet_court),
      VOUVOIEMENT,
      `${s.code} : « vous » dans un sort d'élève`,
    );
  }
});

test('les dix textes posés en prod le 08/12 sont ceux du catalogue (DEC-115)', () => {
  const attendus = {
    SL002:
      "Avancez ou reculez du nombre de cases que vous choisissez, 6 au plus : 2 gemmes par case. La case d'arrivée ne joue pas.",
    // Lanterne : « le plateau » → « le paysage » (mots du voyage, lot fin-1, à relire par Oliv) ;
    // la synchronisation du catalogue au déploiement pose ce texte en prod.
    SL037:
      'La cachette de la page la plus proche de votre mascotte se dessine sur le paysage, pour toute la caravane.',
    SL039:
      "L'équipe de votre choix avance de 3 cases. Sa case d'arrivée ne joue pas, et elle garde son tour.",
    SL040: 'Chaque équipe a une fouille de plus ce tour.',
    SL042: 'La prochaine case Souffle ne vous fait rien.',
    SL004: "Pendant l'activité, votre équipe pose une question de plus au prof.",
    SL010: "Tu rends un travail plus tard, avec l'accord du prof.",
    SL018: "Le but de l'année : un vert + au bulletin, donné par le prof.",
    SL049: 'Tu choisis ton équipe pour le prochain chapitre.',
    SL021: '30 secondes pour demander conseil à une autre équipe.',
  };
  const parCode = new Map(sorts.map((s) => [s.code, s]));
  for (const [code, texte] of Object.entries(attendus)) {
    assert.equal(parCode.get(code)?.effet_court, texte, code);
  }
});
