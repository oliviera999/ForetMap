import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GLSeleneCarnetView } from '../../src/gl/components/GLSeleneCarnetView.jsx';
import { GLLoreGlossaryView } from '../../src/gl/components/GLLoreGlossaryView.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
  getGlSession: vi.fn(() => null),
}));

import { apiGL, getGlSession } from '../../src/gl/services/apiGL.js';

const gameState = { game: { id: 1, chapter_plateau_number: 2 }, teams: [{ id: 2 }] };
const ilYA = (jours) => new Date(Date.now() - jours * 86_400_000).toISOString();
const page = (feuilletCode, plus = {}) => ({
  feuilletCode,
  titre: `Page ${feuilletCode}`,
  progressStatus: 'discovered',
  luParMoi: false,
  plateauNumber: 2,
  ordreVoyage: 1,
  arriveeLe: ilYA(30),
  ...plus,
});
const servir = (items) => vi.mocked(apiGL).mockResolvedValue({ items });
const titres = (dans) =>
  [...dans.querySelectorAll('.gl-mes-pages__page strong')].map((n) => n.textContent);

describe('GLSeleneCarnetView — « Mes pages » (DEC-180)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(getGlSession).mockReturnValue(null);
    servir([page('p1')]);
  });

  test('l’accroche, sans titre « Le carnet » répété ni compteur, filtre ou liasse', async () => {
    const { container } = render(<GLSeleneCarnetView gameState={gameState} />);
    expect(
      await screen.findByText('Les pages de Sélène arrivées dans ton carnet, de monde en monde.'),
    ).toBeInTheDocument();
    await screen.findByText('Page p1');
    expect(screen.queryByRole('heading', { name: 'Le carnet' })).toBeNull();
    expect(screen.queryByRole('group', { name: /Ordre|Filtrer/ })).toBeNull();
    expect(container.textContent).not.toMatch(/\d+ pages? lues?|liasse|Endormies|Toutes/i);
  });

  test('carnet vide : une phrase, aucun monde', async () => {
    servir([]);
    const { container } = render(<GLSeleneCarnetView gameState={gameState} />);
    expect(await screen.findByTestId('gl-mes-pages-vide')).toHaveTextContent(
      'Tes pages arriveront ici. La première t’attend peut-être dans une fiche d’espèce.',
    );
    expect(container.querySelector('details')).toBeNull();
    expect(screen.queryByText(/dorment encore/)).toBeNull();
  });

  test('par monde : la boîte en tête, le monde en cours ouvert, les autres repliés', async () => {
    servir([
      page('monde1', { plateauNumber: 1, ordreVoyage: 10 }),
      page('ep-IV-01', { plateauNumber: 1, liasse: 'IV', ordreVoyage: 2 }),
      page('monde2', { ordreVoyage: 20 }),
    ]);
    render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page monde2');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'La boîte et le miroir',
      'Premier monde · Tropiques africains',
      'Deuxième monde · Aride chaud',
    ]);
    const monde = (n) => screen.getByTestId(`gl-mes-pages-monde-${n}`);
    expect([0, 1, 2].map((n) => monde(n).open)).toEqual([false, false, true]);
    expect(monde(2)).toHaveTextContent('D’autres pages dorment encore dans ce monde.');
    expect(monde(1)).not.toHaveTextContent('dorment encore');
  });

  test('une page qui dort ne se montre pas, même servie (prof en « Voir comme »)', async () => {
    servir([page('p1'), page('secret', { progressStatus: 'locked' })]);
    const { container } = render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page p1');
    expect(container.textContent).not.toContain('secret');
  });

  test('titre, provenance, « à lire », et « Ta phrase » sous une page relue', async () => {
    servir([
      page('p1', { discoveredSource: 'defi' }),
      page('p2', {
        ordreVoyage: 2,
        luParMoi: true,
        maPhrase: { texte: 'Rien ne bouge avant midi.', index: 1, variante: 'selene' },
      }),
    ]);
    render(<GLSeleneCarnetView gameState={gameState} />);
    const ligne = (await screen.findByText('Page p1')).closest('button');
    expect(ligne).toHaveTextContent('Un défi de la Trame l’a retrouvée.');
    expect(within(ligne).getByText('à lire')).toBeInTheDocument();
    expect(within(ligne).queryByText('neuve')).toBeNull();
    const relue = screen.getByText('Page p2').closest('button');
    expect(relue).toHaveTextContent('Ta phrase : « Rien ne bouge avant midi. »');
    expect(within(relue).queryByText('à lire')).toBeNull();
  });

  test('« neuve » : en tête de son monde ouvert, une seule visite, compte par compte', async () => {
    const enSession = (userId) =>
      vi.mocked(getGlSession).mockReturnValue({ auth: { userType: 'gl_player', userId } });
    enSession(7);
    servir([page('a', { plateauNumber: 1 })]);
    render(<GLSeleneCarnetView gameState={gameState} />).unmount();
    const premiere = render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page a');
    premiere.unmount();

    servir([
      page('a', { plateauNumber: 1 }),
      page('b', { plateauNumber: 1, ordreVoyage: 9, arriveeLe: ilYA(0) }),
    ]);
    const seconde = render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page b');
    const monde1 = screen.getByTestId('gl-mes-pages-monde-1');
    expect(monde1.open).toBe(true);
    expect(titres(monde1)).toEqual(['Page b', 'Page a']);
    expect(screen.getAllByText('neuve')).toHaveLength(1);
    seconde.unmount();

    // Un autre élève, même tablette : la page est neuve pour lui aussi.
    enSession(8);
    const autre = render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page b');
    expect(screen.getAllByText('neuve')).toHaveLength(1);
    autre.unmount();

    // Le premier revient : plus rien de neuf, l'ordre du voyage.
    enSession(7);
    render(<GLSeleneCarnetView gameState={gameState} />);
    await screen.findByText('Page b');
    expect(screen.queryByText('neuve')).toBeNull();
    expect(titres(screen.getByTestId('gl-mes-pages-monde-1'))).toEqual(['Page a', 'Page b']);
  });

  test('3 pages puis 40 : toutes là, chacune une fois', async () => {
    for (const n of [3, 40]) {
      servir(Array.from({ length: n }, (_, i) => page(`n${i}`, { ordreVoyage: i })));
      const { container, unmount } = render(<GLSeleneCarnetView gameState={gameState} />);
      await screen.findByText('Page n0');
      expect(titres(container)).toHaveLength(n);
      unmount();
    }
  });

  test('un réseau en panne se dit, sans carnet « vide »', async () => {
    vi.mocked(apiGL).mockRejectedValue(new Error('Réseau absent'));
    render(<GLSeleneCarnetView gameState={gameState} />);
    expect(await screen.findByText('Réseau absent')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-mes-pages-vide')).toBeNull();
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
      // De retour au carnet : la page n'est plus « à lire ».
      await waitFor(() => expect(screen.queryByText('à lire')).toBeNull());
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

  test('le prof : toutes les pages, les deux ordres, et l’équipe qu’il choisit', async () => {
    vi.mocked(apiGL).mockImplementation(async (url) => ({
      items: [
        { feuilletCode: 'a', titre: 'A', liasse: 'I', ordreVoyage: 1, progressStatus: 'locked' },
        {
          feuilletCode: 'b',
          titre: 'B',
          liasse: 'I',
          ordreVoyage: 2,
          progressStatus: String(url).includes('teamId=3') ? 'read' : 'locked',
        },
      ],
    }));
    render(
      <GLSeleneCarnetView
        gameState={{
          game: { id: 1 },
          teams: [
            { id: 2, name: 'Les Racines' },
            { id: 3, name: 'Les Lucioles' },
          ],
        }}
        isMj
      />,
    );
    expect(await screen.findByText('B')).toBeInTheDocument();
    expect(screen.queryByText('lue')).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), 'Les Lucioles');
    expect(await screen.findByText('lue')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'En liasse' }));
    expect(screen.getByRole('heading', { name: 'Liasse I' })).toBeInTheDocument();
    expect(screen.queryByText(/de monde en monde/)).toBeNull();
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

  test('le lexique du voyage : familles dites à un élève, fiche au toucher', async () => {
    const onOpenPopover = vi.fn();
    render(<GLLoreGlossaryView onOpenPopover={onOpenPopover} />);
    expect(screen.getByRole('heading', { name: 'Le lexique du voyage' })).toBeTruthy();
    expect(screen.getByText(/Touche un mot pour lire ce qu’il veut dire/)).toBeTruthy();
    const mot = await screen.findByRole('button', { name: /la Trame/ });
    expect(mot).toHaveTextContent('Définition');
    // « Cosmologie » en base, « Le monde » à l'écran : dans la liste comme dans le filtre.
    expect(screen.getByRole('heading', { level: 3, name: 'Le monde' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Ce qui s’efface' })).toHaveValue('menace');
    expect(screen.queryByText('Cosmologie')).toBeNull();
    await userEvent.click(mot);
    expect(onOpenPopover).toHaveBeenCalledWith('LR0001');
  });
});
