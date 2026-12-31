// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { useGLMascottesVivantes } from '../../src/gl/hooks/useGLMascottesVivantes.js';
import {
  GLMascottesVivantesProvider,
  useMascotteVivante,
  useVieDuPlateau,
} from '../../src/gl/context/GLMascottesVivantesContext.jsx';
import { ETATS_RESERVES, ID_OISEAU } from '../../src/gl/utils/glMascottesVivantes.js';

const ETATS = [
  ...['idle', 'talk', 'inspect', 'map_read', 'wave', 'sleep', 'dance', 'eat', 'scared', 'play'],
  ...['idle_back', 'idle_side', 'build', 'forage', 'campfire', 'examine', 'search', 'eureka'],
  ...['happy_jump', 'celebrate', 'treasure', 'dig'],
];
const COMPLET = {
  spriteCut: {
    stateFrames: Object.fromEntries(ETATS.map((e) => [e, { srcs: ['1', '2', '3', '4'], fps: 4 }])),
  },
};
const equipe = (id, extra = {}) => ({
  id,
  entree: COMPLET,
  peuple: id % 2 ? 'gnome' : 'unicorn',
  groupe: id,
  occupee: false,
  ...extra,
});
const BASE = {
  graine: 28,
  equipes: [equipe(1), equipe(2), equipe(3), equipe(4)],
  activeId: 2,
  oiseau: { entree: COMPLET, cle: 'a' },
  evenements: [],
};
const IDS = [1, 2, 3, 4, ID_OISEAU];

/** Le plateau et son moteur, comme `GLGameBoard` : la vie d'abord, les gestes ensuite. */
function useMoteur({ graine, ...props }) {
  const vie = useVieDuPlateau(graine);
  useGLMascottesVivantes({ vie, ...props });
  return vie;
}

/** Monte le hook et note chaque début et chaque fin de geste. */
function suivre(props = {}) {
  const vue = renderHook((p) => useMoteur(p), { initialProps: { ...BASE, ...props } });
  const journal = [];
  for (const id of IDS) {
    vue.result.current.magasin.abonner(id, () => {
      const etat = vue.result.current.magasin.geste(id);
      journal.push({ id, etat, t: Date.now() });
    });
  }
  const enCours = () => IDS.filter((id) => vue.result.current.magasin.geste(id));
  return {
    ...vue,
    journal,
    enCours,
    departs: () => journal.filter((g) => g.etat),
    changer: (p) => vue.rerender({ ...BASE, ...props, ...p }),
  };
}
const avancer = (ms) => act(() => vi.advanceTimersByTime(ms));

function cacherLOnglet(cache) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: cache });
  act(() => document.dispatchEvent(new Event('visibilitychange')));
}

