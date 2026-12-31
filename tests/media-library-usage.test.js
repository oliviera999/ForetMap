'use strict';

// Tests du cœur pur du scanner d'usage (sans base de données).

const { test } = require('node:test');
const assert = require('node:assert');
const {
  extractMediaUrlRefs,
  extractIntroSlugRefs,
  buildItemLookup,
  resolveRef,
  collectUsageFromRows,
  usageMapToObject,
  buildSelectColumns,
  conventionLocationsForItem,
  collectConventionUsage,
  GL_SOURCES,
} = require('../lib/mediaLibraryUsage');

const ITEMS = [
  { relativePath: 'media-library/image/2026/06/aaa.png', stableKey: 'embleme_foret' },
  { relativePath: 'media-library/image/2026/06/bbb.png', stableKey: 'intro_01_la-boite' },
  { relativePath: 'media-library/audio/2026/06/ccc.mp3', stableKey: 'intro_audio_loop' },
  { relativePath: 'media-library/image/2026/06/ddd.png', stableKey: 'unused_one' },
];

function glSource(table) {
  return GL_SOURCES.find((s) => s.table === table);
}

test('extractMediaUrlRefs trouve les URLs média-library dans markdown et JSON', () => {
  assert.deepStrictEqual(
    extractMediaUrlRefs('Voir ![x](/uploads/media-library/image/2026/06/aaa.png) et fin'),
    ['media-library/image/2026/06/aaa.png'],
  );
  assert.deepStrictEqual(
    extractMediaUrlRefs('[{"url":"/uploads/media-library/image/2026/06/bbb.png"}]'),
    ['media-library/image/2026/06/bbb.png'],
  );
  assert.deepStrictEqual(extractMediaUrlRefs('aucune image ici'), []);
  assert.deepStrictEqual(extractMediaUrlRefs(null), []);
});

test('extractIntroSlugRefs extrait les clés de scènes et audio', () => {
  const value = JSON.stringify({
    scenes: [
      { id: 'boite', imageKey: 'GL_intro_01_la-boite' },
      { id: 'seuil', imageKey: '' },
    ],
    audio: { loopKey: 'GL_intro_audio_loop', finalKey: '' },
  });
  assert.deepStrictEqual(extractIntroSlugRefs(value), [
    { slug: 'GL_intro_01_la-boite', field: 'scène boite' },
    { slug: 'GL_intro_audio_loop', field: 'audio (boucle)' },
  ]);
  assert.deepStrictEqual(extractIntroSlugRefs('json invalide {'), []);
});

test('resolveRef apparie URL et slug (avec normalisation GL_)', () => {
  const lookup = buildItemLookup(ITEMS);
  assert.strictEqual(
    resolveRef(lookup, { kind: 'url', value: 'media-library/image/2026/06/aaa.png' }),
    'media-library/image/2026/06/aaa.png',
  );
  // slug stocké en config = GL_intro_01_la-boite → clé stable = intro_01_la-boite
  assert.strictEqual(
    resolveRef(lookup, { kind: 'slug', value: 'GL_intro_01_la-boite' }),
    'media-library/image/2026/06/bbb.png',
  );
  assert.strictEqual(resolveRef(lookup, { kind: 'url', value: 'media-library/inconnu.png' }), null);
});

test('collectUsageFromRows — gl_chapters (URL directe + markdown)', () => {
  const lookup = buildItemLookup(ITEMS);
  const usageMap = new Map();
  const columns = new Set(['id', 'title', 'map_image_url', 'story_markdown']);
  const rows = [
    {
      id: 7,
      title: 'Forêt',
      map_image_url: '/uploads/media-library/image/2026/06/aaa.png',
      story_markdown: 'récit ![y](/uploads/media-library/image/2026/06/bbb.png)',
    },
  ];
  collectUsageFromRows(
    { source: glSource('gl_chapters'), rows, columns, app: 'gl', lookup },
    usageMap,
  );
  const usage = usageMapToObject(usageMap);

  const aaa = usage['media-library/image/2026/06/aaa.png'];
  assert.strictEqual(aaa.count, 1);
  assert.deepStrictEqual(aaa.locations[0], {
    app: 'gl',
    kind: 'Chapitre',
    label: 'Forêt',
    field: 'image de carte',
    id: 7,
  });
  assert.strictEqual(usage['media-library/image/2026/06/bbb.png'].locations[0].field, 'récit');
});

