// Montage des deux cartes d'article — `UserJournalArticleCard` (carnet ForetMap) et
// `GLPlayerJournalArticleCard` (« ton journal » de Gnomes & Licornes) — sur les mêmes gestes :
// lire, écrire, enregistrer, illustrer, écrire sans réseau. Posé avant la mise en commun de
// l'éditeur (audit du 29/12/2026, T24) : ce que chaque application montre ne doit pas bouger.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../../src/shared/platform/image.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isLikelyImageFile: () => true,
  compressImageWithPreset: async () => 'data:image/jpeg;base64,AA==',
}));

import { UserJournalArticleCard } from '../../../src/components/journal/UserJournalArticleCard.jsx';
import { GLPlayerJournalArticleCard } from '../../../src/gl/components/GLPlayerJournalArticleCard.jsx';
import { AccountDeletedError } from '../../../src/services/api.js';
import { AppDialogsProvider } from '../../../src/shared/components/AppDialogsProvider.jsx';

const ARTICLE = {
  id: 5,
  title: 'La mare',
  bodyMarkdown: 'Trois **tritons**.',
  createdAt: '2026-05-01T10:00:00Z',
  updatedAt: '2026-05-02T10:00:00Z',
  assets: [{ id: 9, url: '/images/mare.jpg' }],
  usage: { charCount: 18, assetCount: 1 },
};

const PRODUITS = [
  {
    nom: 'ForetMap',
    Card: UserJournalArticleCard,
    prefixe: 'fm-journal',
    carte: 'card',
    erreur: '.auth-error',
    bouton: ['btn', 'btn-secondary', 'btn-sm'],
    illustrations: 'Illustrations (1)',
    article: { zoneId: 'z1', zoneName: 'La mare' },
    props: { zones: [{ id: 'z1', name: 'La mare' }] },
    envoyeEnPlus: { zoneId: 'z1' },
    insererTitre: 'Insérer un élément',
  },
  {
    nom: 'Gnomes & Licornes',
    Card: GLPlayerJournalArticleCard,
    prefixe: 'gl-player-journal',
    carte: 'gl-panel',
    erreur: '.gl-error',
    bouton: ['gl-btn', 'gl-btn--secondary'],
    illustrations: 'Illustrations de l’article (1)',
    article: { chapterId: 7, chapterTitle: 'Chapitre 2 — Aride chaud', chapterPlateau: 2 },
    props: {},
    envoyeEnPlus: {},
    insererTitre: 'Insérer un élément du site',
  },
];

