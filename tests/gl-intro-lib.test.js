'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const {
  normalizeIntroConfig,
  buildPublicIntroPayload,
  loadDefaultIntroConfig,
} = require('../lib/glIntro');

test('normalizeIntroConfig conserve 9 scènes et les voix autorisées', () => {
  const defaults = loadDefaultIntroConfig();
  const normalized = normalizeIntroConfig(defaults);
  assert.strictEqual(normalized.scenes.length, 9);
  assert.strictEqual(normalized.scenes[0].id, 'boite');
  assert.ok(
    normalized.scenes.every((scene) => ['copiste', 'selene', 'passeur'].includes(scene.voice)),
  );
});

test('buildPublicIntroPayload résout les URLs de repli', () => {
  // Clés que rien n'a pu déposer : l'index des médias vit dans `uploads/`, partagé par tout
  // ce qui tourne dans ce dossier (serveur local, e2e, semis d'images au démarrage). Avec
  // les clés par défaut, ce test passait sur un dépôt frais et échouait dès qu'un serveur
  // avait semé les images de l'intro (audit du 31/12/2026).
  const absente = (nom) => `absente-${process.pid}-${nom}`;
  const config = loadDefaultIntroConfig();
  config.scenes = config.scenes.map((scene) => ({ ...scene, imageKey: absente(scene.id) }));
  config.audio = { loopKey: absente('loop'), finalKey: absente('final') };
  const payload = buildPublicIntroPayload(config);
  assert.strictEqual(payload.enabled, true);
  assert.strictEqual(payload.images.boite, '/gl/intro/assets/img/boite.webp');
  assert.strictEqual(payload.audio.loopUrl, '/gl/intro/assets/audio/loop.mp3');
  assert.strictEqual(payload.audio.finalUrl, '/gl/intro/assets/audio/final.mp3');
  assert.ok(Array.isArray(payload.scenes) && payload.scenes.length === 9);
});

test('buildPublicIntroPayload : avec les clés par défaut, chaque média est servi du repli ou de uploads', () => {
  const payload = buildPublicIntroPayload(loadDefaultIntroConfig());
  for (const [id, url] of Object.entries(payload.images)) {
    assert.ok(
      url === `/gl/intro/assets/img/${id}.webp` || url.startsWith('/uploads/'),
      `image « ${id} » : ${url}`,
    );
  }
  for (const url of [payload.audio.loopUrl, payload.audio.finalUrl]) {
    assert.ok(url.startsWith('/gl/intro/assets/audio/') || url.startsWith('/uploads/'), url);
  }
});

test('normalizeIntroConfig ignore les scènes inconnues', () => {
  const normalized = normalizeIntroConfig({
    scenes: [{ id: 'invalid', voice: 'copiste', kicker: 'x', text: 'y' }],
  });
  assert.strictEqual(normalized.scenes.length, 9);
  assert.ok(!normalized.scenes.some((scene) => scene.id === 'invalid'));
});

/** Les textes affichés d'une intro : ouverture, bouton final, surtitre et texte de chaque scène. */
function textesAffiches(config) {
  return [
    ...Object.values(config.opening || {}),
    ...Object.values(config.finale || {}),
    ...(config.scenes || []).flatMap((scene) => [scene.kicker, scene.text]),
  ].map((t) => String(t ?? ''));
}

// Chantier « décisions », lot contenu-6 (décision 31) : le copiste sort de l'intro. Le contrôle
// porte sur les **textes** : l'identifiant de scène `copiste` (imposé par `SCENE_IDS`), les clés
// d'image et la voix `copiste` (qu'un réglage de prod peut encore porter) restent.
test('intro par défaut : deux voix, le Passeur et Sélène, et plus de copiste dans les textes', () => {
  const defaults = loadDefaultIntroConfig();
  assert.deepStrictEqual([...new Set(defaults.scenes.map((s) => s.voice))].sort(), [
    'passeur',
    'selene',
  ]);
  assert.deepStrictEqual(
    defaults.scenes.map((s) => s.id),
    ['boite', 'copiste', 'carnet', 'miroir', 'selene', 'corbeau', 'souffle', 'seuil', 'bienvenue'],
  );
  for (const texte of textesAffiches(defaults)) {
    assert.doesNotMatch(texte, /copiste/i, texte);
    assert.doesNotMatch(texte, /mangé/i, texte);
    assert.doesNotMatch(texte, /mord/i, texte);
  }
  assert.strictEqual(defaults.opening.credit, 'le carnet de Sélène — pour la classe qui viendra');
  assert.strictEqual(defaults.finale.button, 'Prenez le crayon.');

  // Ce que sert la route publique : les mêmes voix, les mêmes textes.
  const payload = buildPublicIntroPayload(defaults);
  assert.ok(payload.scenes.every((s) => ['passeur', 'selene'].includes(s.voice)));
  for (const texte of textesAffiches(payload)) assert.doesNotMatch(texte, /copiste|mangé|mord/i);
});

test('intro par défaut : égale, clé pour clé, au texte proposé le 24/11', (t) => {
  const source = path.join(
    __dirname,
    '..',
    'docs',
    'prompts',
    'gl-decisions',
    'sources',
    'content-intro.json',
  );
  if (!fs.existsSync(source)) {
    t.skip('docs/prompts/gl-decisions/sources/ a été retiré : rien à comparer');
    return;
  }
  assert.deepStrictEqual(loadDefaultIntroConfig(), JSON.parse(fs.readFileSync(source, 'utf8')));
});

test('la voix « copiste » reste admise (un réglage de prod peut encore la porter)', () => {
  const normalized = normalizeIntroConfig({
    scenes: [{ id: 'boite', voice: 'copiste', kicker: 'x', text: 'y' }],
  });
  assert.strictEqual(normalized.scenes[0].voice, 'copiste');
  assert.strictEqual(normalized.scenes[1].id, 'copiste');
});
