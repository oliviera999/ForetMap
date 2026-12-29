'use strict';

/**
 * Noyau commun des deux carnets (`lib/shared/journalCore.js`), et l'écart voulu entre les deux
 * extracteurs d'encarts : ForêtMap lit aussi l'ancien format G&L, pas l'inverse.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../lib/shared/journalCore');
const fm = require('../lib/fmUserJournal');
const gl = require('../lib/glPlayerJournal');

/** Réponse Express minimale : retient le code et le corps. */
function fakeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('truncatePlainText : balises et entités retirées, coupe en points de code', () => {
  assert.equal(
    core.truncatePlainText('<p>Un&nbsp;chêne &amp; un  hêtre</p>'),
    'Un chêne & un hêtre',
  );
  assert.equal(core.truncatePlainText('  <br> '), null);
  assert.equal(core.truncatePlainText(null), null);
  assert.equal(core.truncatePlainText('🌱🌱🌱🌱', 2), '🌱🌱…');
  assert.equal([...core.truncatePlainText('a'.repeat(300))].length, 161);
  assert.equal([...core.truncatePlainText('a'.repeat(300), -1)].length, 161);
});

test('journalExcerpt : texte écrit seul, sans signes de mise en forme, coupé', () => {
  const body =
    '## Ma mare\n\nVu **trois** têtards &amp; un [triton](https://ex.org/t).\n\n' +
    '<img src="/uploads/a.jpg" alt="a > b" />\n\n![x](/uploads/b.jpg)\n\n' +
    '<aside class="gl-journal-embed" data-gl-ref="SP1"></aside>';
  assert.equal(core.journalExcerpt(body, 400), 'Ma mare Vu trois têtards & un triton.');
  assert.equal(core.journalExcerpt(body, 7), 'Ma mare…');
  assert.equal(core.journalExcerpt('![x](/uploads/b.jpg)', 400), '');
  assert.equal(core.journalExcerpt(null, 400), '');
});

test('pickImageUrl : première adresse affichable', () => {
  assert.equal(
    core.pickImageUrl(null, ' ', 'data:image/png;base64,x', '/uploads/a.jpg'),
    '/uploads/a.jpg',
  );
  assert.equal(core.pickImageUrl('HTTPS://ex.org/a.jpg', '/uploads/b.jpg'), 'HTTPS://ex.org/a.jpg');
  assert.equal(core.pickImageUrl('uploads/a.jpg'), null);
});

test('makeEmbedCard : null sans titre, champs absents normalisés', () => {
  assert.equal(core.makeEmbedCard({ title: '  ' }), null);
  assert.deepEqual(core.makeEmbedCard({ title: ' Chêne ', excerpt: '' }), {
    title: 'Chêne',
    label: '',
    imageUrl: null,
    excerpt: null,
  });
});

test('extracteurs : ForêtMap lit les deux formats, G&L seulement le sien', () => {
  const neutre = '<aside class="journal-embed" data-embed-type="Glossary" data-ref=" G1 "></aside>';
  const ancien =
    '<aside class="gl-journal-embed" data-gl-embed-type="species" data-gl-ref="SP1"></aside>';
  assert.deepEqual(fm.extractJournalEmbeds(neutre + ancien), [
    { type: 'glossary', ref: 'G1' },
    { type: 'species', ref: 'SP1' },
  ]);
  assert.deepEqual(gl.extractJournalEmbeds(neutre + ancien), [{ type: 'species', ref: 'SP1' }]);
  // Attributs neutres sur une balise G&L : ignorés par G&L, prioritaires pour ForêtMap.
  const mixte =
    '<aside class="gl-journal-embed" data-gl-embed-type="spell" data-gl-ref="S1" data-embed-type="plant" data-ref="7"></aside>';
  assert.deepEqual(fm.extractJournalEmbeds(mixte), [{ type: 'plant', ref: '7' }]);
  assert.deepEqual(gl.extractJournalEmbeds(mixte), [{ type: 'spell', ref: 'S1' }]);
  // Deux appels de suite rendent la même chose (pas de position gardée entre deux lectures).
  assert.deepEqual(fm.extractJournalEmbeds(mixte), fm.extractJournalEmbeds(mixte));
  assert.deepEqual(fm.extractJournalEmbeds('<aside class="journal-embed"></aside>'), []);
});

test('normalizeArticleTitle : 255 points de code au plus, null si vide', () => {
  assert.equal(core.normalizeArticleTitle('  '), null);
  assert.equal(core.normalizeArticleTitle(undefined), null);
  assert.equal([...core.normalizeArticleTitle('🌱'.repeat(300))].length, 255);
  assert.equal(fm.normalizeArticleTitle, core.normalizeArticleTitle);
  assert.equal(gl.normalizeArticleTitle, core.normalizeArticleTitle);
});

test('parseArticleId : 400 sur un identifiant non numérique', () => {
  const ok = fakeRes();
  assert.equal(core.parseArticleId({ params: { articleId: '12' } }, ok), 12);
  assert.equal(ok.body, undefined);
  const ko = fakeRes();
  assert.equal(core.parseArticleId({ params: { articleId: 'abc' } }, ko), null);
  assert.equal(ko.statusCode, 400);
  assert.deepEqual(ko.body, { error: 'Identifiant d’article invalide' });
});

test('parsePinned : booléens stricts seulement', () => {
  for (const pinned of [true, false]) {
    const res = fakeRes();
    assert.equal(core.parsePinned({ body: { pinned } }, res), pinned);
    assert.equal(res.body, undefined);
  }
  for (const body of [undefined, {}, { pinned: 1 }, { pinned: 'true' }, { pinned: null }]) {
    const res = fakeRes();
    assert.equal(core.parsePinned({ body }, res), null);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { error: 'Le champ « pinned » doit être un booléen' });
  }
});