test('collectUsageFromRows — gl_settings intro (slugs)', () => {
  const lookup = buildItemLookup(ITEMS);
  const usageMap = new Map();
  const columns = new Set(['key', 'value_json']);
  const rows = [
    {
      key: 'content.intro',
      value_json: JSON.stringify({
        scenes: [{ id: 'boite', imageKey: 'GL_intro_01_la-boite' }],
        audio: { loopKey: 'GL_intro_audio_loop' },
      }),
    },
    { key: 'modules', value_json: '{"intro_enabled":true}' },
  ];
  collectUsageFromRows(
    { source: glSource('gl_settings'), rows, columns, app: 'gl', lookup },
    usageMap,
  );
  const usage = usageMapToObject(usageMap);

  assert.strictEqual(
    usage['media-library/image/2026/06/bbb.png'].locations[0].kind,
    'Intro / réglages',
  );
  assert.strictEqual(usage['media-library/audio/2026/06/ccc.mp3'].count, 1);
  // média non référencé : absent de l'index
  assert.strictEqual(usage['media-library/image/2026/06/ddd.png'], undefined);
});

test('collectUsageFromRows déduplique les emplacements identiques', () => {
  const lookup = buildItemLookup(ITEMS);
  const usageMap = new Map();
  const columns = new Set(['id', 'title', 'map_image_url']);
  const rows = [
    { id: 1, title: 'A', map_image_url: '/uploads/media-library/image/2026/06/aaa.png' },
    { id: 1, title: 'A', map_image_url: '/uploads/media-library/image/2026/06/aaa.png' },
  ];
  collectUsageFromRows(
    { source: glSource('gl_chapters'), rows, columns, app: 'gl', lookup },
    usageMap,
  );
  assert.strictEqual(usageMapToObject(usageMap)['media-library/image/2026/06/aaa.png'].count, 1);
});

test('buildSelectColumns ne sélectionne que les colonnes présentes', () => {
  const cols = new Set(['id', 'title', 'map_image_url']); // sans story_markdown ni theme_json
  const selected = buildSelectColumns(glSource('gl_chapters'), cols);
  assert.deepStrictEqual(selected, ['id', 'title', 'map_image_url']);
});

test('conventionLocationsForItem — scènes de récit, feuillets, plateaux, biomes, intro', () => {
  const recit = conventionLocationsForItem({
    stableKey: 'recit_02-chap2_la-dune',
    mediaType: 'image',
  });
  assert.strictEqual(recit.length, 1);
  assert.strictEqual(recit[0].label, 'Histoire — chapitre 2');
  assert.strictEqual(recit[0].field, 'scène de récit');

  const prologue = conventionLocationsForItem({ stableKey: 'recit_00-prologue_la-boite' });
  assert.strictEqual(prologue[0].label, 'Histoire — prologue');

  const feuillet = conventionLocationsForItem({ stableKey: 'recit_feuillet-action_ep-v-03_scene' });
  assert.strictEqual(feuillet[0].label, 'Feuillet de Sélène ep-v-03');

  const board = conventionLocationsForItem({ stableKey: 'plateau-3_landes', mediaType: 'image' });
  assert.strictEqual(board[0].label, 'Plateau 3');
  assert.strictEqual(board[0].field, 'fond de plateau');

  const music = conventionLocationsForItem({ stableKey: 'plateau-3_landes', mediaType: 'audio' });
  assert.strictEqual(music[0].field, 'musique d’ambiance');

  // La médiathèque porte les musiques sous leur nom d'origine : le jeu les joue aussi.
  const origine = conventionLocationsForItem({ stableKey: 'desert (2)', mediaType: 'audio' });
  assert.strictEqual(origine.length, 1);
  assert.strictEqual(origine[0].field, 'musique d’ambiance');
  assert.deepStrictEqual(
    conventionLocationsForItem({ stableKey: 'desert (2)', mediaType: 'image' }),
    [],
  );
  assert.deepStrictEqual(
    conventionLocationsForItem({ stableKey: 'desert froid', mediaType: 'audio' }),
    [],
  );

  const biome = conventionLocationsForItem({ stableKey: 'biome_jungle', mediaType: 'image' });
  assert.strictEqual(biome.length, 1);
  assert.ok(biome[0].label.startsWith('Biome '));

  const intro = conventionLocationsForItem({ stableKey: 'intro_01_la-boite' });
  assert.ok(intro.some((loc) => loc.label === 'Intro Gnomes & Licornes'));

  // typo récit : aucun emplacement convention (sera signalée par l'audit)
  assert.deepStrictEqual(conventionLocationsForItem({ stableKey: 'recit_1-chap1_typo' }), []);
  assert.deepStrictEqual(conventionLocationsForItem({ stableKey: '' }), []);
});

