import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GL_TABLE_COULEURS, GL_TABLE_IMAGES } from '../../src/gl/utils/glTableDeJeu.js';

/**
 * La table de jeu II (lot ecrans-8, étape 2) — « Mon sac », deux états : contrôle **statique** de
 * l'habillage (jsdom ne calcule aucune mise en page ni aucun `color-mix`). Contraste AA de
 * l'encre sur la toile de la veillée, sous la lueur du feu comme hors d'elle ; deux états
 * seulement ; la lueur n'est pas une nuit ; l'écriture au crayon des marges du copiste.
 */

const FEUILLE = fs.readFileSync(
  path.join(process.cwd(), 'src', 'gl', 'styles', 'gl-seuil.css'),
  'utf8',
);

function rgb(hex) {
  const n = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** `color-mix(in srgb, a part, b)`. */
function melange(a, b, part) {
  return a.map((c, i) => c * part + b[i] * (1 - part));
}

const AA = 4.5;
const { parchemin, cuir, encre, encreDouce, veilleeToilePart, veilleeFeu, graphite } =
  GL_TABLE_COULEURS;
const toile = melange(rgb(parchemin), rgb(cuir), veilleeToilePart);
const toileSousLeFeu = melange(rgb(veilleeFeu), toile, 0.4);

describe('« Mon sac » — la toile de la veillée', () => {
  test('la feuille mêle bien le parchemin et le cuir, et pose le feu à 40 %', () => {
    expect(FEUILLE).toContain(
      `color-mix(in srgb, var(--gl-parchemin) ${Math.round(veilleeToilePart * 100)}%, var(--gl-cuir))`,
    );
    expect(FEUILLE.toLowerCase()).toContain(`--gl-veillee-feu: ${veilleeFeu}`);
    expect(FEUILLE).toContain('color-mix(in srgb, var(--gl-veillee-feu) 40%, transparent)');
  });

  test('encre et encre douce sont AA sur la toile, sous la lueur comme hors d’elle', () => {
    for (const fond of [toile, toileSousLeFeu]) {
      expect(contraste(rgb(encre), fond)).toBeGreaterThanOrEqual(AA);
      expect(contraste(rgb(encreDouce), fond)).toBeGreaterThanOrEqual(AA);
    }
  });

  test('la lueur de la veillée est celle du feu : claire et chaude, jamais une nuit', () => {
    expect(luminance(toile)).toBeGreaterThan(0.4);
    expect(luminance(toileSousLeFeu)).toBeGreaterThan(0.4);
    const [r, , b] = rgb(veilleeFeu);
    expect(r).toBeGreaterThan(b);
    // Aucun fond sombre n'est posé à la veillée : le bois est réservé au sac fermé.
    const ouvert = FEUILLE.match(/\.gl-seuil\.gl-table\[data-etat='ouvert'\]\s*\{[^}]*\}/g) || [];
    expect(ouvert.length).toBeGreaterThan(0);
    for (const regle of ouvert) expect(regle).not.toContain('--gl-table-bois');
  });

  test('deux états seulement : fermé, ouvert', () => {
    const etats = new Set([...FEUILLE.matchAll(/data-etat='([a-z]+)'/g)].map((m) => m[1]));
    expect([...etats].sort()).toEqual(['ferme', 'ouvert']);
  });

  test('sac fermé : le rôle du jour se lit à l’encre sur parchemin, jamais sur le chêne', () => {
    const regle = FEUILLE.match(/\.gl-seuil\.gl-table \.gl-seuil-sac__role \{([^}]*)\}/)?.[1] || '';
    expect(regle).toContain('background: var(--gl-parchemin-grain), var(--gl-parchemin)');
    expect(regle).toContain('color: var(--gl-encre)');
    expect(contraste(rgb(encre), rgb(parchemin))).toBeGreaterThanOrEqual(AA);
  });

  test('l’image de la toile est facultative : une clé, et le repli dans la feuille', () => {
    expect(GL_TABLE_IMAGES['--gl-veillee-toile-img']).toBe('GL_veillee_toile_claire');
    expect(FEUILLE).toContain('var(--gl-veillee-toile-img, none)');
    // L'ancienne toile, brune, n'est plus demandée (lot fonds-1, DEC-173).
    expect(Object.values(GL_TABLE_IMAGES)).not.toContain('GL_veillee_toile');
  });

  /** Le point le plus sombre d'une image livrée : le titre peut tomber n'importe où (`cover`). */
  async function pointLePlusSombre(cle) {
    const { data, info } = await sharp(
      path.join(process.cwd(), 'data', 'gl', 'medias-table', `${cle}.webp`),
    )
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let sombre = [255, 255, 255];
    let min = 1;
    for (let i = 0; i < data.length; i += info.channels) {
      const point = [data[i], data[i + 1], data[i + 2]];
      const l = luminance(point);
      if (l < min) {
        min = l;
        sombre = point;
      }
    }
    return sombre;
  }

  test('le titre est AA sur l’image livrée, à son point le plus sombre, avec ou sans la lueur', async () => {
    const sombre = await pointLePlusSombre(GL_TABLE_IMAGES['--gl-veillee-toile-img']);
    expect(contraste(rgb(encre), sombre)).toBeGreaterThanOrEqual(AA);
    expect(contraste(rgb(encre), melange(rgb(veilleeFeu), sombre, 0.4))).toBeGreaterThanOrEqual(AA);
  });

  test('l’ancienne toile n’y passait pas : la mesure voit bien le défaut', async () => {
    const sombre = await pointLePlusSombre('GL_veillee_toile');
    expect(contraste(rgb(encre), sombre)).toBeLessThan(AA);
  });

  test('tout l’habillage vit sous `.gl-table` : interrupteur coupé, rien ne s’applique', () => {
    const debut = FEUILLE.indexOf('Habillage de la table de jeu');
    const fin = FEUILLE.indexOf('.gl-seuil-face,');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    const bloc = FEUILLE.slice(FEUILLE.lastIndexOf('/*', debut), fin).replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const selecteurs = [...bloc.matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2].trim());
    expect(selecteurs.length).toBeGreaterThan(8);
    for (const selecteur of selecteurs) {
      expect(selecteur, selecteur).toContain('.gl-table');
    }
  });
});

