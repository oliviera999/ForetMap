'use strict';

/**
 * Secours de l'intro G&L : sans médiathèque ni serveur, la page montre la même histoire. Ses textes
 * suivent `data/gl/intro.default.json`, et chaque scène a son image de secours dans le dépôt.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { SCENE_IDS, loadDefaultIntroConfig } = require('../lib/glIntro');

const DOSSIER = path.join(__dirname, '..', 'public', 'gl', 'intro');
const PAGE = fs.readFileSync(path.join(DOSSIER, 'index.html'), 'utf8');
const DEFAUT = loadDefaultIntroConfig();

/** Valeur d'un littéral `const NOM = …;` écrit dans la page. */
function constante(nom, fin) {
  const debut = PAGE.indexOf(`const ${nom} = `);
  assert.ok(debut >= 0, `const ${nom} introuvable`);
  const source = PAGE.slice(debut + `const ${nom} = `.length, PAGE.indexOf(fin, debut) + 2);
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${source})`)));
}

test('les scènes de secours sont celles de la configuration par défaut', () => {
  const scenes = constante('SCENES', '\n];');
  assert.deepEqual(
    scenes.map((s) => s.id),
    [...SCENE_IDS],
  );
  scenes.forEach((scene, i) => {
    const attendue = DEFAUT.scenes[i];
    for (const champ of ['id', 'voice', 'kicker', 'text', 'hold', 'kb', 'kb0']) {
      assert.deepEqual(scene[champ], attendue[champ], `${scene.id} : ${champ}`);
    }
    for (const champ of ['erase', 'finale', 'cta']) {
      assert.equal(scene[champ] === true, attendue[champ], `${scene.id} : ${champ}`);
    }
  });
});

test('l’ouverture et le bouton final disent la même chose', () => {
  for (const texte of [
    DEFAUT.opening.kicker,
    DEFAUT.opening.titleHtml,
    DEFAUT.opening.credit,
    DEFAUT.opening.button,
    DEFAUT.opening.foot,
    DEFAUT.finale.button,
  ]) {
    assert.ok(PAGE.includes(texte), `« ${texte} » absent de la page`);
  }
});

test('chaque scène a son image de secours, légère, et aucune autre ne traîne', () => {
  const images = constante('IMAGES', '\n};');
  for (const id of SCENE_IDS) {
    assert.equal(images[id], `assets/img/${id}.webp`);
    const octets = fs.readFileSync(path.join(DOSSIER, images[id]));
    assert.equal(octets.subarray(8, 12).toString('latin1'), 'WEBP', id);
    assert.ok(octets.length < 150 * 1024, `${id} : ${octets.length} octets`);
  }
  assert.deepEqual(
    fs.readdirSync(path.join(DOSSIER, 'assets', 'img')).sort(),
    SCENE_IDS.map((id) => `${id}.webp`).sort(),
  );
});