test('conventionLocationsForItem — une image demandée par un écran est « Utilisée »', () => {
  for (const stableKey of [
    'table_p1_portrait',
    'carte_job_gnome_eclaireur',
    'carte_ts_licorne_question',
    'icone_gemme',
    'icone_sort_sl037',
    'page_rouleau',
    'olu_portrait_p2',
    'joie_jungle_lianes-chimpanzes',
  ]) {
    const lieux = conventionLocationsForItem({ stableKey, mediaType: 'image' });
    assert.deepStrictEqual(
      lieux.map((lieu) => lieu.label),
      ['Écrans du jeu'],
      stableKey,
    );
  }
  for (const stableKey of ['pierre_vierge', 'veillee_toile', 'icone_oiseau', 'photo_libre']) {
    assert.deepStrictEqual(conventionLocationsForItem({ stableKey, mediaType: 'image' }), []);
  }
});

test('collectConventionUsage — un média conventionnel n’est plus « Inutilisée »', () => {
  const items = [
    {
      relativePath: 'media-library/image/2026/06/scene.png',
      stableKey: 'recit_01-chap1_le-carnet',
      mediaType: 'image',
    },
    {
      relativePath: 'media-library/image/2026/06/autre.png',
      stableKey: 'photo_libre',
      mediaType: 'image',
    },
  ];
  const usageMap = new Map();
  collectConventionUsage(items, usageMap);
  const usage = usageMapToObject(usageMap);

  const scene = usage['media-library/image/2026/06/scene.png'];
  assert.strictEqual(scene.count, 1);
  assert.deepStrictEqual(scene.locations[0], {
    app: 'gl',
    kind: 'Convention médiathèque',
    label: 'Histoire — chapitre 1',
    field: 'scène de récit',
    id: 'recit_01-chap1_le-carnet',
  });
  assert.strictEqual(usage['media-library/image/2026/06/autre.png'], undefined);
});

// ---------------------------------------------------------------------------
// Audit G&L du 02/12/2026, C28 : mode strict (contrôle de « Tout effacer ») et sources oubliées.
// ---------------------------------------------------------------------------

const mediaLibraryUsage = require('../lib/mediaLibraryUsage');

function erreurMysql(code, errno) {
  const err = new Error(code);
  err.code = code;
  err.errno = errno;
  return err;
}

/** `queryAll` factice : `SHOW COLUMNS` rend `id`, `SELECT` rend `rows` ; `panne(sql)` peut lever. */
function fauxQueryAll({ panne = () => null, rows = [] } = {}) {
  return async (sql) => {
    const err = panne(String(sql));
    if (err) throw err;
    if (/^SHOW COLUMNS/.test(sql)) return [{ Field: 'id' }, { Field: 'map_image_url' }];
    return rows;
  };
}

test('C28 — mode strict : un SELECT en échec remonte en 503 USAGE_ILLISIBLE', async () => {
  const queryAll = fauxQueryAll({
    panne: (sql) => (/^SELECT/.test(sql) ? erreurMysql('ER_ACCESS_DENIED_ERROR', 1142) : null),
  });
  await assert.rejects(
    () => mediaLibraryUsage.collectMediaLibraryUsage({ queryAll }, { app: 'gl', strict: true }),
    (err) => err.status === 503 && err.code === 'USAGE_ILLISIBLE',
  );
});

