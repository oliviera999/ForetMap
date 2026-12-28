import { describe, expect, test, vi } from 'vitest';
import {
  buildJournalExport,
  resolveExportEmbeds,
} from '../../../src/shared/journal/journalExport.js';
import { FM_JOURNAL_UI } from '../../../src/components/journal/journalUi.js';

const importTypeMeta = (t) => ({ label: t === 'plant' ? 'Espèce' : 'Ressource' });

describe('buildJournalExport (export Markdown du carnet, commun ForetMap / G&L)', () => {
  test('en-tête, comptages, articles datés, imports datés', () => {
    const md = buildJournalExport({
      title: FM_JOURNAL_UI.words.titleOf('Éva Test'),
      articles: [
        {
          id: 1,
          title: 'Renards',
          bodyMarkdown: 'texte',
          createdAt: '2026-05-01T10:00:00Z',
          zoneName: 'Mare',
        },
        { id: 2, title: '', bodyMarkdown: '' },
      ],
      imports: [
        { id: 3, resourceType: 'plant', title: 'Noisetier', createdAt: '2026-05-02T10:00:00Z' },
      ],
      importTypeMeta,
      articleExtraLine: (a) => (a.zoneName ? `Zone : ${a.zoneName}` : null),
    });
    expect(md).toContain('# Carnet de Éva Test');
    expect(md).toContain('_2 article(s) · 1 import(s)_');
    expect(md).toContain('### Renards');
    expect(md).toMatch(/_créé le .+_/);
    expect(md).toContain('_Zone : Mare_');
    expect(md).toContain('### Article sans titre');
    expect(md).toContain('_(sans texte)_');
    expect(md).toContain('## Éléments importés');
    expect(md).toMatch(/- Espèce — Noisetier \(importé le .+\)/);
  });

  test('images : légende seule, jamais d’adresse (ForetMap et G&L, HTML et Markdown)', () => {
    const md = buildJournalExport({
      title: 'x',
      importTypeMeta,
      articles: [
        {
          id: 1,
          bodyMarkdown: [
            'Avant',
            '<img src="/api/gl/player-journal/assets/9/file" alt="Ma mare" loading="lazy" />',
            '![Mon croquis](/api/user-journal/assets/3/file "titre")',
            "<IMG alt='' SRC='/uploads/gl-player-journal/1/a.jpg?exp=1&amp;sig=abc'>",
            '![](/uploads/user-journal/u/a.jpg)',
            '<img src="/uploads/x.jpg" alt="d &gt; 3 &amp; plus">',
            'Après [lien](https://ex.org)',
          ].join('\n\n'),
        },
      ],
    });
    expect(md).toContain(
      [
        'Avant',
        '[Image : Ma mare]',
        '[Image : Mon croquis]',
        '[Image]',
        '[Image]',
        '[Image : d > 3 & plus]',
        'Après [lien](https://ex.org)',
      ].join('\n\n'),
    );
    expect(md).not.toMatch(/uploads|\/api\/|sig=|<img/i);
  });

  test('illustrations hors du texte : comptées, article sans texte compris', () => {
    const md = buildJournalExport({
      title: 'x',
      importTypeMeta,
      articles: [
        {
          id: 1,
          bodyMarkdown: 'Vu <img src="/api/gl/player-journal/assets/1/file" alt="a">',
          assets: [
            { id: 1, url: '/api/gl/player-journal/assets/1/file' },
            { id: 2, url: '/api/gl/player-journal/assets/2/file' },
          ],
        },
        { id: 2, bodyMarkdown: '', assets: [{ id: 3, url: '/api/user-journal/assets/3/file' }] },
      ],
    });
    expect(md.match(/\[Image\]/g)).toHaveLength(2);
    expect(md).not.toContain('/api/');
    expect(md).not.toContain('_(sans texte)_');
  });

  test('encarts : titre résolu, sinon la référence, dans les deux formats', () => {
    const md = buildJournalExport({
      title: 'x',
      importTypeMeta,
      embedCards: { 'species|SP1': { label: 'Espèce', title: 'Renard roux' } },
      articles: [
        {
          id: 1,
          bodyMarkdown:
            'A\n\n<aside class="gl-journal-embed" data-gl-embed-type="species" data-gl-ref="SP1"></aside>\n\n' +
            '<aside class="journal-embed" data-embed-type="plant" data-ref="12"></aside>\n\nB',
        },
      ],
    });
    expect(md).toContain('A\n\n[Espèce : Renard roux]\n\n[Élément inséré : 12]\n\nB');
    expect(md).not.toContain('<aside');
  });

  test('titres des encarts : un appel sans doublon ; en panne, l’export part quand même', async () => {
    const aside = '<aside class="journal-embed" data-embed-type="plant" data-ref="12"></aside>';
    const articles = [{ bodyMarkdown: aside }, { bodyMarkdown: aside }, {}];
    const card = { label: 'Espèce', title: 'Noisetier' };
    const resolve = vi.fn().mockResolvedValue({ cards: { 'plant|12': card } });
    expect(await resolveExportEmbeds(articles, resolve)).toEqual({ 'plant|12': card });
    expect(resolve.mock.calls).toEqual([[[{ type: 'plant', ref: '12' }]]]);
    const enPanne = vi.fn().mockRejectedValue(new Error('hors ligne'));
    expect(await resolveExportEmbeds(articles, enPanne)).toEqual({});
  });

  test('carnet vide : en-tête et comptages seulement', () => {
    const md = buildJournalExport({ title: FM_JOURNAL_UI.words.titleOf('X'), importTypeMeta });
    expect(md.trim().split('\n')).toEqual(['# Carnet de X', '', '_0 article(s) · 0 import(s)_']);
  });
});
