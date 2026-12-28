// « Mon journal » : écrire sans réseau, monde retenu et affiché, filtre par monde. Vraie vue et
// vraie carte d'article ; seule l'API est bouchonnée.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const apiGL = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => ({ token: 't', auth: { userType: 'gl_player', userId: 12 } }),
}));
vi.mock('../../src/gl/hooks/useGlHelpContent.js', () => ({
  useGlHelpContent: () => ({ title: '', body: '' }),
}));
vi.mock('../../src/gl/components/GLHelpPanel.jsx', () => ({ GLHelpPanel: () => null }));

const { GLPlayerJournalView } = await import('../../src/gl/components/GLPlayerJournalView.jsx');

const GAME_STATE = {
  game: {
    status: 'live',
    chapter_id: 7,
    chapter_title: 'Chapitre 1 — Tropiques africains',
    chapter_plateau_number: 1,
  },
};
const MONDE_1 = { chapterId: 7, chapterTitle: 'Chapitre 1 — Tropiques africains' };
const MONDE_2 = { chapterId: 8, chapterTitle: 'Chapitre 2 — Aride chaud', chapterPlateau: 2 };

let online;
let rows;

beforeEach(() => {
  localStorage.clear();
  online = true;
  rows = [];
  apiGL.mockReset();
  apiGL.mockImplementation(async (path, method, body) => {
    if (!online) throw Object.assign(new Error('Serveur injoignable'), { network: true });
    if (path.endsWith('/me/articles') && method === 'POST') {
      const article = { id: 40 + rows.length, ...body, ...MONDE_1, chapterPlateau: 1, assets: [] };
      rows.push(article);
      return { article };
    }
    const id = Number(path.match(/articles\/(\d+)$/)?.[1]);
    if (id && method === 'PUT') {
      const article = Object.assign(
        rows.find((r) => r.id === id),
        body,
      );
      return { article: { ...article } };
    }
    if (path.endsWith('/embeds/resolve')) return { titles: {}, cards: {} };
    return { limits: { maxChars: 0, maxAssets: 0 }, articles: [...rows], imports: [] };
  });
});

const bouton = (name) => screen.getByRole('button', { name });

describe('GLPlayerJournalView sans réseau', () => {
  test('écrire, terminer, retrouver le réseau : un article, avec son monde', async () => {
    online = false;
    render(<GLPlayerJournalView gameState={GAME_STATE} />);
    expect(await screen.findByText(/^Pas de réseau : ton journal complet/)).toBeInTheDocument();
    expect(screen.queryByText(/Ton journal est encore vide/)).toBeNull();

    fireEvent.click(bouton('+ Nouvel article'));
    const texte = await screen.findByLabelText('Contenu de l’article');
    expect(screen.getByText(/Premier monde · Tropiques africains/)).toBeInTheDocument();
    fireEvent.change(texte, { target: { value: 'Un soir au camp.' } });
    fireEvent.click(bouton('Terminer l’édition'));
    expect(
      await screen.findByText(/Gardé sur l’appareil — partira tout seul au retour du réseau/),
    ).toBeInTheDocument();

    online = true;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(
      await screen.findByText('Ton article écrit sans réseau est envoyé ✓'),
    ).toBeInTheDocument();
    expect(rows).toMatchObject([{ bodyMarkdown: 'Un soir au camp.', chapterId: 7 }]);
    expect(screen.getAllByText('Un soir au camp.')).toHaveLength(1);
    expect(screen.queryByText(/Pas de réseau/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/carnet|chapitre|plateau/i);
  });

  test('brouillon poursuivi une fois le réseau revenu, puis « Terminer » : rien ne se perd', async () => {
    online = false;
    render(<GLPlayerJournalView gameState={GAME_STATE} />);
    await screen.findByText(/^Pas de réseau/);
    fireEvent.click(bouton('+ Nouvel article'));
    const texte = await screen.findByLabelText('Contenu de l’article');
    fireEvent.change(texte, { target: { value: 'Un soir' } });
    await screen.findByText(/Gardé sur l’appareil/, {}, { timeout: 3000 });
    online = true;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    // L'éditeur ouvert n'est ni remonté, ni envoyé avant la fin.
    expect(screen.getByLabelText('Contenu de l’article')).toBe(texte);
    expect(rows).toEqual([]);
    fireEvent.change(texte, { target: { value: 'Un soir au camp.' } });
    fireEvent.click(bouton('Terminer l’édition'));
    await screen.findByText('Ton article écrit sans réseau est envoyé ✓');
    await waitFor(() => expect(rows).toMatchObject([{ bodyMarkdown: 'Un soir au camp.' }]));
    expect(await screen.findAllByText('Un soir au camp.')).toHaveLength(1);
  });

  test('l’appareil se croit en ligne : « Réessayer », ou la sonde du serveur, envoie l’article', async () => {
    const ecrire = async (texte) => {
      fireEvent.click(bouton('+ Nouvel article'));
      fireEvent.change(await screen.findByLabelText('Contenu de l’article'), {
        target: { value: texte },
      });
      fireEvent.click(bouton('Terminer l’édition'));
      await screen.findByText(/Gardé sur l’appareil/);
    };
    const sonde = vi.fn(async () => {
      if (!online) throw new TypeError('injoignable');
      return { ok: true };
    });
    vi.stubGlobal('fetch', sonde);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      online = false;
      render(<GLPlayerJournalView gameState={GAME_STATE} />);
      await screen.findByText(/^Pas de réseau/);
      await ecrire('Un soir au camp.');
      online = true;
      fireEvent.click(bouton('Réessayer'));
      await screen.findByText('Ton article écrit sans réseau est envoyé ✓');
      expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();

      online = false;
      await ecrire('Le lendemain.');
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(rows).toHaveLength(1);
      online = true;
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      await waitFor(() => expect(rows).toHaveLength(2));
      await waitFor(() => expect(screen.queryByText(/Pas de réseau/)).toBeNull());
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  test('filtre par monde : seulement les mondes où l’élève a écrit, dans l’ordre', async () => {
    rows = [
      { id: 1, title: 'Dunes', ...MONDE_2 },
      { id: 2, title: 'Lianes', ...MONDE_1, chapterPlateau: 1 },
      { id: 3, title: 'Avant le voyage', chapterId: null },
    ];
    render(<GLPlayerJournalView gameState={GAME_STATE} />);
    const select = await screen.findByLabelText('Filtrer par monde');
    expect([...select.options].map((o) => o.text)).toEqual([
      'Tous',
      'Premier monde · Tropiques africains',
      'Deuxième monde · Aride chaud',
    ]);
    fireEvent.change(select, { target: { value: '8' } });
    expect(screen.getByRole('heading', { name: 'Dunes' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lianes' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Avant le voyage' })).toBeNull();
  });

  test('un seul monde : pas de filtre, le monde est dit sur la carte', async () => {
    rows = [{ id: 2, title: 'Lianes', ...MONDE_1, chapterPlateau: 1 }];
    render(<GLPlayerJournalView gameState={GAME_STATE} />);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Lianes' })).toBeVisible());
    expect(screen.queryByLabelText('Filtrer par monde')).toBeNull();
    expect(screen.getByText(/Premier monde · Tropiques africains/)).toBeInTheDocument();
  });
});
