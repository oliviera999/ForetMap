#!/usr/bin/env node
/**
 * Recopie dans `public/gl/` les fichiers du logo G&L (`DEC-194`) tels qu'ils ont été dessinés :
 * favicons, icônes de l'application installée, logos SVG. Rien n'est redimensionné : le favicon
 * de 16 px est un dessin à part (bonnet et corne), il ne se tire pas du grand.
 *
 *   npm run icons:gl -- <dossier logo_gl>
 *
 * `<dossier logo_gl>` : le dossier livré avec le logo (`svg/`, `png/`), hors du dépôt. Après un
 * changement de dessin, monter la version des adresses : `iconVersion` (`lib/products.js`),
 * `GL_LOGO_VERSION` (`src/gl/components/GLLogo.jsx`) et les balises de `gl.html`.
 */
'use strict';

const fs = require('fs');
const path = require('path');

/** Fichier livré → fichier servi (relatif à `public/gl/`). */
const GL_ICON_FILES = Object.freeze({
  'svg/gl-favicon.svg': 'favicon.svg',
  'png/gl-favicon-32.png': 'favicon-32.png',
  'png/gl-favicon-16.png': 'favicon-16.png',
  'png/gl-favicon.ico': 'favicon.ico',
  'png/gl-apple-touch-icon.png': 'apple-touch-icon.png',
  'png/gl-pwa-192.png': 'pwa-icon-192.png',
  'png/gl-pwa-512.png': 'pwa-icon-512.png',
  'png/gl-pwa-maskable-192.png': 'pwa-maskable-192.png',
  'png/gl-pwa-maskable-512.png': 'pwa-maskable-512.png',
  'svg/gl-logo-clair.svg': 'logo/gl-logo-clair.svg',
  'svg/gl-logo-fonce.svg': 'logo/gl-logo-fonce.svg',
  'svg/gl-logo-tresse-clair.svg': 'logo/gl-logo-tresse-clair.svg',
  'svg/gl-logo-tresse-fonce.svg': 'logo/gl-logo-tresse-fonce.svg',
  'svg/gl-logotype-clair.svg': 'logo/gl-logotype-clair.svg',
  'svg/gl-logotype-fonce.svg': 'logo/gl-logotype-fonce.svg',
  'svg/gl-logotype-tresse-clair.svg': 'logo/gl-logotype-tresse-clair.svg',
  'svg/gl-logotype-tresse-fonce.svg': 'logo/gl-logotype-tresse-fonce.svg',
  'svg/gl-medaillon.svg': 'logo/gl-medaillon.svg',
  'svg/gl-medaillon-tresse.svg': 'logo/gl-medaillon-tresse.svg',
});

/**
 * @param {string} sourceDir dossier `logo_gl` livré
 * @param {string} outDir `public/gl`
 * @returns {string[]} fichiers écrits
 */
function copyGlIcons(sourceDir, outDir) {
  const entries = Object.entries(GL_ICON_FILES);
  const manquants = entries.filter(([from]) => !fs.existsSync(path.join(sourceDir, from)));
  if (manquants.length) {
    throw new Error(`fichiers absents de ${sourceDir} : ${manquants.map(([f]) => f).join(', ')}`);
  }
  for (const [from, to] of entries) {
    const cible = path.join(outDir, to);
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.copyFileSync(path.join(sourceDir, from), cible);
  }
  return entries.map(([, to]) => to);
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('[icons:gl] Usage : npm run icons:gl -- <dossier logo_gl>');
    process.exit(1);
  }
  try {
    const out = path.resolve(__dirname, '..', 'public', 'gl');
    console.log(`[icons:gl] Écrit ${copyGlIcons(path.resolve(source), out).join(', ')}`);
  } catch (err) {
    console.error('[icons:gl]', err.message);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { GL_ICON_FILES, copyGlIcons };
