import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLSpeciesCatalog } from '../../src/gl/components/GLSpeciesCatalog.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

describe('GLSpeciesCatalog', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
  });

  test('sans biome : le staff lit le message d’administration', () => {
    render(<GLSpeciesCatalog biomes={[]} isStaff />);
    expect(screen.getByText(/Aucun biome du catalogue/i)).toBeInTheDocument();
    expect(screen.getByText(/Un MJ peut en choisir/i)).toBeInTheDocument();
  });

  test('sans biome : un élève ou un invité lit « Les espèces de ce monde arrivent bientôt. »', () => {
    render(<GLSpeciesCatalog biomes={[]} />);
    expect(screen.getByText('Les espèces de ce monde arrivent bientôt.')).toBeInTheDocument();
    expect(screen.queryByText(/Un MJ peut en choisir/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Aucun biome du catalogue/i)).not.toBeInTheDocument();
  });

  test('vignettes : la copie locale d’abord, la source sinon', async () => {
    const espece = (n, extra) => ({
      species_code: `SP000${n}`,
      type: 'faune',
      groupe: 'Mammifères',
      nom_commun: `Animal ${n}`,
      ...extra,
    });
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert' },
      items: [
        espece(1, {
          photo_url: 'https://example.com/a.jpg',
          photo_locale: '/uploads/gl_species/SP0001.webp?s=abc',
        }),
        espece(2, { photo_url: 'https://example.com/b.jpg', photo_locale: null }),
      ],
    });
    const { container } = render(<GLSpeciesCatalog biomes={[{ slug: 'sahara', nom: 'Désert' }]} />);
    await screen.findByText('Animal 1');
    const sources = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(sources[0]).toBe('/uploads/gl_species/SP0001.webp?s=abc');
    expect(decodeURIComponent(sources[1])).toContain('https://example.com/b.jpg');
  });

  test.each([
    [1, '1 espèce'],
    [2, '2 espèces'],
  ])('le compte s’accorde (%i)', async (n, attendu) => {
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      items: Array.from({ length: n }, (_, i) => ({
        species_code: `SP000${i}`,
        type: 'faune',
        nom_commun: `Animal ${i}`,
      })),
    });
    const { container } = render(
      <GLSpeciesCatalog biomes={[{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }]} />,
    );
    await screen.findByText('Animal 0');
    expect(container.textContent).toContain(`— ${attendu}Les animaux`);
    expect(container.textContent).not.toContain('(s)');
  });

  test('DEC-118 : les animaux puis les plantes, en tuiles compactes, sans nom latin', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      items: [
        {
          species_code: 'SP0001',
          type: 'faune',
          groupe: 'mammifère',
          nom_commun: 'Fennec',
          nom_scientifique: 'Vulpes zerda',
          description_courte: 'Petit renard du désert',
        },
        {
          species_code: 'SP0010',
          type: 'flore',
          groupe: 'arbuste',
          nom_commun: 'Acacia',
          description_courte: 'Arbre épineux',
        },
      ],
    });
    render(<GLSpeciesCatalog biomes={[{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }]} />);
    await waitFor(() => {
      expect(screen.getByText('Fennec')).toBeInTheDocument();
    });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Les animaux',
      'Les plantes',
    ]);
    expect(screen.queryByText('Faune')).not.toBeInTheDocument();
    expect(screen.queryByText('Flore')).not.toBeInTheDocument();
    // Ni sous-titre de classe, ni nom latin sur la vignette (il reste dans la fiche).
    expect(screen.queryByText('mammifère')).not.toBeInTheDocument();
    expect(screen.queryByText('Vulpes zerda')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
    expect(screen.getByText('Acacia')).toBeInTheDocument();
    expect(screen.queryByText(/Rôle :/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/En savoir plus/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Adaptations :/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ouvrir la fiche de Fennec/i })).toBeInTheDocument();
  });

  test('affiche des onglets pour plusieurs biomes', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      items: [{ species_code: 'SP0001', type: 'faune', groupe: 'm', nom_commun: 'Fennec' }],
    });
    render(
      <GLSpeciesCatalog
        biomes={[
          { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
          { slug: 'toundra', nom: 'Toundra arctique' },
        ]}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Désert chaud (Sahara)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Toundra arctique' })).toBeInTheDocument();
    expect(screen.getByText(/Écosystèmes de ce chapitre/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Fennec')).toBeInTheDocument();
    });
  });

  test('ouvre la modale fiche complète au clic sur une tuile', async () => {
    const onOpenGlossaryTerm = vi.fn();
    vi.mocked(apiGL).mockResolvedValue({
      biome: { slug: 'sahara', nom: 'Désert chaud (Sahara)' },
      items: [
        {
          species_code: 'SP0001',
          type: 'faune',
          groupe: 'mammifère',
          nom_commun: 'Fennec',
          role_ecologique: 'Prédateur nocturne',
          wikipedia_url: 'https://fr.wikipedia.org/wiki/Fennec',
          wikipedia_title: 'Fennec',
          glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }],
        },
      ],
    });
    render(
      <GLSpeciesCatalog
        biomes={[{ slug: 'sahara', nom: 'Désert chaud (Sahara)' }]}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
      />,
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Ouvrir la fiche de Fennec/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir la fiche de Fennec/i }));
    const dialog = screen.getByRole('dialog', { name: /Fennec/i });
    expect(within(dialog).getByText('Prédateur nocturne')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Fennec' })).toHaveAttribute(
      'href',
      'https://fr.wikipedia.org/wiki/Fennec',
    );
    expect(screen.queryByText(/Rôle :/i)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Biome' }));
    expect(onOpenGlossaryTerm).toHaveBeenCalledWith('GL0001');
  });

  test('DEC-118 : les champignons à part, après les plantes ; noms triés, entiers', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        { species_code: 'S1', type: 'flore', groupe: 'Champignons', nom_commun: 'Cèpe' },
        { species_code: 'S2', type: 'flore', groupe: 'Arbres', nom_commun: 'Fromager' },
        { species_code: 'S3', type: 'faune', groupe: 'Mammifères', nom_commun: 'Okapi' },
        {
          species_code: 'S4',
          type: 'faune',
          groupe: 'Mammifères',
          nom_commun: 'Chimpanzé commun',
          nom_scientifique: 'Pan troglodytes',
        },
      ],
    });
    render(<GLSpeciesCatalog biomes={[{ slug: 'jungle', nom: 'Jungle' }]} />);
    const animaux = await screen.findByTestId('gl-species-famille-animaux');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Les animaux',
      'Les plantes',
      'Les champignons',
    ]);
    expect(
      [...animaux.querySelectorAll('.gl-species-tile__name')].map((n) => n.textContent),
    ).toEqual(['Chimpanzé commun', 'Okapi']);
    expect(screen.getByTestId('gl-species-famille-champignons')).toHaveTextContent('Cèpe');
    expect(screen.getByTestId('gl-species-famille-plantes')).not.toHaveTextContent('Cèpe');
    expect(screen.queryByText('Pan troglodytes')).not.toBeInTheDocument();
  });

  describe('mondes déjà visités', () => {
    const especesDe = {
      sahara: [{ species_code: 'SP0001', type: 'faune', nom_commun: 'Fennec' }],
      savane: [{ species_code: 'SP0002', type: 'faune', nom_commun: 'Zèbre' }],
    };
    const visites = [
      {
        cle: '3',
        titre: 'Premier monde · Tropiques africains',
        biomes: [
          { slug: 'savane', nom: 'Savane' },
          { slug: 'jungle_afc', nom: 'Jungle' },
        ],
      },
    ];
    beforeEach(() => {
      vi.mocked(apiGL).mockImplementation(async (url) => ({
        items: especesDe[new URLSearchParams(url.split('?')[1]).get('biomeSlug')] || [],
      }));
    });

    test('un monde visité se rouvre, puis on revient à celui en cours', async () => {
      const user = userEvent.setup();
      render(
        <GLSpeciesCatalog
          biomes={[{ slug: 'sahara', nom: 'Désert' }]}
          mondesVisites={visites}
          gameId={1}
        />,
      );
      expect(await screen.findByText('Fennec')).toBeInTheDocument();
      const ceMonde = screen.getByRole('button', { name: 'Ce monde' });
      expect(ceMonde).toHaveAttribute('aria-pressed', 'true');

      await user.click(screen.getByRole('button', { name: /Premier monde/ }));
      expect(await screen.findByText('Zèbre')).toBeInTheDocument();
      expect(screen.queryByText('Fennec')).not.toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Jungle' })).toBeInTheDocument();
      expect(screen.getByText(/comptent toujours dans tes progrès/)).toBeInTheDocument();
      expect(ceMonde).toHaveAttribute('aria-pressed', 'false');

      await user.click(ceMonde);
      expect(await screen.findByText('Fennec')).toBeInTheDocument();
    });

    test('sans monde visité, aucun choix n’est montré', async () => {
      render(<GLSpeciesCatalog biomes={[{ slug: 'sahara', nom: 'Désert' }]} />);
      expect(await screen.findByText('Fennec')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Les mondes' })).not.toBeInTheDocument();
    });
  });
});
