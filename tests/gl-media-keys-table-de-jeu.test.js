'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  auditGlMediaKeys,
  INTRO_IMAGE_KEYS,
  TABLE_DE_JEU_IMAGE_KEYS,
} = require('../lib/glMediaKeysAudit');
const { loadDefaultIntroConfig } = require('../lib/glIntro');
const { deriveMediaStableKey } = require('../lib/glAssetManifest');

const IMAGE_ENTRY = { relativePath: 'media-library/image/2026/12/x.png', app: 'gl' };

function audit(index) {
  return auditGlMediaKeys(index, { resolvePlateauBoardSlug: () => null });
}

test('audit médias GL — table de jeu et « Mon sac » absents : facultatifs, jamais requis', () => {
  const report = audit({});
  const optionalSlugs = new Set(report.optionalMissing.map((row) => row.slug));
  for (const { slug } of TABLE_DE_JEU_IMAGE_KEYS) {
    assert.ok(optionalSlugs.has(slug), `${slug} doit être signalé comme facultatif absent`);
  }
  assert.ok(optionalSlugs.has('plateau-4_fond'));
  const requiredSlugs = new Set(report.missing.map((row) => row.slug));
  assert.ok(!requiredSlugs.has('table_bois'));
  assert.ok(!requiredSlugs.has('plateau-4_fond'));
});

test('audit médias GL — une image de la table présente est branchée', () => {
  const report = audit({ table_bois: IMAGE_ENTRY, sac_licorne_ouvert: IMAGE_ENTRY });
  const okSlugs = report.ok.map((row) => row.slug);
  assert.ok(okSlugs.includes('table_bois'));
  assert.ok(okSlugs.includes('sac_licorne_ouvert'));
  assert.ok(!report.unwired.includes('table_bois'));
  assert.equal(
    report.ok.find((row) => row.slug === 'table_bois').ref,
    'GL_table_bois',
    'la référence affichée est le nom de fichier à téléverser',
  );
});

test('audit médias GL — clés de table sans doublon, sans les clés jamais appelées', () => {
  const slugs = TABLE_DE_JEU_IMAGE_KEYS.map((row) => row.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const unused of [
    'icone_oiseau',
    'icone_seuil',
    'icone_lumiere',
    'pierre_vierge',
    'gemme_verre',
    'veillee_toile',
  ]) {
    assert.ok(!slugs.includes(unused), `${unused} n'est appelée nulle part`);
  }
});

test('audit médias GL — les images requises de l’intro sont celles que l’intro montre', () => {
  // `intro_02_le-copiste` montrait son visage (garde-fou 14) : retirée le 30/12/2026.
  const montrees = new Set(
    loadDefaultIntroConfig().scenes.map((scene) => deriveMediaStableKey(scene.imageKey)),
  );
  assert.deepEqual([...INTRO_IMAGE_KEYS].sort(), [...montrees].sort());
  const requises = audit({}).missing.map((row) => row.slug);
  assert.ok(requises.includes('intro_01_la-boite'));
  assert.ok(!requises.includes('intro_02_le-copiste'));
});

/** Les noms d'origine sous lesquels la médiathèque de prod porte les musiques (30/12/2026). */
const MUSIQUES_DE_PROD = [
  ...['jungle', 'jungle (1)', 'savane', 'savane (1)', 'desert', 'desert (2)'],
  ...['mediterranee (1)', 'mediterranee (2)', 'foret caducifolie', 'foret caducifolie (2)'],
  ...['landes', 'landes (2)', 'taiga', 'taiga (2)', 'toundra jour', 'toundra jour (2)'],
  ...['toundra nuit', 'toundra nuit (2)'],
];
const son = (cle) => [cle, { relativePath: `media-library/audio/2026/06/${cle}.mp3` }];
const musiques = (rows) => rows.filter((row) => row.category === 'audio-plateau');

test('audit médias GL — les musiques sous leur nom d’origine sont reconnues, aucune ne manque', () => {
  const report = audit(Object.fromEntries(MUSIQUES_DE_PROD.map(son)));
  assert.deepEqual(musiques(report.missing), []);
  assert.deepEqual(
    musiques(report.ok)
      .map((row) => row.slug)
      .sort(),
    [...MUSIQUES_DE_PROD].sort(),
  );
  assert.deepEqual(report.unwired, []);
});

test('audit médias GL — un milieu sans aucune musique est signalé, lui seul', () => {
  // Une image homonyme n'est pas une musique.
  const index = Object.fromEntries(MUSIQUES_DE_PROD.map(son));
  delete index['landes (2)'];
  index.landes = IMAGE_ENTRY;
  assert.deepEqual(
    musiques(audit(index).missing).map(({ ref, slug }) => ({ ref, slug })),
    [{ ref: 'monde 3, landes', slug: 'plateau-3_landes' }],
  );
  assert.equal(musiques(audit({}).missing).length, 9, 'les neuf milieux du voyage');
});
