require('./helpers/setup');
const test = require('node:test');
const assert = require('node:assert');

test('resolvePlateauAudioSlug — mapping prod', async () => {
  const { resolvePlateauAudioSlug, inferSaisonFromBiomeSlug } =
    await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const keys = [
    'plateau-1_jungle',
    'plateau-1_desert-chaud',
    'plateau-2_savane',
    'plateau-2_mediterranee',
    'plateau-3_landes',
    'plateau-4_foret-caducifoliee',
    'plateau-4_desert-froid',
    'plateau-5_taiga',
    'plateau-5_toundra-jour',
    'plateau-5_toundra-nuit',
  ];

  assert.strictEqual(resolvePlateauAudioSlug(1, 'jungle', null, keys), 'plateau-1_jungle');
  assert.strictEqual(resolvePlateauAudioSlug(1, 'sahara', null, keys), 'plateau-1_desert-chaud');
  assert.strictEqual(resolvePlateauAudioSlug(2, 'savane', null, keys), 'plateau-2_savane');
  assert.strictEqual(
    resolvePlateauAudioSlug(2, 'foret_mediterraneenne', null, keys),
    'plateau-2_mediterranee',
  );
  assert.strictEqual(
    resolvePlateauAudioSlug(4, 'desert_froid', null, keys),
    'plateau-4_desert-froid',
  );
  assert.strictEqual(resolvePlateauAudioSlug(5, 'taiga', null, keys), 'plateau-5_taiga');
  assert.strictEqual(
    resolvePlateauAudioSlug(5, 'toundra', 'hiver', keys),
    'plateau-5_toundra-nuit',
  );
  assert.strictEqual(
    resolvePlateauAudioSlug(5, 'toundra-hiver', null, keys),
    'plateau-5_toundra-nuit',
  );
  assert.strictEqual(inferSaisonFromBiomeSlug('toundra-ete'), 'ete');
});

const PROD_AUDIO_KEYS = [
  'plateau-1_jungle',
  'plateau-1_desert-chaud',
  'plateau-2_savane',
  'plateau-2_mediterranee',
  'plateau-3_landes',
  'plateau-4_foret-caducifoliee',
  'plateau-4_desert-froid',
  'plateau-5_taiga',
  'plateau-5_toundra-jour',
  'plateau-5_toundra-nuit',
];

test('resolvePlateauAudioSlug — année en 4 plateaux : la piste suit le biome joué', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const k = PROD_AUDIO_KEYS;
  // Plateau 1 : jungle_afc / savane.
  assert.strictEqual(resolvePlateauAudioSlug(1, 'jungle_afc', null, k), 'plateau-1_jungle');
  assert.strictEqual(resolvePlateauAudioSlug(1, 'savane', null, k), 'plateau-2_savane');
  assert.strictEqual(resolvePlateauAudioSlug(1, null, null, k), 'plateau-1_jungle');
  // Plateau 2 : sahara / forêt méditerranéenne.
  assert.strictEqual(resolvePlateauAudioSlug(2, 'sahara', null, k), 'plateau-1_desert-chaud');
  assert.strictEqual(
    resolvePlateauAudioSlug(2, 'foret_mediterraneenne', null, k),
    'plateau-2_mediterranee',
  );
  assert.strictEqual(resolvePlateauAudioSlug(2, null, null, k), 'plateau-1_desert-chaud');
  // Plateau 3 : forêt caducifoliée / landes.
  assert.strictEqual(
    resolvePlateauAudioSlug(3, 'foret_caducifoliee', null, k),
    'plateau-4_foret-caducifoliee',
  );
  assert.strictEqual(resolvePlateauAudioSlug(3, 'landes', null, k), 'plateau-3_landes');
  assert.strictEqual(resolvePlateauAudioSlug(3, null, null, k), 'plateau-4_foret-caducifoliee');
  // Plateau 4 : taïga, puis toundra de jour, puis nuit polaire (sous-biomes de case).
  assert.strictEqual(resolvePlateauAudioSlug(4, 'taiga', null, k), 'plateau-5_taiga');
  assert.strictEqual(resolvePlateauAudioSlug(4, 'toundra_ete', null, k), 'plateau-5_toundra-jour');
  assert.strictEqual(resolvePlateauAudioSlug(4, 'toundra', null, k), 'plateau-5_toundra-jour');
  assert.strictEqual(
    resolvePlateauAudioSlug(4, 'toundra_hiver', null, k),
    'plateau-5_toundra-nuit',
  );
  assert.strictEqual(resolvePlateauAudioSlug(4, 'transition', null, k), 'plateau-5_taiga');
  assert.strictEqual(resolvePlateauAudioSlug(4, null, null, k), 'plateau-5_taiga');
});

