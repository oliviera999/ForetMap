import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  GL_PAYSAGE_ENTREE_S,
  GL_PAYSAGE_PASSAGE,
  GL_PAYSAGE_PAUSE_S,
  GL_PAYSAGE_REPORT_S,
  GL_PAYSAGE_RETOUR_S,
  lancerPaysage,
} from '../../src/gl/utils/glPaysageMoteur.js';

/** Un volume qui suit ses rampes dans le temps, sans les refléter dans `value`. */
function volume(ctx) {
  let pose = { v: 1, t: 0 };
  let rampe = null;
  return {
    set value(v) {
      pose = { v, t: 0 };
    },
    get value() {
      return NaN;
    },
    cancelScheduledValues: () => (rampe = null),
    setValueAtTime: (v, t) => (pose = { v, t }),
    linearRampToValueAtTime: (v, t) => (rampe = { v, t }),
    entendu() {
      if (!rampe) return pose.v;
      const part = Math.min(1, (ctx.currentTime - pose.t) / (rampe.t - pose.t));
      return pose.v + (rampe.v - pose.v) * part;
    },
  };
}

const SONS = [
  ['a', true],
  ['b', true],
  ['c', false],
];

/** Un paysage lancé, dont l'horloge audio suit les minuteurs. `hasard` : 0, la pause la plus courte. */
function lancer({ sons = SONS, ...options } = {}) {
  const ctx = { currentTime: 0, destination: { sortie: true } };
  const sources = [];
  const noeud = (n) => ({ ...n, connect: (vers) => (n.vers = vers), disconnect: vi.fn(), n });
  ctx.createGain = () => noeud({ gain: volume(ctx) });
  ctx.createBufferSource = () => {
    const s = noeud({});
    Object.assign(s, { start: vi.fn(), stop: vi.fn(), debut: ctx.currentTime });
    sources.push(s);
    return s;
  };
  const son = (cle, sEntend) => ({ cle, sEntend, gain: 0.8, passage: { debut: 4, fin: 10 } });
  const liste = (etats) => etats.map(([cle, sEntend]) => son(cle, sEntend));
  const paysage = {
    fond: { cle: 'vent', gain: 0.5, boucle: { debut: 0.5, fin: 20.5 } },
    sons: liste(sons),
  };
  const tampons = new Map(['vent', 'a', 'b', 'c'].map((cle) => [cle, cle]));
  const onPassage = vi.fn();
  const moteur = lancerPaysage(ctx, paysage, tampons, { onPassage, hasard: () => 0, ...options });
  const avancer = (secondes) => {
    for (let i = 0; i < Math.round(secondes * 10); i += 1) {
      ctx.currentTime += 0.1;
      vi.advanceTimersByTime(100);
    }
  };
  /** Le volume entendu d'une source : le produit des volumes jusqu'à la sortie. */
  const entendu = (source) => {
    let v = 1;
    let vers = source.n.vers;
    while (vers !== ctx.destination) {
      v *= vers.gain.entendu();
      vers = vers.n.vers;
    }
    return v;
  };
  const joues = () => sources.map((s) => s.buffer);
  return { ctx, moteur, sources, entendu, liste, avancer, joues, onPassage };
}

const { ventAvant, depart, ventApres } = GL_PAYSAGE_PASSAGE;
/** De la montée du vent à sa retombée, pour un animal de six secondes. */
const DUREE = ventAvant + 6 + depart + ventApres;

