import { describe, test, expect, vi } from 'vitest';
import { lancerPaysage } from '../../src/gl/utils/glPaysageMoteur.js';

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

function lancer() {
  const ctx = { currentTime: 0, destination: { sortie: true } };
  const sources = [];
  const noeud = (n) => ({ ...n, connect: (vers) => (n.vers = vers), disconnect: vi.fn(), n });
  ctx.createGain = () => noeud({ gain: volume(ctx) });
  ctx.createBufferSource = () => {
    const s = noeud({});
    Object.assign(s, { start: vi.fn(), stop: vi.fn() });
    sources.push(s);
    return s;
  };
  const son = (cle, sEntend) => ({ cle, sEntend, gain: 0.8 });
  const paysage = { fond: { cle: 'vent', gain: 0.5 }, sons: [son('a', true), son('b', false)] };
  const moteur = lancerPaysage(ctx, paysage, new Map());
  /** Le volume entendu d'une source : le produit des volumes jusqu'à la sortie. */
  const entendu = (i) => {
    let v = 1;
    let vers = sources[i].n.vers;
    while (vers !== ctx.destination) {
      v *= vers.gain.entendu();
      vers = vers.n.vers;
    }
    return v;
  };
  return { ctx, moteur, sources, entendu, son };
}

describe('glPaysageMoteur', () => {
  test('un son du tour pendant l’arrivée ne la presse pas', () => {
    const { ctx, moteur, entendu } = lancer();
    expect(entendu(0)).toBe(0);
    moteur.niveau(1, 3);
    moteur.sousUnSon(0.5, 0.08);
    ctx.currentTime = 0.3;
    expect(entendu(0)).toBeCloseTo(0.5 * 0.1 * 0.5);
    ctx.currentTime = 1.5;
    moteur.sousUnSon(1, 0.6);
    ctx.currentTime = 3;
    expect(entendu(0)).toBeCloseTo(0.5);
  });

  test('un volume repris en pleine rampe part de là où il en est', () => {
    const { ctx, moteur, entendu } = lancer();
    moteur.niveau(1, 2);
    ctx.currentTime = 1;
    moteur.niveau(0.4, 0.6);
    expect(entendu(0)).toBeCloseTo(0.5 * 0.5);
    ctx.currentTime = 2;
    expect(entendu(0)).toBeCloseTo(0.5 * 0.4);
  });

  test('un son revient en six secondes ; le vivant se retient sans toucher au vent', () => {
    const { ctx, moteur, entendu, son } = lancer();
    moteur.niveau(1, 0.02);
    ctx.currentTime = 1;
    expect([entendu(1), entendu(2)]).toEqual([0.8, 0]);
    moteur.sons([son('a', false), son('b', true)]);
    ctx.currentTime = 4;
    expect(entendu(1)).toBeCloseTo(0.4);
    expect(entendu(2)).toBeCloseTo(0.4);
    ctx.currentTime = 7;
    expect(entendu(1)).toBeCloseTo(0);
    moteur.vivant(0.25, 0.8);
    ctx.currentTime = 8;
    expect(entendu(2)).toBeCloseTo(0.2);
    expect(entendu(0)).toBeCloseTo(0.5);
  });

  test('arrêter : en fondu, ou net quand on coupe le son', () => {
    for (const secondes of [undefined, 0.3]) {
      const { ctx, moteur, sources, entendu } = lancer();
      moteur.niveau(1, 0.02);
      ctx.currentTime = 10;
      moteur.arreter(secondes);
      const duree = secondes ?? 3;
      for (const s of sources) expect(s.stop.mock.calls[0][0]).toBeCloseTo(10 + duree + 0.05);
      ctx.currentTime = 10 + duree;
      expect(entendu(0)).toBeCloseTo(0);
    }
  });
});