test('C28 — mode strict : un SHOW COLUMNS en échec remonte', async () => {
  const queryAll = fauxQueryAll({
    panne: (sql) => (/^SHOW COLUMNS/.test(sql) ? erreurMysql('PROTOCOL_CONNECTION_LOST') : null),
  });
  await assert.rejects(
    () => mediaLibraryUsage.collectMediaLibraryUsage({ queryAll }, { app: 'gl', strict: true }),
    (err) => err.status === 503 && err.code === 'USAGE_ILLISIBLE',
  );
});

test('C28 — mode strict : une table absente (1146) est tolérée', async () => {
  const queryAll = fauxQueryAll({
    panne: (sql) =>
      /gl_player_journal_articles/.test(sql) ? erreurMysql('ER_NO_SUCH_TABLE', 1146) : null,
  });
  const usage = await mediaLibraryUsage.collectMediaLibraryUsage(
    { queryAll },
    { app: 'gl', strict: true },
  );
  assert.strictEqual(typeof usage, 'object');
});

test('C28 — mode strict : une source qui atteint ROW_LIMIT lève « usage incomplet »', async () => {
  const rows = Array.from({ length: mediaLibraryUsage.ROW_LIMIT }, (_, i) => ({ id: i + 1 }));
  const queryAll = fauxQueryAll({ rows });
  await assert.rejects(
    () => mediaLibraryUsage.collectMediaLibraryUsage({ queryAll }, { app: 'gl', strict: true }),
    (err) => err.status === 503 && err.code === 'USAGE_ILLISIBLE' && /incomplet/.test(err.message),
  );
});

test('C28 — mode strict : ni lecture ni écriture du cache', async () => {
  const appels = { get: 0, set: 0 };
  const cache = {
    get: () => {
      appels.get += 1;
      return { 'media-library/x.png': { count: 0, locations: [] } };
    },
    set: () => {
      appels.set += 1;
    },
  };
  const usage = await mediaLibraryUsage.collectMediaLibraryUsage(
    { queryAll: fauxQueryAll() },
    { app: 'gl', strict: true, cache },
  );
  assert.deepStrictEqual(appels, { get: 0, set: 0 });
  assert.strictEqual(usage['media-library/x.png'], undefined, 'valeur du cache ignorée');
});

test('C28 — mode par défaut inchangé : les erreurs de source sont ignorées', async () => {
  const queryAll = fauxQueryAll({
    panne: (sql) => (/^SELECT/.test(sql) ? erreurMysql('ER_ACCESS_DENIED_ERROR', 1142) : null),
  });
  const usage = await mediaLibraryUsage.collectMediaLibraryUsage({ queryAll }, { app: 'gl' });
  assert.strictEqual(typeof usage, 'object');
  const rows = Array.from({ length: mediaLibraryUsage.ROW_LIMIT }, (_, i) => ({ id: i + 1 }));
  await mediaLibraryUsage.collectMediaLibraryUsage(
    { queryAll: fauxQueryAll({ rows }) },
    { app: 'gl' },
  );
});

test('C28 — sources nouvelles : musique des zones du royaume et icônes des repères', () => {
  const zones = glSource('gl_kingdom_zones');
  const colonnesZones = zones.refColumns.map((rc) => rc.column);
  assert.ok(colonnesZones.includes('music_url'));
  assert.ok(colonnesZones.includes('music_urls_json'));
  const reperes = glSource('gl_chapter_markers');
  assert.ok(reperes, 'gl_chapter_markers est une source');
  assert.ok(reperes.refColumns.some((rc) => rc.column === 'icon_url'));

  const lookup = buildItemLookup([
    { relativePath: 'media-library/audio/2026/06/zone.mp3' },
    { relativePath: 'media-library/audio/2026/06/zone2.mp3' },
    { relativePath: 'media-library/image/2026/06/icone.png' },
  ]);
  const usageMap = new Map();
  collectUsageFromRows(
    {
      source: zones,
      rows: [
        {
          id: 3,
          label: 'Clairière',
          music_url: '/uploads/media-library/audio/2026/06/zone.mp3',
          music_urls_json: JSON.stringify(['/uploads/media-library/audio/2026/06/zone2.mp3']),
        },
      ],
      columns: ['id', 'label', 'music_url', 'music_urls_json'],
      app: 'gl',
      lookup,
    },
    usageMap,
  );
  collectUsageFromRows(
    {
      source: reperes,
      rows: [
        { id: 9, label: 'Case 4', icon_url: '/uploads/media-library/image/2026/06/icone.png' },
      ],
      columns: ['id', 'label', 'icon_url'],
      app: 'gl',
      lookup,
    },
    usageMap,
  );
  const usage = usageMapToObject(usageMap);
  assert.strictEqual(usage['media-library/audio/2026/06/zone.mp3'].count, 1);
  assert.strictEqual(usage['media-library/audio/2026/06/zone2.mp3'].count, 1);
  assert.strictEqual(usage['media-library/image/2026/06/icone.png'].count, 1);
});

