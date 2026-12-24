import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GLCarnetClasseView } from '../../src/gl/components/tenir/GLCarnetClasseView.jsx';

const FORBIDDEN =
  /monstre|ennemi|attaque|poursui|corbeau|Krâ|Kraa|Grise|\bfaux\b|raté|perdu|classement/;

function chasseWith(extra = {}) {
  return {
    carnet: {
      total: 3,
      tenues: 1,
      trouvees: 2,
      carnetCompletAt: null,
      pages: [
        {
          zoneKey: 'z1',
          indice: 'Là où le vent se pose',
          etat: 'endormie',
          trouveePar: null,
          tenuePar: null,
          palissementPct: 0,
        },
        {
          zoneKey: 'z2',
          indice: 'Sous la pierre moussue',
          titre: 'La page du ruisseau',
          etat: 'trouvee',
          trouveePar: { id: 1, name: 'Gnomes A', type: 'gnome' },
          tenuePar: null,
          palissementPct: 20,
        },
        {
          zoneKey: 'z3',
          indice: 'Au creux du vieux tronc',
          titre: 'La page du tronc',
          etat: 'tenue',
          trouveePar: { id: 2, name: 'Licornes A', type: 'unicorn' },
          tenuePar: { id: 1, name: 'Gnomes A', type: 'gnome' },
          palissementPct: 0,
        },
      ],
    },
    busy: false,
    error: '',
    page: null,
    ouvrir: vi.fn(),
    tenir: vi.fn(),
    closePage: vi.fn(),
    ...extra,
  };
}

