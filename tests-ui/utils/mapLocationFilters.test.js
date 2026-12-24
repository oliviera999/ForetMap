import { describe, test, expect } from 'vitest';
import {
  MAP_LOCATION_FILTER_DEFAULTS,
  applyMapLocationFilters,
  buildMarkerSearchBlob,
  buildZoneSearchBlob,
  collectMapSpeciesOptions,
  countActiveMapLocationFilters,
  isMapLocationFilterActive,
  mapSearchTokens,
  markerMatchesMapFilters,
  normalizeMapSearchText,
  zoneMatchesMapFilters,
} from '../../src/utils/mapLocationFilters.js';

const CAT_POTAGER = { id: 'cat-potager', label: 'Potager', emoji: '🥕', sort_order: 10 };
const CAT_INFRA = {
  id: 'cat-infrastructure',
  label: 'Infrastructure',
  emoji: '🏗️',
  is_infrastructure: true,
  sort_order: 20,
};

const ZONE_A = {
  id: 'z1',
  name: '🌿 Butte nord',
  description: 'Culture de tomates en permaculture',
  categories: [CAT_POTAGER],
  category_ids: [CAT_POTAGER.id],
  is_infrastructure: false,
  species_ids: [10],
  species: [{ id: 10, name: 'Tomate' }],
  living_beings_list: ['Tomate cerise'],
  points: JSON.stringify([
    { xp: 10, yp: 10 },
    { xp: 20, yp: 10 },
    { xp: 15, yp: 20 },
  ]),
};

const ZONE_INFRA = {
  id: 'z2',
  name: 'Mare',
  description: 'Point d eau',
  categories: [CAT_INFRA],
  category_ids: [CAT_INFRA.id],
  is_infrastructure: true,
  points: JSON.stringify([
    { xp: 30, yp: 30 },
    { xp: 40, yp: 30 },
    { xp: 35, yp: 40 },
  ]),
};

const MARKER_M = {
  id: 'm1',
  label: 'Olivier centenaire',
  emoji: '🌳',
  note: 'Arbre remarquable côté sud',
  categories: [CAT_POTAGER],
  category_ids: [CAT_POTAGER.id],
  is_infrastructure: false,
  species_ids: [20],
  species: [{ id: 20, name: 'Olivier' }],
  x_pct: 55,
  y_pct: 45,
};

const CTX = {
  zoneTaskVisualById: new Map([['z1', 'pending']]),
  markerTaskVisualById: new Map(),
  zoneTutorialCountById: new Map([['z2', 2]]),
  markerTutorialCountById: new Map([['m1', 1]]),
  emojiParsingList: ['🌿', '🌳'],
};

describe('normalizeMapSearchText', () => {
  test('minuscules et sans accents', () => {
    expect(normalizeMapSearchText('  Élève  ')).toBe('eleve');
  });

  test('exposants et indices ramenés au chiffre : « N³ » se trouve en tapant « n3 »', () => {
    expect(normalizeMapSearchText('Bâtiment N³')).toBe('batiment n3');
    expect(normalizeMapSearchText('CO₂')).toBe('co2');
  });
});

describe('mapSearchTokens', () => {
  test('AND sur plusieurs mots', () => {
    expect(mapSearchTokens('butte tomate')).toEqual(['butte', 'tomate']);
  });
});

