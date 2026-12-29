'use strict';

/**
 * Corpus « Qui mange qui au jardin ? » — `public/fresques/qui-mange-qui-jardin-v1/`.
 *
 * Contrôle statique, sans base : chaque flèche a sa source et va de celui qui est mangé vers celui
 * qui mange, les rôles tiennent, les images sont à jour, les textes restent sûrs et bien tournés.
 */

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { FRESQUES_DIR, getFresqueDeckModel, loadFresqueDecks } = require('../../lib/fresqueDecks');
const { CARD_W_PCT, classifyLink } = require('../../lib/shared/fresqueCore');
const { buildCards } = require('../../scripts/fresques/generer_cartes_jardin');

const DECK_ID = 'qui-mange-qui-jardin-v1';
const DIR = path.join(FRESQUES_DIR, DECK_ID);
const read = (name) => JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));
const deck = read('deck.json');
const correction = read('correction.json');
const hints = read('hints.json');
const byId = Object.fromEntries(deck.cards.map((c) => [c.id, c]));

/** Flèches attendues : celui qui est mangé > celui qui mange. */
const EXPECTED = [
  'Chou > Piéride de la rave',
  'Capucine > Piéride de la rave',
  'Capucine > Pucerons',
  'Cosmos > Chardonneret élégant',
  'Piéride de la rave > Moineau domestique',
  'Pucerons > Coccinelle à sept points',
  'Moineau domestique > Épervier d’Europe',
  'Chardonneret élégant > Épervier d’Europe',
  'Feuilles mortes > Champignons de litière',
  'Feuilles mortes > Collembole',
  'Feuilles mortes > Cloporte',
  'Feuilles mortes > Ver de terre',
  'Champignons de litière > Collembole',
  'Ver de terre > Merle noir',
  'Merle noir > Épervier d’Europe',
];

/** Rôle permis pour celui qui mange, selon le type de relation de la base. */
const EATER_ROLES = {
  plante_hote: ['consommateur'],
  herbivorie: ['consommateur'],
  granivorie: ['consommateur'],
  predation: ['consommateur'],
  detritivorie: ['detritivore'],
  mycophagie: ['detritivore'],
  decomposition: ['decomposeur'],
};

