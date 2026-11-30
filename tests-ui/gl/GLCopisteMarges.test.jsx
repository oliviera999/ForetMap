import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGL = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => ({ auth: { userType: 'gl_player', userId: '7' } }),
}));

import {
  GLCopisteMarges,
  GLCopisteNouvelleNote,
} from '../../src/gl/components/GLCopisteMarges.jsx';
import { GLCopisteMargesProf } from '../../src/gl/components/mj/GLCopisteMargesProf.jsx';

const TITRES = {
  'copiste-p1': 'Le premier monde',
  'copiste-p2': 'Le deuxième monde',
  'copiste-p3': 'Le troisième monde',
  'copiste-p4': 'Le quatrième monde',
  'copiste-juin': 'Sous le double fond',
};
const TAILLES = { 'copiste-p1': 7, 'copiste-p2': 8, 'copiste-p3': 8, 'copiste-p4': 10 };
const DESSINS = { 1: 'baobab', 2: 'dune', 3: 'feuille', 4: 'flocon' };

/**
 * Les marges telles que le serveur les sert à un élève : ce qui est éteint n'a ni titre ni
 * texte. `allumees` : notes allumées par liasse ; `enveloppes` : plateaux dont l'enveloppe est
 * ouverte ; `juin` : le double fond est ouvert.
 */
function marges({ allumees = {}, enveloppes = [], juin = false, pages = 0, partie = null } = {}) {
  const liasses = Object.entries(TAILLES).map(([liasse, taille]) => {
    const n = allumees[liasse] || 0;
    return {
      liasse,
      titre: n > 0 ? TITRES[liasse] : null,
      notes: Array.from({ length: taille }, (_, i) =>
        i < n
          ? {
              code: `${liasse}-${i + 1}`,
              titre: `Note ${i + 1}`,
              texte: `texte au crayon numéro ${i + 1} de ${liasse}`,
              allumee: true,
            }
          : { code: `${liasse}-${i + 1}`, allumee: false },
      ),
    };
  });
  liasses.push({
    liasse: 'copiste-juin',
    titre: juin ? TITRES['copiste-juin'] : null,
    notes: Array.from({ length: 8 }, (_, i) =>
      juin
        ? {
            code: `juin-${i + 1}`,
            titre: `Juin ${i + 1}`,
            texte: `la lettre ${i + 1}`,
            allumee: true,
          }
        : { code: `juin-${i + 1}`, allumee: false },
    ),
  });
  const notesAllumees = liasses.reduce(
    (somme, l) => somme + l.notes.filter((n) => n.allumee).length,
    0,
  );
  return {
    compteurs: { pagesSelene: pages, notesAllumees, notesTotal: 41 },
    liasses,
    enveloppes: [1, 2, 3, 4].map((plateau) =>
      enveloppes.includes(plateau)
        ? {
            code: `cop-env-${plateau}`,
            plateau,
            dessin: DESSINS[plateau],
            titre: `Enveloppe « ${DESSINS[plateau]} »`,
            legende: 'une copie à trous, d’une autre écriture',
            texte: 'mes plus belles pages sont écrites des deux […]. [ici, je n’arrive pas à lire]',
            ouverte: true,
          }
        : { code: `cop-env-${plateau}`, plateau, ouverte: false },
    ),
    ...(partie ? { partie } : {}),
  };
}

beforeEach(() => {
  apiGL.mockReset();
  localStorage.clear();
});

