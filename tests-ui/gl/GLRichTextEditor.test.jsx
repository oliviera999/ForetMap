/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLRichTextEditor } from '../../src/gl/components/ui/GLRichTextEditor.jsx';

describe('GLRichTextEditor', () => {
  it('affiche le markdown initial dans la surface editable', () => {
    render(<GLRichTextEditor value="# Titre\n\nParagraphe." onChange={vi.fn()} />);

    const editor = screen.getByRole('textbox');
    expect(editor.innerHTML).toContain('Titre');
    expect(editor.innerHTML).toContain('Paragraphe.');
  });

  it('reconvertit le HTML edite en markdown', () => {
    const onChange = vi.fn();
    render(<GLRichTextEditor value="" onChange={onChange} />);
    const editor = screen.getByRole('textbox');
    editor.innerHTML = '<h2>Chapitre</h2><p>Contenu lisible</p>';
    fireEvent.input(editor);

    expect(onChange).toHaveBeenCalled();
    const lastValue = onChange.mock.calls.at(-1)?.[0]?.target?.value || '';
    expect(lastValue).toContain('## Chapitre');
    expect(lastValue).toContain('Contenu lisible');
  });

  it('preserve les images inline GL en markdown HTML', () => {
    const onChange = vi.fn();
    render(<GLRichTextEditor value="" onChange={onChange} />);
    const editor = screen.getByRole('textbox');
    editor.innerHTML =
      '<p>Intro</p><figure class="gl-content-image-wrap"><img src="/uploads/test.jpg" alt="Photo" class="gl-content-image" data-gl-frame=\'{"aspectRatio":"1/1"}\' loading="lazy" /></figure>';
    fireEvent.input(editor);

    const lastValue = onChange.mock.calls.at(-1)?.[0]?.target?.value || '';
    expect(lastValue).toContain('<img src="/uploads/test.jpg"');
    expect(lastValue).toContain('data-gl-frame=');
    expect(lastValue).not.toContain('<figure');
  });

  it('affiche les images markdown avec un cadre wrap au chargement', () => {
    render(
      <GLRichTextEditor
        value={
          'Texte\n\n<img src="/uploads/test.jpg" alt="Photo" class="gl-content-image" data-gl-frame=\'{"aspectRatio":"16/9"}\' loading="lazy" />'
        }
        onChange={vi.fn()}
      />,
    );

    const editor = screen.getByRole('textbox');
    expect(editor.querySelector('.gl-content-image-wrap')).toBeTruthy();
    expect(editor.querySelector('.gl-content-image-wrap img.gl-content-image')).toBeTruthy();
  });

  it('résout scene:N pour affichage et préserve la référence à l’enregistrement', () => {
    const onChange = vi.fn();
    const resolveDisplayMarkdown = (markdown) => ({
      displayMarkdown: String(markdown).replace(
        '![Vue](scene:1)',
        '![Vue](/uploads/scene-resolved.png)',
      ),
      originalSrcByResolved: new Map([['/uploads/scene-resolved.png', 'scene:1']]),
    });

    render(
      <GLRichTextEditor
        value="Intro ![Vue](scene:1) fin."
        onChange={onChange}
        resolveDisplayMarkdown={resolveDisplayMarkdown}
      />,
    );

    const editor = screen.getByRole('textbox');
    const img = editor.querySelector('img.gl-content-image');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('/uploads/scene-resolved.png');
    expect(img.getAttribute('data-gl-md-src')).toBe('scene:1');

    fireEvent.input(editor);
    const lastValue = onChange.mock.calls.at(-1)?.[0]?.target?.value || '';
    expect(lastValue).toContain('scene:1');
    expect(lastValue).not.toContain('/uploads/scene-resolved.png');
  });
});