test('resolvePlateauAudioSlug — une image de plateau ne devient jamais une musique', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  // Pistes attendues absentes : le repli par préfixe ne doit retenir que de l'audio.
  const keys = ['plateau-4_fond', 'plateau-4_desert-froid'];
  const index = {
    'plateau-4_fond': { relativePath: 'media-library/image/2026/10/fond.png' },
    'plateau-4_desert-froid': { relativePath: 'media-library/audio/2026/06/d.mp3' },
  };
  assert.strictEqual(
    resolvePlateauAudioSlug(4, 'taiga', null, keys, index),
    'plateau-4_desert-froid',
  );
  assert.strictEqual(
    resolvePlateauAudioSlug(4, 'taiga', null, ['plateau-4_fond'], {
      'plateau-4_fond': index['plateau-4_fond'],
    }),
    null,
  );
});

/**
 * Lot G&L ecrans-5, étape 1 — la médiathèque de prod a importé les pistes sous leur nom
 * d'origine (constat du 24/11, `/uploads/media-library/_keys.json`, hors dépôt). Jeu d'essai
 * **construit** (la prod n'est pas lue d'ici) : les dix noms de la médiathèque sous
 * `media-library/audio/…`, les clés `plateau-N_*`, et une image homonyme d'une piste.
 */
const MEDIATHEQUE_AUDIO = {
  jungle: { relativePath: 'media-library/audio/2026/11/jungle.mp3' },
  savane: { relativePath: 'media-library/audio/2026/11/savane.mp3' },
  desert: { relativePath: 'media-library/audio/2026/11/desert.mp3' },
  'mediterranee (1)': { relativePath: 'media-library/audio/2026/11/mediterranee (1).mp3' },
  'mediterranee (2)': { relativePath: 'media-library/audio/2026/11/mediterranee (2).mp3' },
  'foret caducifolie': { relativePath: 'media-library/audio/2026/11/foret caducifolie.mp3' },
  landes: { relativePath: 'media-library/audio/2026/11/landes.mp3' },
  taiga: { relativePath: 'media-library/audio/2026/11/taiga.mp3' },
  'toundra jour': { relativePath: 'media-library/audio/2026/11/toundra jour.mp3' },
  'toundra nuit': { relativePath: 'media-library/audio/2026/11/toundra nuit.mp3' },
};

/** Les clés `plateau-N_*` du tableau de la fiche, quand elles existent aussi. */
const CLES_PLATEAU_AUDIO = Object.fromEntries(
  [
    'plateau-1_jungle',
    'plateau-2_savane',
    'plateau-1_desert-chaud',
    'plateau-2_mediterranee',
    'plateau-4_foret-caducifoliee',
    'plateau-3_landes',
    'plateau-5_taiga',
    'plateau-5_toundra-jour',
    'plateau-5_toundra-nuit',
  ].map((k) => [k, { relativePath: `media-library/audio/2026/06/${k}.mp3` }]),
);

function resoudre(resolvePlateauAudioSlug, index, plateau, biome, saison = null) {
  return resolvePlateauAudioSlug(plateau, biome, saison, Object.keys(index), index);
}

test('resolvePlateauAudioSlug — les noms d’origine de la médiathèque jouent (ecrans-5)', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const idx = MEDIATHEQUE_AUDIO;
  const attendu = [
    [1, 'jungle_afc', 'jungle'],
    [1, 'savane', 'savane'],
    [2, 'sahara', 'desert'],
    [2, 'foret_mediterraneenne', 'mediterranee (2)'],
    [3, 'foret_caducifoliee', 'foret caducifolie'],
    [3, 'landes', 'landes'],
    [4, 'taiga', 'taiga'],
    [4, 'toundra_ete', 'toundra jour'],
    [4, 'toundra', 'toundra jour'],
    [4, 'toundra_hiver', 'toundra nuit'],
  ];
  for (const [plateau, biome, cle] of attendu) {
    assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, plateau, biome), cle, biome);
  }
  // Saison forcée : la nuit polaire.
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 4, 'toundra', 'hiver'), 'toundra nuit');
  // Piste par défaut d'un plateau : la liste de son biome (1 jungle, 2 sahara, 3 caducifoliée,
  // 4 et 5 taïga).
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 1, null), 'jungle');
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 2, null), 'desert');
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 3, null), 'foret caducifolie');
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 4, 'transition'), 'taiga');
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 5, null), 'taiga');
});

