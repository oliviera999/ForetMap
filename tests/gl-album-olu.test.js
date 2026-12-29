'use strict';

// L'album d'Olu (`DEC-198`, `DEC-199`) : quelles pages sont ouvertes. Fonctions pures.
require('./helpers/setup');
const { test } = require('node:test');
const assert = require('node:assert');
const {
  ALBUM_SIGNATURE_MAX,
  ALBUM_TEXTE_MAX,
  calculerAlbum,
  estAlbumValide,
  lireDepot,
  lireDernierePage,
  pagesDeLAlbum,
  sansAlbum,
} = require('../lib/glAlbumOlu');
const {
  CLES_DU_SERVEUR,
  OVERRIDABLE_KEYS,
  parseOverrides,
  resolveTenirSettings,
  validateOverrides,
} = require('../lib/glTenir');
const { surchargesDuProf } = require('../lib/glEscalier');

const album = (parties) => calculerAlbum({ pages: pagesDeLAlbum(), parties });
const numeros = (parties) => album(parties).pages.map((p) => p.page);
const partie = (plateau, extra = {}) => ({ gameId: plateau, plateau, terminee: false, ...extra });
const mise = (texte, at) => ({ texte, signature: 'La 6e A', at });

test('aucune partie, une partie en cours : aucune page', () => {
  assert.deepStrictEqual(album([]), { pages: [], dernierePageGameId: null });
  assert.deepStrictEqual(calculerAlbum(), { pages: [], dernierePageGameId: null });
  assert.deepStrictEqual(numeros([partie(1)]), []);
});

test('une partie terminée ouvre la page de son monde, et elle seule', () => {
  const vue = album([partie(1, { terminee: true }), partie(2)]);
  assert.deepStrictEqual(vue.pages, [pagesDeLAlbum()[0]]);
  assert.strictEqual(vue.dernierePageGameId, null);
  assert.doesNotMatch(JSON.stringify(vue), /dernière page|fennec|GL_olu_portrait_p2/);
});

test('deux parties d’un même monde : une seule finie suffit, dans les deux ordres', () => {
  const finie = partie(1, { gameId: 1, terminee: true });
  const autre = partie(1, { gameId: 2 });
  assert.deepStrictEqual(numeros([finie, autre]), [1]);
  assert.deepStrictEqual(numeros([autre, finie]), [1]);
  assert.deepStrictEqual(numeros([finie, { ...autre, terminee: true }]), [1]);
});

test('mondes sautés : seules les pages des mondes finis, dans l’ordre de l’album', () => {
  assert.deepStrictEqual(
    numeros([partie(4, { terminee: true }), partie(2, { terminee: true }), partie(3)]),
    [2, 4],
  );
});

test('la dernière page attend le double fond du quatrième monde', () => {
  assert.deepStrictEqual(numeros([partie(4, { terminee: true })]), [4]);
  // Un double fond noté sur un autre monde ne compte pas.
  assert.deepStrictEqual(numeros([partie(1, { terminee: true, doubleFondOuvert: true })]), [1]);

  const vue = album([partie(4, { gameId: 9, terminee: true, doubleFondOuvert: true })]);
  assert.deepStrictEqual(
    vue.pages.map((p) => p.page),
    [4, 5],
  );
  assert.strictEqual(vue.dernierePageGameId, 9);
  const vide = vue.pages[1];
  assert.strictEqual(vide.olu, pagesDeLAlbum()[4].olu);
  assert.strictEqual(vide.classe, null);
  assert.ok(!('suite' in vide), 'la suite attend le texte de la classe');
});

