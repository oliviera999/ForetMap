import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';

const apiMock = vi.fn();
vi.mock('../../../src/services/api', () => ({ api: (...args) => apiMock(...args) }));

import { JournalBadgeNotice } from '../../../src/components/journal/JournalBadgeNotice.jsx';
import { userJournalAdapter } from '../../../src/services/userJournalAdapter.js';

const progress = (extra) => ({
  key: 'reportage.plume',
  title: 'Plume verte',
  value: 2,
  nextThreshold: 5,
  tierReached: false,
  ...extra,
});
/** Enregistre l'article `id`, comme l'auto-enregistrement du carnet. */
const save = (id, badgeProgress) => {
  apiMock.mockResolvedValueOnce({ article: { id }, ...(badgeProgress && { badgeProgress }) });
  return act(async () => {
    await userJournalAdapter.updateArticle(id, { title: '', bodyMarkdown: 'texte' });
  });
};

describe('« Cet article compte pour ton badge… »', () => {
  beforeEach(() => apiMock.mockReset());

  test('dit où en est le badge, dans une zone annoncée poliment ; une fois par article', async () => {
    render(<JournalBadgeNotice />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    await save(1);
    expect(status).toBeEmptyDOMElement();
    await save(1, progress());
    expect(status).toHaveTextContent('Cet article compte pour ton badge Plume verte (2 sur 5).');
    // Texte raccourci puis rallongé : le serveur le redit, pas l'écran.
    await save(1, progress({ value: 3 }));
    expect(status).toHaveTextContent('(2 sur 5)');
    await save(2, progress({ value: 3 }));
    expect(status).toHaveTextContent('(3 sur 5)');
  });

  test('palier atteint : la célébration s’en charge, aucun message ici', async () => {
    render(<JournalBadgeNotice />);
    await save(10, progress({ value: 1, tierReached: true }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('à la création aussi (article écrit d’un coup)', async () => {
    render(<JournalBadgeNotice />);
    apiMock.mockResolvedValueOnce({ article: { id: 20 }, badgeProgress: progress() });
    await act(async () => {
      await userJournalAdapter.createArticle({ title: '', bodyMarkdown: 'texte' });
    });
    expect(screen.getByRole('status')).toHaveTextContent('(2 sur 5)');
  });
});
