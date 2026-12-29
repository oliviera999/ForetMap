'use strict';

/**
 * Lot G&L ecrans-5 (décision I10) — la musique de plateau joue **sur la projection seule** :
 * `MusicPlayer` n'est monté que par `GLProjectionView` ; la tablette d'équipe, le compte d'élève
 * et la console n'ont plus ni lecteur ni bouton de musique ; la musique des zones ne se pilote
 * plus depuis l'application (l'éditeur de zones du prof garde son aperçu).
 *
 * Lecture des sources seulement : aucune base requise.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join, relative } = require('node:path');

const RACINE = join(__dirname, '..');
const read = (rel) => readFileSync(join(RACINE, rel), 'utf8');

function fichiersSource(dir) {
  const out = [];
  for (const nom of readdirSync(join(RACINE, dir))) {
    const rel = join(dir, nom);
    if (statSync(join(RACINE, rel)).isDirectory()) out.push(...fichiersSource(rel));
    else if (/\.(jsx?|mjs)$/.test(nom)) out.push(rel);
  }
  return out;
}

const SOURCES_GL = fichiersSource('src/gl').map((f) => relative(RACINE, join(RACINE, f)));

test('MusicPlayer n’est importé que par la projection', () => {
  const importeurs = SOURCES_GL.filter((f) =>
    /import\s*\{[^}]*\bMusicPlayer\b[^}]*\}/.test(read(f)),
  );
  assert.deepEqual(importeurs, ['src/gl/components/tenir/GLProjectionView.jsx']);
});

test('plus de bouton de musique des zones dans l’application', () => {
  for (const f of SOURCES_GL) {
    assert.doesNotMatch(read(f), /GLZoneMusicMuteButton|gl-zone-music-toggle/, f);
  }
});

test('AppGL ne pilote plus aucune musique', () => {
  // `AppGL` et le shell connecté qu'il charge à la demande (lot allege-1).
  for (const f of ['src/gl/AppGL.jsx', 'src/gl/components/app/GLAppShell.jsx']) {
    assert.doesNotMatch(read(f), /useGLZoneMusic|useGLPlateauMusic|MusicPlayer|zoneMusic/, f);
  }
});

test('un seul moteur de sons : aucun écran ne crée son propre contexte audio', () => {
  // S1 (audit des sons, 28/12/2026) : la sonnerie du sablier avait le sien, sans réglage de volume.
  for (const f of SOURCES_GL) {
    if (f === 'src/gl/utils/glVoyageurSounds.js') continue;
    assert.doesNotMatch(read(f), /new (window\.)?(webkit)?AudioContext|createOscillator/, f);
  }
});

test('l’éditeur de zones du prof garde l’aperçu d’une piste', () => {
  assert.match(read('src/gl/components/GLChapterMapStudio.jsx'), /useGLZoneMusic\(/);
});
