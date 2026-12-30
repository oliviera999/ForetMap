'use strict';

// Corrections visuelles G&L, étape 11 : le dessin d'une mascotte est centré dans ses médaillons.
require('./helpers/setup');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const sharp = require('sharp');
const { getAbsolutePath, ensureDir } = require('../lib/uploads');
const {
  cadrerDessinDeMascotte,
  mesurerCadreDeMascotte,
} = require('../lib/visitMascotPackThumbnail');
const { packs } = require('./fixtures/gl-mascottes-cadres-2026-12-24.json');

/** Image RGBA transparente, avec des rectangles `[gauche, haut, droite, bas]` d'opacité donnée. */
function dessiner(width, height, rectangles) {
  const data = new Uint8Array(width * height * 4);
  for (const [[x0, y0, x1, y1], alpha] of rectangles) {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) data[(y * width + x) * 4 + 3] = alpha;
    }
  }
  return { data, info: { width, height, channels: 4 } };
}

const milieu = ({ x, y, cote }) => [x + cote / 2, y + cote / 2];

test('les 17 packs publiés : dessin centré à 2 % près, entier comme en buste', () => {
  assert.equal(packs.length, 17);
  for (const { pack, type, image, dessin, haut } of packs) {
    const [gauche, sommet, droite, bas] = dessin;
    const [hautGauche, hautDroite, coupe] = haut;
    const { entier, buste } = cadrerDessinDeMascotte(
      dessiner(...image, [
        [[hautGauche, sommet, hautDroite, coupe], 255],
        [[gauche, coupe, droite, bas], 255],
      ]),
      type,
    );
    const proche = (a, b, cote, quoi) =>
      assert.ok(Math.abs(a - b) <= 0.02 * cote, `${pack}, ${quoi} : ${a} pour ${b}`);

    const [cx, cy] = milieu(entier);
    proche(cx, (gauche + droite) / 2, entier.cote, 'entier, en largeur');
    proche(cy, (sommet + bas) / 2, entier.cote, 'entier, en hauteur');
    assert.ok(entier.x <= gauche && entier.x + entier.cote >= droite, `${pack} tient en largeur`);
    assert.ok(entier.y <= sommet && entier.y + entier.cote >= bas, `${pack} tient en hauteur`);

    const part = type === 'unicorn' ? 0.72 : 0.74;
    proche(buste.cote, part * (bas - sommet), buste.cote, 'côté du buste');
    proche(milieu(buste)[0], (hautGauche + hautDroite) / 2, buste.cote, 'buste, en largeur');
    proche(sommet - buste.y, 0.05 * buste.cote, buste.cote, 'marge au-dessus');
  }
});

test('un voile à peine visible ne compte pas ; une image vide n’a pas de cadre', () => {
  const fond = [[0, 0, 100, 100], 20];
  const cadre = cadrerDessinDeMascotte(dessiner(100, 100, [fond, [[40, 20, 60, 80], 21]]), 'gnome');
  assert.deepEqual(milieu(cadre.entier), [50, 50]);
  assert.equal(cadre.entier.cote, 66);
  // Le rectangle du personnage lui-même : le plateau y accorde la taille et les pieds du pion.
  assert.deepEqual(cadre.dessin, { x: 40, y: 20, l: 20, h: 60 });
  assert.equal(cadrerDessinDeMascotte(dessiner(100, 100, [fond])), null);
});

test('mesurerCadreDeMascotte : lit l’image du pack, la remesure quand elle change, se tait sinon', async () => {
  const id = randomUUID();
  const url = `/api/visit/mascot-packs/${id}/assets/idle_0.png`;
  const fichier = getAbsolutePath(`visit_mascot_packs/${id}/idle_0.png`);
  assert.equal(await mesurerCadreDeMascotte(url, 'gnome'), null, 'image absente');
  assert.equal(await mesurerCadreDeMascotte('https://ailleurs.example/a.png'), null);
  assert.equal(await mesurerCadreDeMascotte(null), null);

  ensureDir(path.dirname(fichier));
  const ecrire = async (rectangle, date) => {
    const { data, info } = dessiner(100, 100, [[rectangle, 255]]);
    await sharp(Buffer.from(data), { raw: info }).png().toFile(fichier);
    fs.utimesSync(fichier, date, date);
  };
  try {
    await ecrire([10, 20, 30, 80], 1_700_000_000);
    const avant = await mesurerCadreDeMascotte(url, 'gnome');
    assert.deepEqual(milieu(avant.entier), [20, 50]);
    assert.equal(await mesurerCadreDeMascotte(url, 'gnome'), avant, 'une seule mesure');
    await ecrire([60, 20, 80, 80], 1_700_000_100);
    assert.deepEqual(milieu((await mesurerCadreDeMascotte(url, 'gnome')).entier), [70, 50]);
  } finally {
    fs.rmSync(path.dirname(fichier), { recursive: true, force: true });
  }
});
