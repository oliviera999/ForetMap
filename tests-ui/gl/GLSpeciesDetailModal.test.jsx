import { describe, test, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const feuilletRevealFixture = {
  feuilletCode: 'ep-VI-06',
  titre: 'Ours polaire',
  displayText: 'Texte du feuillet révélé.',
  modeApparition: 'boite',
};

vi.mock('../../src/gl/components/GLLearningAcknowledgeButton.jsx', () => ({
  GLLearningAcknowledgeButton({
    onAcknowledged,
    labelAction = "J'ai lu",
    labelDone = '✓ Lu',
    titleDone = 'Tu as confirmé avoir étudié cette espèce',
    isDone = false,
  }) {
    if (isDone) {
      return <span title={titleDone}>{labelDone}</span>;
    }
    return (
      <button
        type="button"
        onClick={() => onAcknowledged?.({ feuilletRevealed: feuilletRevealFixture })}
      >
        {labelAction}
      </button>
    );
  },
}));

// Trace de passage (contenu-5.6) : son contenu se teste dans GLTracePassage.test.jsx ; ici, son
// seul montage, près du bouton « J'ai lu ».
vi.mock('../../src/gl/components/GLTracePassage.jsx', () => ({
  GLTracePassage({ type, reference }) {
    return <span data-testid="gl-trace-mock">{`${type}:${reference}`}</span>;
  },
}));

import { GLSpeciesDetailModal } from '../../src/gl/components/GLSpeciesDetailModal.jsx';
const fullSpecies = {
  species_code: 'SP0001',
  biome_slug: 'sahara',
  type: 'faune',
  nom_commun: 'Fennec',
  nom_scientifique: 'Vulpes zerda',
  groupe: 'Mammifères',
  famille: 'Canidés',
  statut_iucn: 'LC',
  endemique: 'oui',
  role_ecologique: 'Prédateur nocturne',
  adaptations_cles: 'Oreilles grandes',
  taille_adulte: '20 cm',
  poids_adulte: '1 kg',
  regime_alimentaire: 'Omnivore',
  longevite: '10 ans',
  reproduction: 'Saison sèche',
  observation_terrain: 'Actif la nuit',
  description_courte: 'Petit renard du désert',
  anecdote: 'Très discret',
  present_dans_qcm: 'oui',
  mots_cles: 'désert, renard',
  wikipedia_title: 'Fennec',
  wikipedia_url: 'https://fr.wikipedia.org/wiki/Fennec',
  photo_url: 'https://example.com/fennec.jpg',
  photo_credit: 'Photo test',
  photo_licence: 'CC BY',
  glossaryTerms: [{ glossary_code: 'GL0001', terme: 'Biome' }],
};

describe('GLSpeciesDetailModal', () => {
  test('ne rend rien sans espèce', () => {
    const { container } = render(<GLSpeciesDetailModal species={null} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  test('affiche les sections et champs renseignés (staff)', () => {
    render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        biomeNom="Désert chaud (Sahara)"
        onClose={vi.fn()}
        staff
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Fennec' })).toBeInTheDocument();
    expect(within(dialog).getByText('Prédateur nocturne')).toBeInTheDocument();
    expect(within(dialog).getByText('Oreilles grandes')).toBeInTheDocument();
    expect(within(dialog).getByText('Petit renard du désert')).toBeInTheDocument();
    expect(within(dialog).getByText('SP0001')).toBeInTheDocument();
    expect(within(dialog).getByText(/Désert chaud \(Sahara\)/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Fennec' })).toBeInTheDocument();
    expect(within(dialog).getByText('désert, renard')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Biome' })).toBeInTheDocument();
  });

  test('photo : la copie locale, avec le crédit et la licence de la source', () => {
    const { container } = render(
      <GLSpeciesDetailModal
        species={{
          ...fullSpecies,
          photo_locale: '/uploads/gl_species/SP0001.webp?s=abc',
          photo_credit: 'Une photographe',
          photo_licence: 'CC BY 4.0',
        }}
        onClose={vi.fn()}
      />,
    );
    expect(container.ownerDocument.querySelector('figure img')).toHaveAttribute(
      'src',
      '/uploads/gl_species/SP0001.webp?s=abc',
    );
    expect(screen.getByText('Une photographe · CC BY 4.0')).toBeInTheDocument();
  });

  test('DEC-128 : staff, les sections « Jeu » et « Référence catalogue » restent', () => {
    render(<GLSpeciesDetailModal species={fullSpecies} onClose={vi.fn()} staff />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Présent dans le QCM')).toBeInTheDocument();
    expect(within(dialog).getByText('Code espèce')).toBeInTheDocument();
    expect(within(dialog).getByText('Biome (slug)')).toBeInTheDocument();
  });

  test('DEC-128 : élève, tablette ou projection — ni « Jeu », ni « Référence catalogue »', () => {
    for (const props of [{}, { lectureSeule: true }]) {
      const { unmount } = render(
        <GLSpeciesDetailModal species={fullSpecies} onClose={vi.fn()} {...props} />,
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog).not.toHaveTextContent('Présent dans le QCM');
      expect(dialog).not.toHaveTextContent('Code espèce');
      expect(dialog).not.toHaveTextContent('Biome (slug)');
      expect(dialog).not.toHaveTextContent('SP0001');
      expect(dialog).not.toHaveTextContent('Référence catalogue');
      expect(within(dialog).queryByRole('heading', { name: 'Jeu' })).toBeNull();
      // Le reste de la fiche est là.
      expect(within(dialog).getByText('Prédateur nocturne')).toBeInTheDocument();
      expect(within(dialog).getByText('Omnivore')).toBeInTheDocument();
      unmount();
    }
  });

  test('DEC-128 : un producteur ne montre pas de « Régime alimentaire »', () => {
    const arganier = {
      ...fullSpecies,
      species_code: 'SP0181',
      type: 'flore',
      nom_commun: 'Arganier',
      groupe: 'Arbres',
      role_ecologique: 'Arbre clé de l’écosystème',
      regime_alimentaire: 'Plante',
    };
    const { unmount } = render(
      <GLSpeciesDetailModal species={arganier} onClose={vi.fn()} lectureSeule />,
    );
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Régime alimentaire');
    unmount();
    // Le rôle écologique le dit aussi (« Producteur… »), quel que soit le type saisi.
    const { unmount: u2 } = render(
      <GLSpeciesDetailModal
        species={{ ...fullSpecies, role_ecologique: 'Producteur primaire' }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Régime alimentaire');
    u2();
    // Un champignon (saisi en flore) n'est pas un producteur : son régime reste.
    render(
      <GLSpeciesDetailModal
        species={{
          ...fullSpecies,
          type: 'flore',
          groupe: 'Champignons',
          role_ecologique: 'Décomposeur',
          regime_alimentaire: 'Bois mort',
        }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('Régime alimentaire');
    expect(screen.getByRole('dialog')).toHaveTextContent('Bois mort');
  });

  test('affiche le rang taxonomique quand il est renseigné', () => {
    render(
      <GLSpeciesDetailModal
        species={{
          ...fullSpecies,
          nom_scientifique: 'Tamarix sp.',
          taxon_rank: 'genus',
          taxon_source: 'Catalogue of Life',
          taxon_source_url: 'https://www.catalogueoflife.org/',
        }}
        onClose={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Rang\s*:\s*genre/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Catalogue of Life')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Voir la source' })).toHaveAttribute(
      'href',
      'https://www.catalogueoflife.org/',
    );
  });

  test('liens de la fiche : un libellé, jamais une adresse brute ni « Bongo_(animal) » (D10)', () => {
    render(
      <GLSpeciesDetailModal
        species={{
          ...fullSpecies,
          wikipedia_title: 'Bongo_(animal)',
          wikipedia_url: 'https://fr.wikipedia.org/wiki/Bongo_(animal)',
          photo_licence_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        }}
        onClose={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'Bongo (animal)' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Lire la licence' })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('https://');
  });

  test('borne : la fiche ne porte aucun lien vers l’extérieur (D5)', () => {
    window.history.replaceState(null, '', '/?kiosque=1');
    try {
      render(<GLSpeciesDetailModal species={fullSpecies} onClose={vi.fn()} />);
      expect(within(screen.getByRole('dialog')).queryAllByRole('link')).toHaveLength(0);
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  test('ferme via Échap et bouton « Revenir au jeu »', async () => {
    const onClose = vi.fn();
    render(<GLSpeciesDetailModal species={fullSpecies} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Revenir au jeu' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('déclenche onOpenGlossaryTerm depuis les chips', async () => {
    const onOpenGlossaryTerm = vi.fn();
    render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        onClose={vi.fn()}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Biome' }));
    expect(onOpenGlossaryTerm).toHaveBeenCalledWith('GL0001');
  });

  test('élève : un terme lié trop difficile n’est pas souligné, sa puce l’ouvre toujours', async () => {
    const onOpenGlossaryTerm = vi.fn();
    const props = {
      species: {
        ...fullSpecies,
        description_courte: 'Un biome où le stomate se ferme.',
        glossaryTerms: [
          { glossary_code: 'GL0001', terme: 'Biome', niveau: 'base' },
          { glossary_code: 'GL0002', terme: 'Stomate', niveau: 'approfondissement' },
        ],
      },
      onClose: vi.fn(),
      onOpenGlossaryTerm,
    };
    const soulignes = () =>
      [...document.querySelectorAll('[data-gl-glossary-code]')].map((el) =>
        el.getAttribute('data-gl-glossary-code'),
      );
    const { rerender } = render(<GLSpeciesDetailModal {...props} />);
    expect(soulignes()).toContain('GL0001');
    expect(soulignes()).not.toContain('GL0002');
    await userEvent.click(screen.getByRole('button', { name: 'Stomate' }));
    expect(onOpenGlossaryTerm).toHaveBeenCalledWith('GL0002');
    rerender(<GLSpeciesDetailModal {...props} staff />);
    expect(soulignes()).toContain('GL0002');
  });

  test('affiche le badge étudiée si learningProgress indique appris', () => {
    const learningProgress = {
      isSpeciesLearned: (code) => code === 'SP0001',
      markLocal: vi.fn(),
    };
    render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        onClose={vi.fn()}
        learningProgress={learningProgress}
      />,
    );
    expect(screen.getByTitle(/étudié/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /J'ai lu/ })).not.toBeInTheDocument();
  });

  test('affiche le bouton marquer comme étudiée si non appris', () => {
    const learningProgress = {
      isSpeciesLearned: () => false,
      markLocal: vi.fn(),
    };
    render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        onClose={vi.fn()}
        learningProgress={learningProgress}
      />,
    );
    expect(screen.getByRole('button', { name: /J'ai lu/ })).toBeInTheDocument();
  });

  test('trace de passage : montée près du bouton, absente sans compte de progression', () => {
    const learningProgress = { isSpeciesLearned: () => false, markLocal: vi.fn() };
    const { unmount } = render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        onClose={vi.fn()}
        learningProgress={learningProgress}
      />,
    );
    expect(screen.getByTestId('gl-trace-mock')).toHaveTextContent('species:SP0001');
    unmount();
    render(<GLSpeciesDetailModal species={fullSpecies} onClose={vi.fn()} />);
    expect(screen.queryByTestId('gl-trace-mock')).not.toBeInTheDocument();
  });

  test('affiche le popover feuillet après révélation à l étude', async () => {
    const learningProgress = {
      isSpeciesLearned: () => false,
      markLocal: vi.fn(),
    };
    render(
      <GLSpeciesDetailModal
        species={fullSpecies}
        gameId={42}
        loreCarnetEnabled
        onClose={vi.fn()}
        learningProgress={learningProgress}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /J'ai lu/ }));
    expect(await screen.findByRole('dialog', { name: 'Ours polaire' })).toBeInTheDocument();
    expect(await screen.findByText('Texte du feuillet révélé.')).toBeInTheDocument();
  });

  /**
   * Lot ecrans-4.6 (décision I2) : la fiche ouverte comme piste depuis l'écran d'équipe est une
   * feuille en lecture seule, avec un seul bouton, « Revenir au jeu ».
   */
  test('lecture seule : ni accusé, ni import au journal, ni terme cliquable, ni lien — un seul bouton, « Revenir au jeu »', async () => {
    // Même pour un compte d'élève, à qui l'import au journal serait proposé.
    localStorage.setItem('gl_session', JSON.stringify({ auth: { userType: 'gl_player' } }));
    try {
      const onClose = vi.fn();
      const onOpenGlossaryTerm = vi.fn();
      render(
        <GLSpeciesDetailModal
          species={{ ...fullSpecies, taxon_source_url: 'https://www.catalogueoflife.org/' }}
          onClose={onClose}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          glossaryLinkItems={[{ glossary_code: 'GL0009', terme: 'renard' }]}
          learningProgress={{ isSpeciesLearned: () => false, markLocal: vi.fn() }}
          lectureSeule
        />,
      );
      const dialog = screen.getByRole('dialog');
      expect(screen.queryByTestId('gl-trace-mock')).not.toBeInTheDocument();
      // La fiche se lit toujours.
      expect(within(dialog).getByRole('heading', { name: 'Fennec' })).toBeInTheDocument();
      expect(within(dialog).getByText('Prédateur nocturne')).toBeInTheDocument();
      // Un seul bouton.
      const boutons = within(dialog).getAllByRole('button');
      expect(boutons).toHaveLength(1);
      expect(boutons[0]).toHaveTextContent('Revenir au jeu');
      expect(boutons[0]).toHaveAttribute('data-testid', 'gl-piste-revenir');
      expect(within(dialog).queryByRole('button', { name: "J'ai lu" })).toBeNull();
      expect(within(dialog).queryByRole('button', { name: /journal/i })).toBeNull();
      expect(within(dialog).queryByRole('button', { name: 'Fermer' })).toBeNull();
      // Ni terme du glossaire à ouvrir, ni lien qui ferait quitter la feuille.
      expect(within(dialog).queryByRole('button', { name: 'Biome' })).toBeNull();
      expect(within(dialog).queryAllByRole('link')).toHaveLength(0);
      expect(dialog.textContent).not.toMatch(/wikipedia\.org|catalogueoflife/);
      await userEvent.click(boutons[0]);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onOpenGlossaryTerm).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem('gl_session');
    }
  });

  test('masque les sections sans champ renseigné', () => {
    render(
      <GLSpeciesDetailModal
        species={{
          nom_commun: 'Espèce vide',
          type: 'flore',
          species_code: 'SP9999',
        }}
        onClose={vi.fn()}
        staff
      />,
    );
    expect(screen.queryByText('Écologie')).not.toBeInTheDocument();
    expect(screen.getByText('SP9999')).toBeInTheDocument();
  });
});
