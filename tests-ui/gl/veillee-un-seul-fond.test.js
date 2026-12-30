import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

// B12 (30/12/2026) : le bloc du défi posait son propre fond sur la toile, et ses textes touchaient
// le bord. `.gl-gameplay-block` n'a de marge que dans la feuille du prof, que l'élève ne charge pas.
const css = readFileSync('src/gl/styles/gl-veillee.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const bloc = (selecteur) => {
  const i = css.indexOf(`\n${selecteur} {`);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

describe('la veillée : un seul fond, des marges', () => {
  test('le corps porte la marge', () => {
    expect(bloc('.gl-veillee-plein.gl-table .gl-defis-plein__corps')).toMatch(
      /padding-inline:\s*var\(--gl-space-4\)/,
    );
  });

  test('le bloc posé dedans n’a ni fond, ni bord, ni marge', () => {
    const b = bloc('.gl-veillee-plein .gl-gameplay-block');
    expect(b).toMatch(/background:\s*(none|transparent)/);
    expect(b).toMatch(/padding:\s*0/);
  });

  test('« Revenir au jeu » tient sur une ligne', () => {
    expect(css).toMatch(/gl-veillee-plein__tete \.gl-btn \{[^}]*white-space:\s*nowrap/);
  });
});
