import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

const imgMock = vi.fn(() => null);
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    img: (cle) => imgMock(cle) || original.GL_ASSET_PLACEHOLDER_URL,
    feuilletIllustration: () => null,
  };
});

import {
  GLMomentFort,
  MOMENT_BANDEAU_MS,
  MOMENT_FORT_MS,
  instantaneDuTour,
  momentsNouveaux,
} from '../../src/gl/components/tenir/GLMomentFort.jsx';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot ecrans-11, étape 1 — les quatre moments forts du tour, au tableau : un seul à la fois,
 * trois secondes au plus, jamais au-dessus d'une question, un bandeau de 2 s en mouvement
 * réduit, rien quand la table est éteinte, la scène du camp en parchemin sans image, aucune
 * bourse.
 */

const carnet = (tenues = []) => ({
  pages: [
    { zoneKey: 'z1', etat: tenues.includes('z1') ? 'tenue' : 'trouvee', titre: 'Le baobab' },
    { zoneKey: 'z2', etat: tenues.includes('z2') ? 'tenue' : 'endormie' },
  ],
});
const teams = [
  { id: 1, name: 'Les Racines', type: 'gnome', powerPoints: 7 },
  { id: 2, name: 'Les Lucioles', type: 'unicorn', powerPoints: 4 },
];

