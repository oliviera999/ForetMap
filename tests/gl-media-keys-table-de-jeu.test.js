'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { auditGlMediaKeys, TABLE_DE_JEU_IMAGE_KEYS } = require('../lib/glMediaKeysAudit');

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

test('audit médias GL — 33 clés de table, sans les clés jamais appelées', () => {
  const slugs = TABLE_DE_JEU_IMAGE_KEYS.map((row) => row.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const unused of [
    'icone_oiseau',
    'icone_seuil',
    'icone_gemme',
    'icone_plume',
    'plaque_laiton',
  ]) {
    assert.ok(!slugs.includes(unused), `${unused} n'est appelée nulle part`);
  }
});
