'use strict';

/** Vignettes des fiches pour le réseau trophique (transfert T3, audit du 29/12/2026). */

const test = require('node:test');
const assert = require('node:assert');
const { plantPhotoThumbUrl, plantThumb, loadPlantThumbs } = require('../lib/biodiv/plantThumbs');

test('plantPhotoThumbUrl : une vignette par source connue, jamais l’original', () => {
  for (const [source, attendu] of [
    ['/uploads/plants/3/photo.png', '/uploads/plants/3/photo.thumb.jpg'],
    [
      'https://upload.wikimedia.org/wikipedia/commons/3/32/Merle.svg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Merle.svg/120px-Merle.svg.png',
    ],
    [
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Merle.jpg/800px-Merle.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Merle.jpg/120px-Merle.jpg',
    ],
    [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Merle%20noir.jpg',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Merle%20noir.jpg?width=120',
    ],
    [
      'https://commons.wikimedia.org/wiki/File:Merle.jpg',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Merle.jpg?width=120',
    ],
    [
      'https://inaturalist-open-data.s3.amazonaws.com/photos/12/original.jpeg',
      'https://inaturalist-open-data.s3.amazonaws.com/photos/12/small.jpeg',
    ],
    ['https://exemple.invalid/merle.jpg', null],
    ['https://commons.wikimedia.org/wiki/Category:Turdus', null],
    ['/uploads/autre/merle.jpg', null],
    ['', null],
    [null, null],
  ]) {
    assert.strictEqual(plantPhotoThumbUrl(source), attendu, String(source));
  }
});

test('plantThumb : `photo` avant `photo_species`, validée, première vignette utilisable', () => {
  const photo = (kind, url, plus = {}) => ({ kind, url, confirmed: true, ...plus });
  const choisie = plantThumb([
    photo('photo_leaf', '/uploads/plants/1/feuille.jpg'),
    photo('photo_species', '/uploads/plants/1/espece.jpg', { credit: 'Anne' }),
    photo('photo', 'https://exemple.invalid/sans-vignette.jpg'),
    photo('photo', '/uploads/plants/1/proposee.jpg', { confirmed: false }),
  ]);
  assert.deepStrictEqual(choisie, {
    photo: '/uploads/plants/1/espece.thumb.jpg',
    credit: 'Anne',
  });
  assert.strictEqual(plantThumb([photo('photo_leaf', '/uploads/plants/1/f.jpg')]), null);
  assert.strictEqual(plantThumb([]), null);
});

test('loadPlantThumbs : deux requêtes pour toutes les fiches ; colonnes seules lues en repli', async () => {
  const requetes = [];
  const dbx = {
    queryAll: async (sql, params) => {
      requetes.push(params);
      return /FROM plant_photos/.test(sql)
        ? [{ plant_id: 1, kind: 'photo', url: '/uploads/plants/1/a.jpg', confirmed: 1 }]
        : [
            { id: 1, photo: '/uploads/plants/1/a.jpg' },
            { id: 2, photo: '/uploads/plants/2/b.jpg', photo_credit: 'Anne', photo_licence: 'CC0' },
            { id: 3 },
          ];
    },
  };
  const vignettes = await loadPlantThumbs([1, 2, 3, 2, null, 1], dbx);
  assert.deepStrictEqual(requetes, [
    [1, 2, 3],
    [1, 2, 3],
  ]);
  assert.deepStrictEqual(
    [...vignettes],
    [
      [1, { photo: '/uploads/plants/1/a.thumb.jpg', credit: null }],
      [2, { photo: '/uploads/plants/2/b.thumb.jpg', credit: 'Anne · CC0' }],
    ],
  );
  assert.strictEqual((await loadPlantThumbs([], dbx)).size, 0);
  assert.strictEqual(requetes.length, 2, 'réseau vide : aucune requête');
});
