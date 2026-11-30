// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

/**
 * Les symboles gravés des cases (lot ecrans-9) : un glyphe de repli par sorte, le défaut, et la
 * pierre gravée de la médiathèque quand elle existe (décision 38 : le code ne dépend d'aucune
 * image).
 */

// La médiathèque de test : seules les clés de `images.cles` y sont.
const images = vi.hoisted(() => ({ cles: new Set() }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.cles.has(cle)
        ? `/uploads/media-library/${String(cle).replace(/^GL_/, '')}.webp`
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

const { GLYPHES_GRAVES, GLSymboleGrave, GlypheGrave, SYMBOLE_PAR_DEFAUT } =
  await import('../../src/gl/components/tenir/glSymbolesGraves.jsx');
const { SYMBOLES_DE_CASE } = await import('../../src/gl/utils/glTenirMoment.js');

describe('glSymbolesGraves', () => {
  beforeEach(() => {
    images.cles = new Set();
  });

  test('un glyphe de repli par symbole de la table des cases, et rien de plus', () => {
    expect(Object.keys(GLYPHES_GRAVES).sort()).toEqual([...SYMBOLES_DE_CASE].sort());
    for (const symbole of SYMBOLES_DE_CASE) {
      const { container, unmount } = render(<GlypheGrave symbole={symbole} />);
      const svg = container.querySelector('svg.gl-symbole-grave__glyphe');
      expect(svg).not.toBeNull();
      expect(svg.getAttribute('data-glyphe')).toBe(symbole);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      // Un dessin, monochrome : aucune couleur en dur hors de l'encre de la gravure.
      expect(svg.querySelectorAll('path, circle').length).toBeGreaterThan(0);
      expect(svg.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
      unmount();
    }
  });

  test('le filtre « gravure » : décalé de 0,6 vers le bas, flouté de 0,4, reflet vers le haut', () => {
    const { container } = render(<GlypheGrave symbole="GL_symbole_question" />);
    const filtre = container.querySelector('filter');
    const id = filtre.getAttribute('id');
    expect(container.querySelector('g[filter]').getAttribute('filter')).toBe(`url(#${id})`);
    const decalages = [...filtre.querySelectorAll('feOffset')].map((f) => f.getAttribute('dy'));
    expect(decalages).toEqual(['-0.6', '0.6']);
    expect(filtre.querySelector('feGaussianBlur').getAttribute('stdDeviation')).toBe('0.4');
    const couleurs = [...filtre.querySelectorAll('feFlood')].map((f) =>
      f.getAttribute('flood-color'),
    );
    expect(couleurs).toEqual(['rgba(255,248,230,.5)', 'rgba(40,28,18,.78)']);
  });

  test('deux glyphes sur la même page : deux filtres distincts', () => {
    const { container } = render(
      <>
        <GlypheGrave symbole="GL_symbole_trame" />
        <GlypheGrave symbole="GL_symbole_trame" />
      </>,
    );
    const ids = [...container.querySelectorAll('filter')].map((f) => f.id);
    expect(new Set(ids).size).toBe(2);
  });

  test('un symbole inconnu rend le point de l’étape', () => {
    expect(SYMBOLE_PAR_DEFAUT).toBe('GL_symbole_etape');
    const { container } = render(<GlypheGrave symbole="GL_symbole_inconnu" />);
    expect(container.querySelector('svg').getAttribute('data-glyphe')).toBe('GL_symbole_etape');
  });

  test('le Souffle : une feuille dont la moitié s’efface en pointillés (un effet, pas une forme)', () => {
    const { container } = render(<GlypheGrave symbole="GL_symbole_souffle" />);
    const efface = container.querySelector('.gl-symbole-grave__efface');
    expect(efface).not.toBeNull();
    expect(efface.getAttribute('stroke-dasharray')).toBeTruthy();
    // La moitié pleine reste : la feuille se lit encore.
    expect(container.querySelectorAll('g[filter] > path').length).toBeGreaterThan(0);
  });

  test('sans image : le glyphe de repli, décoratif', () => {
    const { container } = render(<GLSymboleGrave symbole="GL_symbole_camp" />);
    const racine = container.querySelector('.gl-symbole-grave');
    expect(racine.classList.contains('gl-symbole-grave--repli')).toBe(true);
    expect(racine.getAttribute('aria-hidden')).toBe('true');
    expect(racine.getAttribute('data-symbole')).toBe('GL_symbole_camp');
    expect(racine.querySelector('svg')).not.toBeNull();
    expect(racine.querySelector('img')).toBeNull();
  });

  test('avec image : la pierre gravée de la médiathèque, sans glyphe', () => {
    images.cles = new Set(['GL_symbole_camp']);
    const { container } = render(<GLSymboleGrave symbole="GL_symbole_camp" />);
    const racine = container.querySelector('.gl-symbole-grave');
    expect(racine.classList.contains('gl-symbole-grave--image')).toBe(true);
    const pierre = racine.querySelector('img.gl-symbole-grave__pierre');
    expect(pierre).toHaveAttribute('src', '/uploads/media-library/symbole_camp.webp');
    expect(pierre).toHaveAttribute('alt', '');
    expect(racine.querySelector('svg')).toBeNull();
  });
});
