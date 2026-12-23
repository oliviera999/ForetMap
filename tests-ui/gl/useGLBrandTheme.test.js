import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useGLBrandTheme } from '../../src/gl/hooks/useGLBrandTheme.js';

describe('useGLBrandTheme', () => {
  it('ne plante pas sans brand serveur (guest / chargement config)', () => {
    const { result } = renderHook(() => useGLBrandTheme(undefined, null));
    expect(result.current.brand.fonts.body).toBeTruthy();
    expect(result.current.brand.slots.hero).toBeTruthy();
    expect(result.current.style['--gl-font-body']).toBeTruthy();
  });

  it('fusionne les couleurs chapitre sur la charte normalisée', () => {
    const { result } = renderHook(() =>
      useGLBrandTheme({ colors: { primary: '#013a40' } }, { colors: { primary: '#112233' } }),
    );
    expect(result.current.brand.colors.primary).toBe('#112233');
    expect(result.current.brand.fonts.heading).toBeTruthy();
  });

  it('remplace le favicon quand brand.faviconUrl est renseigné', () => {
    document.head.innerHTML = '';
    const { unmount } = renderHook(() =>
      useGLBrandTheme({ faviconUrl: '/uploads/gl_brand/favicon.png' }, null),
    );
    const link = document.getElementById('gl-brand-favicon');
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toContain('/uploads/gl_brand/favicon.png');
    expect(link.getAttribute('type')).toBe('image/png');
    unmount();
  });

  // Caractérisation (O5) : écrite sur l'ancien hook, elle fige les variables, les polices et le
  // changement de chapitre au moment où l'application passe par `useBrandTheme`.
  const CHARTE = {
    colors: { primary: '#0A1B2C', topbar: 'pas une couleur' },
    fonts: { body: 'Lora', heading: 'Cinzel, Georgia', googleFamilies: ['Lora', 'Cinzel'] },
    slots: { hero: { title: 'Le marais', imageUrl: '/uploads/gl/hero.jpg' } },
  };

  it('style complet : charte, valeurs par défaut du jeu et thème de chapitre', () => {
    const { result, rerender } = renderHook(({ theme }) => useGLBrandTheme(CHARTE, theme), {
      initialProps: {
        theme: { colors: { primary: '#ABCDEF', background: '#101010', autre: '#000000' } },
      },
    });
    expect(result.current.style).toEqual({
      '--gl-color-primary': '#abcdef',
      '--gl-color-secondary': '#f2e8d5',
      '--gl-color-tertiary': '#bdbfb4',
      '--gl-color-text': '#262626',
      '--gl-color-link': '#778c88',
      '--gl-color-link-hover': '#2c5959',
      '--gl-color-topbar': '#013a40',
      '--gl-color-background': '#101010',
      '--gl-font-body': '"Lora", serif',
      '--gl-font-heading': 'Cinzel, Georgia',
    });
    expect(result.current.brand.slots.hero).toMatchObject({
      title: 'Le marais',
      imageUrl: '/uploads/gl/hero.jpg',
    });
    expect(result.current.brand.slots.card_rules.title).toBe('Les règles du jeu');

    // Sortie du chapitre : la charte du jeu revient telle qu'écrite.
    rerender({ theme: null });
    expect(result.current.style['--gl-color-primary']).toBe('#0A1B2C');
    expect(result.current.style['--gl-color-background']).toBe('#f4fff5');
  });

  it('polices distantes : une seule balise, retirée quand le site repasse en local', () => {
    document.head.innerHTML = '';
    const { rerender } = renderHook(({ mode }) => useGLBrandTheme(CHARTE, null, mode), {
      initialProps: { mode: 'external' },
    });
    const liens = () => [...document.querySelectorAll('link[rel="stylesheet"]')];
    expect(liens().map((l) => l.id)).toEqual(['gl-brand-fonts']);
    expect(liens()[0].href).toContain('family=Lora');
    rerender({ mode: 'local' });
    expect(liens()).toEqual([]);
  });

  it('n’a plus sa propre injection de balises (une seule copie, dans useBrandTheme)', () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), 'src/gl/hooks/useGLBrandTheme.js'),
      'utf8',
    );
    expect(source).toContain('shared/brand/useBrandTheme.js');
    expect(source).not.toMatch(/createElement|getElementById|googleFontsHref/);
  });
});
