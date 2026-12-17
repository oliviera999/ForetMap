import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { GL_TABLE_COULEURS } from '../../src/gl/utils/glTableDeJeu.js';

/**
 * Lot ecrans-7, étape 1 — contraste des jetons de la table (WCAG 2.1, AA : 4,5:1 pour le texte
 * courant). Tout texte posé sur une matière est AA : encre sur parchemin, texte gravé sur
 * chaque arrêt du dégradé de laiton qui passe sous le texte, parchemin sur cuir. Les couleurs
 * sont lues dans l'utilitaire, et le test vérifie qu'elles sont bien celles de la feuille.
 */

// Les jetons de `.gl-table` vivent à la fin de `gl-theme.css` depuis le lot css-1 du chantier
// « projection » (`DEC-146`) : l'écran de connexion les lit sans charger `gl-table.css`.
const THEME = fs.readFileSync(
  path.join(process.cwd(), 'src', 'gl', 'styles', 'gl-theme.css'),
  'utf8',
);
const FEUILLE = THEME.slice(THEME.indexOf('Jetons de la table de jeu (lot css-1')).toLowerCase();

function luminance(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const AA = 4.5;

describe('La table de jeu — contraste AA des jetons', () => {
  test('les couleurs de l’utilitaire sont celles de la feuille', () => {
    const { parchemin, encre, encreDouce, laiton, grave, cuir } = GL_TABLE_COULEURS;
    for (const couleur of [parchemin, encre, encreDouce, ...laiton, grave, cuir]) {
      expect(FEUILLE).toContain(couleur.toLowerCase());
    }
  });

  test('encre et encre douce sur parchemin', () => {
    const { encre, encreDouce, parchemin } = GL_TABLE_COULEURS;
    expect(contraste(encre, parchemin)).toBeGreaterThanOrEqual(AA);
    expect(contraste(encreDouce, parchemin)).toBeGreaterThanOrEqual(AA);
  });

  test('texte gravé sur chaque arrêt du laiton qui passe sous le texte', () => {
    const { grave, laiton } = GL_TABLE_COULEURS;
    for (const arret of laiton) {
      expect(contraste(grave, arret), `${grave} sur ${arret}`).toBeGreaterThanOrEqual(AA);
    }
  });

  test('parchemin sur cuir (le tiroir « L’équipe »)', () => {
    const { parchemin, cuir } = GL_TABLE_COULEURS;
    expect(contraste(parchemin, cuir)).toBeGreaterThanOrEqual(AA);
  });

  test('l’ombre du laiton de la fiche ne porterait pas le texte : elle reste au bord', () => {
    // #8a6a26 (bas du dégradé d'origine) : 2,7:1 avec le texte gravé — d'où son rôle de bord.
    expect(contraste(GL_TABLE_COULEURS.grave, GL_TABLE_COULEURS.laitonBord)).toBeLessThan(AA);
  });
});