describe('GLCarnetClasseView', () => {
  test('liste les pages (indice, état, découvreuse, tenue par) ; « Lire » seulement sur une page trouvée ; aucun pourcentage', () => {
    const chasse = chasseWith();
    const { container } = render(<GLCarnetClasseView chasse={chasse} />);
    // DEC-113 / DEC-118 : « Les pages de la caravane », un compteur à un seul sens.
    expect(screen.getByRole('heading', { name: 'Les pages de la caravane' })).toBeInTheDocument();
    expect(screen.getByTestId('gl-carnet-classe-compteur')).toHaveTextContent(
      '1 page tenue sur 3 · 2 trouvées',
    );
    expect(container.textContent).not.toMatch(/Carnet de la caravane/);
    expect(screen.getByText('Là où le vent se pose')).toBeInTheDocument();
    expect(screen.getByText(/dort$/)).toBeInTheDocument();
    expect(screen.getByText(/trouvée par Gnomes A/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/%/);
    expect(screen.getByText(/tenue par Gnomes A/)).toBeInTheDocument();
    const lire = screen.getAllByRole('button', { name: 'Lire' });
    expect(lire).toHaveLength(2);
    fireEvent.click(lire[0]);
    expect(chasse.ouvrir).toHaveBeenCalledWith('z2', null);
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(container.querySelector('polygon')).toBeNull();
  });

  describe('les trois parties (DEC-181)', () => {
    const page = (zoneKey, etat, plus = {}) => ({
      zoneKey,
      etat,
      indice: `L’indice de ${zoneKey}`,
      titre: ['trouvee', 'reparee', 'tenue'].includes(etat) ? `La page ${zoneKey}` : null,
      attendUnLecteur: ['trouvee', 'reparee'].includes(etat),
      protegee: false,
      trouveePar: null,
      tenuePar: null,
      ...plus,
    });
    const G = { id: 1, name: 'Gnomes A', type: 'gnome' };
    const G2 = { id: 3, name: 'Gnomes B', type: 'gnome' };
    const L = { id: 2, name: 'Licornes A', type: 'unicorn' };
    const pages = [
      page('dort', 'endormie'),
      page('piste', 'revelee'),
      page('pale', 'palie'),
      page('deG', 'trouvee', { trouveePar: G }),
      page('deG2', 'reparee', { trouveePar: G2 }),
      page('deL', 'trouvee', { trouveePar: L }),
      page('tenue', 'tenue', { trouveePar: G, tenuePar: L }),
    ];
    const chasse = (liste = pages, plus = {}) =>
      chasseWith({
        carnet: { total: liste.length, tenues: 1, trouvees: 4, pages: liste, ...plus },
      });
    const titres = (partie) =>
      [...screen.getByTestId(partie).querySelectorAll('li strong')].map((e) => e.textContent);

    test('ce que l’équipe peut lire d’abord, puis ce que son peuple a trouvé ; les indices ; les tenues repliées', () => {
      const c = chasse();
      const { container } = render(<GLCarnetClasseView chasse={c} equipe={G} />);
      expect(titres('gl-carnet-partie-a-tenir')).toEqual([
        'La page deL',
        'La page deG',
        'La page deG2',
      ]);
      expect(titres('gl-carnet-partie-a-chercher')).toEqual([
        'L’indice de dort',
        'L’indice de piste',
        'L’indice de pale',
      ]);
      expect(titres('gl-carnet-partie-tenues')).toEqual(['La page tenue']);
      expect(screen.getByTestId('gl-carnet-partie-tenues')).not.toHaveAttribute('open');
      expect(screen.getByTestId('gl-carnet-partie-tenues')).toHaveTextContent('1 page tenue');
      const ligne = (titre) => screen.getByText(titre).closest('li');
      expect(ligne('L’indice de piste')).toHaveTextContent('dort · une piste sur le paysage');
      expect(ligne('L’indice de pale')).toHaveTextContent('Les Gnomes savent la réparer.');
      // DEC-189 (Oliv, 23/12) : « Lisez-la… » à l'équipe qui doit lire, plus à celle qui a trouvé.
      expect(ligne('La page deL')).toHaveTextContent(
        'Attend d’être lue par les Gnomes.Lisez-la : elle ne pâlira plus.',
      );
      expect(ligne('La page deG')).toHaveTextContent('Attend d’être lue par les Licornes.');
      expect(ligne('La page deG')).not.toHaveTextContent('Lisez-la');
      expect(ligne('La page deG2')).toHaveTextContent('Attend d’être lue par les Licornes.');
      expect(ligne('La page deG2')).not.toHaveTextContent('Lisez-la');
      // Toute page trouvée ou tenue s'ouvre ; aucune page à chercher.
      expect(container.querySelectorAll('li button')).toHaveLength(4);
      expect(
        screen.getByTestId('gl-carnet-partie-a-chercher').querySelectorAll('button'),
      ).toHaveLength(0);
      expect(container.textContent).not.toMatch(FORBIDDEN);
    });

    test('« Lisez-la… » seulement à l’équipe attendue : vue des Gnomes, des Licornes, sans équipe (DEC-189)', () => {
      const lue = [
        page('deG', 'trouvee', { trouveePar: G }),
        page('deL', 'trouvee', { trouveePar: L }),
      ];
      const { rerender } = render(<GLCarnetClasseView chasse={chasse(lue)} equipe={G} />);
      const invitees = () =>
        screen
          .queryAllByText('Lisez-la : elle ne pâlira plus.')
          .map((e) => e.closest('li').querySelector('strong').textContent);
      expect(invitees()).toEqual(['La page deL']);
      expect(screen.getAllByText(/^Attend d’être lue par les/)).toHaveLength(2);
      rerender(<GLCarnetClasseView chasse={chasse(lue)} equipe={L} />);
      expect(invitees()).toEqual(['La page deG']);
      expect(titres('gl-carnet-partie-a-tenir')).toEqual(['La page deG', 'La page deL']);
      expect(screen.getByText('Attend d’être lue par les Gnomes.')).toBeInTheDocument();
      expect(screen.getByText('Attend d’être lue par les Licornes.')).toBeInTheDocument();
      // Le prof, un compte sans équipe, ou une équipe dont l'écran ne sait pas le peuple.
      for (const props of [{ equipe: null }, { equipe: null, teamId: 2 }, { equipe: { id: 2 } }]) {
        rerender(<GLCarnetClasseView chasse={chasse(lue)} {...props} />);
        expect(invitees()).toEqual([]);
        expect(screen.getAllByText(/^Attend d’être lue par les/)).toHaveLength(2);
      }
    });

    test('rien à faire tenir : la phrase, et pas de partie vide', () => {
      render(<GLCarnetClasseView chasse={chasse([page('dort', 'endormie')])} equipe={L} />);
      expect(screen.getByText('Aucune page n’attend votre lecture.')).toBeInTheDocument();
      expect(screen.queryByTestId('gl-carnet-partie-tenues')).toBeNull();
    });

    test('« tenir » pas encore ouvert : la page trouvée se lit, personne n’est attendu', () => {
      const fermee = [page('deG', 'trouvee', { trouveePar: G, attendUnLecteur: false })];
      render(<GLCarnetClasseView chasse={chasse(fermee)} equipe={L} />);
      expect(titres('gl-carnet-partie-a-tenir')).toEqual(['La page deG']);
      expect(screen.queryByText(/Attend d’être lue|Lisez-la/)).toBeNull();
    });

    test('la liste courte du geste « Lire » : ces pages-là, rien d’autre', () => {
      render(<GLCarnetClasseView chasse={chasse()} equipe={L} aTenirSeulement />);
      expect(screen.getByRole('heading', { name: 'À faire tenir' })).toBeInTheDocument();
      expect(titres('gl-carnet-a-tenir')).toEqual(['La page deG', 'La page deG2']);
      expect(screen.queryByTestId('gl-carnet-classe')).toBeNull();
    });
  });

  test('M8 : la semaine de veillée de l’élève — « encore N pages », puis la semaine pleine ; rien pour le prof', () => {
    const avec = (pages) => {
      const base = chasseWith();
      return { ...base, carnet: { ...base.carnet, veillee: pages ? { pages } : null } };
    };
    const { rerender, container } = render(
      <GLCarnetClasseView chasse={avec({ utilisees: 1, plafond: 4, restantes: 3 })} />,
    );
    expect(screen.getByTestId('gl-carnet-veillee-pages').textContent).toBe(
      'En veillée : encore 3 pages à gagner cette semaine.',
    );
    rerender(<GLCarnetClasseView chasse={avec({ utilisees: 3, plafond: 4, restantes: 1 })} />);
    expect(screen.getByTestId('gl-carnet-veillee-pages').textContent).toContain(
      'encore 1 page à gagner',
    );
    rerender(<GLCarnetClasseView chasse={avec({ utilisees: 4, plafond: 4, restantes: 0 })} />);
    expect(screen.getByTestId('gl-carnet-veillee-pages').textContent).toContain(
      'tu as gagné toutes tes pages de la semaine',
    );
    expect(container.textContent).not.toMatch(FORBIDDEN);
    rerender(<GLCarnetClasseView chasse={avec(null)} />);
    expect(screen.queryByTestId('gl-carnet-veillee-pages')).toBeNull();
  });

  test('page ouverte avec question de lecture : « Tenir » envoie le choix ; le retour « Pas encore » est affiché tel quel', async () => {
    const chasse = chasseWith({
      page: {
        zoneKey: 'z2',
        etat: 'trouvee',
        peutTenir: true,
        palissementPct: 0,
        feuillet: {
          titre: 'La page du ruisseau',
          incipit: 'Le ruisseau compte.',
          texte: 'Le ruisseau compte ses pierres.',
        },
        question: {
          questionCode: 'LECT-z2',
          question: 'Que compte le ruisseau ?',
          choices: [
            { id: 0, text: 'Ses pierres' },
            { id: 1, text: 'Ses poissons' },
          ],
        },
        feedback: 'Pas encore. Relis la première ligne.',
      },
    });
    const { container } = render(<GLCarnetClasseView chasse={chasse} teamId={4} />);
    expect(await screen.findByText('Pas encore. Relis la première ligne.')).toBeInTheDocument();
    expect(screen.getByTestId('gl-page-encre')).toHaveTextContent(
      'Le ruisseau compte ses pierres.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(chasse.closePage).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText('Ses pierres'));
    fireEvent.click(screen.getByRole('button', { name: 'Tenir' }));
    expect(chasse.tenir).toHaveBeenCalledWith(0, 4);
    expect(container.textContent).not.toMatch(FORBIDDEN);
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
  });

  test('d’où vient la page, vu de l’équipe ; tenue, elle le dit ; une erreur se lit une fois', async () => {
    const ouverte = (zoneKey, etat, plus = {}) =>
      chasseWith({
        page: { zoneKey, etat, palissementPct: 0, feuillet: { titre: 'P', texte: 'Un mot.' } },
        ...plus,
      });
    const { rerender } = render(
      <GLCarnetClasseView chasse={ouverte('z2', 'trouvee')} teamId={1} />,
    );
    const dire = async (texte) =>
      waitFor(() => expect(screen.getByTestId('gl-page-provenance')).toHaveTextContent(texte));
    await dire('Trouvée par votre équipe.');
    rerender(<GLCarnetClasseView chasse={ouverte('z3', 'tenue')} teamId={1} />);
    await dire('Tenue par votre équipe.');
    expect(screen.getByText('Page tenue à deux.')).toBeInTheDocument();
    rerender(<GLCarnetClasseView chasse={ouverte('z3', 'tenue')} teamId={2} />);
    await dire('Tenue par la caravane.');
    rerender(<GLCarnetClasseView chasse={ouverte('z2', 'trouvee')} teamId={2} />);
    expect(screen.queryByTestId('gl-page-provenance')).toBeNull();
    rerender(<GLCarnetClasseView chasse={chasseWith({ error: 'Pas de réseau.' })} teamId={2} />);
    expect(screen.getAllByText('Pas de réseau.')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  test('Lettre (décision 12) : une marge sans `auteur` n’affiche que le titre ; avec, le pseudo suit', () => {
    const base = chasseWith();
    const sansNom = {
      ...base,
      carnet: {
        ...base.carnet,
        marge: [{ feuilletCode: 'plume-1', titre: 'Le soir au bivouac', auteur: null }],
      },
    };
    const { unmount } = render(<GLCarnetClasseView chasse={sansNom} />);
    const marge = screen.getByTestId('gl-carnet-marge');
    expect(marge.querySelector('li').textContent).toBe('« Le soir au bivouac »');
    expect(marge.querySelector('.gl-hint')).toBeNull();
    unmount();

    const avecNom = {
      ...base,
      carnet: {
        ...base.carnet,
        marge: [{ feuilletCode: 'plume-1', titre: 'Le soir au bivouac', auteur: 'plume-a' }],
      },
    };
    render(<GLCarnetClasseView chasse={avecNom} />);
    expect(screen.getByTestId('gl-carnet-marge').textContent).toMatch(/· plume-a/);
  });
});
