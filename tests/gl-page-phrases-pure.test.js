'use strict';

/** Chantier « pages », lot partage-1 (DEC-168) : la découpe d'une page en phrases, pure. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decouperEnPhrases, phraseDeLaPage } = require('../lib/shared/glPagePhrasesCore');

const textes = (t) => decouperEnPhrases(t).map((p) => p.texte);
const somme = (t) =>
  decouperEnPhrases(t)
    .map((p) => p.brut)
    .join('');

test('points, interrogation, exclamation, points de suspension', () => {
  const t = 'Il pleut. Tu viens ? Oui ! Attends… Je mets ma cape.';
  assert.deepEqual(textes(t), ['Il pleut.', 'Tu viens ?', 'Oui !', 'Attends…', 'Je mets ma cape.']);
  assert.equal(somme(t), t);
});

test('une minuscule après « … » ou « ! » ne coupe pas', () => {
  assert.deepEqual(textes('Il a… disparu. Zut ! dit-elle. On cherche.'), [
    'Il a… disparu.',
    'Zut ! dit-elle.',
    'On cherche.',
  ]);
});

test('« M. », une initiale, un numéro de liste ne finissent pas une phrase', () => {
  assert.deepEqual(textes('Voici M. Colonne. Il compte. Puis il dort.'), [
    'Voici M. Colonne.',
    'Il compte.',
    'Puis il dort.',
  ]);
  assert.deepEqual(textes('1. Regarder. 2. Écouter. 3. Nommer.'), [
    '1. Regarder.',
    '2. Écouter.',
    '3. Nommer.',
  ]);
});

test('rien ne coupe dans des guillemets, une parenthèse ou une mise en italique', () => {
  const t =
    'Il a dit : « Je reste. Toi, pars. » Alors je pars. *(Une ligne. Deux lignes.)* La nuit vient.';
  assert.deepEqual(textes(t), [
    'Il a dit : « Je reste. Toi, pars. »',
    'Alors je pars.',
    '*(Une ligne. Deux lignes.)*',
    'La nuit vient.',
  ]);
  assert.equal(somme(t), t);
});

test('un tiret de dialogue ne coupe pas ; un paragraphe, si', () => {
  const t = 'Tu as peur ? — Non. — Moi, si.\n\nOn repart sans un mot\n\nLe vent tombe.';
  const phrases = decouperEnPhrases(t);
  assert.deepEqual(
    phrases.map((p) => [p.paragraphe, p.texte]),
    [
      [0, 'Tu as peur ? — Non. — Moi, si.'],
      [1, 'On repart sans un mot'],
      [2, 'Le vent tombe.'],
    ],
  );
  assert.equal(somme(t), t);
});

test('un morceau sans mot rejoint sa voisine', () => {
  const t = 'Un.\n\n* * *\n\nDeux jours. Trois nuits.\n\n…';
  for (const p of decouperEnPhrases(t)) assert.match(p.texte, /[\p{L}\p{N}]/u);
  assert.equal(somme(t), t);
});

test('deux phrases ou moins : la page reste entière', () => {
  assert.deepEqual(textes('Elle marche. Elle chante.'), ['Elle marche. Elle chante.']);
  assert.deepEqual(textes('Rien.'), ['Rien.']);
  assert.deepEqual(textes(''), []);
  assert.deepEqual(textes(null), []);
  assert.deepEqual(textes('…'), []);
});

test('la phrase d’un index ; hors de la page, rien', () => {
  const t = 'Un jour. Deux jours. Trois jours.';
  assert.equal(phraseDeLaPage(t, 1), 'Deux jours.');
  for (const faux of [3, -1, 1.5, '1', null, undefined])
    assert.equal(phraseDeLaPage(t, faux), null);
});
