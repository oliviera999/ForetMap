import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import album from '../../data/gl/olu/album.json';

const apiGL = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => ({ auth: { userType: 'gl_player', userId: '7' } }),
}));
let images = {};
vi.mock('../../src/gl/components/GLIconePeinte.jsx', () => ({
  useIconePeinte: (cle) => images[cle] || null,
}));

import { GLAlbumOlu, useAlbumOlu } from '../../src/gl/components/GLAlbumOlu.jsx';
import { GLAlbumOluProf } from '../../src/gl/components/mj/GLAlbumOluProf.jsx';

const [P1, P2, P3, P4, P5] = album.pages;
const { suite: SUITE_5, ...P5_VIDE } = P5;
const P5_REMPLIE = {
  ...P5_VIDE,
  classe: 'Un renard en papier.\nIl est roux.',
  signature: 'La 6e A',
  at: '2027-06-10T10:00:00.000Z',
  suite: SUITE_5,
};

const vue = (...pages) => ({ pages });
const ligne = () => screen.getByTestId('gl-album-olu-ligne');
const page = (n) => within(screen.getByTestId(`gl-album-olu-page-${n}`));
const dejaVues = (numeros) => localStorage.setItem('gl_olu_album_pages_vues:7', numeros);

beforeEach(() => {
  apiGL.mockReset();
  localStorage.clear();
  images = Object.fromEntries(album.pages.map((p) => [p.cle, `/uploads/${p.cle}.webp`]));
});

