import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { DEPART_GL_MS, DEPART_PAGE_MS, GLDepart } from '../../src/gl/components/GLDepart.jsx';
import { GLLoreGlossaryPopover } from '../../src/gl/components/GLLoreGlossaryPopover.jsx';
import { GLPageFeuille } from '../../src/gl/components/GLPageFeuille.jsx';
import { GLPhraseGardee } from '../../src/gl/components/tenir/GLRecitPlanches.jsx';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { brancherLesAnimations } from './animationsDeTest.js';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(async () => ({})),
  getGlSession: () => null,
}));

let animations;
beforeEach(() => {
  vi.useFakeTimers();
  animations = brancherLesAnimations();
});
afterEach(() => {
  document.querySelectorAll('.fm-depart').forEach((e) => e.remove());
  animations.debrancher();
  vi.useRealTimers();
});
const copie = () => document.querySelector('.fm-depart');
const laisserPartir = () => act(async () => {});
const passer = (ms) => act(() => vi.advanceTimersByTime(ms));

const carte = (queue, ouverte) => (
  <main>
    {ouverte ? (
      <div className="carte">
        La case
        <GLDepart racine=".carte" queue={queue} />
      </div>
    ) : null}
  </main>
);

describe('GLDepart — jamais rien au-dessus d’une question', () => {
  test('la carte s’efface', async () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(carte(queue, true));
    rerender(carte(queue, false));
    await laisserPartir();
    expect(copie()).toHaveTextContent('La case');
    passer(DEPART_GL_MS);
    expect(copie()).toBeNull();
  });

  test('fermée par une question : d’un coup', async () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(carte(queue, true));
    queue.request('question');
    rerender(carte(queue, false));
    await laisserPartir();
    expect(copie()).toBeNull();
  });

  test('une question arrive pendant qu’elle s’efface : elle est retirée aussitôt', async () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(carte(queue, true));
    rerender(carte(queue, false));
    await laisserPartir();
    act(() => {
      queue.request('moment');
    });
    expect(copie()).not.toBeNull();
    act(() => {
      queue.request('question');
    });
    expect(copie()).toBeNull();
  });
});

describe('Les fenêtres du jeu qui s’effacent', () => {
  const feuillet = {
    feuilletCode: 'ep-I-01',
    title: 'La lisière',
    bodyMarkdown: 'La brume monte. Je marche encore.',
  };

  test('une page de Sélène se renroule, sa ficelle dénouée ne revient pas', async () => {
    const page = (open) => (
      <GLPageFeuille open={open} feuillet={feuillet} premiereFois={false} onClose={() => {}} />
    );
    const { rerender } = render(page(true));
    await laisserPartir();
    animations.jouees.length = 0;
    rerender(page(false));
    await laisserPartir();
    expect(screen.queryByTestId('gl-page-feuille')).toBeNull();
    expect(copie()).toHaveClass('gl-page-feuille-fond');
    expect(copie().querySelector('.gl-page-feuille__depart')).toBeNull();
    const papier = animations.jouees.find((a) => a.el.matches('.gl-page-feuille__papier'));
    expect(papier.images.at(-1).clipPath).toBeTruthy();
    passer(DEPART_PAGE_MS);
    expect(copie()).toBeNull();
  });

  test('le mot du lexique', async () => {
    const lexique = (open) => <GLLoreGlossaryPopover open={open} loreCode="LR001" />;
    const { rerender } = render(lexique(true));
    await laisserPartir();
    rerender(lexique(false));
    await laisserPartir();
    expect(copie()).toHaveClass('gl-lore-glossary-popover-overlay');
  });

  test('la phrase gardée, à la projection', async () => {
    const phrase = (vue) => (
      <main>{vue ? <GLPhraseGardee phrase="Je marche encore." onFin={() => {}} /> : null}</main>
    );
    const { rerender } = render(phrase(true));
    rerender(phrase(false));
    await laisserPartir();
    expect(copie()).toHaveTextContent('Je marche encore.');
  });
});