test('resolvePlateauAudioSlug — « mediterranee (2) » passe avant « (1) », qui la remplace', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const sansDeux = { ...MEDIATHEQUE_AUDIO };
  delete sansDeux['mediterranee (2)'];
  assert.strictEqual(
    resoudre(resolvePlateauAudioSlug, sansDeux, 2, 'foret_mediterraneenne'),
    'mediterranee (1)',
  );
});

test('resolvePlateauAudioSlug — la clé plateau-N_* passe devant le nom d’origine', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const idx = { ...MEDIATHEQUE_AUDIO, ...CLES_PLATEAU_AUDIO };
  const attendu = [
    [1, 'jungle_afc', 'plateau-1_jungle'],
    [1, 'savane', 'plateau-2_savane'],
    [2, 'sahara', 'plateau-1_desert-chaud'],
    [2, 'foret_mediterraneenne', 'plateau-2_mediterranee'],
    [3, 'foret_caducifoliee', 'plateau-4_foret-caducifoliee'],
    [3, 'landes', 'plateau-3_landes'],
    [4, 'taiga', 'plateau-5_taiga'],
    [4, 'toundra_ete', 'plateau-5_toundra-jour'],
    [4, 'toundra_hiver', 'plateau-5_toundra-nuit'],
  ];
  for (const [plateau, biome, cle] of attendu) {
    assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, plateau, biome), cle, biome);
  }
});

test('resolvePlateauAudioSlug — une image homonyme d’une piste n’est jamais retenue', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const imageSavane = { relativePath: 'media-library/image/2026/11/savane.png' };
  // L'image seule : aucune musique (ni par le nom, ni par la piste par défaut du plateau).
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, { savane: imageSavane }, 1, 'savane'), null);
  // L'image à côté des autres pistes : elle n'est pas retenue, la piste par défaut du plateau
  // joue à sa place.
  const idx = { ...MEDIATHEQUE_AUDIO, savane: imageSavane };
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx, 1, 'savane'), 'jungle');
  // Une image sous le nom d'une clé plateau-N_* ne passe pas devant le son d'origine.
  const idx2 = {
    ...MEDIATHEQUE_AUDIO,
    'plateau-5_taiga': { relativePath: 'media-library/image/2026/11/plateau-5_taiga.png' },
  };
  assert.strictEqual(resoudre(resolvePlateauAudioSlug, idx2, 4, 'taiga'), 'taiga');
});

test('resolvePlateauAudioSlug — biomes hors trajet : clé unique, inchangée', async () => {
  const { resolvePlateauAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  assert.strictEqual(
    resolvePlateauAudioSlug(4, 'desert_froid', null, ['plateau-4_desert-froid']),
    'plateau-4_desert-froid',
  );
  // Sans leur clé historique, ils retombent sur la piste par défaut du plateau (ecrans-5).
  assert.strictEqual(
    resoudre(resolvePlateauAudioSlug, MEDIATHEQUE_AUDIO, 4, 'desert_froid'),
    'taiga',
  );
});

/** Lot G&L ecrans-5, étape 3 — la musique d'intro de l'app ne prend plus une image. */
test('resolveIntroAudioSlug — une clé d’image rend null, une clé audio rend la clé', async () => {
  const { resolveIntroAudioSlug } = await import('../src/gl/utils/resolvePlateauAudioSlug.js');
  const image = { relativePath: 'media-library/image/2026/10/intro_01_la-boite.png' };
  // `intro_01_la-boite` est une image de l'intro : jamais une musique.
  assert.strictEqual(
    resolveIntroAudioSlug(['intro_01_la-boite'], { 'intro_01_la-boite': image }),
    null,
  );
  // Ni par le repli sur toute clé `intro_*`.
  const images = {
    'intro_01_la-boite': image,
    'intro_02_le-copiste': { relativePath: 'media-library/image/2026/10/intro_02.png' },
  };
  assert.strictEqual(resolveIntroAudioSlug(Object.keys(images), images), null);
  // Sans index, on ne sait pas ce qu'est la clé : rien n'est retenu.
  assert.strictEqual(resolveIntroAudioSlug(['intro_01_la-boite']), null);
  // Une vraie piste audio est retenue, devant les images.
  const avecSon = {
    ...images,
    intro_ambiance: { relativePath: 'media-library/audio/2026/11/intro_ambiance.mp3' },
  };
  assert.strictEqual(resolveIntroAudioSlug(Object.keys(avecSon), avecSon), 'intro_ambiance');
  const autreSon = {
    ...images,
    'intro_theme-audio': { relativePath: 'media-library/audio/2026/11/theme.mp3' },
  };
  assert.strictEqual(resolveIntroAudioSlug(Object.keys(autreSon), autreSon), 'intro_theme-audio');
});
