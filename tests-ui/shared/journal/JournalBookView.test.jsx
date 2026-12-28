import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JournalBookView } from '../../../src/shared/journal/JournalBookView.jsx';
import { FM_JOURNAL_UI } from '../../../src/components/journal/journalUi.js';
import { GL_JOURNAL_UI } from '../../../src/gl/components/journalUi.js';

vi.mock('../../../src/shared/journal/useJournalEmbedTitles.js', () => ({
  useJournalEmbedTitles: (html) => html,
}));

const adapter = {
  resolveEmbeds: vi.fn().mockResolvedValue({ titles: {}, cards: {} }),
};

describe('JournalBookView', () => {
  test('affiche couverture, sommaire, page et annexes', () => {
    render(
      <JournalBookView
        articles={[
          {
            id: 1,
            title: 'La mare',
            bodyMarkdown: 'Des têtards',
            createdAt: '2026-05-01T10:00:00Z',
          },
        ]}
        imports={[
          {
            id: 2,
            resourceType: 'plant',
            resourceRef: '12',
            title: 'Noisetier',
            createdAt: '2026-05-02T10:00:00Z',
          },
        ]}
        adapter={adapter}
        ui={FM_JOURNAL_UI}
        ownerLabel="Léa"
        productLabel="ForetMap"
        yearbook
        importTypeMeta={() => ({ label: 'Espèce', icon: '' })}
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId('journal-book')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Carnet de Léa' })).toBeInTheDocument();
    expect(screen.getAllByText('La mare').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Annexes/)).toBeInTheDocument();
    expect(screen.getByText('Noisetier')).toBeInTheDocument();
    expect(screen.getByLabelText(/épinglés seulement/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retour au carnet/i }));
  });

  test('filtre yearbook : épinglés seulement masque le non épinglé', () => {
    render(
      <JournalBookView
        articles={[
          {
            id: 1,
            title: 'Épinglé',
            bodyMarkdown: 'A',
            createdAt: '2026-05-01T10:00:00Z',
            pinned: true,
          },
          {
            id: 2,
            title: 'Libre',
            bodyMarkdown: 'B',
            createdAt: '2026-05-02T10:00:00Z',
            pinned: false,
          },
        ]}
        imports={[]}
        adapter={adapter}
        ui={FM_JOURNAL_UI}
        ownerLabel="Léa"
        yearbook
        importTypeMeta={() => ({ label: 'Espèce', icon: '' })}
      />,
    );
    expect(screen.getAllByText('Libre').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByLabelText(/épinglés seulement/i));
    expect(screen.queryByText('Libre')).not.toBeInTheDocument();
    expect(screen.getAllByText('Épinglé').length).toBeGreaterThanOrEqual(1);
  });

  test('« Imprimer » attend les images à jeton ; sans image, impression immédiate', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const PendingImage = () => <span className="authed-image-placeholder" />;
    const FailedImage = () => <span className="authed-image-placeholder is-failed" />;
    const book = (ImageComponent, assets = [{ id: 9, url: '/x' }]) => (
      <JournalBookView
        articles={[{ id: 1, title: 'A', bodyMarkdown: 'A', assets }]}
        adapter={adapter}
        ui={FM_JOURNAL_UI}
        ownerLabel="Léa"
        importTypeMeta={() => ({ label: '' })}
        ImageComponent={ImageComponent}
      />
    );
    const { rerender, unmount } = render(book(PendingImage));
    fireEvent.click(screen.getByRole('button', { name: 'Imprimer / PDF' }));
    expect(screen.getByRole('button', { name: 'Préparation des images…' })).toBeInTheDocument();
    expect(print).not.toHaveBeenCalled();
    rerender(book(FailedImage));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Imprimer / PDF' })).toBeInTheDocument();
    unmount();

    print.mockClear();
    render(book(PendingImage, []));
    fireEvent.click(screen.getByRole('button', { name: 'Imprimer / PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  const renderEmpty = (props) =>
    render(
      <JournalBookView
        articles={[]}
        imports={[]}
        adapter={adapter}
        onClose={() => {}}
        importTypeMeta={() => ({ label: 'Espèce', icon: '' })}
        {...props}
      />,
    );

  test('ForetMap garde ses mots : carnet', () => {
    renderEmpty({ ui: FM_JOURNAL_UI, ownerLabel: 'Éva' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Carnet d’Éva$/);
    expect(screen.getByRole('button', { name: 'Retour au carnet' })).toBeInTheDocument();
    expect(screen.getByText('Carnet')).toBeInTheDocument();
    expect(screen.getByText(/Carnet personnel/)).toBeInTheDocument();
  });

  test('ForetMap sans nom : « Mon carnet », jamais « Carnet de Mon carnet »', () => {
    renderEmpty({ ui: FM_JOURNAL_UI, ownerLabel: '' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Mon carnet$/);
  });

  test('G&L dit « journal », jamais « carnet » (DEC-113), avec l’élision', () => {
    const { unmount } = renderEmpty({ ui: GL_JOURNAL_UI, ownerLabel: 'Éva' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Journal d’Éva$/);
    expect(screen.getByRole('button', { name: 'Retour au journal' })).toBeInTheDocument();
    expect(screen.getByText(/Journal personnel/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/carnet/i);
    unmount();
    renderEmpty({ ui: GL_JOURNAL_UI, ownerLabel: 'Léa' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Journal de Léa$/);
  });

  test('G&L sans nom : « Mon journal »', () => {
    renderEmpty({ ui: GL_JOURNAL_UI, ownerLabel: '' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Mon journal$/);
  });
});
