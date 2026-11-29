import { describe, test, expect } from 'vitest';
import {
  resolveGlMarkdownForEditorDisplay,
  annotateEditorHtmlWithOriginalSrc,
} from '../../src/gl/utils/glMarkdownEditorDisplay.js';

const SCENES = [
  { key: 'recit_01-chap1_aaa', url: '/uploads/a.png', caption: 'La boîte' },
  { key: 'recit_01-chap1_bbb', url: '/uploads/b.png', caption: null },
];

describe('resolveGlMarkdownForEditorDisplay', () => {
  test('réécrit une URL legacy et trace l’originale', () => {
    const legacy = '/uploads/media-library/image/gl-plateau-1-tropiques-africains.jpg';
    const resolved = '/uploads/media-library/image/plateau-1_tropiques-africains.jpg';
    const { displayMarkdown, originalSrcByResolved } = resolveGlMarkdownForEditorDisplay(
      `![carte](${legacy})`,
      {
        resolveLegacyUrl: () => resolved,
      },
    );
    expect(displayMarkdown).toBe(`![carte](${resolved})`);
    expect(originalSrcByResolved.get(resolved)).toBe(legacy);
  });

  test('résout scene:N quand withSceneRefs et scènes fournis', () => {
    const { displayMarkdown, originalSrcByResolved } = resolveGlMarkdownForEditorDisplay(
      'Intro ![Vue](scene:1) fin.',
      {
        scenes: SCENES,
        withSceneRefs: true,
      },
    );
    expect(displayMarkdown).toBe('Intro ![Vue](/uploads/a.png) fin.');
    expect(originalSrcByResolved.get('/uploads/a.png')).toBe('scene:1');
  });

  test('ne résout pas scene:N sans withSceneRefs', () => {
    const input = '![x](scene:2)';
    const { displayMarkdown, originalSrcByResolved } = resolveGlMarkdownForEditorDisplay(input, {
      scenes: SCENES,
      withSceneRefs: false,
    });
    expect(displayMarkdown).toBe(input);
    expect(originalSrcByResolved.size).toBe(0);
  });

  test('scene:<nom> survit à un enregistrement par l’éditeur riche et reste résolu', () => {
    // 1. Le prof écrit la forme markdown par nom ; l'aperçu la résout et garde l'originale.
    const first = resolveGlMarkdownForEditorDisplay("![Le lac d'hiver.](scene:bbb) suite", {
      scenes: SCENES,
      withSceneRefs: true,
    });
    expect(first.displayMarkdown).toBe("![Le lac d'hiver.](/uploads/b.png) suite");
    expect(first.originalSrcByResolved.get('/uploads/b.png')).toBe('scene:bbb');
    // 2. L'éditeur riche enregistre la forme HTML avec la référence d'origine (turndown).
    const saved = `<img src="scene:bbb" alt="Le lac d'hiver." class="gl-content-image" data-gl-frame='' loading="lazy" />`;
    // 3. À la relecture, l'aperçu la résout encore et la trace pour le prochain enregistrement.
    const second = resolveGlMarkdownForEditorDisplay(saved, {
      scenes: SCENES,
      withSceneRefs: true,
    });
    expect(second.displayMarkdown).toContain('src="/uploads/b.png"');
    expect(second.displayMarkdown).toContain('data-gl-md-src="scene:bbb"');
    expect(second.originalSrcByResolved.get('/uploads/b.png')).toBe('scene:bbb');
  });

  test('scene:<nom> d’un autre chapitre résolu par lookupByName', () => {
    const lookupByName = (name) =>
      name === 'toundra-hiver-aurores'
        ? { key: 'recit_05-chap5_toundra-hiver-aurores', url: '/uploads/aurores.png' }
        : null;
    const { displayMarkdown } = resolveGlMarkdownForEditorDisplay(
      '![Aurores](scene:toundra-hiver-aurores) ![x](scene:inconnue)',
      { scenes: SCENES, withSceneRefs: true, lookupByName },
    );
    // Introuvable : gardée telle quelle dans l'éditeur (substitut posé plus loin).
    expect(displayMarkdown).toBe('![Aurores](/uploads/aurores.png) ![x](scene:inconnue)');
  });
});

describe('annotateEditorHtmlWithOriginalSrc', () => {
  test('ajoute data-gl-md-src sur les images réécrites', () => {
    const map = new Map([['/uploads/a.png', 'scene:1']]);
    const html = annotateEditorHtmlWithOriginalSrc(
      '<p><img src="/uploads/a.png" alt="Vue" class="gl-content-image" /></p>',
      map,
    );
    expect(html).toContain('data-gl-md-src="scene:1"');
    expect(html).toContain('src="/uploads/a.png"');
  });
});
