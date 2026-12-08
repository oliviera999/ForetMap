import { describe, test, expect, vi, afterEach } from 'vitest';

/**
 * Lot G&L medias-1 (DEC-119) — les matières de la table de jeu sont semées dans la
 * médiathèque sous leur clé stable, **sans** le préfixe `GL_` (`table_bois`, `symbole_depart`…),
 * comme un téléversement. Le front les demande, lui, par leur nom de fichier
 * (`img('GL_table_bois')`) : la normalisation doit retrouver la clé dans `_keys.json` (simulé).
 */

async function chargerAvec(keys) {
  vi.resetModules();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (String(url).endsWith('_keys.json')) return { ok: true, json: async () => keys };
      return { ok: false, json: async () => ({}) };
    }),
  );
  const assets = await import('../../src/gl/assets/index.js');
  await assets.loadGlAssetRuntime();
  return assets;
}

describe('matières de la table de jeu : img("GL_…") retrouve la clé semée', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('GL_table_bois, GL_symbole_depart et GL_sac_gnome_ouvert résolvent vers la médiathèque', async () => {
    const { img } = await chargerAvec({
      table_bois: {
        relativePath: 'media-library/image/2026/12/table.webp',
        originalName: 'GL_table_bois.webp',
        app: 'gl',
      },
      symbole_depart: {
        relativePath: 'media-library/image/2026/12/depart.png',
        originalName: 'GL_symbole_depart.png',
        app: 'gl',
      },
      sac_gnome_ouvert: {
        relativePath: 'media-library/image/2026/12/sac.png',
        originalName: 'GL_sac_gnome_ouvert.png',
        app: 'gl',
      },
    });
    expect(img('GL_table_bois')).toBe('/uploads/media-library/image/2026/12/table.webp');
    expect(img('GL_symbole_depart')).toBe('/uploads/media-library/image/2026/12/depart.png');
    expect(img('GL_sac_gnome_ouvert')).toBe('/uploads/media-library/image/2026/12/sac.png');
  });

  test('clé absente : le repli (placeholder) reste servi', async () => {
    const { img } = await chargerAvec({});
    expect(img('GL_table_bois')).not.toMatch(/^\/uploads\//);
  });
});