test('dernière page remplie : le dépôt le plus récent de la classe, effacement compris', () => {
  const p4 = (gameId, dernierePage) =>
    partie(4, { gameId, terminee: true, doubleFondOuvert: true, dernierePage });
  const ancien = p4(8, mise('Ancien', '2027-06-01T08:00:00.000Z'));
  const recent = p4(7, mise('Récent', '2027-06-02T08:00:00.000Z'));
  const jamais = p4(9, null);
  for (const parties of [
    [ancien, recent, jamais],
    [jamais, recent, ancien],
  ]) {
    const vue = album(parties);
    const page = vue.pages.find((p) => p.page === 5);
    assert.strictEqual(vue.dernierePageGameId, 7);
    assert.strictEqual(page.classe, 'Récent');
    assert.strictEqual(page.signature, 'La 6e A');
    assert.strictEqual(page.at, '2027-06-02T08:00:00.000Z');
    assert.strictEqual(page.suite, pagesDeLAlbum()[4].suite);
  }
  // Effacée dans la partie qui la portait : l'ancien texte de l'autre partie ne revient pas.
  const efface = p4(7, { texte: '', signature: '', at: '2027-06-03T08:00:00.000Z' });
  assert.strictEqual(album([ancien, efface]).pages.find((p) => p.page === 5).classe, null);
});

test('dépôt du prof : longueurs en caractères, texte brut, vide pour effacer', () => {
  const ok = lireDepot({ texte: '  Un dessin.\r\nEt un mot.\u0007 ', signature: ' La  6e A ' });
  assert.deepStrictEqual(ok.value, { texte: 'Un dessin.\nEt un mot.', signature: 'La 6e A' });
  assert.ok(
    lireDepot({ texte: '🌲'.repeat(ALBUM_TEXTE_MAX), signature: 'é'.repeat(ALBUM_SIGNATURE_MAX) })
      .value,
  );
  assert.match(lireDepot({ texte: 'a'.repeat(281), signature: 'x' }).error, /trop long/);
  assert.match(lireDepot({ texte: 'a', signature: 'x'.repeat(61) }).error, /trop longue/);
  assert.match(lireDepot({ texte: 'a', signature: '  ' }).error, /signature requise/);
  assert.match(lireDepot({ texte: 'a' }).error, /signature requise/);
  for (const texte of [undefined, null, 3, ['a'], {}]) assert.ok(lireDepot({ texte }).error);
  assert.deepStrictEqual(lireDepot({ texte: ' \n ', signature: 'La 6e A' }).value, {
    texte: '',
    signature: '',
  });
});

test('la clé album : du serveur seul, gardée par toutes les réécritures, jamais un réglage', () => {
  const valeur = mise('Bravo Olu', '2027-06-02T08:00:00.000Z');
  assert.ok(OVERRIDABLE_KEYS.includes('album') && CLES_DU_SERVEUR.includes('album'));
  assert.match(validateOverrides({ album: valeur }).error, /Surcharge inconnue : album/);

  const brut = JSON.stringify({ surface: 'tablette', album: valeur });
  assert.deepStrictEqual(parseOverrides(brut).album, valeur);
  assert.deepStrictEqual(lireDernierePage(brut), valeur);
  assert.deepStrictEqual(
    surchargesDuProf(
      { vent: false, album: mise('x', valeur.at) },
      { actuelles: { album: valeur } },
    ),
    { vent: false, album: valeur },
  );
  const resolus = resolveTenirSettings(null, {
    tenir_profil: 'complet',
    tenir_overrides_json: brut,
  });
  assert.ok(!('album' in resolus) && !('album' in resolus.overrides));
  assert.deepStrictEqual(JSON.parse(sansAlbum(brut)), { surface: 'tablette' });
  assert.strictEqual(sansAlbum(null), null);

  for (const invalide of [
    null,
    [],
    'Bravo',
    { texte: 'a', signature: 'b' },
    { ...valeur, at: 'hier' },
    { ...valeur, texte: 'a'.repeat(281) },
    { ...valeur, signature: 'a'.repeat(61) },
  ]) {
    assert.strictEqual(estAlbumValide(invalide), false, JSON.stringify(invalide));
    assert.strictEqual(lireDernierePage({ album: invalide }), null);
  }
  assert.strictEqual(lireDernierePage('{illisible'), null);
  assert.strictEqual(lireDernierePage(null), null);
});
