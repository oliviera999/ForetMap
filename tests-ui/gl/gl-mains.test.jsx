import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIGNATURE_DE_SELENE,
  estDeLaMainDeSelene,
  signatureDeSelene,
} from '../../src/gl/utils/glMainDeLaPage.js';

/**
 * Les deux écritures de la boîte (`DEC-202`, `DEC-203`) : de quelle main est une page, la feuille
 * qui les pose, et leur isolement (ForêtMap ne les charge jamais).
 */

describe('de quelle main est une page', () => {
  test('celles du carnet sont de Sélène ; celles des élèves et du copiste, non', () => {
    for (const feuilletCode of ['ep-IV-08', 'GL2P-01', 'GL2P-02', 'FE0001']) {
      expect(estDeLaMainDeSelene({ feuilletCode }), feuilletCode).toBe(true);
    }
    for (const feuilletCode of ['plume-12', 'vierge-3', 'cop-p1-01', ' plume-12']) {
      expect(estDeLaMainDeSelene({ feuilletCode }), feuilletCode).toBe(false);
    }
    expect(estDeLaMainDeSelene(null)).toBe(false);
  });

  test('la signature : « — S. » exactement, espaces de bord retirés, et sur ses pages seulement', () => {
    const signer = (signature, feuilletCode = 'ep-IV-08') =>
      signatureDeSelene({ feuilletCode, signature });
    expect(SIGNATURE_DE_SELENE).toBe('— S.');
    expect(signer('— S.')).toBe('— S.');
    expect(signer('  — S. ')).toBe('— S.');
    for (const autre of ['Sélène, forme gnome', 'le passeur', '- S.', '— S', '', null, undefined]) {
      expect(signer(autre), String(autre)).toBeNull();
    }
    expect(signer('— S.', 'plume-12')).toBeNull();
    expect(signer('— S.', 'vierge-3')).toBeNull();
    expect(signatureDeSelene(null)).toBeNull();
  });
});

describe('la feuille `gl-mains.css`', () => {
  const FEUILLE = fs.readFileSync('src/gl/styles/gl-mains.css', 'utf8');

  test('repli sur la police du texte, jamais sur la cursive du système', () => {
    expect(FEUILLE).toContain("--gl-main-selene: 'La Belle Aurore', var(--gl-font-body, serif)");
    expect(FEUILLE).toContain("--gl-main-copiste: 'Reenie Beanie', var(--gl-font-body, serif)");
    expect(FEUILLE.replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain('cursive');
  });

  test('deux lignes d’un titre ne se touchent pas (0,68 dessous, 0,75 dessus)', () => {
    const titre = FEUILLE.match(/--titre \{([^}]*)\}/)[1];
    expect(Number(titre.match(/line-height: ([\d.]+)/)[1])).toBeGreaterThanOrEqual(1.43);
  });
});

test('ForêtMap ne charge aucune des deux écritures : seul `src/gl` les importe', () => {
  const trouves = [];
  const parcourir = (dossier) => {
    for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
      const chemin = path.join(dossier, e.name);
      if (e.isDirectory()) parcourir(chemin);
      else if (/\.(jsx?|css)$/.test(e.name)) {
        const code = fs.readFileSync(chemin, 'utf8');
        if (/glMain(Selene|Copiste)\.js|@fontsource\/(la-belle-aurore|reenie-beanie)/.test(code)) {
          trouves.push(chemin.split(path.sep).join('/'));
        }
      }
    }
  };
  parcourir('src');
  expect(trouves.sort()).toEqual([
    'src/gl/components/GLCopisteMarges.jsx',
    'src/gl/components/GLMainDeSelene.jsx',
    'src/shared/fonts/glMainCopiste.js',
    'src/shared/fonts/glMainSelene.js',
  ]);
});
