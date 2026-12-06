'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const XLSX = require('xlsx');
const {
  CHAPTERS_SHEET,
  MARKERS_SHEET,
  ZONES_SHEET,
  buildChapterPayload,
  validateChapterPayload,
  buildMarkerPayload,
  validateMarkerPayload,
  buildZonePayload,
  validateZonePayload,
  parseChaptersWorkbook,
  buildChaptersTemplateWorkbook,
  normalizeExportScope,
  applyChaptersImport,
} = require('../lib/glChaptersImport');
const { CHARTE_SHEET } = require('../lib/glChapterCharteImport');

function buildWorkbookBuffer(sheets) {
  const wb = XLSX.utils.book_new();
  for (const { name, data } of sheets) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

test('normalizeExportScope défaut content', () => {
  assert.strictEqual(normalizeExportScope(''), 'content');
  assert.strictEqual(normalizeExportScope('full'), 'full');
  assert.strictEqual(normalizeExportScope('invalid'), 'content');
});

test('buildChapterPayload parse biomes et sorts CSV', () => {
  const payload = buildChapterPayload({
    slug: 'test-chap',
    titre: 'Titre',
    biomes_slugs: 'foret_temperee, lisiere',
    sorts_codes: 'SL01, SL02',
    histoire_markdown: 'Histoire',
  });
  assert.strictEqual(payload.slug, 'test-chap');
  assert.deepStrictEqual(payload.biomeSlugs, ['foret_temperee', 'lisiere']);
  assert.deepStrictEqual(payload.spellCodes, ['SL01', 'SL02']);
  assert.strictEqual(payload.hasStoryMarkdown, true);
});

test('validateChapterPayload refuse slug vide', () => {
  const errors = validateChapterPayload(buildChapterPayload({ titre: 'X' }), 2);
  assert.ok(errors.some((e) => e.field === 'slug'));
});

test('buildMarkerPayload et validation repère', () => {
  const payload = buildMarkerPayload({
    chapitre_slug: 'foret-magique',
    label: 'Départ',
    x_pct: '25',
    y_pct: '30',
    type_evenement: 'start',
  });
  assert.strictEqual(payload.chapterSlug, 'foret-magique');
  assert.strictEqual(payload.xPct, 25);
  const known = new Set(['foret-magique']);
  assert.strictEqual(validateMarkerPayload(payload, 2, known).length, 0);
});

test('buildMarkerPayload garde la saison du sous-biome (aller-retour export → import)', () => {
  const sousBiome = (value) =>
    buildMarkerPayload({
      chapitre_slug: 'x',
      label: 'X',
      x_pct: '1',
      y_pct: '1',
      sous_biome_slug: value,
    }).sousBiomeSlug;
  // La musique de plateau tire la nuit polaire de `toundra_hiver` : l'import ne doit plus
  // l'aplatir en `toundra`.
  assert.strictEqual(sousBiome('toundra_hiver'), 'toundra_hiver');
  assert.strictEqual(sousBiome('toundra-ete'), 'toundra_ete');
  assert.strictEqual(sousBiome('transition'), 'transition');
  assert.strictEqual(sousBiome('jungle'), 'jungle_afc');
  assert.strictEqual(sousBiome('valeur-libre'), 'valeur_libre');
  assert.strictEqual(sousBiome(''), null);
});

test('validateMarkerPayload refuse chapitre inconnu', () => {
  const payload = buildMarkerPayload({
    chapitre_slug: 'inconnu',
    label: 'X',
    x_pct: '10',
    y_pct: '10',
  });
  const errors = validateMarkerPayload(payload, 2, new Set());
  assert.ok(errors.some((e) => e.field === 'chapitre_slug'));
});

test('buildZonePayload parse points_json', () => {
  const payload = buildZonePayload({
    chapitre_slug: 'foret-magique',
    label: 'Zone A',
    points_json: '[{"x":10,"y":10},{"x":50,"y":10},{"x":50,"y":50}]',
  });
  assert.strictEqual(payload.label, 'Zone A');
  assert.ok(Array.isArray(payload.points));
  assert.strictEqual(validateZonePayload(payload, 2, new Set(['foret-magique'])).length, 0);
});

test('parseChaptersWorkbook lit les feuilles présentes', async () => {
  const buffer = buildWorkbookBuffer([
    {
      name: CHAPTERS_SHEET,
      data: [
        [
          'slug',
          'titre',
          'ordre',
          'biome',
          'biomes_slugs',
          'sorts_codes',
          'image_carte_url',
          'histoire_markdown',
          'biotope_markdown',
          'biocenose_markdown',
          'sortileges_markdown',
        ],
        ['exemple', 'Exemple', '1', '', '', '', '', '', '', '', ''],
      ],
    },
    {
      name: MARKERS_SHEET,
      data: [
        [
          'chapitre_slug',
          'id',
          'label',
          'x_pct',
          'y_pct',
          'type_evenement',
          'description',
          'ordre',
          'qcm_categorie_slug',
          'qcm_question_code',
          'mode_affichage',
          'emoji',
          'icon_url',
          'event_config_json',
        ],
        ['exemple', '', 'Repère', '20', '20', 'start', '', '0', '', '', 'label', '', '', ''],
      ],
    },
  ]);
  const parsed = await parseChaptersWorkbook(buffer);
  assert.strictEqual(parsed.chapterRows.length, 1);
  assert.strictEqual(parsed.markerRows.length, 1);
  assert.strictEqual(parsed.hasMarkersSheet, true);
  assert.strictEqual(parsed.hasZonesSheet, false);
});

test('buildChaptersTemplateWorkbook scope full inclut 4 feuilles', async () => {
  const buffer = await buildChaptersTemplateWorkbook('full');
  const wb = XLSX.read(buffer, { type: 'buffer' });
  assert.ok(wb.SheetNames.includes(CHAPTERS_SHEET));
  assert.ok(wb.SheetNames.includes(MARKERS_SHEET));
  assert.ok(wb.SheetNames.includes(ZONES_SHEET));
  assert.ok(wb.SheetNames.includes(CHARTE_SHEET));
});

test('buildChaptersTemplateWorkbook scope content une seule feuille', async () => {
  const buffer = await buildChaptersTemplateWorkbook('content');
  const wb = XLSX.read(buffer, { type: 'buffer' });
  assert.deepStrictEqual(wb.SheetNames, [CHAPTERS_SHEET]);
});

// Audit GL du 02/12/2026, lot E — C26 (§ 13.4, point 8) : la resynchronisation des repères
// compte les équipes de parties non terminées posées sur les repères supprimés, en
// simulation comme en application (`totals.teams_reset`, `reperes_occupes`).
function fakeSyncDeps({ teams }) {
  const writes = [];
  const markers = [
    { id: 11, chapter_id: 1, label: 'Départ' },
    { id: 12, chapter_id: 1, label: 'Case condamnée' },
  ];
  return {
    writes,
    deps: {
      async queryAll(sql, params = []) {
        const q = String(sql);
        if (/FROM gl_chapters/.test(q)) {
          return [{ id: 1, slug: 'chap-1', title: 'Chapitre 1', order_index: 0 }];
        }
        if (/SELECT id, label FROM gl_chapter_markers/.test(q)) {
          return markers.filter((m) => m.chapter_id === Number(params[0]));
        }
        // Audit G&L du 03/12/2026 (C29) : recalcul des rangs de zone après l'application.
        if (/SELECT id, x_pct, y_pct, order_index FROM gl_chapter_markers/.test(q)) return [];
        if (/FROM gl_teams t/.test(q)) {
          const ids = params.map(Number);
          return teams.filter(
            (t) => ids.includes(t.position_marker_id) && t.game_status !== 'ended',
          );
        }
        throw new Error(`Lecture inattendue : ${q}`);
      },
      async execute(sql, params = []) {
        writes.push({ sql: String(sql), params });
        return { insertId: 0, affectedRows: 1 };
      },
    },
  };
}

const SYNC_PARSED = {
  chapterRows: [],
  markerRows: [{ chapitre_slug: 'chap-1', id: '11', label: 'Départ', x_pct: '1', y_pct: '1' }],
  zoneRows: [],
  charteRows: [],
  hasMarkersSheet: true,
  hasZonesSheet: false,
  hasCharteSheet: false,
};
const SYNC_TEAMS = [
  { team_id: 31, game_id: 5, game_status: 'live', position_marker_id: 12 },
  { team_id: 32, game_id: 6, game_status: 'ended', position_marker_id: 12 },
  { team_id: 33, game_id: 5, game_status: 'live', position_marker_id: 11 },
];

test('C26 import : la simulation annonce les équipes renvoyées au départ sans rien écrire', async () => {
  const { deps, writes } = fakeSyncDeps({ teams: SYNC_TEAMS });
  const report = await applyChaptersImport(deps, SYNC_PARSED, {
    dryRun: true,
    syncReperes: true,
  });
  assert.strictEqual(report.totals.markers_deleted, 1);
  assert.strictEqual(report.totals.teams_reset, 1);
  assert.deepStrictEqual(report.reperes_occupes, [
    {
      markerId: 12,
      label: 'Case condamnée',
      chapterSlug: 'chap-1',
      teamId: 31,
      gameId: 5,
      gameStatus: 'live',
    },
  ]);
  assert.strictEqual(writes.length, 0);
});

test('C26 import : l’application compte aussi les équipes renvoyées au départ', async () => {
  const { deps, writes } = fakeSyncDeps({ teams: SYNC_TEAMS });
  const report = await applyChaptersImport(deps, SYNC_PARSED, {
    dryRun: false,
    syncReperes: true,
  });
  assert.strictEqual(report.totals.markers_deleted, 1);
  assert.strictEqual(report.totals.teams_reset, 1);
  assert.strictEqual(report.reperes_occupes.length, 1);
  assert.ok(writes.some((w) => /DELETE FROM gl_chapter_markers/.test(w.sql)));
});

test('C26 import : sans resynchronisation, aucun comptage', async () => {
  const { deps } = fakeSyncDeps({ teams: SYNC_TEAMS });
  const report = await applyChaptersImport(deps, SYNC_PARSED, {
    dryRun: true,
    syncReperes: false,
  });
  assert.strictEqual(report.totals.markers_deleted, 0);
  assert.strictEqual(report.totals.teams_reset, 0);
  assert.deepStrictEqual(report.reperes_occupes, []);
});

// Audit G&L du 03/12/2026, lot C — C29 : une resynchronisation des repères recalcule, à la fin
// de l'application et hors simulation, `rang_case` des zones de chaque chapitre touché.
function fakeRangDeps() {
  const writes = [];
  const markers = [
    { id: 11, chapter_id: 1, label: 'Départ', x_pct: 10, y_pct: 50, order_index: 0 },
    { id: 12, chapter_id: 1, label: 'Case condamnée', x_pct: 50, y_pct: 50, order_index: 1 },
    { id: 13, chapter_id: 1, label: 'Camp', x_pct: 90, y_pct: 50, order_index: 2 },
  ];
  const zones = [
    { id: 71, chapter_id: 1, centre_x: 0.45, centre_y: 0.5, rang_case: 1 },
    { id: 72, chapter_id: 1, centre_x: 0.9, centre_y: 0.5, rang_case: 2 },
  ];
  return {
    writes,
    deps: {
      async queryAll(sql, params = []) {
        const q = String(sql);
        if (/FROM gl_chapters/.test(q)) {
          return [{ id: 1, slug: 'chap-1', title: 'Chapitre 1', order_index: 0 }];
        }
        if (/SELECT id, label FROM gl_chapter_markers/.test(q)) {
          return markers.filter((m) => m.chapter_id === Number(params[0]));
        }
        if (/SELECT id, x_pct, y_pct, order_index FROM gl_chapter_markers/.test(q)) {
          return markers
            .filter((m) => m.chapter_id === Number(params[0]))
            .sort((a, b) => a.order_index - b.order_index || a.id - b.id);
        }
        if (/FROM gl_chasse_zones/.test(q)) {
          return zones.filter((z) => z.chapter_id === Number(params[0]));
        }
        if (/FROM gl_teams t/.test(q)) return [];
        throw new Error(`Lecture inattendue : ${q}`);
      },
      async execute(sql, params = []) {
        const q = String(sql);
        writes.push({ sql: q, params });
        if (/UPDATE gl_chapter_markers/.test(q)) {
          const m = markers.find((x) => x.id === Number(params[14]));
          if (m) Object.assign(m, { x_pct: params[0], y_pct: params[1], order_index: params[13] });
        } else if (/DELETE FROM gl_chapter_markers/.test(q)) {
          const ids = params.slice(1).map(Number);
          for (let i = markers.length - 1; i >= 0; i -= 1) {
            if (ids.includes(markers[i].id)) markers.splice(i, 1);
          }
        } else if (/UPDATE gl_chasse_zones SET rang_case/.test(q)) {
          const z = zones.find((x) => x.id === Number(params[1]));
          if (z) z.rang_case = params[0];
        }
        return { insertId: 0, affectedRows: 1 };
      },
    },
    zones,
  };
}

const RANG_PARSED = {
  chapterRows: [],
  markerRows: [
    {
      chapitre_slug: 'chap-1',
      id: '11',
      label: 'Départ',
      x_pct: '10',
      y_pct: '50',
      order_index: '0',
    },
    {
      chapitre_slug: 'chap-1',
      id: '13',
      label: 'Camp',
      x_pct: '90',
      y_pct: '50',
      order_index: '1',
    },
  ],
  zoneRows: [],
  charteRows: [],
  hasMarkersSheet: true,
  hasZonesSheet: false,
  hasCharteSheet: false,
};

test('C29 import : la resynchronisation recalcule le rang des zones du chapitre', async () => {
  const { deps, zones } = fakeRangDeps();
  await applyChaptersImport(deps, RANG_PARSED, { dryRun: false, syncReperes: true });
  assert.deepStrictEqual(
    zones.map((z) => [z.id, z.rang_case]),
    [
      [71, 0],
      [72, 1],
    ],
  );
});

test('C29 import : la simulation ne recalcule rien', async () => {
  const { deps, writes, zones } = fakeRangDeps();
  await applyChaptersImport(deps, RANG_PARSED, { dryRun: true, syncReperes: true });
  assert.strictEqual(writes.length, 0);
  assert.deepStrictEqual(
    zones.map((z) => z.rang_case),
    [1, 2],
  );
});
