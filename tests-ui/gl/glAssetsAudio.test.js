import { describe, test, expect, vi, afterEach } from 'vitest';

/**
 * Lot G&L ecrans-5 — `introAudio()` et `plateauAudio()` sur l'index réel de la médiathèque
 * (`_keys.json`, simulé ici) : une image ne devient jamais une musique, une piste audio donne
 * une URL. Le module garde son index en mémoire : chaque cas le recharge à neuf.
 */

async function chargerAvec(keys, audioManifest = null) {
  vi.resetModules();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (String(url).endsWith('_keys.json')) return { ok: true, json: async () => keys };
      if (String(url).endsWith('_manifest.audio.json') && audioManifest) {
        return { ok: true, json: async () => audioManifest };
      }
      return { ok: false, json: async () => ({}) };
    }),
  );
  const assets = await import('../../src/gl/assets/index.js');
  await assets.loadGlAssetRuntime();
  return assets;
}

describe('musique d’intro et de plateau : la médiathèque', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('intro : avec intro_01_la-boite seule, sous media-library/image/…, aucune URL de son', async () => {
    const { introAudio } = await chargerAvec({
      'intro_01_la-boite': { relativePath: 'media-library/image/2026/10/intro_01_la-boite.png' },
    });
    expect(introAudio().url).toBeNull();
  });

  test('intro : le manifeste audio ne ramène pas une image par un autre chemin', async () => {
    const image = { relativePath: 'media-library/image/2026/10/intro.png' };
    const { introAudio } = await chargerAvec(
      { intro: image, 'intro_01_la-boite': image },
      { intro: { src: 'intro', loop: true, gain: 0.7 } },
    );
    expect(introAudio().url).toBeNull();
  });

  test('intro : une clé audio donne son URL', async () => {
    const { introAudio } = await chargerAvec({
      'intro_01_la-boite': { relativePath: 'media-library/image/2026/10/intro_01_la-boite.png' },
      intro_ambiance: { relativePath: 'media-library/audio/2026/11/intro_ambiance.mp3' },
    });
    expect(introAudio().url).toBe('/uploads/media-library/audio/2026/11/intro_ambiance.mp3');
  });

  test('plateau : le nom d’origine de la médiathèque donne son URL ; une image homonyme, rien', async () => {
    const { plateauAudio } = await chargerAvec({
      jungle: { relativePath: 'media-library/audio/2026/11/jungle.mp3' },
      savane: { relativePath: 'media-library/image/2026/11/savane.png' },
    });
    expect(plateauAudio(1, 'jungle_afc').url).toBe(
      '/uploads/media-library/audio/2026/11/jungle.mp3',
    );
    // La savane n'a qu'une image : la piste par défaut du plateau 1 (la jungle) joue.
    expect(plateauAudio(1, 'savane').url).toBe('/uploads/media-library/audio/2026/11/jungle.mp3');
  });

  test('plateau : ni piste ni manifeste utilisable → aucune URL (le repli écarte une image)', async () => {
    const { plateauAudio } = await chargerAvec(
      {
        'plateau-2_mediterranee': {
          relativePath: 'media-library/image/2026/11/plateau-2_mediterranee.png',
        },
      },
      { 'plateau-2': { src: 'plateau-2_mediterranee', loop: true, gain: 0.7 } },
    );
    expect(plateauAudio(2, 'foret_mediterraneenne').url).toBeNull();
  });
});