describe('zoneMatchesMapFilters', () => {
  test('recherche texte dans description et espèce', () => {
    expect(zoneMatchesMapFilters(ZONE_A, { text: 'tomate' }, CTX)).toBe(true);
    expect(zoneMatchesMapFilters(ZONE_A, { text: 'tomate olivier' }, CTX)).toBe(false);
  });

  test('filtre catégorie', () => {
    expect(zoneMatchesMapFilters(ZONE_A, { categoryIds: [CAT_POTAGER.id] }, CTX)).toBe(true);
    expect(zoneMatchesMapFilters(ZONE_A, { categoryIds: [CAT_INFRA.id] }, CTX)).toBe(false);
    // Plusieurs catégories cochées : OU logique.
    expect(
      zoneMatchesMapFilters(ZONE_A, { categoryIds: [CAT_INFRA.id, CAT_POTAGER.id] }, CTX),
    ).toBe(true);
  });

  test('filtre infrastructures uniquement', () => {
    expect(zoneMatchesMapFilters(ZONE_INFRA, { infrastructureOnly: true }, CTX)).toBe(true);
    expect(zoneMatchesMapFilters(ZONE_A, { infrastructureOnly: true }, CTX)).toBe(false);
  });

  test('filtre tâches et tutoriels', () => {
    expect(zoneMatchesMapFilters(ZONE_A, { hasTasks: 'yes' }, CTX)).toBe(true);
    expect(zoneMatchesMapFilters(ZONE_A, { hasTasks: 'no' }, CTX)).toBe(false);
    expect(zoneMatchesMapFilters(ZONE_INFRA, { hasTutorials: 'yes' }, CTX)).toBe(true);
  });

  test('filtre espèce', () => {
    expect(zoneMatchesMapFilters(ZONE_A, { speciesId: '10' }, CTX)).toBe(true);
    expect(zoneMatchesMapFilters(ZONE_A, { speciesId: '99' }, CTX)).toBe(false);
  });

  test('kinds markers exclut les zones', () => {
    expect(zoneMatchesMapFilters(ZONE_A, { kinds: 'markers' }, CTX)).toBe(false);
  });
});

describe('markerMatchesMapFilters', () => {
  test('recherche dans label et note', () => {
    expect(markerMatchesMapFilters(MARKER_M, { text: 'olivier' }, CTX)).toBe(true);
    expect(markerMatchesMapFilters(MARKER_M, { text: 'remarquable' }, CTX)).toBe(true);
  });

  test('kinds zones exclut les repères', () => {
    expect(markerMatchesMapFilters(MARKER_M, { kinds: 'zones' }, CTX)).toBe(false);
  });

  test('les repères sont filtrables par catégorie (et non plus exclus en bloc)', () => {
    expect(markerMatchesMapFilters(MARKER_M, { categoryIds: [CAT_POTAGER.id] }, CTX)).toBe(true);
    expect(markerMatchesMapFilters(MARKER_M, { categoryIds: [CAT_INFRA.id] }, CTX)).toBe(false);
    expect(markerMatchesMapFilters(MARKER_M, { infrastructureOnly: true }, CTX)).toBe(false);
  });

  test('tutoriels sur repère', () => {
    expect(markerMatchesMapFilters(MARKER_M, { hasTutorials: 'yes' }, CTX)).toBe(true);
  });
});

describe('applyMapLocationFilters', () => {
  test('sans filtre, tout correspond', () => {
    const r = applyMapLocationFilters({
      zones: [ZONE_A, ZONE_INFRA],
      markers: [MARKER_M],
      filters: MAP_LOCATION_FILTER_DEFAULTS,
      context: CTX,
    });
    expect(r.filterActive).toBe(false);
    expect(r.matchingZoneIds.size).toBe(2);
    expect(r.matchingMarkerIds.size).toBe(1);
    expect(r.resultItems).toHaveLength(3);
  });

  test('filtre actif atténue les non-correspondants via ids', () => {
    const r = applyMapLocationFilters({
      zones: [ZONE_A, ZONE_INFRA],
      markers: [MARKER_M],
      filters: { text: 'tomate' },
      context: CTX,
    });
    expect(r.filterActive).toBe(true);
    expect(r.matchingZoneIds).toEqual(new Set(['z1']));
    expect(r.matchingMarkerIds.size).toBe(0);
    expect(r.resultItems).toHaveLength(1);
  });
});