describe('GLAlbumOlu — la ligne de « Mon sac »', () => {
  test('aucune page, ou un tour ouvert : rien ne se rend, et rien n’est noté comme vu', () => {
    expect(render(<GLAlbumOlu album={null} />).container.firstChild).toBeNull();
    expect(render(<GLAlbumOlu album={vue()} />).container.firstChild).toBeNull();
    const pendant = render(<GLAlbumOlu album={vue(P1)} tourOuvert />);
    expect(pendant.container.firstChild).toBeNull();
    pendant.unmount();
    render(<GLAlbumOlu album={vue(P1)} />);
    expect(ligne()).toHaveAttribute('aria-expanded', 'true');
  });

  test('une ligne repliée : « 1 page », « 2 pages »', async () => {
    dejaVues('1,2');
    const une = render(<GLAlbumOlu album={vue(P1)} />);
    expect(ligne()).toHaveTextContent(/^L'album d'Olu : 1 page$/);
    expect(ligne()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('gl-album-olu-pages')).toBeNull();
    une.unmount();
    dejaVues('1,2');
    render(<GLAlbumOlu album={vue(P1, P2)} />);
    expect(ligne()).toHaveTextContent(/^L'album d'Olu : 2 pages$/);
    await userEvent.click(ligne());
    expect(screen.getByTestId('gl-album-olu-pages')).toBeInTheDocument();
  });

  test('elle se déplie seule une fois, quand une page est arrivée', () => {
    const visite = (...pages) => {
      const rendu = render(<GLAlbumOlu album={vue(...pages)} />);
      const deplie = ligne().getAttribute('aria-expanded');
      rendu.unmount();
      return deplie;
    };
    expect(visite(P1)).toBe('true');
    expect(visite(P1)).toBe('false');
    expect(visite(P1, P2)).toBe('true');
    expect(visite(P1, P2)).toBe('false');
  });

  test('sans mémoire locale, elle se déplie quand même', () => {
    const panne = () => {
      throw new Error('mémoire fermée');
    };
    const lire = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(panne);
    const ecrire = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(panne);
    try {
      render(<GLAlbumOlu album={vue(P1)} />);
      expect(ligne()).toHaveAttribute('aria-expanded', 'true');
    } finally {
      lire.mockRestore();
      ecrire.mockRestore();
    }
  });

  test('la page la plus récente d’abord, dépliée ; les autres repliées sous leur titre', async () => {
    render(<GLAlbumOlu album={vue(P1, P2, P3)} />);
    const titres = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titres).toEqual([P3.titre, P2.titre, P1.titre]);
    expect(page(3).getByText(P3.olu)).toBeVisible();
    expect(page(1).getByText(P1.olu)).not.toBeVisible();
    await userEvent.click(page(1).getByRole('button', { name: P1.titre }));
    expect(page(1).getByText(P1.olu)).toBeVisible();
  });

  test('« Répondre à Olu », au clavier : la classe, puis Olu, annoncés', async () => {
    render(<GLAlbumOlu album={vue(P1)} />);
    expect(page(1).getByRole('img', { name: P1.alt })).toHaveAttribute(
      'src',
      '/uploads/GL_olu_portrait_p1.webp',
    );
    expect(page(1).getByText('Est-ce bien lui ?')).toBeVisible();
    const bouton = page(1).getByRole('button', { name: 'Répondre à Olu' });
    const region = document.getElementById(bouton.getAttribute('aria-controls'));
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();

    bouton.focus();
    await userEvent.keyboard('{Enter}');
    expect(bouton).toHaveAttribute('aria-expanded', 'true');
    expect([...region.children].map((p) => p.textContent)).toEqual([
      'La classe',
      P1.classe,
      'Olu',
      P1.suite,
    ]);
    // Rien ne s'enregistre.
    expect(apiGL).not.toHaveBeenCalled();
  });

  test('image absente, ou qui ne se charge pas : la page se lit avec sa description', () => {
    images = {};
    const sans = render(<GLAlbumOlu album={vue(P2)} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(page(2).getByText(P2.alt)).toBeVisible();
    expect(page(2).getByRole('button', { name: 'Répondre à Olu' })).toBeVisible();
    sans.unmount();
    images = { [P2.cle]: '/uploads/perdue.webp' };
    render(<GLAlbumOlu album={vue(P1, P2)} />);
    fireEvent.error(page(2).getByRole('img'));
    expect(page(2).getByText(P2.alt)).toBeInTheDocument();
  });

  test('la dernière page : vide, la phrase d’Olu seule ; remplie, le mot de la classe', () => {
    const vide = render(<GLAlbumOlu album={vue(P4, P5_VIDE)} />);
    expect(ligne()).toHaveTextContent('2 pages');
    expect(page(5).getByText(P5.olu)).toBeVisible();
    expect(page(5).queryByRole('button', { name: 'Répondre à Olu' })).toBeNull();
    expect(page(5).queryByText(SUITE_5)).toBeNull();
    vide.unmount();
    localStorage.clear();
    render(<GLAlbumOlu album={vue(P4, P5_REMPLIE)} />);
    expect(page(5).getByText(/Un renard en papier\.\s+Il est roux\./)).toBeVisible();
    expect(page(5).getByText('La 6e A, 10 juin 2027')).toBeVisible();
    expect(page(5).getByText(SUITE_5)).toBeVisible();
  });

  test('une panne se tait ; pendant un tour, rien n’est lu', async () => {
    function Sac({ actif }) {
      const { album: lu } = useAlbumOlu({ actif });
      return <GLAlbumOlu album={lu} />;
    }
    apiGL.mockRejectedValue(new Error('panne'));
    const { container, rerender } = render(<Sac actif={false} />);
    expect(apiGL).not.toHaveBeenCalled();
    rerender(<Sac actif />);
    await waitFor(() => expect(apiGL).toHaveBeenCalledWith('/api/gl/olu/album'));
    expect(container.firstChild).toBeNull();
  });
});

