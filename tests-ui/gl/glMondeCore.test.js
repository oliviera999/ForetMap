import { describe, expect, test } from 'vitest';
import { nomDuMonde } from '../../src/shared/glMondeCore.js';
import { GL_JOURNAL_UI } from '../../src/gl/components/journalUi.js';

describe('nomDuMonde', () => {
  test('ordinal du monde, sans « Chapitre N — »', () => {
    expect(nomDuMonde('Chapitre 1 — Tropiques africains', 1)).toBe(
      'Premier monde · Tropiques africains',
    );
    expect(nomDuMonde('Chapitre 4 - Le grand Nord', '4')).toBe('Quatrième monde · Le grand Nord');
    expect(nomDuMonde('Chapitre 1 — La forêt magique', null)).toBe('La forêt magique');
    expect(nomDuMonde('Épilogue', 7)).toBe('Épilogue');
  });

  test('lieu d’un article de journal : le monde, jamais « chapitre » ni « plateau »', () => {
    const article = {
      chapterId: 3,
      chapterTitle: 'Chapitre 2 — Aride chaud',
      chapterPlateau: 2,
    };
    expect(GL_JOURNAL_UI.placeOf(article)).toEqual({
      key: '3',
      label: 'Deuxième monde · Aride chaud',
      order: 2,
    });
    expect(GL_JOURNAL_UI.placeLine(article)).toBe('Deuxième monde · Aride chaud');
    expect(GL_JOURNAL_UI.placeOf({ chapterId: null })).toBeNull();
    expect(GL_JOURNAL_UI.placeLine({ chapterId: null })).toBeNull();
  });
});