function setReducedMotion(reduit) {
  window.matchMedia = vi.fn(() => ({
    matches: reduit,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
}

function monter(props = {}) {
  const queue = createGlOverlayQueue();
  const base = {
    round: { number: 2, phase: 'jeu' },
    voile: 3,
    carnet: carnet(),
    auCamp: false,
    teams,
    queue,
  };
  const vue = render(<GLMomentFort {...base} {...props} />);
  return {
    queue,
    rerender: (next) => vue.rerender(<GLMomentFort {...base} {...props} {...next} />),
  };
}

describe('momentsNouveaux (pur)', () => {
  const s = (o) => instantaneDuTour({ round: { number: 2, phase: 'jeu' }, voile: 3, ...o });

  test('la première lecture ne fait aucun moment', () => {
    expect(momentsNouveaux(null, s({}))).toEqual([]);
    expect(instantaneDuTour({ pret: false })).toBeNull();
  });

  test('chaque moment se déduit de son champ', () => {
    expect(momentsNouveaux(s({}), s({ round: { number: 3, phase: 'ouverture' } }))).toEqual([
      { type: 'tour', numero: 3 },
    ]);
    expect(momentsNouveaux(s({}), s({ voile: 4 }))).toEqual([{ type: 'voile' }]);
    // Le premier pas du voile (hors du chemin → première case) compte aussi.
    expect(momentsNouveaux(s({ voile: -1 }), s({ voile: 0 }))).toEqual([{ type: 'voile' }]);
    const page = momentsNouveaux(s({ carnet: carnet() }), s({ carnet: carnet(['z1']) }));
    expect(page).toEqual([{ type: 'page', zoneKey: 'z1', titre: 'Le baobab', feuilletCode: null }]);
    expect(momentsNouveaux(s({}), s({ auCamp: true }))).toEqual([{ type: 'camp', equipes: null }]);
    // Le camp se lit surtout à l'arrivée d'une équipe (la projection se ferme à la fin).
    const equipes = (ids) => ids.map((id) => ({ id, auCamp: true }));
    expect(
      momentsNouveaux(
        s({ equipesDuTour: [{ id: 1 }, { id: 2 }] }),
        s({ equipesDuTour: [...equipes([2]), { id: 1 }] }),
      ),
    ).toEqual([{ type: 'camp', equipes: [2] }]);
    expect(
      momentsNouveaux(s({ equipesDuTour: equipes([2]) }), s({ equipesDuTour: equipes([2]) })),
    ).toEqual([]);
    // Tour pas encore lu : pas de camp au premier chargement des équipes.
    expect(momentsNouveaux(s({}), s({ equipesDuTour: equipes([1, 2]) }))).toEqual([]);
  });

  test('un carnet lu pour la première fois ne fait pas tenir ses pages', () => {
    expect(momentsNouveaux(s({ carnet: null }), s({ carnet: carnet(['z1']) }))).toEqual([]);
  });

  test('un tour qui recule, un tour clos ou un voile qui recule ne font rien', () => {
    expect(momentsNouveaux(s({}), s({ round: { number: 1, phase: 'jeu' } }))).toEqual([]);
    expect(momentsNouveaux(s({}), s({ round: { number: 3, phase: 'clos' } }))).toEqual([]);
    expect(momentsNouveaux(s({}), s({ voile: 2 }))).toEqual([]);
  });
});

describe('GLMomentFort', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setReducedMotion(false);
    imgMock.mockReset();
    imgMock.mockImplementation(() => null);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('le tour s’ouvre : « Tour {n} », trois secondes au plus, puis rien', () => {
    const { rerender } = monter();
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    rerender({ round: { number: 3, phase: 'ouverture' } });
    const moment = screen.getByTestId('gl-moment-fort');
    expect(moment).toHaveAttribute('data-moment', 'tour');
    expect(Number(moment.getAttribute('data-duree'))).toBeLessThanOrEqual(3000);
    expect(moment).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Tour 3')).toBeTruthy();
    act(() => vi.advanceTimersByTime(MOMENT_FORT_MS));
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  test('deux moments demandés : un seul à la fois, le second à la fermeture du premier', () => {
    const { rerender } = monter();
    rerender({ round: { number: 3, phase: 'ouverture' }, voile: 4 });
    expect(screen.getAllByTestId('gl-moment-fort')).toHaveLength(1);
    expect(screen.getByTestId('gl-moment-fort')).toHaveAttribute('data-moment', 'tour');
    act(() => vi.advanceTimersByTime(MOMENT_FORT_MS));
    expect(screen.getAllByTestId('gl-moment-fort')).toHaveLength(1);
    expect(screen.getByTestId('gl-moment-fort')).toHaveAttribute('data-moment', 'voile');
    // Le voile avance : rien que le nom de la phase.
    expect(screen.getByTestId('gl-moment-fort').textContent).toBe('Le voile avance');
    act(() => vi.advanceTimersByTime(MOMENT_FORT_MS));
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  test('mouvement réduit : un bandeau immobile de 2 s', () => {
    setReducedMotion(true);
    const { rerender } = monter();
    rerender({ round: { number: 3, phase: 'ouverture' } });
    const moment = screen.getByTestId('gl-moment-fort');
    expect(moment).toHaveClass('is-reduit');
    expect(moment).toHaveAttribute('data-duree', String(MOMENT_BANDEAU_MS));
    act(() => vi.advanceTimersByTime(MOMENT_BANDEAU_MS));
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  test('jamais au-dessus d’une question ouverte', () => {
    const { rerender } = monter({ questionOuverte: true });
    rerender({ round: { number: 3, phase: 'ouverture' }, questionOuverte: true });
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    // La question se referme : le moment né pendant elle est oublié.
    rerender({ round: { number: 3, phase: 'ouverture' }, questionOuverte: false });
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    // Un moment en cours se ferme quand une question s'ouvre.
    rerender({ round: { number: 4, phase: 'ouverture' }, questionOuverte: false });
    expect(screen.getByTestId('gl-moment-fort')).toBeTruthy();
    rerender({ round: { number: 4, phase: 'ouverture' }, questionOuverte: true });
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  test('une question dans la file des surcouches : le moment attend, puis est oublié', () => {
    const { rerender, queue } = monter();
    const id = queue.request('question');
    rerender({ round: { number: 3, phase: 'ouverture' } });
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    act(() => vi.advanceTimersByTime(10000));
    act(() => queue.release(id));
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
  });

  test('interrupteur de la table coupé : rien', () => {
    const { rerender, queue } = monter({ active: false });
    rerender({ round: { number: 3, phase: 'ouverture' }, voile: 4, auCamp: false });
    expect(screen.queryByTestId('gl-moment-fort')).toBeNull();
    expect(queue.activeKind()).toBeNull();
  });

  test('une page tient : sans vignette, le titre sur parchemin, et deux fils', () => {
    const { rerender } = monter();
    rerender({ carnet: carnet(['z1']) });
    expect(screen.getByTestId('gl-moment-fort')).toHaveAttribute('data-moment', 'page');
    expect(screen.getByTestId('gl-moment-fort-titre-page').textContent).toBe('Le baobab');
    expect(screen.queryByTestId('gl-moment-fort-vignette')).toBeNull();
    const fils = screen.getByTestId('gl-moment-fort-fils');
    expect(fils.querySelector('.gl-moment-fort__fil--licornes')).not.toBeNull();
    expect(fils.querySelector('.gl-moment-fort__fil--gnomes')).not.toBeNull();
  });

  test('le camp : clé de scène absente → fond parchemin ; présente → la scène ; aucune bourse', () => {
    const { rerender } = monter({ monde: { biome: 'savane', saison: null, nuit: false } });
    rerender({ auCamp: true });
    const camp = screen.getByTestId('gl-moment-fort-camp');
    expect(camp).toHaveAttribute('data-scene', 'parchemin');
    const moment = screen.getByTestId('gl-moment-fort');
    expect(moment.textContent).not.toMatch(/💎|gemme|\b[47]\b/);
    expect(moment.querySelector('.gl-tenir-bourse')).toBeNull();
    expect(findForbiddenString(moment.textContent)).toBeNull();
  });

  test('le camp à l’arrivée d’une équipe : ses figurines autour du feu', () => {
    const { rerender } = monter({ equipesDuTour: [{ id: 1 }, { id: 2 }] });
    rerender({ equipesDuTour: [{ id: 1, auCamp: true }, { id: 2 }] });
    const camp = screen.getByTestId('gl-moment-fort-camp');
    expect(camp.querySelectorAll('.gl-moment-fort__figurine')).toHaveLength(1);
  });

  test('le camp avec la scène du monde', () => {
    imgMock.mockImplementation((cle) =>
      cle === 'joie_savane_balade-matriarche-suricates' ? '/uploads/savane.webp' : null,
    );
    const { rerender } = monter({ monde: { biome: 'savane', saison: null, nuit: false } });
    rerender({ auCamp: true });
    expect(screen.getByTestId('gl-moment-fort-camp')).toHaveAttribute('data-scene', 'image');
  });

  test('forêt caducifoliée : la pluie de feuilles', () => {
    imgMock.mockImplementation((cle) =>
      cle === 'joie_foret_pluie-de-feuilles_avec-licorne' ? '/uploads/automne.webp' : null,
    );
    const { rerender } = monter({
      monde: { biome: 'foret_caducifoliee', saison: null, nuit: false },
    });
    rerender({ auCamp: true });
    expect(screen.getByTestId('gl-moment-fort-camp')).toHaveAttribute('data-scene', 'image');
  });
});