describe('GLAlbumOluProf — la console du prof', () => {
  const servir = (corps) => apiGL.mockImplementation(() => Promise.resolve(corps));
  const partie = (plateau) => ({ gameId: 42, classId: 1, plateau });

  test('la page du monde de la partie d’abord, dépliée, en grand texte', async () => {
    servir({ ...vue(P1, P2, P3), partie: partie(2) });
    render(<GLAlbumOluProf gameId={42} onClose={() => {}} />);
    const bloc = await screen.findByTestId('gl-album-olu-pages');
    expect(apiGL).toHaveBeenCalledWith('/api/gl/olu/album?gameId=42');
    expect(bloc).toHaveClass('gl-album-olu--grand-texte');
    expect(
      within(bloc)
        .getAllByRole('heading', { level: 4 })
        .map((h) => h.textContent),
    ).toEqual([P2.titre, P3.titre, P1.titre]);
    expect(page(2).getByText(P2.olu)).toBeVisible();
    expect(page(3).getByText(P3.olu)).not.toBeVisible();
    expect(screen.queryByLabelText('Ce que la classe montre à Olu')).toBeNull();
  });

  test('aucune page : la phrase d’attente ; une panne se dit', async () => {
    servir({ ...vue(), partie: partie(1) });
    const vide = render(<GLAlbumOluProf gameId={42} onClose={() => {}} />);
    expect(await screen.findByText('Les pages arrivent au camp de chaque monde.')).toBeVisible();
    expect(screen.queryByTestId('gl-album-olu-pages')).toBeNull();
    vide.unmount();
    apiGL.mockRejectedValue(new Error('Partie introuvable'));
    render(<GLAlbumOluProf gameId={42} onClose={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Partie introuvable');
  });

  test('la dernière page : coller, relire ; la page passe en tête', async () => {
    let remplie = false;
    apiGL.mockImplementation((_path, method) => {
      if (method === 'POST') {
        remplie = true;
        return Promise.resolve({
          ok: true,
          deja: false,
          dernierePage: { texte: P5_REMPLIE.classe, signature: 'La 6e A', at: P5_REMPLIE.at },
        });
      }
      return Promise.resolve({
        ...vue(P4, remplie ? P5_REMPLIE : P5_VIDE),
        dernierePageGameId: 77,
        partie: partie(4),
      });
    });
    render(<GLAlbumOluProf gameId={42} onClose={() => {}} />);
    const texte = await screen.findByLabelText('Ce que la classe montre à Olu');
    const signature = screen.getByLabelText("Signé (la classe, jamais le nom d'un élève)");
    const coller = screen.getByRole('button', { name: "Coller dans l'album" });
    expect(coller).toBeDisabled();
    expect(page(4).getByText(P4.olu)).toBeVisible();
    await userEvent.type(texte, 'Un renard');
    expect(coller).toBeDisabled();
    await userEvent.type(signature, 'La 6e A');
    await userEvent.click(coller);
    // La partie qui porte la page, pas forcément celle de la ligne ouverte.
    expect(apiGL).toHaveBeenCalledWith('/api/gl/olu/album/derniere-page', 'POST', {
      gameId: 77,
      texte: 'Un renard',
      signature: 'La 6e A',
    });
    await waitFor(() => expect(page(5).getByText('La 6e A, 10 juin 2027')).toBeVisible());
    expect(texte).toHaveValue(P5_REMPLIE.classe);
  });

  test('un texte vidé efface la page, après confirmation ; un refus du serveur se lit', async () => {
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false);
    apiGL.mockImplementation((_path, method) =>
      method === 'POST'
        ? Promise.reject(new Error('Ouvrez d’abord le double fond de la boîte.'))
        : Promise.resolve({
            ...vue(P4, P5_REMPLIE),
            dernierePageGameId: 42,
            partie: partie(4),
          }),
    );
    try {
      render(<GLAlbumOluProf gameId={42} onClose={() => {}} />);
      await userEvent.clear(await screen.findByLabelText('Ce que la classe montre à Olu'));
      const coller = screen.getByRole('button', { name: "Coller dans l'album" });
      await userEvent.click(coller);
      expect(confirmer).toHaveBeenCalledWith('Effacer la dernière page de l’album ?');
      expect(apiGL.mock.calls.some(([, method]) => method === 'POST')).toBe(false);
      confirmer.mockReturnValue(true);
      await userEvent.click(coller);
      expect(await screen.findByRole('alert')).toHaveTextContent('Ouvrez d’abord le double fond');
    } finally {
      confirmer.mockRestore();
    }
  });
});
