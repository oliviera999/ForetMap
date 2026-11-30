import { describe, test, expect } from 'vitest';
import {
  GL_SCENES_PAR_BIOME,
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
  test('une scène par biome de la table ; la caducifoliée n’en a pas (image réservée)', () => {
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
    expect(sceneDuMonde(mondeDuSlug('foret_caducifoliee'))).toBeNull();
    // L'image réservée n'est jamais employée.
    expect(JSON.stringify(GL_SCENES_PAR_BIOME)).not.toMatch(/pluie-de-feuilles/);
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
