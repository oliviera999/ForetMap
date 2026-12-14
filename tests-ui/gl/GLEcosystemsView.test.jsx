import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLEcosystemsView } from '../../src/gl/components/GLEcosystemsView.jsx';

vi.mock('../../src/gl/hooks/useGlMarkdownWithLegacyMedia.js', () => ({
  useGlMarkdownWithLegacyMedia: (value) => value,
}));

vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  useGlAssetsReady: () => false,
}));

vi.mock('../../src/gl/components/GLChapterIllustration.jsx', () => ({
  GLChapterIllustration: () => null,
}));

describe('GLEcosystemsView', () => {
  test('affiche biotope et biocénose regroupés pour un écosystème', () => {
    render(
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

    expect(screen.getByRole('heading', { name: 'Les biomes' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Écosystèmes' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Désert chaud (Sahara)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Biotope' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Biocénose' })).not.toBeInTheDocument();
    expect(screen.getByText('Milieu sec')).toBeInTheDocument();
    expect(screen.getByText('Espèces associées')).toBeInTheDocument();
  });

  test('plusieurs écosystèmes : onglets et contenu isolé par biome', async () => {
    const user = userEvent.setup();
    render(
      <GLEcosystemsView
        gameState={{
          game: {
            biotope_markdown: '## Désert chaud (Sahara)\n\nSec',
            biocenose_markdown: "## Jungle d'Afrique centrale\n\nHumide",
            chapter_biomes: [
              { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
              { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
            ],
          },
        }}
      />,
    );

    expect(screen.getByRole('tablist', { name: 'Écosystèmes du chapitre' })).toBeInTheDocument();
    expect(screen.getByText('Sec')).toBeInTheDocument();
    expect(screen.queryByText('Humide')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: "Jungle d'Afrique centrale" }));
    expect(screen.getByText('Humide')).toBeInTheDocument();
    expect(screen.queryByText('Sec')).not.toBeInTheDocument();
  });

  // Décision B1 (24/11) : format des chapitres (titre commun, puis ### par biome) — chaque onglet
  // montre son biotope et sa biocénose. Extrait abrégé de l'instantané de prod du 7/11 (plateau 1).
  test('format des chapitres : le second onglet montre son texte, pas celui du premier', async () => {
    const user = userEvent.setup();
    render(
      <GLEcosystemsView
        gameState={{
          game: {
            biotope_markdown: [
              '## Le biotope — milieu de vie',
              "### Jungle d'Afrique centrale",
              'Il pleut presque chaque jour sur l’équateur.',
              '### Savane',
              'Plus au sud, deux saisons seulement se partagent l’année.',
            ].join('\n\n'),
            biocenose_markdown: [
              '## La biocénose — communauté du vivant',
              "### Jungle d'Afrique centrale",
              'Des lianes grimpent vers la lumière.',
              '### Savane',
              'Des hardes de gnous broutent l’herbe.',
            ].join('\n\n'),
            chapter_biomes: [
              { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
              { slug: 'savane', nom: 'Savane tropicale' },
            ],
          },
        }}
      />,
    );

    expect(screen.getByText('Il pleut presque chaque jour sur l’équateur.')).toBeInTheDocument();
    expect(screen.queryByText(/Plus au sud/)).not.toBeInTheDocument();
    expect(screen.queryByText(/gnous/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Savane tropicale' }));
    expect(screen.getByText(/Plus au sud/)).toBeInTheDocument();
    expect(screen.getByText(/gnous/)).toBeInTheDocument();
    expect(screen.queryByText(/presque chaque jour/)).not.toBeInTheDocument();
    expect(screen.queryByText(/lianes/)).not.toBeInTheDocument();
    // DEC-118 : les mots du cycle 3 à l'écran, les clés du texte inchangées.
    expect(screen.getByRole('heading', { name: 'Le milieu de vie' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Les êtres vivants qui y vivent' }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/biotope|bioc[eé]nose/i);
  });

  // DEC-118 : les écosystèmes ne se marquent plus.
  test('aucun bouton de validation sous un biome', () => {
    render(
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
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Marquer|étudié|J['’]ai lu|Marque-le/);
  });

  // Audit du 14/12/2026 (M8) : sans chapitre, l'écran dit qu'il n'a rien à montrer, et il tutoie.
  test('sans chapitre : un état vide explicite, pas un titre seul', () => {
    render(<GLEcosystemsView gameState={null} />);
    expect(screen.getByRole('heading', { name: 'Les biomes' })).toBeInTheDocument();
    expect(screen.getByTestId('gl-biomes-vide')).toHaveTextContent(
      'Aucun biome à montrer pour le moment.',
    );
    expect(document.body.textContent).not.toMatch(/Biotope non renseigné/);
  });

  test('plusieurs écosystèmes : la consigne tutoie', () => {
    render(
      <GLEcosystemsView
        gameState={{
          game: {
            biotope_markdown: '## Désert chaud (Sahara)\n\nSec',
            biocenose_markdown: "## Jungle d'Afrique centrale\n\nHumide",
            chapter_biomes: [
              { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
              { slug: 'jungle_afc', nom: "Jungle d'Afrique centrale" },
            ],
          },
        }}
      />,
    );
    expect(screen.getByText(/Choisis un écosystème/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Choisissez/);
    expect(screen.queryByTestId('gl-biomes-vide')).toBeNull();
  });
});