test('C34 — source chimères : image d’une chimère, validée ou non, comptée comme usage', () => {
  const chimeres = glSource('gl_game_chimeres');
  assert.ok(chimeres, 'gl_game_chimeres est une source');
  assert.strictEqual(chimeres.label, 'Chimère');
  assert.ok(chimeres.labelCandidates.includes('nom'));
  assert.deepStrictEqual(
    chimeres.refColumns.map((rc) => rc.column),
    ['image_url'],
  );
  assert.ok(!chimeres.where, 'toutes les lignes, pas seulement les validées');

  const lookup = buildItemLookup([
    { relativePath: 'media-library/image/2026/12/chimere.png' },
    { relativePath: 'media-library/image/2026/12/brouillon.png' },
  ]);
  const usageMap = new Map();
  collectUsageFromRows(
    {
      source: chimeres,
      rows: [
        {
          id: 1,
          label: 'Hibourdon',
          image_url: '/uploads/media-library/image/2026/12/chimere.png',
        },
        {
          id: 2,
          label: 'Escarlièvre',
          image_url: '/uploads/media-library/image/2026/12/brouillon.png',
        },
      ],
      columns: ['id', 'label', 'image_url'],
      app: 'gl',
      lookup,
    },
    usageMap,
  );
  const usage = usageMapToObject(usageMap);
  assert.strictEqual(usage['media-library/image/2026/12/chimere.png'].count, 1);
  assert.strictEqual(usage['media-library/image/2026/12/brouillon.png'].count, 1);
});

test('une ancienne adresse `image/gl-*` compte pour l’image que le jeu affiche à sa place', () => {
  const lookup = buildItemLookup([
    {
      relativePath: 'media-library/image/2026/12/cote.webp',
      stableKey: 'biome-realiste_toundra-hiver_2',
    },
    {
      relativePath: 'media-library/image/2026/12/riviere.webp',
      stableKey: 'biome-realiste_jungle-riviere',
    },
    { relativePath: 'media-library/image/2026/12/autre.webp', stableKey: 'biome-realiste_taiga' },
  ]);
  const usageMap = new Map();
  collectUsageFromRows(
    {
      source: glSource('gl_lore_feuillets'),
      app: 'gl',
      lookup,
      columns: ['feuillet_code', 'titre', 'image_url', 'texte'],
      rows: [
        {
          feuillet_code: 'ep-I-15',
          titre: 'Le bout du monde',
          image_url: '/uploads/media-library/image/gl-biome-toundra-scene-cote.png',
          texte: '',
        },
        {
          feuillet_code: 'ep-x',
          titre: 'Au fil de l’eau',
          image_url: null,
          texte:
            '![La rivière](/uploads/media-library/image/gl-biome-jungle-afc-scene-riviere.png)',
        },
        {
          feuillet_code: 'ep-y',
          titre: 'Adresse inconnue',
          image_url: '/uploads/media-library/image/gl-biome-inconnu.png',
          texte: '',
        },
      ],
    },
    usageMap,
  );
  const usage = usageMapToObject(usageMap);
  assert.deepStrictEqual(Object.keys(usage).sort(), [
    'media-library/image/2026/12/cote.webp',
    'media-library/image/2026/12/riviere.webp',
  ]);
  const [lieu] = usage['media-library/image/2026/12/cote.webp'].locations;
  assert.strictEqual(lieu.kind, 'Feuillet de Sélène');
  assert.strictEqual(lieu.field, 'illustration');
});
