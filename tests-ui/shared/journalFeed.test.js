import { describe, expect, test } from 'vitest';
import {
  buildJournalTimeline,
  isUnwrittenArticle,
  journalPlaces,
  timeValue,
} from '../../src/shared/journal/journalFeed.js';

const articles = [
  { id: 1, title: 'Renards du bois', bodyMarkdown: 'texte', createdAt: '2026-05-01T10:00:00Z' },
  {
    id: 2,
    title: 'Vieux',
    bodyMarkdown: 'ancien',
    createdAt: '2026-01-01T10:00:00Z',
    pinned: true,
  },
];
const imports = [
  {
    id: 3,
    resourceType: 'glossary',
    resourceRef: 'GL1',
    title: 'Photosynthèse',
    createdAt: '2026-05-02T10:00:00Z',
  },
];

describe('buildJournalTimeline (fil du carnet, commun ForetMap / G&L)', () => {
  test('épinglés d’abord, puis du plus récent au plus ancien', () => {
    const items = buildJournalTimeline({ articles, imports });
    expect(items.map((it) => it.data.id)).toEqual([2, 3, 1]);
  });

  test('ordre « plus ancien d’abord » garde les épinglés en tête', () => {
    const items = buildJournalTimeline({ articles, imports, sortOrder: 'oldest' });
    expect(items.map((it) => it.data.id)).toEqual([2, 1, 3]);
  });

  test('filtre par type', () => {
    expect(
      buildJournalTimeline({ articles, imports, kindFilter: 'import' }).map((it) => it.data.id),
    ).toEqual([3]);
    expect(buildJournalTimeline({ articles, imports, kindFilter: 'article' })).toHaveLength(2);
  });

  test('recherche : titre ou corps pour un article, titre ou référence pour un import', () => {
    expect(
      buildJournalTimeline({ articles, imports, search: 'renard' }).map((it) => it.data.id),
    ).toEqual([1]);
    expect(
      buildJournalTimeline({ articles, imports, search: 'ANCIEN' }).map((it) => it.data.id),
    ).toEqual([2]);
    expect(
      buildJournalTimeline({ articles, imports, search: 'gl1' }).map((it) => it.data.id),
    ).toEqual([3]);
    expect(buildJournalTimeline({ articles, imports, search: 'zzz' })).toEqual([]);
  });

  test('recherche insensible aux accents et aux ligatures', () => {
    const rows = [
      { id: 10, title: 'La Forêt', bodyMarkdown: '' },
      { id: 11, title: '', bodyMarkdown: 'Le cœur du chêne' },
      { id: 12, title: 'ex æquo', bodyMarkdown: '' },
    ];
    const ids = (search) =>
      buildJournalTimeline({ articles: rows, imports, search }).map((it) => it.data.id);
    expect(ids('foret')).toEqual([10]);
    expect(ids('forêt')).toEqual([10]);
    expect(ids('COEUR')).toEqual([11]);
    expect(ids('cœur du chene')).toEqual([11]);
    expect(ids('aequo')).toEqual([12]);
    expect(ids('photosynthese')).toEqual([3]);
  });

  test('recherche sur le texte lisible : ni balises, ni attributs, ni adresses', () => {
    const rows = [
      {
        id: 20,
        title: 'Mare',
        bodyMarkdown:
          'Un **têtard** noir &amp; blanc, 3 < 5.\n\n' +
          '<img src="/uploads/gl-player-journal/7/x.jpg?sig=abc" alt="Illustration" class="gl-content-image" data-gl-frame=\'{"zoom":1}\' loading="lazy" />\n\n' +
          '![dessin](/uploads/secret.png)\n\n' +
          '[le site](https://exemple.org/page)\n\n' +
          '<aside class="gl-journal-embed" data-gl-embed-type="species" data-gl-ref="SP9"></aside>\n\nFin',
      },
    ];
    const found = (search) => buildJournalTimeline({ articles: rows, search }).length === 1;
    for (const q of ['tetard noir', 'noir & blanc', '3 < 5', 'le site', 'fin']) {
      expect(found(q), `« ${q} » est lisible`).toBe(true);
    }
    for (const q of [
      'img',
      'uploads',
      'lazy',
      'zoom',
      'secret',
      'exemple.org',
      'aside',
      'SP9',
      '**',
    ]) {
      expect(found(q), `« ${q} » n’est pas lisible`).toBe(false);
    }
  });

  test('timeValue tolère les dates absentes ou invalides', () => {
    expect(timeValue(null)).toBe(0);
    expect(timeValue('pas une date')).toBe(0);
    expect(timeValue('2026-05-01T10:00:00Z')).toBeGreaterThan(0);
  });
});

const placeOf = (a) => (a.lieu ? { key: a.lieu, label: a.lieu, order: a.ordre } : null);
const ARTICLES = [
  { id: 1, title: 'Tritons', lieu: 'Mare', ordre: 2 },
  { id: 2, title: 'Pommes', lieu: 'Verger', ordre: 1 },
  { id: 3, title: 'Sans lieu' },
  { id: 4, title: 'Grenouilles', lieu: 'Mare', ordre: 2 },
];
const IMPORTS = [{ id: 9, title: 'Humus', resourceRef: 'humus' }];
const ids = (options) =>
  buildJournalTimeline({ articles: ARTICLES, imports: IMPORTS, placeOf, ...options }).map(
    (e) => e.data.id,
  );

describe('fil du carnet — lieux et article en cours d’écriture', () => {
  test('lieux : ceux des articles, une fois, dans l’ordre du voyage puis alphabétique', () => {
    expect(journalPlaces(ARTICLES, placeOf).map((p) => p.key)).toEqual(['Verger', 'Mare']);
    const sansOrdre = [{ lieu: 'Verger' }, { lieu: 'École' }, { lieu: 'Mare' }];
    expect(journalPlaces(sansOrdre, placeOf).map((p) => p.key)).toEqual([
      'École',
      'Mare',
      'Verger',
    ]);
  });

  test('un lieu ne garde que ses articles ; « tous » garde ceux sans lieu et les éléments', () => {
    expect(ids({ placeKey: 'Mare' })).toEqual([1, 4]);
    expect(ids({})).toEqual([1, 2, 3, 4, 9]);
  });

  test('l’article en cours d’édition reste, quels que soient filtre et recherche', () => {
    expect(ids({ placeKey: 'Mare', editingId: 3 })).toEqual([1, 3, 4]);
    expect(ids({ search: 'pommes', editingId: '1' })).toEqual([1, 2]);
    expect(ids({ kindFilter: 'import', editingId: 2 })).toEqual([2, 9]);
  });

  test('article ouvert sans rien écrire : non écrit ; un article vide déjà en base, si', () => {
    const vide = { title: ' ', bodyMarkdown: '', assets: [] };
    expect(isUnwrittenArticle({ ...vide, unsaved: true })).toBe(true);
    expect(isUnwrittenArticle(vide)).toBe(false);
    expect(isUnwrittenArticle({ ...vide, unsaved: true, title: 'Mare' })).toBe(false);
    expect(isUnwrittenArticle({ ...vide, unsaved: true, assets: [{ id: 1 }] })).toBe(false);
  });
});
