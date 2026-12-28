import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
  getGlToken: () => 'jeton',
}));

import { GLJournalFeedPanel } from '../../src/gl/components/GLJournalFeedPanel.jsx';

const article = (id, over = {}) => ({
  id,
  playerId: 7,
  pseudo: 'joueur7',
  firstName: 'Prénom',
  lastName: 'Nom',
  classId: 1,
  className: '6e 1',
  title: `Titre ${id}`,
  excerpt: `Extrait ${id}`,
  assetCount: 0,
  createdAt: '2026-05-01T10:00:00Z',
  ...over,
});
const CLASSES = [
  { id: 1, name: '6e 1' },
  { id: 2, name: '6e 2' },
];

/** `<details>` : jsdom ne déclenche pas `toggle` au clic. */
function open() {
  const details = document.querySelector('details');
  details.open = true;
  fireEvent(details, new Event('toggle'));
}

describe('GLJournalFeedPanel — vue d’ensemble des journaux pour le prof', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue({ articles: [article(2), article(1)], classes: CLASSES });
  });

  test('fermé à l’arrivée : rien n’est demandé ni affiché avant l’ouverture', async () => {
    render(<GLJournalFeedPanel onRead={() => {}} />);
    expect(apiGLMock).not.toHaveBeenCalled();
    open();
    expect(await screen.findByText('Extrait 2')).toBeInTheDocument();
    expect(apiGLMock).toHaveBeenCalledWith('/api/gl/player-journal/feed');
    expect(document.body.textContent).not.toMatch(/carnet/i);
  });

  test('un élève par bloc, son dernier article, et la lecture de son journal', async () => {
    const onRead = vi.fn();
    render(<GLJournalFeedPanel onRead={onRead} />);
    open();
    expect(await screen.findByText(/joueur7 \(Prénom Nom\)/)).toBeInTheDocument();
    expect(screen.getByText(/2 articles/)).toBeInTheDocument();
    expect(screen.queryByText('Extrait 1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lire le journal/ }));
    expect(onRead).toHaveBeenCalledWith(7);
  });

  test('filtre par classe ; absent avec une seule classe', async () => {
    const { unmount } = render(<GLJournalFeedPanel onRead={() => {}} />);
    open();
    const select = await screen.findByRole('combobox', { name: 'Classe des journaux' });
    fireEvent.change(select, { target: { value: '2' } });
    await waitFor(() =>
      expect(apiGLMock).toHaveBeenLastCalledWith('/api/gl/player-journal/feed?class_id=2'),
    );
    unmount();
    apiGLMock.mockResolvedValue({ articles: [], classes: [CLASSES[0]] });
    render(<GLJournalFeedPanel onRead={() => {}} />);
    open();
    expect(await screen.findByText(/Aucun article pour le moment/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('illustration seule : dit sans texte ; aucune classe lisible : dit pourquoi', async () => {
    apiGLMock.mockResolvedValue({
      articles: [article(1, { title: '', excerpt: '', assetCount: 2 })],
      classes: CLASSES,
    });
    const { unmount } = render(<GLJournalFeedPanel onRead={() => {}} />);
    open();
    expect(await screen.findByText('Sans texte · 2 illustrations')).toBeInTheDocument();
    unmount();
    apiGLMock.mockResolvedValue({ articles: [], classes: [] });
    render(<GLJournalFeedPanel onRead={() => {}} />);
    open();
    expect(await screen.findByText(/Tu lis les journaux des classes/)).toBeInTheDocument();
  });

  test('échec : message, et nouvel essai', async () => {
    apiGLMock.mockRejectedValueOnce(new Error('Réseau coupé'));
    render(<GLJournalFeedPanel onRead={() => {}} />);
    open();
    expect(await screen.findByText(/Réseau coupé/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rafraîchir les journaux' }));
    expect(await screen.findByText('Extrait 2')).toBeInTheDocument();
  });
});
