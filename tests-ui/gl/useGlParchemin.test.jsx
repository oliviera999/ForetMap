import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  PARCHEMIN_ENONCE_MS,
  PARCHEMIN_FERME_MS,
  PARCHEMIN_PAGE_MS,
  PARCHEMIN_PAUSE_MS,
  PARCHEMIN_REPONSE_MS,
  etapesDuDepliage,
  vientDArriver,
} from '../../src/gl/hooks/useGlParchemin.js';
import { GLTenirQuestionCard } from '../../src/gl/components/tenir/GLTenirQuestionCard.jsx';
import { brancherLesAnimations } from './animationsDeTest.js';

const question = {
  questionCode: 'q1',
  presentationToken: 'jeton-1',
  text: 'Qui mange la feuille ?',
  choices: [
    { choiceId: 'a', label: 'La chenille' },
    { choiceId: 'b', label: 'Le renard' },
    { choiceId: 'c', label: 'La buse' },
  ],
};
const carte = (props) => (
  <div data-parchemin="page" data-testid="page">
    <GLTenirQuestionCard question={question} title="Question" onAnswer={() => {}} {...props} />
  </div>
);
const enDepliage = () =>
  screen.getByTestId('gl-tenir-question').classList.contains('is-en-depliage');

describe('etapesDuDepliage — l’énoncé, une pause, puis une réponse à la fois', () => {
  test('quatre réponses', () => {
    const debut = PARCHEMIN_ENONCE_MS + PARCHEMIN_PAUSE_MS;
    expect(etapesDuDepliage({ hauteur: 400, enonce: 100, lignes: [150, 200, 250, 300] })).toEqual([
      { t: 0, y: 16 },
      { t: PARCHEMIN_ENONCE_MS, y: 100 },
      { t: debut, y: 100 },
      { t: debut + PARCHEMIN_REPONSE_MS, y: 150 },
      { t: debut + 2 * PARCHEMIN_REPONSE_MS, y: 200 },
      { t: debut + 3 * PARCHEMIN_REPONSE_MS, y: 250 },
      { t: debut + 4 * PARCHEMIN_REPONSE_MS, y: 400 },
    ]);
  });

  test('il ne remonte jamais (deux colonnes), ne dépasse pas, et beaucoup de réponses vont vite', () => {
    const etapes = etapesDuDepliage({
      hauteur: 300,
      enonce: 100,
      lignes: [150, 140, 200, 190, 250, 240, 280, 900],
    });
    const ys = etapes.map((e) => e.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(Math.max(...ys)).toBe(300);
    expect(etapes.at(-1).t).toBeLessThanOrEqual(1800);
  });

  test('sans énoncé (la carte de fin de tour) : d’un geste', () => {
    expect(etapesDuDepliage({ hauteur: 500 })).toEqual([
      { t: 0, y: 16 },
      { t: PARCHEMIN_PAGE_MS, y: 500 },
    ]);
  });

  test('une question ouverte depuis longtemps n’arrive plus', () => {
    expect(vientDArriver(1000, 1200)).toBe(true);
    expect(vientDArriver(1000, 9000)).toBe(false);
    expect(vientDArriver(null, 1200)).toBe(false);
  });
});

describe('La carte d’une question se déroule et se renroule', () => {
  let anims;
  beforeEach(() => {
    vi.useFakeTimers();
    anims = brancherLesAnimations();
  });
  afterEach(() => {
    anims.debrancher();
    vi.useRealTimers();
  });

  test('elle se déplie, puis tout redevient ordinaire', () => {
    render(carte({ ouverteAt: Date.now() }));
    const page = screen.getByTestId('page');
    expect(enDepliage()).toBe(true);
    expect(anims.jouees[0].el).toBe(page);
    expect(page.querySelector('.gl-parchemin__rouleau')).toHaveAttribute('aria-hidden', 'true');
    // La mise en page finale est là d'emblée : un lecteur d'écran a tout.
    expect(screen.getAllByTestId('gl-tenir-choix')).toHaveLength(3);
    act(() => vi.advanceTimersByTime(3000));
    expect(enDepliage()).toBe(false);
    expect(page.querySelector('.gl-parchemin__rouleau')).toBeNull();
    expect(page).not.toHaveClass('gl-parchemin');
  });

  test('un toucher, ou une touche du clavier, montre tout de suite toute la carte', () => {
    const { unmount } = render(carte({ ouverteAt: Date.now() }));
    fireEvent.pointerDown(screen.getByTestId('page'));
    expect(enDepliage()).toBe(false);
    expect(anims.jouees.every((a) => a.cancel.mock.calls.length > 0)).toBe(true);
    unmount();
    render(carte({ ouverteAt: Date.now() }));
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(enDepliage()).toBe(false);
  });

  test('une question reprise au rechargement ne se déplie pas', () => {
    render(carte({}));
    expect(anims.jouees).toHaveLength(0);
    expect(enDepliage()).toBe(false);
  });

  test('la réponse partie, elle se renroule et ne se touche plus', () => {
    const { rerender } = render(carte({}));
    rerender(carte({ ferme: true }));
    const [page] = anims.jouees;
    expect(page.options).toMatchObject({ duration: PARCHEMIN_FERME_MS, fill: 'forwards' });
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
  });
});
