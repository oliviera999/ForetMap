'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const AdmZip = require('adm-zip');
const { extractZipEntries } = require('../lib/contentLibraryBulk');

test('extractZipEntries refuse les basenames dupliqués dans des dossiers différents', () => {
  const zip = new AdmZip();
  zip.addFile('a/glossaire.xlsx', Buffer.from('premier'));
  zip.addFile('b/glossaire.xlsx', Buffer.from('second'));

  assert.throws(
    () => extractZipEntries(zip.toBuffer()),
    /Archive ZIP ambiguë : plusieurs fichiers portent le nom glossaire\.xlsx/,
  );
});

/** Réécrit la taille décompressée déclarée de chaque entrée du répertoire central. */
function forgeDeclaredSizes(buffer, size) {
  const out = Buffer.from(buffer);
  for (let i = 0; i <= out.length - 46; i += 1) {
    if (out.readUInt32LE(i) === 0x02014b50) out.writeUInt32LE(size, i + 24);
  }
  return out;
}

/** Compte les décompressions faites pendant `fn`. */
function countInflations(t, fn) {
  const zlib = require('node:zlib');
  const spy = t.mock.method(zlib, 'inflateRawSync');
  fn();
  return spy.mock.callCount();
}

test('AP9 — extractZipEntries refuse une bombe ZIP sans rien décompresser', (t) => {
  const zip = new AdmZip();
  zip.addFile('a.xlsx', Buffer.alloc(4096));
  zip.addFile('b.xlsx', Buffer.alloc(4096));
  const forged = forgeDeclaredSizes(zip.toBuffer(), 0x7fffffff);
  const inflations = countInflations(t, () => {
    assert.throws(
      () => extractZipEntries(forged),
      (err) => err.status === 400 && /décompressée trop importante/.test(err.message),
    );
  });
  assert.equal(inflations, 0);
});

test('AP9 — extractZipEntries refuse un en-tête qui ment sur la taille', () => {
  const zip = new AdmZip();
  zip.addFile('a.xlsx', Buffer.alloc(4096));
  for (const lie of [10, 5000]) {
    assert.throws(
      () => extractZipEntries(forgeDeclaredSizes(zip.toBuffer(), lie)),
      (err) => err.status === 400 && /Archive ZIP illisible/.test(err.message),
      `taille annoncée ${lie} au lieu de 4096`,
    );
  }
});

test('extractZipEntries lit une archive ordinaire, fichier vide compris', () => {
  const zip = new AdmZip();
  zip.addFile('dossier/especes.xlsx', Buffer.from('contenu'));
  zip.addFile('vide.txt', Buffer.alloc(0));
  zip.addFile('__MACOSX/dossier/x', Buffer.from('bruit'));
  assert.deepEqual(
    extractZipEntries(zip.toBuffer()).map((f) => [f.fileName, f.buffer.toString()]),
    [
      ['especes.xlsx', 'contenu'],
      ['vide.txt', ''],
    ],
  );
});
