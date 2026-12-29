import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useJournalArticleEditor } from '../../../src/shared/journal/useJournalArticleEditor.js';

vi.mock('../../../src/shared/platform/image.js', () => ({
  isLikelyImageFile: () => true,
  compressImageWithPreset: async () => 'data:image/jpeg;base64,AA==',
}));

const FILE = new File(['x'], 'mare.jpg', { type: 'image/jpeg' });
const url = (id) => `/uploads/gl-player-journal/7/${id}.jpg`;
const tag = (id, sig = 'old') => `<img src="${url(id)}?sig=${sig}" alt="x" />`;

let editor;
function Editor({ article, adapter, onArticleChange, onLateError }) {
  editor = useJournalArticleEditor({ article, adapter, onArticleChange, onLateError });
  return (
    <>
      <input
        aria-label="titre"
        value={editor.title}
        onChange={(e) => editor.setTitle(e.target.value)}
      />
      <textarea
        aria-label="corps"
        ref={editor.textareaRef}
        value={editor.body}
        onChange={(e) => editor.handleBodyChange(e.target.value)}
      />
    </>
  );
}

const nextFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(resolve)));

describe('useJournalArticleEditor — images et saisie', () => {
  let adapter;
  let releaseUpload;
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    adapter = {
      updateArticle: vi.fn(async (_id, payload) => ({ article: { ...payload } })),
      removeArticleAsset: vi.fn().mockResolvedValue({ usage: { assetCount: 1 } }),
      addArticleAsset: vi.fn(
        () =>
          new Promise((resolve) => {
            releaseUpload = () => resolve({ asset: { id: 9, url: url(9) } });
          }),
      ),
    };
  });

  const mount = (article = {}) => {
    render(
      <Editor article={{ id: 1, title: '', bodyMarkdown: '', ...article }} adapter={adapter} />,
    );
    return { title: screen.getByLabelText('titre'), body: screen.getByLabelText('corps') };
  };

  test('le texte tapé pendant l’envoi est gardé, l’image va au curseur du moment', async () => {
    const { body } = mount({ bodyMarkdown: 'Avant' });
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());

    body.focus();
    fireEvent.change(body, { target: { value: 'Avant et pendant. Fin' } });
    body.setSelectionRange(17, 17);
    await act(async () => {
      releaseUpload();
      await upload;
    });
    await nextFrame();
    expect(body.value).toMatch(/^Avant et pendant\.\n\n<img src="[^"]*\/9\.jpg"[^>]*>\n\n Fin$/);
    expect(document.activeElement).toBe(body);
    expect(body.value.slice(body.selectionStart)).toBe(' Fin');
  });

  test('un passage sélectionné à l’arrivée de l’image n’est pas effacé', async () => {
    const { body } = mount({ bodyMarkdown: 'Des têtards' });
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());
    body.focus();
    body.setSelectionRange(0, 11);
    await act(async () => {
      releaseUpload();
      await upload;
    });
    expect(body.value).toMatch(/^Des têtards\n\n<img /);
  });

  test('deux insertions avant le rendu suivant : aucune n’est perdue', async () => {
    const { body } = mount();
    act(() => {
      editor.insertEmbed('species', 'SP1');
      editor.insertEmbed('species', 'SP2');
    });
    expect(body.value).toContain('data-gl-ref="SP1"');
    expect(body.value).toContain('data-gl-ref="SP2"');
  });

  test('l’arrivée de l’image ne prend pas le curseur à qui tape le titre', async () => {
    const { title, body } = mount();
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());
    title.focus();
    fireEvent.change(title, { target: { value: 'La ma' } });
    await act(async () => {
      releaseUpload();
      await upload;
    });
    await nextFrame();
    expect(body.value).toContain(url(9));
    expect(document.activeElement).toBe(title);
    expect(title).toHaveValue('La ma');
  });

  test('sans curseur ailleurs, le texte reprend la main après l’insertion', async () => {
    const { body } = mount();
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());
    await act(async () => {
      releaseUpload();
      await upload;
    });
    await nextFrame();
    expect(document.activeElement).toBe(body);
  });

  test('supprimer une illustration retire toutes ses balises, et elles seules', async () => {
    const { body } = mount({
      bodyMarkdown: `Un\n\n${tag(1)}\n\nDeux\n\n![x](${url(1)}?sig=old)\n\n${tag(12)}`,
      assets: [
        { id: 1, url: `${url(1)}?sig=new` },
        { id: 12, url: `${url(12)}?sig=new` },
      ],
    });
    await act(() => editor.removeAsset(1));
    expect(body.value).toBe(`Un\n\nDeux\n\n${tag(12)}`);
    expect(editor.assets.map((a) => a.id)).toEqual([12]);
  });

  test('suppression refusée par le serveur : le texte et l’illustration restent', async () => {
    adapter.removeArticleAsset.mockRejectedValue(new Error('Refusé'));
    const bodyMarkdown = `Un\n\n${tag(1)}`;
    const { body } = mount({ bodyMarkdown, assets: [{ id: 1, url: url(1) }] });
    await act(() => editor.removeAsset(1));
    expect(body.value).toBe(bodyMarkdown);
    expect(editor.assets).toHaveLength(1);
    expect(editor.saveError).toBe('Refusé');
  });

  const mountNew = (props = {}) => {
    const article = { id: 'local-a', title: '', bodyMarkdown: '', unsaved: true };
    return render(<Editor article={article} adapter={adapter} {...props} />);
  };

  test('éditeur fermé pendant l’envoi : le fil apprend quand même l’image', async () => {
    const onArticleChange = vi.fn();
    const { unmount } = mountNew({ onArticleChange });
    fireEvent.change(screen.getByLabelText('titre'), { target: { value: 'Mare' } });
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());
    // La saisie du moment part avec l'image, au cas où l'article reste à créer.
    expect(adapter.addArticleAsset.mock.calls[0][2]).toEqual({ title: 'Mare', bodyMarkdown: '' });
    unmount();
    await act(async () => {
      releaseUpload();
      await upload;
    });
    expect(onArticleChange).toHaveBeenCalledWith(
      'local-a',
      expect.objectContaining({ assets: [{ id: 9, url: url(9) }], unsaved: false }),
    );
  });

  test('image refusée après la fermeture : le fil le dit', async () => {
    let refuse;
    adapter.addArticleAsset = vi.fn(
      () =>
        new Promise((_resolve, reject) => {
          refuse = () => reject(new Error('Image trop lourde'));
        }),
    );
    const onLateError = vi.fn();
    const { unmount } = mountNew({ onLateError });
    let upload;
    act(() => {
      upload = editor.handleImageUpload(FILE);
    });
    await waitFor(() => expect(adapter.addArticleAsset).toHaveBeenCalled());
    unmount();
    await act(async () => {
      refuse();
      await upload;
    });
    expect(onLateError.mock.calls[0][0].message).toBe('Image trop lourde');
  });

  test('article ouvert et refermé sans rien écrire : aucun enregistrement', () => {
    const { unmount } = mountNew();
    fireEvent.change(screen.getByLabelText('corps'), { target: { value: ' ' } });
    unmount();
    expect(adapter.updateArticle).not.toHaveBeenCalled();
  });
});
