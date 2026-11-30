import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Lot ecrans-7, étape 4 — la typographie de la table. jsdom ne calcule aucune mise en page :
 * le contrôle est **statique**, sur la feuille de la table (`src/gl/styles/gl-table.css`).
 *
 * - aucune `font-size` sous 15 px dans une règle de la table ;
 * - sous `.gl-table`, des planchers en `max()` (les jetons `--text-*` ne se redéclarent pas) :
 *   petits textes à 15 px, corps à 16 px au compte d'un élève, 17 px sur la tablette d'équipe
 *   (`.gl-tenir-ecran.gl-table`) ;
 * - boutons : 48 px de haut au moins ;
 * - Cinzel (`--gl-font-heading`) seulement pour les titres de monde, Caudex ailleurs.
 */

const CSS = fs
  .readFileSync(path.join(process.cwd(), 'src', 'gl', 'styles', 'gl-table.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** Règles `sélecteur { corps }` (y compris dans un @media). */
const REGLES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selecteur: m[1].trim().replace(/\s+/g, ' '),
  corps: m[2],
}));

/** Toutes les règles d'un même sélecteur, fusionnées (la dernière déclaration l'emporte). */
const regle = (selecteur) => {
  const trouvees = REGLES.filter((r) => r.selecteur === selecteur);
  return trouvees.length ? { selecteur, corps: trouvees.map((r) => r.corps).join(';') } : null;
};
const valeur = (corps, propriete) => {
  const toutes = [...corps.matchAll(new RegExp(`(?:^|[;\\s])${propriete}\\s*:\\s*([^;]+);`, 'g'))];
  return toutes.length ? toutes[toutes.length - 1][1].trim() : null;
};
const px = (v) => {
  const m = /^(-?[0-9.]+)px$/.exec(String(v || '').trim());
  return m ? Number(m[1]) : null;
};

describe('La table de jeu — typographie (contrôle statique de la feuille)', () => {
  test('toutes les règles de la table vivent sous .gl-table (ou ne font que cacher le jeton)', () => {
    const horsTable = REGLES.filter(
      (r) => !r.selecteur.includes('.gl-table') && !r.selecteur.startsWith('.gl-jeton-gemme'),
    );
    expect(horsTable.map((r) => r.selecteur)).toEqual([]);
  });

  test('aucune font-size sous 15 px', () => {
    const trop = [];
    for (const r of REGLES) {
      const fs = valeur(r.corps, 'font-size');
      if (!fs) continue;
      const enPx = px(fs);
      const enRem = /^([0-9.]+)rem$/.exec(fs);
      if ((enPx != null && enPx < 15) || (enRem && Number(enRem[1]) * 16 < 15)) {
        trop.push(`${r.selecteur} → ${fs}`);
      }
    }
    expect(trop).toEqual([]);
  });

  test('planchers de taille : 15 px au moins, 16 px au compte, 17 px sur la tablette', () => {
    const racine = regle('.gl-table');
    expect(racine).toBeTruthy();
    expect(px(valeur(racine.corps, '--gl-table-petit'))).toBeGreaterThanOrEqual(15);
    expect(px(valeur(racine.corps, '--gl-table-corps'))).toBeGreaterThanOrEqual(16);
    expect(valeur(racine.corps, 'font-size')).toBe('var(--gl-table-corps)');
    const tablette = regle('.gl-tenir-ecran.gl-table');
    expect(px(valeur(tablette.corps, '--gl-table-corps'))).toBeGreaterThanOrEqual(17);
    expect(px(valeur(tablette.corps, '--gl-table-petit'))).toBeGreaterThanOrEqual(17);
    // Les petits textes et le corps de la tablette passent par ces planchers.
    const petits = REGLES.find((r) => r.selecteur.startsWith('.gl-table :is( small,'));
    expect(valeur(petits.corps, 'font-size')).toBe('max(var(--gl-table-petit), var(--text-sm))');
    for (const classe of [
      '.gl-hint',
      '.gl-btn--sm',
      '.gl-tenir-bourse',
      '.gl-tenir-moment__role',
    ]) {
      expect(petits.selecteur).toContain(classe);
    }
    const corps = REGLES.find((r) => r.selecteur.startsWith('.gl-tenir-ecran.gl-table :is('));
    expect(valeur(corps.corps, 'font-size')).toBe('max(var(--gl-table-corps), var(--text-base))');
    expect(corps.selecteur).toContain('.gl-tenir-moment__carte');
  });

  test('aucun jeton --text-* redéclaré (il reste la source commune)', () => {
    expect(CSS).not.toMatch(/--text-[a-z0-9]+\s*:/);
  });

  test('boutons : 48 px de haut au moins', () => {
    const boutons = REGLES.find((r) => r.selecteur.includes('.gl-table .gl-btn,'));
    expect(px(valeur(boutons.corps, 'min-height'))).toBeGreaterThanOrEqual(48);
    expect(boutons.selecteur).toContain('.gl-table .gl-btn--sm');
    expect(boutons.selecteur).toContain('.gl-table .gl-board-action');
    const gros = regle('.gl-table .gl-tenir-moment__gros.gl-btn');
    expect(px(valeur(gros.corps, 'min-height'))).toBeGreaterThanOrEqual(56);
  });

  test('Cinzel pour les titres de monde seulement, Caudex ailleurs', () => {
    const titres = REGLES.filter((r) => /font-family:\s*var\(--gl-font-heading/.test(r.corps));
    expect(titres.map((r) => r.selecteur)).toEqual([
      '.gl-table :is(.gl-game-board-head h2, .gl-ce-qui-change h4, .gl-titre-monde)',
    ]);
    expect(valeur(regle('.gl-table :is(h1, h2, h3, h4, h5, h6)').corps, 'font-family')).toMatch(
      /^var\(--gl-font-body/,
    );
  });
});