describe('useGLMascottesVivantes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-30T10:00:03Z'));
  });
  afterEach(() => {
    delete document.hidden;
    vi.useRealTimers();
  });

  it('dix minutes de plateau : écart, deux gestes au plus, pas de répétition', () => {
    const s = suivre();
    let max = 0;
    for (let i = 0; i < 6000; i += 1) {
      avancer(100);
      max = Math.max(max, s.enCours().length);
    }
    expect(max).toBeLessThanOrEqual(2);
    const departs = s.departs();
    expect(departs.length).toBeGreaterThan(150);
    departs.forEach((d, i) => {
      if (i) expect(d.t - departs[i - 1].t).toBeGreaterThanOrEqual(1499);
      expect(ETATS_RESERVES).not.toContain(d.etat);
    });
    for (const id of IDS) {
      const siens = departs.filter((d) => d.id === id).map((d) => d.etat);
      siens.forEach((etat, i) => expect(etat).not.toBe(siens[i - 1]));
    }
  });

  it('une seule minuterie pour tout le plateau', () => {
    suivre();
    avancer(5000);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('un écran ouvert plus tard montre les mêmes gestes au même moment', () => {
    const a = suivre();
    avancer(47000);
    const b = suivre();
    const depuis = Date.now();
    avancer(120000);
    // Les gestes des vingt premières secondes peuvent dépendre de ce que l'autre écran jouait déjà.
    const apres = (s) => s.departs().filter((d) => d.t > depuis + 20000);
    expect(apres(b).length).toBeGreaterThan(20);
    expect(apres(b)).toEqual(apres(a));
  });

  it('mouvement réduit : rien, ni geste, ni réaction, ni minuterie', () => {
    const s = suivre({ arret: true });
    s.changer({ evenements: [{ id: 5, eventType: 'page_trouvee', teamId: 1 }] });
    avancer(60000);
    expect(s.journal).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('calme : le geste en cours s’achève vite, puis plus rien jusqu’à la fin de la question', () => {
    const s = suivre();
    while (!s.enCours().length) avancer(100);
    s.changer({ calme: true });
    avancer(800);
    expect(s.enCours()).toEqual([]);
    const avant = s.departs().length;
    avancer(90000);
    expect(s.departs()).toHaveLength(avant);
    s.changer({ calme: false });
    avancer(20000);
    expect(s.departs().length).toBeGreaterThan(avant);
  });

  it('une équipe en marche ne joue rien, et son geste ne reprend pas à l’arrivée', () => {
    const s = suivre();
    while (!s.enCours().some((id) => id !== ID_OISEAU)) avancer(100);
    const id = s.enCours().find((i) => i !== ID_OISEAU);
    const marche = (occupee) => ({
      equipes: BASE.equipes.map((e) => (e.id === id ? equipe(id, { occupee }) : e)),
    });
    s.changer(marche(true));
    avancer(20);
    expect(s.enCours()).not.toContain(id);
    const depuis = Date.now();
    avancer(60000);
    expect(s.departs().filter((d) => d.id === id && d.t > depuis)).toEqual([]);
    s.changer(marche(false));
    expect(s.enCours()).not.toContain(id);
  });

  it('l’oiseau : son vol et son verdict coupent son geste et le gardent au repos', () => {
    const s = suivre();
    while (!s.enCours().includes(ID_OISEAU)) avancer(100);
    s.changer({ oiseau: { entree: COMPLET, cle: 'b' } });
    avancer(20);
    expect(s.enCours()).not.toContain(ID_OISEAU);
    const depuis = Date.now();
    avancer(120000);
    const siens = s.departs().filter((d) => d.id === ID_OISEAU && d.t > depuis);
    expect(siens.length).toBeGreaterThan(3);
    expect(siens[0].t - depuis).toBeGreaterThanOrEqual(3900);
    expect(
      siens.every((d) => ['eat', 'idle_back', 'play', 'build', 'dance'].includes(d.etat)),
    ).toBe(true);
  });

  describe('réactions', () => {
    const page = { id: 9, eventType: 'page_trouvee', teamId: 3, payload: {} };

    it('au rechargement, rien n’est rejoué ; à l’évènement servi, une seule fois', () => {
      const s = suivre({ evenements: [page] });
      avancer(10);
      const reactions = () => s.departs().filter((d) => ETATS_RESERVES.includes(d.etat));
      avancer(30000);
      expect(reactions()).toEqual([]);
      const suite = [page, { ...page, id: 12, teamId: 1 }];
      s.changer({ evenements: suite });
      expect(reactions()).toHaveLength(1);
      expect(reactions()[0].id).toBe(1);
      s.changer({ evenements: [...suite] });
      avancer(30000);
      expect(reactions()).toHaveLength(1);
    });

    it('attend la fin de la question, et s’oublie si elle dure', () => {
      const s = suivre();
      const joies = () => s.departs().filter((d) => ETATS_RESERVES.includes(d.etat));
      s.changer({ calme: true, evenements: [page] });
      avancer(4000);
      expect(joies()).toEqual([]);
      s.changer({ calme: false, evenements: [page] });
      expect(joies()).toHaveLength(1);
      const suite = [page, { ...page, id: 20 }];
      s.changer({ calme: true, evenements: suite });
      avancer(15000);
      s.changer({ calme: false, evenements: suite });
      avancer(20000);
      expect(joies()).toHaveLength(1);
    });

    it('deux équipes réagissent l’une après l’autre, jamais plus de deux gestes à la fois', () => {
      const s = suivre();
      while (s.enCours().length < 2) avancer(50);
      s.changer({
        evenements: [page, { ...page, id: 10, teamId: 4 }, { ...page, id: 11, teamId: 1 }],
      });
      for (let i = 0; i < 80; i += 1) {
        expect(s.enCours().length).toBeLessThanOrEqual(2);
        avancer(100);
      }
      const joies = s.departs().filter((d) => ETATS_RESERVES.includes(d.etat));
      expect(joies.map((d) => d.id).sort()).toEqual([1, 3, 4]);
      joies.forEach((d, i) => i && expect(d.t - joies[i - 1].t).toBeGreaterThanOrEqual(1500));
    });
  });

  it('onglet caché : plus de minuterie ni de geste ; il reprend au retour', () => {
    const s = suivre();
    while (!s.enCours().length) avancer(100);
    cacherLOnglet(true);
    expect(s.enCours()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    cacherLOnglet(false);
    expect(s.enCours()).toEqual([]);
    const avant = s.departs().length;
    avancer(20000);
    expect(s.departs().length).toBeGreaterThan(avant);
  });

  it('un pack avec ses gestes réguliers garde les siens', () => {
    const maison = {
      ...COMPLET,
      customTriggers: [
        { key: 'amb', type: 'periodic', state: 'talk', durationMs: 1000, everyMs: 5000 },
      ],
    };
    const s = suivre({ equipes: [equipe(1, { entree: maison }), equipe(2)], activeId: null });
    avancer(120000);
    const siens = s.departs().filter((d) => d.id === 1);
    expect(siens.length).toBeGreaterThan(5);
    expect(new Set(siens.map((d) => d.etat))).toEqual(new Set(['talk']));
  });

  it('tout s’arrête au démontage', () => {
    const s = suivre();
    avancer(5000);
    s.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un geste ne redessine que son pion', () => {
    const rendus = { 1: 0, 2: 0, plateau: 0 };
    function Pion({ id }) {
      useMascotteVivante(id);
      rendus[id] += 1;
      return null;
    }
    let vie;
    function Plateau() {
      vie = useMoteur({ ...BASE, arret: true });
      rendus.plateau += 1;
      return (
        <GLMascottesVivantesProvider value={vie}>
          <Pion id={1} />
          <Pion id={2} />
        </GLMascottesVivantesProvider>
      );
    }
    render(<Plateau />);
    const avant = { ...rendus };
    act(() => vie.magasin.poser(1, 'wave'));
    expect(rendus).toEqual({ ...avant, 1: avant[1] + 1 });
  });
});
