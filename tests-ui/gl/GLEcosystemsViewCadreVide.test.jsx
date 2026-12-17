import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../src/gl/hooks/useGlMarkdownWithLegacyMedia.js', () => ({
  useGlMarkdownWithLegacyMedia: (value) => value,
}));
vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  useGlAssetsReady: () => true,
}));
vi.mock('../../src/gl/components/GLChapterIllustration.jsx', () => ({
  GLChapterIllustration: () => null,
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const original = await importOriginal();
  // Une image de biome connue du registre mais absente de la médiathèque.
  return { ...original, biomeImg: () => original.GL_ASSET_PLACEHOLDER_URL };
});

import { GLEcosystemsView } from '../../src/gl/components/GLEcosystemsView.jsx';

/** Lot coherence-1, étape 9 : jamais « Illustration à venir » dans la nature. */
describe('GLEcosystemsView — cadres vides', () => {
  test('image manquante : aucune figure, le texte reste', () => {
    const { container } = render(
      <GLEcosystemsView
        gameState={{
          game: {
            biotope_markdown: 'Milieu sec',
            biocenose_markdown: 'Espèces associées',
            chapter_biomes: [{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }],
          },
        }}
      />,
    );
    expect(screen.getByText('Milieu sec')).toBeInTheDocument();
    expect(container.querySelector('figure img')).toBeNull();
  });
});