describe('GLCopisteMarges — le bloc de « Mon sac »', () => {
  test('reste caché tant qu’aucune note n’a reparu', () => {
    const { container } = render(<GLCopisteMarges marges={marges()} />);
    expect(container.firstChild).toBeNull();
    expect(render(<GLCopisteMarges marges={null} />).container.firstChild).toBeNull();
  });

  test('ne se rend pas pendant un tour (`tourOuvert`)', () => {
    const { container } = render(
      <GLCopisteMarges marges={marges({ allumees: { 'copiste-p1': 3 }, pages: 3 })} tourOuvert />,
    );
    expect(container.firstChild).toBeNull();
  });

  test('trois notes allumées : trois textes, les autres en lignes pointillées, deux compteurs', () => {
    render(<GLCopisteMarges marges={marges({ allumees: { 'copiste-p1': 3 }, pages: 3 })} />);
    const bloc = screen.getByTestId('gl-copiste-marges');
    expect(within(bloc).getByRole('heading', { name: 'Les marges du copiste' })).toBeTruthy();
    expect(bloc.textContent).toContain('Pages de Sélène tenues par la caravane : 3');
    expect(bloc.textContent).toContain('Notes du copiste : 3 / 41');

    expect(within(bloc).getByRole('heading', { name: 'Le premier monde' })).toBeTruthy();
    expect(bloc.querySelectorAll('.gl-copiste-marges__texte')).toHaveLength(3);
    expect(within(bloc).getByText('texte au crayon numéro 2 de copiste-p1')).toBeTruthy();
    const eteintes = bloc.querySelectorAll('.gl-copiste-marges__note--eteinte');
    expect(eteintes).toHaveLength(4);
    expect([...eteintes].every((li) => li.textContent === '…')).toBe(true);

    // Un monde dont rien n'a reparu ne se montre pas : ni titre, ni ligne.
    expect(bloc.querySelectorAll('.gl-copiste-marges__monde')).toHaveLength(1);
    expect(bloc.textContent).not.toContain('Le deuxième monde');
    expect(bloc.textContent).not.toContain('double fond');
    expect(bloc.querySelector('.gl-copiste-marges__enveloppe')).toBeNull();
  });

  test('une enveloppe ouverte : son dessin, sa légende en italique, son texte, les crochets en gris', () => {
    render(
      <GLCopisteMarges
        marges={marges({ allumees: { 'copiste-p1': 7 }, enveloppes: [1], pages: 2 })}
      />,
    );
    const enveloppe = screen.getByTestId('gl-copiste-cop-env-1');
    expect(enveloppe.textContent).toContain('Enveloppe « baobab »');
    expect(enveloppe.textContent).toContain('🌳');
    expect(enveloppe.querySelector('em').textContent).toBe(
      'une copie à trous, d’une autre écriture',
    );
    const trous = [...enveloppe.querySelectorAll('.gl-copiste-marges__trou')].map(
      (n) => n.textContent,
    );
    expect(trous).toEqual(['[…]', '[ici, je n’arrive pas à lire]']);
    expect(enveloppe.textContent).toContain('mes plus belles pages sont écrites des deux […].');
    expect(screen.queryByTestId('gl-copiste-cop-env-2')).toBeNull();
    expect(screen.getByTestId('gl-copiste-marges').textContent).toContain(
      'Notes du copiste : 7 / 41',
    );
  });

  test('le double fond ouvert : les notes de juin, sous leur titre', () => {
    render(
      <GLCopisteMarges
        marges={marges({ allumees: { 'copiste-p4': 10 }, enveloppes: [4], juin: true })}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Sous le double fond' })).toBeTruthy();
    expect(screen.getByText('la lettre 8')).toBeTruthy();
    expect(screen.getByTestId('gl-copiste-cop-env-4').textContent).toContain('❄️');
  });

  test('grand texte : même contenu, classe de projection', () => {
    render(
      <GLCopisteMarges marges={marges({ allumees: { 'copiste-p1': 1 }, pages: 1 })} grandTexte />,
    );
    expect(
      screen.getByTestId('gl-copiste-marges').classList.contains('gl-copiste-marges--grand-texte'),
    ).toBe(true);
  });
});

describe('GLCopisteNouvelleNote — la ligne du haut de « Mon sac »', () => {
  const LIGNE = 'Une note au crayon est apparue dans les marges.';
  const troisNotes = () => marges({ allumees: { 'copiste-p1': 3 }, pages: 3 });

  test('dite une seule fois par note reparue', () => {
    const premiere = render(<GLCopisteNouvelleNote marges={troisNotes()} />);
    expect(screen.getByText(LIGNE)).toBeTruthy();
    premiere.unmount();

    // Visite suivante, rien de nouveau : la ligne ne revient pas.
    const deuxieme = render(<GLCopisteNouvelleNote marges={troisNotes()} />);
    expect(screen.queryByText(LIGNE)).toBeNull();
    deuxieme.unmount();

    // Une quatrième note reparaît : la ligne revient, une fois.
    const quatre = marges({ allumees: { 'copiste-p1': 4 }, pages: 4 });
    const troisieme = render(<GLCopisteNouvelleNote marges={quatre} />);
    expect(screen.getAllByText(LIGNE)).toHaveLength(1);
    troisieme.unmount();
    render(<GLCopisteNouvelleNote marges={quatre} />);
    expect(screen.queryByText(LIGNE)).toBeNull();
  });

  test('une enveloppe ouverte compte comme une note reparue', () => {
    const tout = marges({ allumees: { 'copiste-p1': 7 }, pages: 7 });
    render(<GLCopisteNouvelleNote marges={tout} />).unmount();
    render(
      <GLCopisteNouvelleNote
        marges={marges({ allumees: { 'copiste-p1': 7 }, enveloppes: [1], pages: 7 })}
      />,
    );
    expect(screen.getByText(LIGNE)).toBeTruthy();
  });

  test('rien sans note ; rien pendant un tour, et la note reste à dire pour la veillée', () => {
    expect(render(<GLCopisteNouvelleNote marges={marges()} />).container.firstChild).toBeNull();
    expect(render(<GLCopisteNouvelleNote marges={null} />).container.firstChild).toBeNull();

    const pendant = render(<GLCopisteNouvelleNote marges={troisNotes()} tourOuvert />);
    expect(pendant.container.firstChild).toBeNull();
    pendant.unmount();
    render(<GLCopisteNouvelleNote marges={troisNotes()} />);
    expect(screen.getByText(LIGNE)).toBeTruthy();
  });

  test('sans mémoire locale, la ligne se dit quand même', () => {
    const lire = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('mémoire fermée');
    });
    const ecrire = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('mémoire fermée');
    });
    try {
      render(<GLCopisteNouvelleNote marges={troisNotes()} />);
      expect(screen.getByText(LIGNE)).toBeTruthy();
    } finally {
      lire.mockRestore();
      ecrire.mockRestore();
    }
  });
});