describe('glPaysageMoteur', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('de temps à autre : un seul animal à la fois, et de longues pauses', () => {
    const { sources, avancer, joues, onPassage } = lancer();
    avancer(GL_PAYSAGE_ENTREE_S - 1);
    expect(sources).toHaveLength(0);
    avancer(20 * 60);
    // `c` s'est tu : les deux autres alternent, chacun avec son souffle de vent.
    expect(joues().slice(0, 6)).toEqual(['vent', 'a', 'vent', 'b', 'vent', 'a']);
    const animaux = sources.filter((s) => s.buffer !== 'vent');
    for (let i = 1; i < animaux.length; i += 1) {
      expect(animaux[i].debut - animaux[i - 1].debut).toBeGreaterThanOrEqual(
        GL_PAYSAGE_PAUSE_S.min,
      );
    }
    expect(animaux.length).toBeLessThanOrEqual(10);
    expect(animaux.every((s) => !s.loop && s.start.mock.calls[0][1] === 4)).toBe(true);
    expect(onPassage.mock.calls.slice(0, 4).flat()).toEqual([true, false, true, false]);
  });

  test('la pause change d’une fois à l’autre ; ce n’est pas toujours le même qui commence', () => {
    const { sources, avancer, joues } = lancer({ hasard: () => 0.5 });
    avancer(GL_PAYSAGE_ENTREE_S + DUREE + 1);
    expect(joues()).toEqual(['vent', 'b']);
    avancer(GL_PAYSAGE_PAUSE_S.min + 10);
    expect(sources).toHaveLength(2);
    avancer((GL_PAYSAGE_PAUSE_S.max - GL_PAYSAGE_PAUSE_S.min) / 2);
    expect(sources.length).toBeGreaterThan(2);
  });

  test('un passage : le vent se lève, l’animal, puis plus rien', () => {
    const { moteur, sources, entendu, avancer } = lancer();
    moteur.niveau(1, 3);
    avancer(GL_PAYSAGE_ENTREE_S + 0.1);
    avancer(ventAvant + 1);
    const [vent, animal] = sources;
    expect(entendu(vent)).toBeCloseTo(0.5);
    expect(entendu(animal)).toBeCloseTo(0.8);
    moteur.vivant(0.25, 0.8);
    avancer(1);
    expect(entendu(animal)).toBeCloseTo(0.2);
    expect(entendu(vent)).toBeCloseTo(0.5);
    avancer(DUREE);
    expect(entendu(vent)).toBeCloseTo(0);
    expect(entendu(animal)).toBeCloseTo(0);
    expect(sources.every((s) => s.stop.mock.calls.length === 1)).toBe(true);
  });

  test('une question montrée : le passage attend', () => {
    let question = true;
    const { sources, avancer } = lancer({ peutPasser: () => !question });
    avancer(GL_PAYSAGE_ENTREE_S + 120);
    expect(sources).toHaveLength(0);
    question = false;
    avancer(GL_PAYSAGE_REPORT_S + ventAvant + 1);
    expect(sources).toHaveLength(2);
  });

  test('un son ramené par une page passe le prochain, sans coller au passage d’avant', () => {
    const { moteur, avancer, joues, sources, liste } = lancer();
    avancer(GL_PAYSAGE_ENTREE_S + DUREE + 1);
    expect(joues()).toEqual(['vent', 'a']);
    moteur.sons(liste([['c', true]]));
    avancer(GL_PAYSAGE_RETOUR_S.ecart - 5);
    expect(sources).toHaveLength(2);
    avancer(10);
    expect(joues()).toEqual(['vent', 'a', 'vent', 'c']);
  });

  test('ramené puis tu de nouveau : personne ne passe plus tôt', () => {
    const { moteur, avancer, sources, liste } = lancer();
    avancer(GL_PAYSAGE_ENTREE_S + DUREE + 1);
    moteur.sons(liste([['c', true]]));
    avancer(5);
    moteur.sons(liste([['c', false]]));
    avancer(GL_PAYSAGE_PAUSE_S.min - 10);
    expect(sources).toHaveLength(2);
    avancer(10);
    expect(sources.length).toBeGreaterThan(2);
  });

  test('une question s’ouvre pendant que le vent se lève : l’animal attend', () => {
    let question = false;
    const { avancer, joues, onPassage } = lancer({ peutPasser: () => !question });
    avancer(GL_PAYSAGE_ENTREE_S + 1);
    question = true;
    avancer(60);
    expect(joues()).toEqual(['vent']);
    expect(onPassage).toHaveBeenLastCalledWith(false);
    question = false;
    avancer(GL_PAYSAGE_REPORT_S + ventAvant + 1);
    expect(joues()).toEqual(['vent', 'vent', 'a']);
  });

  test('un nouveau tour ou un nouveau milieu n’enchaîne pas deux animaux', () => {
    const { sources, avancer } = lancer({ memoire: { fin: -10 } });
    avancer(GL_PAYSAGE_PAUSE_S.min - 12);
    expect(sources).toHaveLength(0);
    avancer(5);
    expect(sources.length).toBeGreaterThan(0);
  });

  test('le voile le fait taire pendant qu’il s’en va : son fondu va au bout', () => {
    const { moteur, avancer, sources, entendu, liste } = lancer();
    moteur.niveau(1, 0.02);
    avancer(GL_PAYSAGE_ENTREE_S + ventAvant + 6 + 0.5);
    moteur.sons(liste([['a', false]]));
    avancer(depart);
    expect(entendu(sources[1])).toBeCloseTo(0);
  });

  test('l’animal se tait pendant son passage ; tous tus, le vent passe seul', () => {
    const { moteur, avancer, joues, sources, entendu, liste } = lancer();
    moteur.niveau(1, 0.02);
    avancer(GL_PAYSAGE_ENTREE_S + ventAvant + 1);
    moteur.sons(
      liste([
        ['a', false],
        ['b', false],
      ]),
    );
    avancer(3);
    expect(entendu(sources[1])).toBeCloseTo(0.4, 1);
    avancer(DUREE + GL_PAYSAGE_PAUSE_S.min + 10);
    expect(joues()).toEqual(['vent', 'a', 'vent']);
  });

  test('un son du tour pendant l’arrivée ne la presse pas ; un volume repart de là où il est', () => {
    const { ctx, moteur, entendu, avancer, sources } = lancer();
    avancer(GL_PAYSAGE_ENTREE_S + ventAvant + 1);
    const vent = sources[0];
    const t = ctx.currentTime;
    moteur.niveau(1, 3);
    moteur.sousUnSon(0.5, 0.08);
    ctx.currentTime = t + 0.3;
    expect(entendu(vent)).toBeCloseTo(0.5 * 0.1 * 0.5);
    ctx.currentTime = t + 1.5;
    moteur.sousUnSon(1, 0.02);
    moteur.niveau(0.4, 0.6);
    ctx.currentTime = t + 1.55;
    expect(entendu(vent)).toBeGreaterThan(0.2);
    ctx.currentTime = t + 3;
    expect(entendu(vent)).toBeCloseTo(0.5 * 0.4);
  });

  test('arrêter : en fondu, ou net quand on coupe le son ; plus aucun passage ensuite', () => {
    for (const secondes of [undefined, 0.3]) {
      const { ctx, moteur, sources, entendu, avancer, onPassage } = lancer();
      moteur.niveau(1, 0.02);
      avancer(GL_PAYSAGE_ENTREE_S + ventAvant + 1);
      const t = ctx.currentTime;
      moteur.arreter(secondes);
      const duree = secondes ?? 3;
      for (const s of sources) expect(s.stop.mock.calls[0][0]).toBeCloseTo(t + duree + 0.05);
      expect(onPassage).toHaveBeenLastCalledWith(false);
      avancer(duree + 0.1);
      expect(entendu(sources[0])).toBeCloseTo(0);
      avancer(600);
      expect(sources).toHaveLength(2);
    }
  });
});
