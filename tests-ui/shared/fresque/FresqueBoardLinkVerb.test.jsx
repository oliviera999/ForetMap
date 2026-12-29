import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';

import { FresqueBoard } from '../../../src/shared/fresque/FresqueBoard.jsx';
import {
  buildDeckModel,
  canOpenNextLot,
  createInitialState,
  openNextLot,
  placeCard,
  setStep,
  setTutorialDone,
} from '../../../src/shared/fresque/fresqueCore.js';

/**
 * Le verbe et les textes viennent du jeu : « provoque » pour La Fresque du Climat (textes
 * d'origine, mot pour mot), « est mangé par » pour « Qui mange qui au jardin ? ».
 */

function loadModel(deckId) {
  const dir = path.join(process.cwd(), 'public', 'fresques', deckId);
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  return buildDeckModel(read('deck.json'), read('correction.json'), read('hints.json'));
}

function allPlaced(model) {
  let s = setTutorialDone(createInitialState(model, { level: 'expert' }), true);
  for (const lot of model.lots) {
    for (const id of lot.cards) s = placeCard(model, s, id, { x: 5, y: 5 });
    if (canOpenNextLot(model, s)) s = openNextLot(model, s);
  }
  return s;
}

function mount(model, state) {
  render(
    <FresqueBoard
      model={model}
      publicBase={`/fresques/${model.id}/`}
      board={{ id: 'b1', deckId: model.id, revision: 0, readOnly: false, state }}
      api={vi.fn(async () => ({ revision: 1, completed: false, rewards: [] }))}
    />,
  );
}

beforeEach(() => localStorage.clear());

describe.each([
  ['climat-junior-fr-v7-5', 'c18', false],
  ['qui-mange-qui-jardin-v1', 'c08', true],
])('%s', (deckId, from, eaten) => {
  const model = loadModel(deckId);

  test('relier : le titre de la liste porte le verbe du jeu', async () => {
    mount(model, allPlaced(model));
    fireEvent.keyDown(screen.getByTestId(`fm-fresque-link-${from}`), { key: 'Enter' });
    const expected = eaten
      ? '« Pucerons » sont mangés par…'
      : `« ${model.cardsById[from].title} » provoque…`;
    expect(await screen.findByRole('heading', { name: expected })).toBeInTheDocument();
  });

  test('étape Comprendre : correction, post-it et crédit d’export du jeu', async () => {
    mount(model, setStep(model, allPlaced(model), 'comprendre'));
    const panel = screen.getByTestId('fm-fresque-correction');
    await waitFor(() =>
      expect(panel).toHaveTextContent(
        eaten
          ? 'Compare maintenant tes flèches avec la correction : chaque flèche'
          : 'Compare maintenant tes flèches avec la correction officielle : chaque flèche',
      ),
    );
    fireEvent.click(screen.getByTestId('fm-fresque-compare'));
    if (eaten) {
      expect(panel.textContent).not.toMatch(/climat|officiel|provoque/i);
      expect(panel).toHaveTextContent('L’image exportée porte toujours le crédit du jeu.');
    } else {
      expect(panel).toHaveTextContent('Disposition officielle');
      expect(panel).toHaveTextContent('Coller un post-it « que peut-on faire ? »');
      expect(panel).toHaveTextContent('crédit de La Fresque du Climat (licence CC BY-NC-ND)');
    }
  });
});