describe.each(PRODUITS)('carte d’article — $nom', (p) => {
  let adapter;

  beforeEach(() => {
    adapter = {
      updateArticle: vi.fn(async (_id, payload) => ({ article: { ...payload } })),
      addArticleAsset: vi.fn(async () => ({ asset: { id: 10, url: '/images/triton.jpg' } })),
      removeArticleAsset: vi.fn(async () => ({ usage: { assetCount: 0 } })),
      resolveEmbeds: vi.fn(async () => ({ titles: {}, cards: {} })),
      searchEmbeds: vi.fn(async () => ({ items: [] })),
    };
  });
  afterEach(() => {
    localStorage.clear();
  });

  function monter(props = {}) {
    const actions = { onStartEdit: vi.fn(), onStopEdit: vi.fn(), onDelete: vi.fn() };
    const vue = render(
      <AppDialogsProvider>
        <p.Card
          article={{ ...ARTICLE, ...p.article, ...props.article }}
          limits={{ maxChars: 100, maxAssets: 2, ...props.limits }}
          adapter={adapter}
          onTogglePin={vi.fn()}
          {...actions}
          {...p.props}
          {...props.card}
        />
      </AppDialogsProvider>,
    );
    return { ...vue, ...actions };
  }
  const editer = (props = {}) => monter({ ...props, card: { editing: true, ...props.card } });
  const bouton = (name) => screen.getByRole('button', { name });
  const corps = () => screen.getByLabelText('Contenu de l’article');

  test('lecture : titre, texte, gestes', () => {
    const { onStartEdit } = monter();
    const carte = screen.getByTestId('journal-article-read');
    expect(carte).toHaveClass(p.carte, `${p.prefixe}__article`);
    expect(within(carte).getByRole('heading', { name: 'La mare' })).toBeTruthy();
    expect(within(carte).getByText('tritons').tagName).toBe('STRONG');
    fireEvent.click(bouton('Modifier l’article'));
    expect(onStartEdit).toHaveBeenCalledWith(5);
  });

  test('édition : champs, classes et libellés de l’application', () => {
    const { container, onStopEdit } = editer();
    const carte = screen.getByTestId('journal-article-edit');
    expect(carte).toHaveClass(p.carte, `${p.prefixe}__article`, 'fade-in');
    expect(screen.getByLabelText('Titre de l’article')).toHaveValue('La mare');
    expect(screen.getByLabelText('Titre de l’article')).toHaveClass(`${p.prefixe}__article-title`);
    expect(corps()).toHaveValue('Trois **tritons**.');
    expect(corps()).toHaveClass(`${p.prefixe}__textarea`);
    expect(corps()).toHaveAttribute('placeholder', 'Écris ici, ou publie simplement des images…');
    expect(container.querySelector(`.${p.prefixe}__toolbar`)).toBeTruthy();
    expect(container.querySelector(`details.${p.prefixe}__assets summary`)).toHaveTextContent(
      p.illustrations,
    );
    expect(container.querySelector(`.${p.prefixe}__asset-thumb`)).toBeTruthy();
    for (const nom of ['Terminer l’édition', 'Épingler l’article', 'Supprimer l’article']) {
      expect(bouton(nom)).toHaveClass(...p.bouton);
    }
    fireEvent.click(bouton('Terminer l’édition'));
    expect(onStopEdit).toHaveBeenCalled();
  });

  test('enregistrement : ce que l’élève écrit part seul, et l’état se dit', async () => {
    editer();
    fireEvent.change(corps(), { target: { value: 'Quatre tritons.' } });
    await waitFor(() => expect(screen.getByText(/Enregistrement…/)).toBeTruthy());
    await waitFor(
      () =>
        expect(adapter.updateArticle).toHaveBeenCalledWith(5, {
          title: 'La mare',
          bodyMarkdown: 'Quatre tritons.',
          ...p.envoyeEnPlus,
        }),
      { timeout: 3000 },
    );
    expect(await screen.findByText('Enregistré ✓')).toHaveClass(`${p.prefixe}__saved`);
  });

  test('texte trop long : le compteur et l’erreur, rien ne part', async () => {
    const { container } = editer({ limits: { maxChars: 10 } });
    fireEvent.change(corps(), { target: { value: 'Beaucoup trop long' } });
    await waitFor(
      () => expect(container.querySelector(p.erreur)).toHaveTextContent('Texte trop long (18 / 10'),
      { timeout: 3000 },
    );
    expect(adapter.updateArticle).not.toHaveBeenCalled();
  });

  test('image : ajoutée au texte et aux illustrations, puis retirée', async () => {
    const { container } = editer({ article: { assets: [], usage: { assetCount: 0 } } });
    const champ = container.querySelector('input[type="file"]');
    const fichier = new File(['x'], 'triton.jpg', { type: 'image/jpeg' });
    await act(async () => {
      fireEvent.change(champ, { target: { files: [fichier] } });
    });
    await waitFor(() => expect(corps().value).toContain('/images/triton.jpg'));
    const illustrations = container.querySelector(`.${p.prefixe}__assets`);
    fireEvent.click(within(illustrations).getByText('Supprimer'));
    const confirmation = await screen.findByRole('dialog', { name: 'Confirmation' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(adapter.removeArticleAsset).toHaveBeenCalledWith(5, 10));
    await waitFor(() => expect(corps().value).not.toContain('triton.jpg'));
  });

  test('« Ajouter une image » est un bouton, donc accessible au clavier', () => {
    const { container } = editer();
    const ouvrir = vi.spyOn(container.querySelector('input[type="file"]'), 'click');
    expect(bouton('Ajouter une image')).toHaveClass(...p.bouton);
    fireEvent.click(bouton('Ajouter une image'));
    expect(ouvrir).toHaveBeenCalledTimes(1);
  });

  test('nombre d’images atteint : plus d’ajout possible', () => {
    const { container } = editer({ limits: { maxAssets: 1 } });
    expect(container.querySelector('input[type="file"]')).toBeDisabled();
    expect(bouton('Ajouter une image')).toBeDisabled();
  });

  test('aperçu, et sélecteur d’éléments de l’application', async () => {
    const { container } = editer();
    fireEvent.click(bouton('Aperçu'));
    const apercu = container.querySelector(`.${p.prefixe}__preview`);
    expect(within(apercu).getByText('tritons').tagName).toBe('STRONG');
    fireEvent.click(bouton('Masquer l’aperçu'));
    expect(container.querySelector(`.${p.prefixe}__preview`)).toBeNull();
    fireEvent.click(bouton('Insérer un élément'));
    expect(await screen.findByRole('heading', { name: p.insererTitre })).toBeTruthy();
  });

  test('écrit sans réseau : la carte le dit, et ne s’épingle pas', () => {
    editer({ article: { id: 'local-1', local: true, assets: [] } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Gardé sur l’appareil — partira tout seul au retour du réseau',
    );
    expect(screen.queryByRole('button', { name: 'Épingler l’article' })).toBeNull();
  });

  test('image refusée sans réseau : le message, et le texte reste', async () => {
    adapter.addArticleAsset.mockRejectedValue(new Error('Pas de réseau : garde ton texte.'));
    const { container } = editer({ article: { assets: [] } });
    await act(async () => {
      fireEvent.change(container.querySelector('input[type="file"]'), {
        target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] },
      });
    });
    expect(await screen.findByText('Pas de réseau : garde ton texte.')).toBeTruthy();
    expect(corps()).toHaveValue('Trois **tritons**.');
  });
});

