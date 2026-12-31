import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  GL_NUIT_POLAIRE,
  GL_SCENES_PAR_BIOME,
  GL_TEINTES_PAR_BIOME,
  styleDuMonde,
  teinteDuMonde,
  mondeDuSlug,
  mondeEnCours,
  sceneDuMonde,
} from '../../src/gl/utils/glMondeDeLaTable.js';

/**
 * Lot ecrans-11 — le monde de la table : la scène de chaque monde (camp, péripétie), d'après le
 * monde en cours (celui de la musique : la case la plus avancée jamais atteinte).
 */

const markers = [
  { id: 1, order_index: 0, sous_biome_slug: 'taiga' },
  { id: 2, order_index: 1, sous_biome_slug: 'toundra_ete' },
  { id: 3, order_index: 2, sous_biome_slug: 'transition' },
  { id: 4, order_index: 3, sous_biome_slug: 'toundra_hiver' },
];

describe('glMondeDeLaTable — les scènes', () => {
  test('une scène par biome de la table ; la caducifoliée a la pluie de feuilles', () => {
    expect(sceneDuMonde(mondeDuSlug('jungle_afc'))).toBe('joie_jungle_lianes-chimpanzes');
    expect(sceneDuMonde(mondeDuSlug('savane'))).toBe('joie_savane_balade-matriarche-suricates');
    expect(sceneDuMonde(mondeDuSlug('sahara'))).toBe('joie_sahara_oasis-baignade-glissade');
    expect(sceneDuMonde(mondeDuSlug('foret_mediterraneenne'))).toBe(
      'recit_02-chap2_reconnaissance-pays-mediterraneen',
    );
    expect(sceneDuMonde(mondeDuSlug('landes'))).toBe('recit_03-chap3_landes-nommer-ensemble');
    expect(sceneDuMonde(mondeDuSlug('taiga'))).toBe('recit_04-chap4_taiga-marche-neige');
    expect(sceneDuMonde(mondeDuSlug('toundra_ete'))).toBe('recit_05-chap5_toundra-ete-ouverture');
    expect(sceneDuMonde(mondeDuSlug('toundra_hiver'))).toBe('recit_05-chap5_toundra-hiver-aurores');
    expect(sceneDuMonde(mondeDuSlug('foret_caducifoliee'))).toBe(
      'joie_foret_pluie-de-feuilles_avec-licorne',
    );
    // La variante sans licorne montre un visage qui peut passer pour Sélène : jamais employée.
    expect(JSON.stringify(GL_SCENES_PAR_BIOME)).not.toMatch(/pluie-de-feuilles"/);
  });

  test('hors table : aucune scène (le parchemin)', () => {
    for (const slug of ['mangrove', 'prairie_steppe', 'desert_froid', 'transition', '', null]) {
      expect(sceneDuMonde(mondeDuSlug(slug))).toBeNull();
    }
  });

  test('le monde en cours suit la case la plus avancée jamais atteinte, jamais un chapitre', () => {
    const teams = [{ id: 1, position_marker_id: 2 }];
    expect(mondeEnCours({ markers, teams, events: [] }, 'taiga')).toMatchObject({
      biome: 'toundra',
      sousBiome: 'toundra_ete',
      saison: 'ete',
      nuit: false,
    });
    // La case de transition garde le monde d'avant.
    const surTransition = mondeEnCours({ markers, teams: [{ position_marker_id: 3 }] }, 'taiga');
    expect(surTransition.sousBiome).toBe('toundra_ete');
    // Une équipe a atteint la nuit polaire, puis recule : la caravane y reste.
    const events = [{ eventType: 'move', payload: { markerId: 4 } }];
    expect(mondeEnCours({ markers, teams, events }, 'taiga')).toMatchObject({
      sousBiome: 'toundra_hiver',
      saison: 'hiver',
      nuit: true,
    });
    // Sans case atteinte : le biome du chapitre.
    expect(mondeEnCours({ markers: [], teams: [] }, 'savane').biome).toBe('savane');
  });
});

/** Rapport de contraste WCAG entre deux couleurs `#rrggbb`. */
function contraste(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('glMondeDeLaTable — les teintes et la nuit polaire', () => {
  const PARCHEMIN = '#f2e8d5';

  test('huit teintes, chacune AA (4,5:1) sur le parchemin de la table', () => {
    expect(Object.keys(GL_TEINTES_PAR_BIOME).sort()).toEqual(
      [
        'foret_caducifoliee',
        'foret_mediterraneenne',
        'jungle_afc',
        'landes',
        'sahara',
        'savane',
        'taiga',
        'toundra',
      ].sort(),
    );
    for (const [biome, teinte] of Object.entries(GL_TEINTES_PAR_BIOME)) {
      expect(`${biome} ${contraste(teinte, PARCHEMIN) >= 4.5}`).toBe(`${biome} true`);
    }
  });

  test('la nuit polaire : texte, encre douce et accent AA sur le bleu nuit', () => {
    expect(GL_NUIT_POLAIRE.fond).toBe('#0f1d2e');
    expect(GL_NUIT_POLAIRE.texte).toBe('#eef2f6');
    expect(contraste(GL_NUIT_POLAIRE.texte, GL_NUIT_POLAIRE.fond)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(GL_NUIT_POLAIRE.encreDouce, GL_NUIT_POLAIRE.fond)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(GL_NUIT_POLAIRE.accent, GL_NUIT_POLAIRE.fond)).toBeGreaterThanOrEqual(4.5);
    // Un filet (élément graphique) : 3:1 au moins.
    expect(contraste(GL_NUIT_POLAIRE.filet, GL_NUIT_POLAIRE.fond)).toBeGreaterThanOrEqual(3);
    expect(GL_NUIT_POLAIRE.luminosite).toBe(0.85);
  });

  test('styleDuMonde : la teinte, la nuit ; rien hors table ou sans biome', () => {
    expect(styleDuMonde(mondeDuSlug('savane'))).toEqual({ '--gl-biome-ambient': '#8a5a12' });
    const nuit = styleDuMonde(mondeDuSlug('toundra_hiver'));
    expect(nuit['--gl-biome-ambient']).toBe(GL_NUIT_POLAIRE.accent);
    expect(nuit['--gl-nuit-fond']).toBe('#0f1d2e');
    expect(styleDuMonde(mondeDuSlug('toundra_ete'))['--gl-nuit-fond']).toBeUndefined();
    expect(styleDuMonde(mondeDuSlug('mangrove'))).toEqual({});
    expect(teinteDuMonde(mondeDuSlug('transition'))).toBeNull();
    expect(styleDuMonde(mondeDuSlug('savane'), false)).toEqual({});
  });

  test('la feuille lit la teinte et la nuit, sans écrire une couleur en dur', () => {
    const css = fs
      .readFileSync(path.join(process.cwd(), 'src', 'gl', 'styles', 'gl-table.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const debut = css.indexOf('.gl-table[data-biome] .gl-tenir-bandeau');
    expect(debut).toBeGreaterThan(0);
    const section = css.slice(debut);
    expect(section).toMatch(/var\(--gl-biome-ambient/);
    expect(section).toMatch(/--gl-parchemin: var\(--gl-nuit-fond\)/);
    expect(section).toMatch(/brightness\(var\(--gl-nuit-luminosite/);
    // Un bouton secondaire posé sur la nuit prend l'encre claire (sinon sombre sur sombre).
    expect(section).toMatch(
      /\.gl-btn--secondary \{\s*border-color: var\(--gl-nuit-filet\);\s*color: var\(--gl-nuit-texte\);/,
    );
    expect(section).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
