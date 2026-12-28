import { describe, test, expect } from 'vitest';
import { assetsNotInBody, removeImageFromBody } from '../../../src/shared/journal/journalImages.js';

describe('assetsNotInBody — vignettes sans doublon des images du texte', () => {
  const a1 = { id: 1, url: '/api/user-journal/assets/1/file' };
  const a2 = { id: 2, url: '/api/user-journal/assets/2/file' };

  test('retire les illustrations déjà affichées dans le texte', () => {
    const body = 'Vu ce matin\n\n<img src="/api/user-journal/assets/1/file" alt="mare">';
    expect(assetsNotInBody([a1, a2], body)).toEqual([a2]);
  });

  test('garde tout quand le texte est vide (anciennes observations reprises)', () => {
    expect(assetsNotInBody([a1, a2], '')).toEqual([a1, a2]);
  });

  test('route G&L : même reconnaissance, sans confondre 1 et 12', () => {
    const glUrl = (id) => ({ id, url: `/api/gl/player-journal/assets/${id}/file` });
    const body = '<img src="/api/gl/player-journal/assets/12/file">';
    expect(assetsNotInBody([glUrl(1), glUrl(12)], body)).toEqual([glUrl(1)]);
  });

  test('ignore la requête d’une adresse', () => {
    const signed = { id: 3, url: '/uploads/gl-player-journal/7/x.jpg?exp=2&sig=new' };
    const body = '<img src="/uploads/gl-player-journal/7/x.jpg?exp=1&sig=old">';
    expect(assetsNotInBody([signed], body)).toEqual([]);
  });

  test('tolère une liste absente', () => {
    expect(assetsNotInBody(undefined, 'x')).toEqual([]);
  });
});

describe('removeImageFromBody — image supprimée, balise retirée du texte', () => {
  const asset = { id: 1, url: '/api/user-journal/assets/1/file' };
  const other = '<img src="/api/user-journal/assets/12/file" alt="autre">';

  test('retire toutes les occurrences, HTML et Markdown, sans toucher aux autres images', () => {
    const body = [
      'Avant',
      '<img src="/api/user-journal/assets/1/file" alt="mare" loading="lazy" />',
      'Milieu',
      '![mare](/api/user-journal/assets/1/file "La mare")',
      other,
      "<IMG alt='x' SRC='/api/user-journal/assets/1/file'>",
      '![autre](/api/user-journal/assets/12/file)',
    ].join('\n\n');
    expect(removeImageFromBody(body, asset)).toBe(
      ['Avant', 'Milieu', other, '![autre](/api/user-journal/assets/12/file)'].join('\n\n'),
    );
  });

  test('retire une image par sa route G&L, pas celle d’une autre', () => {
    const body =
      'Vu\n\n<img src="/api/gl/player-journal/assets/3/file" alt="a">\n\n' +
      '![b](/api/gl/player-journal/assets/33/file)';
    expect(removeImageFromBody(body, { id: 3, url: '/api/gl/player-journal/assets/3/file' })).toBe(
      'Vu\n\n![b](/api/gl/player-journal/assets/33/file)',
    );
  });

  test('compare le chemin sans la requête de l’adresse', () => {
    const signed = { id: 3, url: '/uploads/gl-player-journal/7/x.jpg?exp=2&sig=new' };
    const body =
      'Vu\n\n<img src="/uploads/gl-player-journal/7/x.jpg?exp=1&amp;sig=old">\n\n' +
      '![y](/uploads/gl-player-journal/7/y.jpg?exp=1)';
    expect(removeImageFromBody(body, signed)).toBe(
      'Vu\n\n![y](/uploads/gl-player-journal/7/y.jpg?exp=1)',
    );
  });

  test('reconnaît aussi la forme /uploads/<asset_path> (ForetMap)', () => {
    const withPath = { ...asset, asset_path: 'user-journal/u1/a.jpg' };
    expect(removeImageFromBody('A <img src="/uploads/user-journal/u1/a.jpg"> B', withPath)).toBe(
      'A  B',
    );
  });

  test('image seule : texte vide ; image en tête ou en fin : pas de lignes vides en trop', () => {
    const tag = '<img src="/api/user-journal/assets/1/file">';
    expect(removeImageFromBody(`\n\n${tag}\n\n`, asset)).toBe('');
    expect(removeImageFromBody(`${tag}\n\n${tag}\n\nFin`, asset)).toBe('Fin');
    expect(removeImageFromBody(`Début\n\n${tag}\n\n`, asset)).toBe('Début');
  });

  test('image absente, adresse vide ou texte vide : texte rendu tel quel', () => {
    expect(removeImageFromBody(`A\n\n\n\n${other}\n`, asset)).toBe(`A\n\n\n\n${other}\n`);
    expect(removeImageFromBody('![x]()', { id: 1 })).toBe('![x]()');
    expect(removeImageFromBody(null, asset)).toBe('');
  });
});
