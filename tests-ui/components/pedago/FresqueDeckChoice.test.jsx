import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';

/** Onglet « Fresque » : l'élève et le prof choisissent entre plusieurs jeux. */

const apiMock = vi.fn();
vi.mock('../../../src/services/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: (...args) => apiMock(...args),
}));
vi.mock('../../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({ confirm: async () => true }),
}));

const { FresqueView } = await import('../../../src/components/pedago/FresqueView.jsx');

const CLIMAT = 'climat-junior-fr-v7-5';
const JARDIN = 'qui-mange-qui-jardin-v1';
const read = (id, name) =>
  JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'public', 'fresques', id, `${name}.json`), 'utf8'),
  );
const summary = (id) => {
  const deck = read(id, 'deck');
  return { id, title: deck.title, audience: deck.audience, cardCount: deck.cards.length };
};

beforeEach(() => {
  apiMock.mockReset();
  apiMock.mockImplementation(async (url) => {
    if (url === '/api/fresques/decks') return { decks: [summary(CLIMAT), summary(JARDIN)] };
    const id = url.match(/^\/api\/fresques\/decks\/([a-z0-9-]+)$/)?.[1];
    if (id) {
      return {
        publicBase: `/fresques/${id}/`,
        deck: read(id, 'deck'),
        correction: read(id, 'correction'),
        hints: read(id, 'hints'),
      };
    }
    return {};
  });
});

const calls = (part) => apiMock.mock.calls.filter(([url]) => url.includes(part)).length;

describe('choix du jeu', () => {
  test('élève : climat présélectionné, puis « Qui mange qui au jardin ? »', async () => {
    render(<FresqueView />);
    const picker = await screen.findByTestId('fm-fresque-picker');
    expect(picker).toHaveTextContent('La Fresque du Climat');
    expect(screen.getByTestId(`fm-fresque-deck-${CLIMAT}`)).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId(`fm-fresque-deck-${JARDIN}`));
    await waitFor(() =>
      expect(screen.getByTestId('fm-fresque-picker')).toHaveTextContent(
        'Qui mange qui au jardin ?',
      ),
    );
    expect(screen.getByTestId('fm-fresque-picker')).toHaveTextContent('Tous droits réservés');
    expect(calls(`mine?deckId=${JARDIN}`)).toBe(1);
  });

  test('prof : le choix existe aussi dans « Suivi des élèves »', async () => {
    render(<FresqueView isTeacher canFollow />);
    fireEvent.click(await screen.findByTestId(`fm-fresque-deck-${JARDIN}`));
    await waitFor(() => expect(calls(`/decks/${JARDIN}`)).toBe(1));
    expect(screen.getByTestId('fm-fresque-mode-follow')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId(`fm-fresque-deck-${JARDIN}`)).toHaveAttribute('aria-checked', 'true');
  });

  test('séance : le jeu demandé s’ouvre directement', async () => {
    render(<FresqueView initialDeckId={JARDIN} entryNonce={1} />);
    expect(await screen.findByTestId('fm-fresque-picker')).toHaveTextContent('Qui mange qui');
    expect(calls(`/decks/${CLIMAT}`)).toBe(0);
  });
});
