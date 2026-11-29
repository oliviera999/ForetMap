import { describe, test, expect } from 'vitest';
import {
  applyStorySceneRefs,
  findStorySceneRefs,
  hasStorySceneRefs,
  resolveStoryScene,
  splitStoryByScenes,
} from '../../src/gl/utils/glStorySceneRefs.js';

const SCENES = [
  { key: 'recit_01-chap1_aaa', url: '/uploads/a.png', caption: 'La boîte' },
  { key: 'recit_01-chap1_bbb', url: '/uploads/b.png', caption: null },
  { key: 'recit_01-chap1_ccc', url: '/uploads/c.png', caption: 'Le seuil' },
];

describe('applyStorySceneRefs', () => {
  test('remplace scene:N par l’URL résolue et trace les clés utilisées', () => {
    const { markdown, usedKeys } = applyStorySceneRefs(
      'Début ![Vue](scene:1) milieu ![](scene:3) fin.',
      SCENES,
    );
    expect(markdown).toBe('Début ![Vue](/uploads/a.png) milieu ![Le seuil](/uploads/c.png) fin.');
    expect(usedKeys).toEqual(['recit_01-chap1_aaa', 'recit_01-chap1_ccc']);
  });

  test('alt vide sans légende → alt vide ; légende de scène en repli', () => {
    const { markdown } = applyStorySceneRefs('![](scene:2)', SCENES);
    expect(markdown).toBe('![](/uploads/b.png)');
  });

  test('référence non résoluble retirée du texte', () => {
    const { markdown, usedKeys } = applyStorySceneRefs('Avant ![x](scene:9) après', SCENES);
    expect(markdown).toBe('Avant  après');
    expect(usedKeys).toEqual([]);
  });

  test('scènes absentes (médiathèque vide) → toutes les références retirées', () => {
    const { markdown } = applyStorySceneRefs('![x](scene:1)', []);
    expect(markdown).toBe('');
  });

  test('même scène référencée deux fois → une seule clé exclue', () => {
    const { usedKeys } = applyStorySceneRefs('![a](scene:1) ![b](scene:1)', SCENES);
    expect(usedKeys).toEqual(['recit_01-chap1_aaa']);
  });

  test('texte sans référence inchangé', () => {
    const input = 'Récit ![image](/uploads/x.png) classique.';
    const { markdown, usedKeys } = applyStorySceneRefs(input, SCENES);
    expect(markdown).toBe(input);
    expect(usedKeys).toEqual([]);
  });
});

describe('hasStorySceneRefs', () => {
  test('détection', () => {
    expect(hasStorySceneRefs('a ![x](scene:2) b')).toBe(true);
    expect(hasStorySceneRefs('a ![x](/uploads/x.png) b')).toBe(false);
    expect(hasStorySceneRefs('')).toBe(false);
  });
});

describe('références par nom et forme HTML (lot contenu-3)', () => {
  const CH4 = [
    { key: 'recit_04-chap4_lac-gele-taiga', url: '/uploads/lac.png', caption: null },
    { key: 'recit_04-chap4_taiga-marche-neige', url: '/uploads/taiga.png', caption: 'La taïga' },
  ];
  const AILLEURS = {
    'toundra-hiver-aurores': {
      key: 'recit_05-chap5_toundra-hiver-aurores',
      url: '/uploads/aurores.png',
      caption: null,
    },
  };
  const lookupByName = (name) => AILLEURS[name] || null;

  test('scene:<nom> résolu parmi les scènes du chapitre', () => {
    const { markdown, usedKeys } = applyStorySceneRefs(
      'A ![Le lac.](scene:lac-gele-taiga) B',
      CH4,
      { lookupByName },
    );
    expect(markdown).toBe('A ![Le lac.](/uploads/lac.png) B');
    expect(usedKeys).toEqual(['recit_04-chap4_lac-gele-taiga']);
  });

  test('scène chap5 citée au plateau 4 : cherchée dans toute la médiathèque', () => {
    const { markdown, usedKeys } = applyStorySceneRefs(
      '![Les aurores.](scene:toundra-hiver-aurores)',
      CH4,
      { lookupByName },
    );
    expect(markdown).toBe('![Les aurores.](/uploads/aurores.png)');
    expect(usedKeys).toEqual(['recit_05-chap5_toundra-hiver-aurores']);
  });

  test('nom inconnu retiré du texte', () => {
    const { markdown } = applyStorySceneRefs('Avant ![x](scene:inconnue) après', CH4, {
      lookupByName,
    });
    expect(markdown).toBe('Avant  après');
  });

  test('le rang reste compris', () => {
    expect(resolveStoryScene('2', CH4)?.key).toBe('recit_04-chap4_taiga-marche-neige');
    expect(resolveStoryScene('9', CH4)).toBeNull();
  });

  test('forme HTML de l’éditeur riche résolue, légende avec apostrophe', () => {
    const html = `<img src="scene:lac-gele-taiga" alt="Le lac d'hiver." class="gl-content-image" data-gl-frame='' loading="lazy" />`;
    const refs = findStorySceneRefs(`Texte\n\n${html}\n\nSuite`);
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ ref: 'lac-gele-taiga', alt: "Le lac d'hiver.", form: 'html' });
    const { markdown } = applyStorySceneRefs(html, CH4);
    expect(markdown).toBe("![Le lac d'hiver.](/uploads/lac.png)");
    expect(hasStorySceneRefs(html)).toBe(true);
    expect(hasStorySceneRefs('<img src="scene:3" alt="">')).toBe(true);
  });

  test('splitStoryByScenes coupe le texte en morceaux et figures légendées', () => {
    const { segments, usedKeys } = splitStoryByScenes(
      'Début\n\n![Le lac.](scene:lac-gele-taiga)\n\nMilieu\n\n![](scene:taiga-marche-neige)\n![x](scene:nulle-part)\nFin',
      CH4,
      { lookupByName },
    );
    expect(segments.map((s) => s.type)).toEqual(['text', 'scene', 'text', 'scene', 'text']);
    expect(segments[1]).toMatchObject({ url: '/uploads/lac.png', caption: 'Le lac.' });
    // Légende vide dans le texte → légende de la médiathèque.
    expect(segments[3]).toMatchObject({ url: '/uploads/taiga.png', caption: 'La taïga' });
    expect(segments[4].markdown.trim()).toBe('Fin');
    expect(usedKeys).toEqual([
      'recit_04-chap4_lac-gele-taiga',
      'recit_04-chap4_taiga-marche-neige',
    ]);
  });
});
