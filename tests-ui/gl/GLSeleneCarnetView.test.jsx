import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLSeleneCarnetView } from '../../src/gl/components/GLSeleneCarnetView.jsx';
import { GLLoreGlossaryView } from '../../src/gl/components/GLLoreGlossaryView.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlSession: vi.fn(() => null),
}));

import { apiGL, getGlSession } from '../../src/gl/services/apiGL.js';

describe('GLSeleneCarnetView', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          feuilletCode: 'test-feui',
          titre: 'Feuillet test',
          displayText: 'Contenu accessible',
          liasse: 'I',
          ordreVoyage: 1,
          ordreLiasse: 1,
          progressStatus: 'discovered',
        },
      ],
    });
  });

  test('affiche le titre « Le carnet »', async () => {
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    expect(await screen.findByRole('heading', { name: 'Le carnet' })).toBeTruthy();
    expect(await screen.findByText('Feuillet test')).toBeTruthy();
  });

  test('DEC-118 : un seul compteur, « {k} pages lues »', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        { feuilletCode: 'a', titre: 'A', progressStatus: 'read', ordreVoyage: 1 },
        { feuilletCode: 'b', titre: 'B', progressStatus: 'held', ordreVoyage: 2 },
        { feuilletCode: 'c', titre: 'C', progressStatus: 'discovered', ordreVoyage: 3 },
        { feuilletCode: 'd', titre: 'D', progressStatus: 'locked', ordreVoyage: 4 },
      ],
    });
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    expect(await screen.findByTestId('gl-selene-pages-lues')).toHaveTextContent('2 pages lues');
    expect(screen.queryByText(/du chapitre/)).not.toBeInTheDocument();
    expect(screen.queryByText(/trouvés? \//)).not.toBeInTheDocument();
  });

  test('DEC-118 : une page lue se dit au singulier', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [{ feuilletCode: 'a', titre: 'A', progressStatus: 'read', ordreVoyage: 1 }],
    });
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    expect(await screen.findByTestId('gl-selene-pages-lues')).toHaveTextContent('1 page lue');
  });

  test('DEC-118 : chaque ligne montre le titre seul, sans code de tri ni émoji collé', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          feuilletCode: 'a',
          titre: 'Le pacte du seuil',
          progressStatus: 'read',
          ordreVoyage: 1030,
        },
        {
          feuilletCode: 'b',
          titre: 'Ce que voit un gnome',
          progressStatus: 'discovered',
          ordreVoyage: 1032,
        },
      ],
    });
    const { container } = render(
      <GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />,
    );
    await screen.findByText('Le pacte du seuil');
    const lignes = [...container.querySelectorAll('.gl-selene-carnet__list li')].map(
      (li) => li.textContent,
    );
    expect(lignes).toEqual(['Le pacte du seuillue', 'Ce que voit un gnome']);
    const liste = container.querySelector('.gl-selene-carnet__list').textContent;
    expect(liste).not.toMatch(/\d/);
    expect(liste).not.toMatch(/·/);
    expect(liste).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(liste).not.toMatch(/Trouvé|Non trouvé/);
    // La marque discrète d'une page lue est à part du titre.
    expect(screen.getByTestId('gl-selene-page-lue')).toHaveTextContent('lue');
  });

  test('DEC-118 : une page non trouvée dort encore, sans son titre, et ne s’ouvre pas', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        { feuilletCode: 'a', titre: 'Trouvé A', progressStatus: 'discovered', ordreVoyage: 1 },
        { feuilletCode: 'b', titre: 'Le corbeau', progressStatus: 'locked', ordreVoyage: 2 },
      ],
    });
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    expect(await screen.findByText('Trouvé A')).toBeTruthy();
    expect(screen.getByTestId('gl-selene-page-dort')).toHaveTextContent('Une page dort encore');
    expect(screen.queryByText('Le corbeau')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /dort encore/ })).not.toBeInTheDocument();
  });

  test('l’interrupteur « Dans l’ordre du voyage » / « En liasse »', async () => {
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    await screen.findByText('Feuillet test');
    const barre = screen.getByRole('group', { name: 'Ordre des pages' });
    expect(barre).toHaveClass('gl-subtabs');
    expect(screen.getByRole('button', { name: 'Dans l’ordre du voyage' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'En liasse' }));
    expect(screen.getByRole('button', { name: 'En liasse' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('heading', { name: 'Liasse I' })).toBeInTheDocument();
  });

  test('le filtre Endormies masque les pages trouvées', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        { feuilletCode: 'a', titre: 'Trouvé A', progressStatus: 'discovered', ordreVoyage: 1 },
        { feuilletCode: 'b', titre: 'Bloqué B', progressStatus: 'locked', ordreVoyage: 2 },
      ],
    });
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    expect(await screen.findByText('Trouvé A')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Endormies' }));
    expect(screen.queryByText('Trouvé A')).not.toBeInTheDocument();
    expect(screen.getByText('Une page dort encore')).toBeInTheDocument();
  });

  test('DEC-108 / DEC-118 : filtres « Toutes / Trouvées / Endormies », rien de « verrouillé »', async () => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        { feuilletCode: 'a', titre: 'Trouvé A', progressStatus: 'discovered', ordreVoyage: 1 },
      ],
    });
    const { container } = render(
      <GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />,
    );
    expect(await screen.findByText('Trouvé A')).toBeTruthy();
    const filtres = screen.getByRole('group', { name: 'Filtrer les pages' });
    expect([...filtres.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Toutes',
      'Trouvées',
      'Endormies',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Endormies' }));
    expect(
      screen.getByText('Aucune page ne dort encore : la caravane les a toutes trouvées !'),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/verrouill/i);
  });

  test('une page s’ouvre dans la feuille ; sans phrase à garder, un seul « J’ai lu »', async () => {
    vi.mocked(apiGL).mockImplementation(async (url) => {
      if (String(url).startsWith('/api/gl/lore/feuillets')) {
        return {
          items: [
            { feuilletCode: 'p1', titre: 'Page lue', progressStatus: 'discovered', ordreVoyage: 1 },
          ],
        };
      }
      return {};
    });
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
    await userEvent.click(await screen.findByText('Page lue'));
    expect(await screen.findByRole('dialog', { name: 'Page lue' })).toBeTruthy();
    expect(await screen.findAllByRole('button', { name: 'J’ai lu' })).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/Marquer comme|Marque-le comme appris/);
    await userEvent.click(screen.getByRole('button', { name: 'J’ai lu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(apiGL).toHaveBeenCalledWith('/api/gl/lore/games/1/feuillets/p1/read', 'POST', {
      teamId: 2,
    });
  });

  test('un élève garde une phrase : la page passe lue, et peut entrer dans son journal', async () => {
    const session = { auth: { userType: 'gl_player', userId: '7' } };
    vi.mocked(getGlSession).mockReturnValue(session);
    localStorage.setItem('gl_session', JSON.stringify(session));
    let lue = false;
    vi.mocked(apiGL).mockImplementation(async (url, methode) => {
      const chemin = String(url);
      if (chemin.endsWith('/phrase') && methode === 'PUT') {
        lue = true;
        return { ok: true, luParMoi: true, maPhrase: { index: 0, variante: 'selene' } };
      }
      if (chemin === '/api/gl/learning/me') return lue ? { feuillet_codes: ['p1'] } : {};
      if (chemin.startsWith('/api/gl/lore/feuillets?')) {
        return {
          offreGameId: 1,
          items: [
            {
              feuilletCode: 'p1',
              titre: 'La mare',
              texte:
                'La mare dort encore sous la brume. Rien ne bouge avant midi. Puis un héron se pose.',
              displayText:
                'La mare dort encore sous la brume. Rien ne bouge avant midi. Puis un héron se pose.',
              progressStatus: lue ? 'read' : 'discovered',
              luParMoi: lue,
              offrable: true,
              ordreVoyage: 1,
            },
          ],
        };
      }
      return {};
    });
    try {
      render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
      await userEvent.click(await screen.findByText('La mare'));
      expect(await screen.findByRole('button', { name: 'Offrir à la caravane' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /journal/ })).toBeNull();
      await userEvent.click(
        screen.getByRole('button', { name: 'La mare dort encore sous la brume.' }),
      );
      expect(await screen.findByText('Gardée dans ton carnet.')).toBeTruthy();
      expect(await screen.findByRole('button', { name: /à mon journal/ })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /J.ai lu/ })).toBeNull();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(await screen.findByTestId('gl-selene-page-lue')).toBeTruthy();
    } finally {
      vi.mocked(getGlSession).mockReturnValue(null);
      localStorage.clear();
    }
  });

  // Chantier G&L « décisions », contenu-5.6 : la trace de passage d'une page ouverte, sur le
  // compte d'un élève.
  test('page ouverte : la trace de passage s’affiche pour un élève', async () => {
    vi.mocked(getGlSession).mockReturnValue({ auth: { userType: 'gl_player', userId: '7' } });
    vi.mocked(apiGL).mockImplementation(async (url) => {
      if (String(url).startsWith('/api/gl/learning/traces/feuillet/')) return { count: 3 };
      return {
        items: [
          { feuilletCode: 'trace-p', titre: 'Page tracée', progressStatus: 'read', ordreVoyage: 1 },
        ],
      };
    });
    try {
      render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} />);
      await userEvent.click(await screen.findByText('Page tracée'));
      expect(await screen.findByText('3 de la caravane ont déjà lu cette page.')).toBeTruthy();
      expect(apiGL).toHaveBeenCalledWith('/api/gl/learning/traces/feuillet/trace-p');
    } finally {
      vi.mocked(getGlSession).mockReturnValue(null);
    }
  });

  test('le compteur et les filtres sont masqués pour le MJ', async () => {
    render(<GLSeleneCarnetView gameState={{ game: { id: 1 }, teams: [{ id: 2 }] }} isMj />);
    await screen.findByRole('heading', { name: 'Le carnet' });
    expect(screen.queryByTestId('gl-selene-pages-lues')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Endormies' })).not.toBeInTheDocument();
  });
});

describe('GLLoreGlossaryView', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockResolvedValue({
      items: [
        {
          lore_code: 'LR0001',
          terme: 'la Trame',
          categorie: 'cosmologie',
          categorie_label: 'Cosmologie',
          definition_courte: 'Définition',
        },
      ],
    });
  });

  test('affiche le lexique du lore', async () => {
    render(<GLLoreGlossaryView onOpenPopover={() => {}} />);
    expect(await screen.findByRole('heading', { name: 'Lexique du lore' })).toBeTruthy();
    expect(await screen.findByText('la Trame')).toBeTruthy();
  });
});
