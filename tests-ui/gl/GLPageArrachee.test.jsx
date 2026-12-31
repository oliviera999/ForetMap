import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GLPageArrachee,
  PAGE_ARRACHEE_MS,
  pageQuiVientDEtreTrouvee,
} from '../../src/gl/components/tenir/GLPageArrachee.jsx';
import { brancherLesAnimations } from './animationsDeTest.js';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

const css = readFileSync(join(process.cwd(), 'src/gl/styles/gl-trouvaille.css'), 'utf8');

const carnetAvant = {
  pages: [
    { zoneKey: 'z1', etat: 'revelee', contour: { x: 0.4, y: 0.5 }, trouveePar: null },
    { zoneKey: 'z2', etat: 'endormie', contour: null, trouveePar: null },
  ],
  kraa: { x: 0.41, y: 0.5, etat: 'chaud', at: 't1' },
};
const carnetApres = {
  pages: [
    {
      zoneKey: 'z1',
      etat: 'trouvee',
      contour: { x: 0.4, y: 0.5 },
      trouveePar: { id: 7, name: 'Licornes A' },
    },
    { zoneKey: 'z2', etat: 'endormie', contour: null, trouveePar: null },
  ],
  kraa: { x: 0.41, y: 0.5, etat: 'page_trouvee', at: 't2' },
};

function monter(props = {}) {
  const cible = document.createElement('button');
  cible.setAttribute('data-gl-cible-page', 'carnet');
  cible.getBoundingClientRect = () => ({ left: 900, top: 20, width: 100, height: 40 });
  document.body.appendChild(cible);
  const vue = render(
    <div className="plateau">
      <GLPageArrachee carnet={carnetAvant} equipeId={7} {...props} />
    </div>,
  );
  const rejouer = (extra = {}) =>
    vue.rerender(
      <div className="plateau">
        <GLPageArrachee carnet={carnetApres} equipeId={7} {...props} {...extra} />
      </div>,
    );
  return { ...vue, rejouer };
}

beforeEach(() => {
  glOverlayQueue.reset();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  for (const el of document.querySelectorAll('button[data-gl-cible-page]')) el.remove();
});

describe('GLPageArrachee — la page s’arrache du paysage (lot ecrans-10)', () => {
  test('qui trouve quoi : la page passée à « trouvée » quand l’oiseau dit « page trouvée »', () => {
    const avant = {
      at: 't1',
      etats: new Map([
        ['z1', 'revelee'],
        ['z2', 'endormie'],
      ]),
    };
    expect(pageQuiVientDEtreTrouvee(avant, carnetApres)).toEqual({
      zoneKey: 'z1',
      rang: 0,
      x: 40,
      y: 50,
      equipeId: 7,
    });
    // Même instant de l'oiseau : rien de neuf. Premier rendu : rien non plus.
    expect(pageQuiVientDEtreTrouvee({ ...avant, at: 't2' }, carnetApres)).toBeNull();
    expect(pageQuiVientDEtreTrouvee(null, carnetApres)).toBeNull();
    expect(pageQuiVientDEtreTrouvee(avant, carnetAvant)).toBeNull();
  });

  test('jouée une fois par page trouvée, sur la tablette de l’équipe qui trouve, vers le carnet', () => {
    const { rejouer } = monter();
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    rejouer();
    const feuille = screen.getByTestId('gl-page-arrachee');
    expect(feuille).toHaveAttribute('aria-hidden', 'true');
    expect(feuille).toHaveAttribute('data-zone-key', 'z1');
    expect(feuille).toHaveAttribute('data-cible', 'carnet');
    expect(feuille.textContent).toBe('');
    expect(feuille.querySelector('mask')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(PAGE_ARRACHEE_MS + 10);
    });
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    // Le carnet se relit (même page, même instant) : elle ne rejoue pas.
    rejouer({ prefersReducedMotion: false });
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    expect(css).toMatch(/animation: gl-page-arrachee 1\.6s ease-in-out forwards;/);
  });

  test('pas sur la tablette d’une autre équipe ; au tableau, pour toute la classe', () => {
    const autre = monter({ equipeId: 8 });
    autre.rejouer();
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    autre.unmount();
    const tableau = monter({ equipeId: null, projection: true });
    tableau.rejouer();
    expect(screen.getByTestId('gl-page-arrachee')).toBeInTheDocument();
  });

  test('au tableau, elle vole jusqu’à son jeton : éteint jusqu’à elle, il brille à son arrivée', () => {
    const anims = brancherLesAnimations();
    try {
      const { rejouer } = monter({ equipeId: null, projection: true });
      const carnet = document.querySelector('[data-gl-cible-page]');
      const jetons = [0, 1].map(() => {
        const jeton = document.createElement('span');
        jeton.setAttribute('data-gl-jeton', '');
        return carnet.appendChild(jeton);
      });
      jetons[0].getBoundingClientRect = () => ({ left: 910, top: 30, width: 10, height: 10 });
      rejouer();
      const [retenue, ...suite] = anims.jouees;
      expect(retenue.el).toBe(jetons[0]);
      expect(retenue.cancel).not.toHaveBeenCalled();
      expect(suite).toHaveLength(0);
      act(() => {
        vi.advanceTimersByTime(PAGE_ARRACHEE_MS + 10);
      });
      expect(retenue.cancel).toHaveBeenCalled();
      expect(anims.jouees.at(-1).el).toBe(jetons[0]);
      expect(anims.jouees).toHaveLength(2);
    } finally {
      anims.debrancher();
    }
  });

  test('mouvement réduit : la feuille paraît à l’arrivée et s’estompe', () => {
    const { rejouer } = monter({ prefersReducedMotion: true });
    rejouer();
    expect(screen.getByTestId('gl-page-arrachee')).toHaveClass('gl-page-arrachee--reduite');
    expect(css).toMatch(
      /\.gl-page-arrachee--reduite \{[^}]*animation: gl-page-estompe 1\.6s ease-out forwards;/,
    );
  });

  test('jamais au-dessus d’une question ouverte : elle attend qu’elle se ferme', () => {
    const question = glOverlayQueue.request('question');
    const { rejouer } = monter();
    rejouer();
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    act(() => glOverlayQueue.release(question));
    expect(screen.getByTestId('gl-page-arrachee')).toBeInTheDocument();
    // Une question qui arrive en plein vol passe devant : la feuille quitte l'écran.
    let seconde;
    act(() => {
      seconde = glOverlayQueue.request('question');
    });
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    act(() => glOverlayQueue.release(seconde));
    expect(screen.getByTestId('gl-page-arrachee')).toBeInTheDocument();
  });

  test('une question du plateau ouverte (bloquee) : la feuille attend', () => {
    const { rejouer } = monter({ bloquee: true });
    rejouer();
    expect(screen.queryByTestId('gl-page-arrachee')).toBeNull();
    rejouer({ bloquee: false });
    expect(screen.getByTestId('gl-page-arrachee')).toBeInTheDocument();
  });
});