describe('les marges du copiste — l’écriture au crayon', () => {
  const debut = FEUILLE.indexOf("L'écriture au crayon (lot ecrans-8)");
  const fin = FEUILLE.indexOf('Grand texte : lisible en projection');
  const crayon = FEUILLE.slice(FEUILLE.lastIndexOf('/*', debut), FEUILLE.lastIndexOf('/*', fin));

  test('gris graphite sur papier clair, AA', () => {
    expect(FEUILLE).toContain(`--gl-copiste-graphite: ${graphite}`);
    expect(contraste(rgb(graphite), [255, 255, 255])).toBeGreaterThanOrEqual(AA);
    expect(crayon).toContain('color: var(--gl-copiste-graphite)');
    expect(crayon).toContain('var(--surface-plain)');
  });

  test('à empattement, en italique, minuscules telles quelles, sur papier réglé', () => {
    expect(debut).toBeGreaterThan(0);
    expect(crayon).toContain('font-style: italic');
    expect(crayon).toContain('text-transform: none');
    expect(crayon).not.toMatch(/text-transform:\s*(uppercase|capitalize)/);
    // Lignes du cahier, et marge de gauche tirée.
    expect(crayon).toContain('repeating-linear-gradient');
    expect(crayon).toMatch(/linear-gradient\(\s*90deg/);
  });

  test('les deux titres sont de sa main, le texte non (`DEC-203`)', () => {
    const sansCommentaires = FEUILLE.replace(/\/\*[\s\S]*?\*\//g, '');
    const regles = [...sansCommentaires.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selecteur: m[1].trim(),
      corps: m[2],
    }));
    const deSaMain = regles.filter((r) => r.corps.includes('--gl-main-copiste'));
    expect(deSaMain.map((r) => r.selecteur)).toEqual(['.gl-copiste-marges .gl-main-copiste']);
    expect(deSaMain[0].corps).toContain('--gl-copiste-ligne');
    // La classe n'est portée que par les deux titres.
    const ecran = fs.readFileSync('src/gl/components/GLCopisteMarges.jsx', 'utf8');
    const porteurs = [...ecran.matchAll(/className="([^"]*gl-main-copiste[^"]*)"/g)].map((m) =>
      m[1].replace(' gl-main-copiste', ''),
    );
    expect(porteurs.sort()).toEqual([
      'gl-copiste-marges__enveloppe-titre',
      'gl-copiste-marges__note-titre',
    ]);
    // Rien d'autre, dans la feuille, ne rend à ces titres l'italique ou une autre police.
    for (const r of regles.filter((x) => /__(note|enveloppe)-titre/.test(x.selecteur))) {
      expect(r.corps, r.selecteur).not.toMatch(/font-(family|style|weight)/);
    }
  });

  test('ni laiton ni Cinzel dans ce bloc', () => {
    const regles = crayon.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(regles).not.toContain('laiton');
    expect(regles).not.toContain('--gl-font-heading');
    expect(regles).not.toContain('--gl-grave');
  });

  test('le crayon ne s’applique que dans la table de jeu (la fenêtre du prof garde le sien)', () => {
    const regles = crayon.replace(/\/\*[\s\S]*?\*\//g, '');
    const selecteurs = [...regles.matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2].trim());
    expect(selecteurs.length).toBeGreaterThan(3);
    for (const selecteur of selecteurs) expect(selecteur, selecteur).toContain('.gl-table');
  });
});