/** Audit shared du 20/12/2026, B16 : mêmes gestes que l'éditeur ForêtMap. */
describe('GLRichTextEditor — paragraphes, curseur et lien (B16)', () => {
  const originalExecCommand = document.execCommand;
  afterEach(() => {
    document.execCommand = originalExecCommand;
    vi.restoreAllMocks();
  });

  function setCaret(node, offset, end = offset) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.setEnd(node, end);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  const lastValue = (onChange) => onChange.mock.calls.at(-1)?.[0]?.target?.value;

  it('Entrée façon Chrome (<div>) garde des lignes distinctes', () => {
    const onChange = vi.fn();
    render(<GLRichTextEditor value="" onChange={onChange} />);
    const editor = screen.getByRole('textbox');
    editor.innerHTML = 'Première ligne<div>Deuxième ligne</div><div>Troisième ligne</div>';
    fireEvent.input(editor);
    expect(lastValue(onChange)).toBe('Première ligne\n\nDeuxième ligne\n\nTroisième ligne');
  });

  it('une réécriture du texte laisse le curseur à sa place', () => {
    render(<GLRichTextEditor value="" onChange={vi.fn()} />);
    const editor = screen.getByRole('textbox');
    act(() => editor.focus());
    editor.innerHTML = 'Première ligne<div>Deuxième ligne</div>';
    setCaret(editor.querySelector('div').firstChild, 5);
    fireEvent.input(editor);

    const { anchorNode, anchorOffset } = window.getSelection();
    expect(editor.querySelector('div')).toBeNull();
    expect(anchorNode.textContent).toBe('Deuxième ligne');
    expect(anchorNode.parentNode.nodeName).toBe('P');
    expect(anchorOffset).toBe(5);
  });

  it('demande des paragraphes <p> au focus et juste avant chaque Entrée', () => {
    document.execCommand = vi.fn(() => true);
    render(<GLRichTextEditor value="Ligne" onChange={vi.fn()} />);
    const editor = screen.getByRole('textbox');
    const demandes = () =>
      document.execCommand.mock.calls.filter(
        ([command, , arg]) => command === 'defaultParagraphSeparator' && arg === 'p',
      ).length;
    fireEvent.focus(editor);
    expect(demandes()).toBe(1);
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(demandes()).toBe(2);
    fireEvent.keyDown(editor, { key: 'Enter', shiftKey: true });
    expect(demandes()).toBe(2);
  });

  it.each(['https://', '  https:// ', ''])(
    'lien validé sans adresse (« %s ») : rien n’est inséré, et on le dit',
    async (saisie) => {
      document.execCommand = vi.fn(() => true);
      vi.spyOn(window, 'prompt').mockReturnValue(saisie);
      const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
      render(<GLRichTextEditor value="Voir la fiche" onChange={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Lien' }));
      await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Lien non enregistré : indiquez l’adresse du lien.'),
      );
      expect(document.execCommand).not.toHaveBeenCalledWith(
        'createLink',
        expect.anything(),
        expect.anything(),
      );
    },
  );

  it('le lien se pose sur le mot choisi avant le dialogue', async () => {
    let selected = '';
    document.execCommand = vi.fn((command) => {
      if (command === 'createLink') selected = window.getSelection().toString();
      return true;
    });
    vi.spyOn(window, 'prompt').mockImplementation(() => {
      window.getSelection().removeAllRanges();
      return 'https://example.org ';
    });
    render(<GLRichTextEditor value="Voir la fiche" onChange={vi.fn()} />);
    setCaret(screen.getByRole('textbox').querySelector('p').firstChild, 8, 13);
    fireEvent.click(screen.getByRole('button', { name: 'Lien' }));
    await waitFor(() =>
      expect(document.execCommand).toHaveBeenCalledWith('createLink', false, 'https://example.org'),
    );
    expect(selected).toBe('fiche');
  });

  it('le bouton qui retire un lien dit « Délier »', () => {
    render(<GLRichTextEditor value="" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Délier' })).toBeInTheDocument();
  });
});