describe('recherche classée (audit du 20/12/2026, O6)', () => {
  const zone = (id, name, extra = {}) => ({ id, name, points: ZONE_A.points, ...extra });
  const marker = (id, label, extra = {}) => ({ id, label, x_pct: 1, y_pct: 1, ...extra });
  const chercher = (text, { zones = [], markers = [], filters = {} } = {}) =>
    applyMapLocationFilters({ zones, markers, filters: { ...filters, text }, context: CTX });
  const titres = (resultat) => resultat.resultItems.map((row) => row.title);

  test('le nom passe devant la description, même contre l’ordre alphabétique', () => {
    const r = chercher('compost', {
      zones: [
        zone('a', 'Abri', { description: 'Près du compost' }),
        zone('b', 'Bac à compost'),
        zone('c', 'Compost'),
      ],
    });
    expect(titres(r)).toEqual(['Compost', 'Bac à compost', 'Abri']);
  });

  test('alias de recherche et synonymes trouvent le lieu', () => {
    const lieux = {
      zones: [zone('g', 'Salle G12', { search_aliases: 'labo photo ; atelier' })],
      markers: [marker('s', 'Sanitaires')],
    };
    expect(titres(chercher('atelier', lieux))).toEqual(['Salle G12']);
    expect(titres(chercher('wc', lieux))).toEqual(['Sanitaires']);
    expect(chercher('wc', lieux).matchingMarkerIds).toEqual(new Set(['s']));
  });

  test('un synonyme ne contourne pas les autres filtres', () => {
    const lieux = { markers: [marker('s', 'Sanitaires')] };
    expect(titres(chercher('wc', { ...lieux, filters: { kinds: 'zones' } }))).toEqual([]);
    expect(titres(chercher('wc', { ...lieux, filters: { hasTasks: 'yes' } }))).toEqual([]);
  });

  test('sans texte, l’ordre reste alphabétique', () => {
    const r = chercher('', { zones: [zone('b', 'Mare'), zone('a', 'Butte')] });
    expect(titres(r)).toEqual(['Butte', 'Mare']);
  });

  test('ce qui se trouvait se trouve encore : espèce, texte de visite, emoji, mots répartis', () => {
    const riche = zone('r', '🌿 Butte nord', {
      description: 'Permaculture d’été',
      emoji: '🌿',
      species: [{ id: 1, name: 'Tomate', scientific_name: 'Solanum lycopersicum' }],
      living_beings_list: ['Souci'],
      visit_subtitle: 'Côté mare',
      visit_short_description: 'Un sol vivant',
      visit_details_title: 'Le paillage',
      visit_details_text: 'Feuilles mortes (hiver)',
      categories: [CAT_POTAGER],
    });
    const repere = marker('m', 'Olivier', {
      emoji: '🌳',
      note: 'Arbre n°3',
      species: [{ id: 2, common_name: 'Olivier d’Europe' }],
      visit_details_text: 'Greffé en 1950',
    });
    const saisies = [
      'lycopersicum',
      'souci',
      'mare',
      'vivant',
      'paillage',
      'mortes (hiver)',
      '🌿',
      '🥕',
      'potager tomate',
      'd’été',
      'omat',
      'n°3',
      '1950 europe',
      '🌳',
      'greffe olivier',
    ];
    const blobZone = buildZoneSearchBlob(riche, CTX.emojiParsingList);
    const blobRepere = buildMarkerSearchBlob(repere);
    for (const saisie of saisies) {
      const mots = mapSearchTokens(saisie);
      const attendus = [
        mots.every((mot) => blobZone.includes(mot)) && 'r',
        mots.every((mot) => blobRepere.includes(mot)) && 'm',
      ].filter(Boolean);
      expect(attendus.length, saisie).toBeGreaterThan(0);
      const trouves = chercher(saisie, { zones: [riche], markers: [repere] }).resultItems.map(
        (row) => row.id,
      );
      expect(trouves, saisie).toEqual(expect.arrayContaining(attendus));
    }
  });
});

describe('collectMapSpeciesOptions', () => {
  test('agrège et trie les espèces', () => {
    const opts = collectMapSpeciesOptions([ZONE_A], [MARKER_M]);
    expect(opts.map((o) => o.label)).toEqual(['Olivier', 'Tomate']);
  });
});

describe('isMapLocationFilterActive / countActiveMapLocationFilters', () => {
  test('texte ou critère structuré', () => {
    expect(isMapLocationFilterActive({})).toBe(false);
    expect(isMapLocationFilterActive({ text: 'x' })).toBe(true);
    expect(countActiveMapLocationFilters({ kinds: 'zones' })).toBe(1);
    expect(countActiveMapLocationFilters({ text: 'x' })).toBe(0);
  });
});

describe('buildZoneSearchBlob / buildMarkerSearchBlob', () => {
  test('inclut noms et espèces normalisés', () => {
    expect(buildZoneSearchBlob(ZONE_A, CTX.emojiParsingList)).toContain('tomate');
    expect(buildMarkerSearchBlob(MARKER_M)).toContain('olivier');
  });
});