describe('ce qui reste propre à chaque application', () => {
  const adapter = {
    updateArticle: vi.fn(async (_id, payload) => ({ article: { ...payload } })),
    resolveEmbeds: async () => ({}),
  };
  const monter = (carte) => render(<AppDialogsProvider>{carte}</AppDialogsProvider>);

  test('ForetMap : l’élève choisit sa zone, et elle part avec l’article', async () => {
    monter(
      <UserJournalArticleCard
        article={ARTICLE}
        editing
        zones={[{ id: 'z1', name: 'La mare' }]}
        adapter={adapter}
      />,
    );
    fireEvent.change(screen.getByLabelText('Zone (optionnel)'), { target: { value: 'z1' } });
    await waitFor(
      () =>
        expect(adapter.updateArticle).toHaveBeenCalledWith(
          5,
          expect.objectContaining({ zoneId: 'z1' }),
        ),
      { timeout: 3000 },
    );
  });

  test('ForetMap : un compte supprimé déconnecte', async () => {
    const onForceLogout = vi.fn();
    monter(
      <UserJournalArticleCard
        article={ARTICLE}
        editing
        adapter={{
          updateArticle: vi.fn().mockRejectedValue(new AccountDeletedError()),
        }}
        onForceLogout={onForceLogout}
      />,
    );
    fireEvent.change(screen.getByLabelText('Contenu de l’article'), { target: { value: 'x' } });
    await waitFor(() => expect(onForceLogout).toHaveBeenCalled(), { timeout: 3000 });
  });

  test('Gnomes & Licornes : le monde s’affiche, sans choix à faire', () => {
    monter(
      <GLPlayerJournalArticleCard
        article={{ ...ARTICLE, chapterId: 7, chapterTitle: 'Chapitre 2 — Aride chaud' }}
        editing
        adapter={adapter}
      />,
    );
    const carte = screen.getByTestId('journal-article-edit');
    expect(carte.querySelector('.gl-player-journal__article-meta')).toHaveTextContent(
      /Aride chaud/,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(carte).not.toHaveTextContent(/carnet/i);
  });
});