describe('GLCopisteMargesProf — le mode grand texte de la console', () => {
  const partie = (extra = {}) => ({
    gameId: 42,
    classId: 1,
    plateau: 1,
    dessin: 'baobab',
    tenir: true,
    terminee: false,
    enveloppeOuverte: false,
    doubleFondOuvert: false,
    dernierMonde: false,
    ...extra,
  });
  const servir = (vue) => apiGL.mockImplementation(() => Promise.resolve(vue));

  test('lit les marges de la classe de la partie, en grand texte', async () => {
    servir(marges({ allumees: { 'copiste-p1': 2 }, pages: 2, partie: partie() }));
    render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('gl-copiste-marges')).toBeTruthy());
    expect(apiGL).toHaveBeenCalledWith('/api/gl/copiste/marges?gameId=42');
    expect(
      screen.getByTestId('gl-copiste-marges').classList.contains('gl-copiste-marges--grand-texte'),
    ).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Les marges du copiste' })).toBeTruthy();
  });

  test('« Ouvrir l’enveloppe » absent tant que la partie n’est pas terminée', async () => {
    servir(marges({ allumees: { 'copiste-p1': 2 }, pages: 2, partie: partie() }));
    render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('gl-copiste-marges')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Ouvrir l'enveloppe/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ouvrir le double fond' })).toBeNull();
  });

  test('partie terminée : le bouton de l’enveloppe du monde, confirmation, puis la route', async () => {
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const avant = marges({
      allumees: { 'copiste-p1': 2 },
      pages: 2,
      partie: partie({ terminee: true }),
    });
    const apres = marges({
      allumees: { 'copiste-p1': 7 },
      enveloppes: [1],
      pages: 2,
      partie: partie({ terminee: true, enveloppeOuverte: true }),
    });
    let ouverte = false;
    apiGL.mockImplementation((path, method) => {
      if (method === 'POST') {
        ouverte = true;
        return Promise.resolve({ ok: true });
      }
      return Promise.resolve(ouverte ? apres : avant);
    });
    try {
      render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
      const bouton = await screen.findByRole('button', { name: "Ouvrir l'enveloppe « baobab »" });
      expect(screen.queryByRole('button', { name: 'Ouvrir le double fond' })).toBeNull();
      await userEvent.click(bouton);
      expect(confirmer).toHaveBeenCalledWith(
        "Ouvrir l'enveloppe « baobab » ? Les élèves la verront aussi sur leur compte.",
      );
      await waitFor(() =>
        expect(apiGL).toHaveBeenCalledWith('/api/gl/copiste/ouvrir', 'POST', {
          gameId: 42,
          quoi: 'enveloppe',
        }),
      );
      await waitFor(() => expect(screen.getByTestId('gl-copiste-cop-env-1')).toBeTruthy());
      expect(screen.queryByRole('button', { name: /Ouvrir l'enveloppe/ })).toBeNull();
      // Premier monde : pas de double fond ici.
      expect(screen.queryByRole('button', { name: 'Ouvrir le double fond' })).toBeNull();
    } finally {
      confirmer.mockRestore();
    }
  });

  test('sans confirmation, rien n’est ouvert', async () => {
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false);
    servir(marges({ allumees: { 'copiste-p1': 2 }, partie: partie({ terminee: true }) }));
    try {
      render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
      await userEvent.click(
        await screen.findByRole('button', { name: "Ouvrir l'enveloppe « baobab »" }),
      );
      expect(apiGL.mock.calls.some(([, method]) => method === 'POST')).toBe(false);
    } finally {
      confirmer.mockRestore();
    }
  });

  test('« Ouvrir le double fond » : quatrième monde seulement, une fois son enveloppe ouverte', async () => {
    const quatrieme = { plateau: 4, dessin: 'flocon', dernierMonde: true, terminee: true };
    servir(marges({ allumees: { 'copiste-p4': 3 }, partie: partie(quatrieme) }));
    const avantEnveloppe = render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    expect(
      await screen.findByRole('button', { name: "Ouvrir l'enveloppe « flocon »" }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ouvrir le double fond' })).toBeNull();
    avantEnveloppe.unmount();

    servir(
      marges({
        allumees: { 'copiste-p4': 10 },
        enveloppes: [4],
        partie: partie({ ...quatrieme, enveloppeOuverte: true }),
      }),
    );
    const apresEnveloppe = render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    expect(await screen.findByRole('button', { name: 'Ouvrir le double fond' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ouvrir l'enveloppe/ })).toBeNull();
    apresEnveloppe.unmount();

    servir(
      marges({
        allumees: { 'copiste-p4': 10 },
        enveloppes: [4],
        juin: true,
        partie: partie({ ...quatrieme, enveloppeOuverte: true, doubleFondOuvert: true }),
      }),
    );
    render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Sous le double fond' })).toBeTruthy(),
    );
    expect(screen.queryByRole('button', { name: 'Ouvrir le double fond' })).toBeNull();
  });

  test('partie classique : aucune enveloppe à ouvrir', async () => {
    servir(marges({ partie: partie({ tenir: false, terminee: true }) }));
    render(<GLCopisteMargesProf gameId={42} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('gl-copiste-marges')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Ouvrir/ })).toBeNull();
    // Rien n'a reparu : le prof voit quand même les deux compteurs.
    expect(screen.getByTestId('gl-copiste-marges').textContent).toContain(
      'Notes du copiste : 0 / 41',
    );
  });
});
