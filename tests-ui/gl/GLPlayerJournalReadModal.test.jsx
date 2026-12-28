import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
}));

const downloadMock = vi.fn();
vi.mock('../../src/shared/utils/downloadTextFile.js', () => ({
  downloadTextFile: (...args) => downloadMock(...args),
}));

import { GLPlayerJournalReadModal } from '../../src/gl/components/GLPlayerJournalReadModal.jsx';

const PAYLOAD = {
  player: { id: 7, pseudo: 'eleve7', firstName: 'Éva', lastName: 'Test' },
  articles: [
    {
      id: 1,
      title: 'Mon premier article',
      bodyMarkdown: 'Bonjour',
      createdAt: '2026-05-01T10:00:00Z',
      updatedAt: '2026-05-02T10:00:00Z',
      usage: { charCount: 7, assetCount: 0 },
    },
  ],
  imports: [
    {
      id: 10,
      resourceType: 'species',
      resourceRef: 'SP1',
      title: 'Renard',
      createdAt: '2026-05-03T10:00:00Z',
    },
    {
      id: 11,
      resourceType: 'glossary',
      resourceRef: 'GL1',
      title: 'Photosynthèse',
      createdAt: '2026-05-04T10:00:00Z',
    },
  ],
};

describe('GLPlayerJournalReadModal (vue MJ enrichie)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockImplementation((url) => {
      if (String(url).includes('/players/')) return Promise.resolve(PAYLOAD);
      if (String(url).includes('/embeds/resolve')) return Promise.resolve({ titles: {} });
      return Promise.resolve({});
    });
  });

  test('affiche les comptages, le filtre par type et le bouton export', async () => {
    render(<GLPlayerJournalReadModal playerId={7} open onClose={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Mon premier article')).toBeInTheDocument();
    });

    expect(screen.getByText(/élément\(s\) ajouté\(s\)/)).toBeInTheDocument();
    expect(screen.getByText('Renard')).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: /Filtrer les imports par type/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Exporter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Imprimer \/ PDF/i })).toBeInTheDocument();
  });

  test('« journal », jamais « carnet » (DEC-113) : titre, export, livre, journal vide', async () => {
    downloadMock.mockReset();
    const { unmount } = render(<GLPlayerJournalReadModal playerId={7} open onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('Mon premier article')).toBeInTheDocument());
    expect(
      screen.getByRole('heading', { name: 'Journal d’eleve7 (Éva Test)' }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/carnet/i);

    fireEvent.click(screen.getByRole('button', { name: /Exporter/i }));
    await waitFor(() => expect(downloadMock).toHaveBeenCalled());
    const [fileName, content] = downloadMock.mock.calls[0];
    expect(fileName).toBe('journal-eleve7.md');
    expect(content).toMatch(/^# Journal d’eleve7 \(Éva Test\)/);

    fireEvent.click(screen.getByRole('button', { name: /Imprimer \/ PDF/i }));
    expect(screen.getByRole('button', { name: 'Retour au journal' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/carnet/i);
    unmount();

    apiGLMock.mockResolvedValue({ player: { id: 8, pseudo: 'lea' }, articles: [], imports: [] });
    render(<GLPlayerJournalReadModal playerId={8} open onClose={() => {}} />);
    await waitFor(() =>
      expect(screen.getByText(/n’a pas encore rédigé d’article/)).toBeInTheDocument(),
    );
    expect(document.body.textContent).not.toMatch(/carnet/i);
  });
});