const studentTexts = () => {
  const out = [];
  const walk = (value) => {
    if (typeof value === 'string') out.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  const { schema, tone, ...visible } = hints;
  void [schema, tone];
  walk(visible);
  for (const card of deck.cards) out.push(card.title, card.roleLabel, ...card.text);
  out.push(...deck.rules);
  return out;
};

test('le registre charge le jeu en mode strict, avec le verbe « est mangé par »', () => {
  const loaded = loadFresqueDecks({ strict: true });
  assert.ok(loaded.has(DECK_ID));
  assert.equal(deck.kind, 'eaten_by');
  assert.equal(deck.linkVerb, 'est mangé par');
  assert.equal(deck.cards.length, 15);
});

test('les flèches vont de celui qui est mangé vers celui qui mange', () => {
  const links = correction.links.map((l) => `${byId[l.from].title} > ${byId[l.to].title}`);
  assert.deepEqual([...links].sort(), [...EXPECTED].sort());
  for (const l of correction.links) {
    const label = `${l.from}>${l.to}`;
    assert.ok(EATER_ROLES[l.interactionType].includes(byId[l.to].trophicRole), label);
    if (l.interactionType === 'predation') {
      assert.ok(!['producteur', 'matiere'].includes(byId[l.from].trophicRole), label);
    }
  }
});

test('chaque flèche porte sa source et le numéro de sa relation en base', () => {
  // Une relation posée par une migration de ce dépôt n'a pas de numéro connu d'avance : elle nomme
  // sa migration.
  const ids = correction.links.map((l) => l.interactionId).filter((id) => id !== null);
  assert.equal(new Set(ids).size, ids.length);
  for (const l of correction.links) {
    assert.ok(l.interactionId === null ? l.migration > 0 : Number.isInteger(l.interactionId));
    assert.ok(l.source.length > 20, `${l.from}>${l.to}`);
    assert.doesNotMatch(l.source, /à compléter/i);
  }
});

test('rôles : une plante et la matière morte ne mangent personne, les autres mangent', () => {
  const eaters = new Set(correction.links.map((l) => l.to));
  const roles = new Set(deck.cards.map((c) => c.trophicRole));
  for (const role of ['producteur', 'consommateur', 'detritivore', 'decomposeur', 'matiere']) {
    assert.ok(roles.has(role), role);
  }
  for (const card of deck.cards) {
    const eats = !['producteur', 'matiere'].includes(card.trophicRole);
    assert.equal(eaters.has(card.id), eats, card.title);
  }
});

test('degrés et cumul par lot recalculés = expected', () => {
  const { expected } = correction;
  const count = (key, id) => correction.links.filter((l) => l[key] === id).length;
  for (const { id } of deck.cards) {
    assert.equal(expected.outDegree[id], count('from', id), id);
    assert.equal(expected.inDegree[id], count('to', id), id);
  }
  for (const { number } of deck.lots) {
    const n = correction.links.filter(
      (l) => byId[l.from].lot <= number && byId[l.to].lot <= number,
    ).length;
    assert.equal(expected.cumulativeByLot[number], n, `lot ${number}`);
  }
});

test('disposition de la correction : chaque carte dans la colonne de sa bande', () => {
  const order = [...deck.guideBands].sort((a, b) => a.order - b.order).map((b) => b.id);
  const width = 100 / order.length;
  for (const card of deck.cards) {
    const center = correction.officialLayout.cards[card.id].x + CARD_W_PCT / 2;
    assert.equal(order[Math.floor(center / width)], card.guideBand, card.title);
  }
});

test('un piège « raccourci » saute bien une étape de la correction', () => {
  const next = (id) => correction.links.filter((l) => l.from === id).map((l) => l.to);
  for (const [key, trap] of Object.entries(hints.traps)) {
    if (trap.category !== 'raccourci') continue;
    const [from, to] = key.split('>');
    const reachable = next(from).some((a) => next(a).includes(to));
    assert.ok(reachable, key);
  }
});

test('flèche à l’envers : le message rappelle le sens, sans gronder', () => {
  const result = classifyLink(getFresqueDeckModel(DECK_ID), 'c02', 'c01');
  assert.equal(result.category, 'inversee');
  assert.match(hints.feedback.inversee, /mangé.*celui qui mange/);
});

test('images : fichiers à jour avec les textes, aucun orphelin, aucune ressource externe', () => {
  const expected = buildCards();
  const onDisk = fs.readdirSync(path.join(DIR, 'cards')).sort();
  assert.deepEqual(onDisk, Object.keys(expected).sort());
  for (const name of onDisk) {
    const svg = fs.readFileSync(path.join(DIR, 'cards', name), 'utf8');
    assert.equal(svg, expected[name], `${name} : relancer generer_cartes_jardin.js`);
    assert.doesNotMatch(svg, /<image|<script|href=|url\((?!#)/, name);
  }
});

test('textes : pas de reproche, pas de finalisme, pas d’invitation à cueillir ou goûter', () => {
  for (const text of studentTexts()) {
    assert.doesNotMatch(text, /(^|[^\p{L}])(faux|fausse|erreur|nuisible|méchant)/iu, text);
    assert.doesNotMatch(text, /!|\p{Extended_Pictographic}/u, text);
    assert.doesNotMatch(text, /\b(Bravo|Excellent|Super)\b(?!-)/, text);
    assert.doesNotMatch(text, /(^|[.!?] )(Cueille|Goûte|Ramasse|Attrape)/, text);
  }
  assert.ok(deck.rules.some((r) => /on ne cueille pas, on ne touche pas, on ne goûte pas/.test(r)));
});

test('phrases courtes au verso des cartes (22 mots au plus)', () => {
  for (const card of deck.cards) {
    for (const phrase of card.text) {
      const words = phrase.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
      assert.ok(words <= 22, `${card.title} : ${words} mots — ${phrase}`);
    }
  }
});

test('crédit neutre : contenu original, aucune marque écrite en dur', () => {
  assert.match(deck.attribution.creditLine, /originaux de l’établissement/);
  const { schema, ...shown } = deck;
  void schema;
  for (const text of [JSON.stringify(shown), ...studentTexts()]) {
    assert.ok(!/for[eê]t\s?map|lyautey/i.test(text), text.slice(0, 80));
  }
});