// --- Texte réellement écrit (« +1 regard du loin » de G&L, badge « Plume verte » de ForêtMap) ---

const IMG = '<img src="/uploads/gl-player-journal/1/2.jpg" alt="Mon dessin de la mare" />';
const ENCART =
  '<aside class="gl-journal-embed" data-gl-embed-type="species" data-gl-ref="SP1"></aside>';

test('countWrittenJournalChars : seul le texte de l’élève compte', () => {
  const n = core.countWrittenJournalChars;
  for (const vide of [
    null,
    undefined,
    '',
    ' \n\t ',
    IMG,
    ENCART,
    `\n\n${ENCART}\n\n\n\n${IMG}\n\n`,
    '<aside class="journal-embed" data-embed-type="plant" data-ref="7">\n<b>Mésange</b> bleue\n</aside>',
    '![Une très longue légende d’image](/api/user-journal/assets/12/file "titre")',
    '![a](https://ex.org/photo_(1).png)',
    '[![vignette](/uploads/a.jpg)](https://ex.org)',
    'https://exemple.org/une/adresse/collee/telle/quelle',
    '<https://exemple.org/adresse>',
    '<!-- un commentaire invisible -->',
    `<img src="/uploads/a.jpg" alt="l'eau > la mare" data-gl-frame='{"w":50}' loading="lazy" />`,
    '&nbsp;&nbsp;&nbsp;',
  ]) {
    assert.equal(n(vide), 0, String(vide));
  }
  assert.equal(n('  Un tétard.  '), 10);
  assert.equal(n('🌱🌱'), 2, 'points de code');
  assert.equal(n('<p>Deux <strong>mots</strong></p>'), 9);
  assert.equal(n('[la mare](https://ex.org/une/longue/adresse)'), 7, 'libellé du lien gardé');
  assert.equal(n('Avant.\n\n' + ENCART + '\n\nAprès.'), 13, 'blancs contigus : un seul');
  assert.equal(n('Avant ' + IMG + ' après'), 11);
  assert.equal(n('sel &amp; eau'), 9);
});

test('countWrittenJournalChars : ne mange pas un texte qui ressemble à du code', () => {
  const n = core.countWrittenJournalChars;
  assert.equal(n('3 < 5 et 7 > 2'), 14);
  assert.equal(n('Super ! [voir page 3] (et 4)'), 28);
  // Encart mal refermé : le texte écrit autour reste compté.
  assert.equal(n('<aside class="journal-embed">Bonjour'), 7);
  assert.equal(n(`un${ENCART}deux${ENCART}trois`), 11, 'texte entre deux encarts gardé');
});

test('countWrittenJournalChars : temps linéaire sur un texte piégé', () => {
  for (const motif of [
    '<a',
    '<a "',
    `<a "'"`,
    '<aside ',
    '<!--',
    '![a](',
    '![',
    '[',
    '&a',
    '</aside ',
    '((',
    '![a]((x)',
  ]) {
    const debut = process.hrtime.bigint();
    core.countWrittenJournalChars(motif.repeat(200000));
    const ms = Number(process.hrtime.bigint() - debut) / 1e6;
    assert.ok(ms < 1500, `${motif} : ${Math.round(ms)} ms`);
  }
  // Répétitions de groupe : jamais d'épuisement de la pile du moteur d'expressions.
  for (const piege of [`<a ${'""'.repeat(3e6)}`, `![x](${'()'.repeat(3e6)}`]) {
    assert.doesNotThrow(() => core.countWrittenJournalChars(piege));
  }
});

// --- Encarts : seuls les nouveaux sont contrôlés ---

test('newJournalEmbeds : retire ceux de la version enregistrée, au nombre près', () => {
  const a = { type: 'plant', ref: '7' };
  const b = { type: 'glossary', ref: 'G1' };
  assert.deepEqual(core.newJournalEmbeds([a, b], []), [a, b]);
  assert.deepEqual(core.newJournalEmbeds([a, b], [b, a]), []);
  assert.deepEqual(core.newJournalEmbeds([a], [a, a]), [], 'moins qu’avant');
  assert.deepEqual(core.newJournalEmbeds([a, a, b], [a]), [a, b], 'un exemplaire de plus');
  assert.deepEqual(core.newJournalEmbeds([{ type: 'plant', ref: 'G1' }], [b]), [
    { type: 'plant', ref: 'G1' },
  ]);
});

test('checkNewJournalEmbeds : refus au premier encart nouveau fautif', async () => {
  const vus = [];
  const checkEmbed = async (embed) => {
    vus.push(embed.ref);
    if (embed.ref === 'absent') return { error: 'introuvable', missing: true };
    if (embed.ref === 'mal') return { error: 'invalide' };
    return { ok: true };
  };
  const e = (ref) => ({ type: 'plant', ref });
  const run = (refs, options) => core.checkNewJournalEmbeds(refs.map(e), checkEmbed, options);
  assert.deepEqual(await run(['bon']), { ok: true });
  assert.deepEqual(await run(['bon', 'absent']), { error: 'introuvable' });
  vus.length = 0;
  assert.deepEqual(await run(['absent', 'mal'], { previousEmbeds: [e('mal'), e('absent')] }), {
    ok: true,
  });
  assert.deepEqual(vus, [], 'encart déjà enregistré : aucun contrôle');
  assert.deepEqual(await run(['absent'], { tolerateMissing: true }), { ok: true });
  assert.deepEqual(await run(['absent', 'mal'], { tolerateMissing: true }), { error: 'invalide' });
});
