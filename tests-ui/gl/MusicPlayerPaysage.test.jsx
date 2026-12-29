import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

/**
 * Pilote du paysage sonore : pendant le jeu, les sons de la nature prennent la place de la
 * musique ; s'ils ne peuvent pas jouer, la musique reste.
 */

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
}));
vi.mock('../../src/gl/assets/pistes.js', () => ({
  plateauPistes: () => [{ url: '/uploads/foret.mp3', loop: true, gain: 0.7 }],
}));

// Un son du tour, annoncé sans être joué.
const ecouteurs = vi.hoisted(() => new Set());
vi.mock('../../src/gl/utils/glVoyageurSounds.js', async (importOriginal) => ({
  ...(await importOriginal()),
  abonnerSonsDuTour: (fn) => {
    ecouteurs.add(fn);
    return () => ecouteurs.delete(fn);
  },
}));
const annoncer = () => ecouteurs.forEach((fn) => fn({ surface: 'projection', dureeMs: 900 }));

import { MusicPlayer, GL_PROJECTION_SON_KEY } from '../../src/gl/components/MusicPlayer.jsx';
import { paysageDuMoment } from '../../src/gl/utils/glPaysageSonore.js';
import { GL_PAYSAGE_RETENUE } from '../../src/gl/hooks/useGlPaysageSonore.js';
import { resetGlAudioContext } from '../../src/gl/utils/glVoyageurSounds.js';

const trace = { gains: [], sources: [], etat: 'running', ecoutes: new Set() };
/** Un volume qui prend tout de suite la valeur visée. */
const param = (value) => ({
  value,
  cancelScheduledValues() {},
  setValueAtTime() {},
  linearRampToValueAtTime(v) {
    this.value = v;
  },
});
class FauxContexte {
  constructor() {
    this.currentTime = 0;
    this.destination = {};
  }
  get state() {
    return trace.etat;
  }
  resume() {
    return Promise.resolve();
  }
  addEventListener(_nom, fn) {
    trace.ecoutes.add(fn);
  }
  removeEventListener(_nom, fn) {
    trace.ecoutes.delete(fn);
  }
  createGain() {
    const g = { gain: param(1), connect: vi.fn(), disconnect: vi.fn() };
    trace.gains.push(g);
    return g;
  }
  createBufferSource() {
    const s = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    trace.sources.push(s);
    return s;
  }
  decodeAudioData(donnees) {
    return Promise.resolve({ donnees });
  }
}

const lecteurs = [];
class FauxAudio {
  constructor() {
    this.src = '';
    this.volume = 0;
    this.play = vi.fn(() => Promise.resolve());
    this.pause = vi.fn();
    this.load = vi.fn();
    lecteurs.push(this);
  }
  addEventListener() {}
  removeAttribute(nom) {
    if (nom === 'src') this.src = '';
  }
}

const foret = (tenues = 0, voile = -1) =>
  paysageDuMoment({
    biomeSlug: 'foret_caducifoliee',
    markers: [1, 2, 3, 4].map((id) => ({
      id,
      order_index: id,
      sous_biome_slug: 'foret_caducifoliee',
    })),
    voile,
    tenues,
  });
const lecteur = (props) => (
  <MusicPlayer plateauNumber={3} biomeSlug="foret_caducifoliee" paysage={foret()} {...props} />
);
const etat = () => screen.getByTestId('gl-plateau-music').getAttribute('data-paysage');
const musique = () => lecteurs.some((l) => l.src);
/** Volumes, dans l'ordre de branchement : ensemble, vivants, place (sous un son), vent, les quatre sons. */
const volumes = () => trace.gains.map((g) => g.gain.value);

describe('MusicPlayer : le paysage sonore', () => {
  let reponse;
  beforeEach(() => {
    Object.assign(trace, { gains: [], sources: [], etat: 'running', ecoutes: new Set() });
    lecteurs.length = 0;
    resetGlAudioContext();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    reponse = () => Promise.resolve({ ok: true, arrayBuffer: () => new ArrayBuffer(8) });
    vi.stubGlobal('Audio', FauxAudio);
    vi.stubGlobal('AudioContext', FauxContexte);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => reponse()),
    );
    // Les fondus de la musique finissent tout de suite.
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 10000));
    vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(() => cb((t += 10000)), 0));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetGlAudioContext();
    localStorage.clear();
  });

  test('à l’ouverture, la musique ; pendant le jeu, la forêt ; à la clôture, la musique', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: false }));
    await waitFor(() => expect(musique()).toBe(true));
    expect(etat()).toBe('');
    rerender(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    await waitFor(() => expect(musique()).toBe(false));
    expect(trace.sources).toHaveLength(5);
    expect(trace.sources.every((s) => s.loop)).toBe(true);
    rerender(lecteur({ paysageSEntend: false }));
    await waitFor(() => expect(musique()).toBe(true));
    expect(etat()).toBe('');
    expect(trace.sources.every((s) => s.stop.mock.calls.length === 1)).toBe(true);
  });

  test('un son se tait, puis une page tenue le ramène, sans relancer les autres', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    const pleins = volumes().slice(4);
    expect(pleins.every((v) => v > 0)).toBe(true);
    rerender(lecteur({ paysageSEntend: true, paysage: foret(0, 1) }));
    expect(volumes().slice(4)).toEqual([0, 0, pleins[2], pleins[3]]);
    expect(volumes()[3]).toBeGreaterThan(0);
    rerender(lecteur({ paysageSEntend: true, paysage: foret(1, 1) }));
    expect(volumes().slice(4)).toEqual([0, ...pleins.slice(1)]);
    expect(trace.sources).toHaveLength(5);
  });

  test('un fichier manque, ou le contexte attend un geste : la musique reste', async () => {
    reponse = () => Promise.resolve({ ok: false, status: 404 });
    const { unmount } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(musique()).toBe(true));
    await act(async () => {});
    expect(etat()).toBe('');
    unmount();

    reponse = () => Promise.resolve({ ok: true, arrayBuffer: () => new ArrayBuffer(8) });
    trace.etat = 'suspended';
    render(lecteur({ paysageSEntend: true }));
    await act(async () => {});
    expect(etat()).toBe('');
    trace.etat = 'running';
    act(() => trace.ecoutes.forEach((fn) => fn()));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
  });

  test('la caravane change de milieu : celui d’avant joue jusqu’à ce que le nouveau soit prêt', async () => {
    const lande = paysageDuMoment({ biomeSlug: 'landes' });
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    await waitFor(() => expect(musique()).toBe(false));
    let livrer;
    const attente = new Promise((resolve) => (livrer = resolve));
    reponse = () => attente;
    rerender(lecteur({ paysageSEntend: true, paysage: lande }));
    await act(async () => {});
    expect(trace.sources).toHaveLength(5);
    expect(trace.sources.some((s) => s.stop.mock.calls.length)).toBe(false);
    expect(musique()).toBe(false);
    await act(async () => livrer({ ok: true, arrayBuffer: () => new ArrayBuffer(8) }));
    await waitFor(() => expect(trace.sources).toHaveLength(10));
    expect(trace.sources.slice(0, 5).every((s) => s.stop.mock.calls.length === 1)).toBe(true);
    expect(musique()).toBe(false);
    expect(etat()).toBe('landes');
  });

  test('le nouveau milieu ne se charge pas : la musique, pas les sons du milieu d’avant', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    reponse = () => Promise.resolve({ ok: false, status: 404 });
    rerender(lecteur({ paysageSEntend: true, paysage: paysageDuMoment({ biomeSlug: 'savane' }) }));
    await waitFor(() => expect(etat()).toBe(''));
    await waitFor(() => expect(musique()).toBe(true));
    expect(trace.sources.every((s) => s.stop.mock.calls.length === 1)).toBe(true);
  });

  test('une question montrée baisse tout ; le voile qui avance retient le vivant, pas le vent', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    expect(volumes()[0]).toBe(1);
    rerender(lecteur({ paysageSEntend: true, attenue: true }));
    expect(volumes()[0]).toBeCloseTo(0.4);
    rerender(lecteur({ paysageSEntend: true }));
    vi.useFakeTimers();
    rerender(lecteur({ paysageSEntend: true, palir: 1 }));
    expect(volumes()[1]).toBe(GL_PAYSAGE_RETENUE.volume);
    expect(volumes()[0]).toBe(1);
    act(() => vi.advanceTimersByTime(5000));
    expect(volumes()[1]).toBe(1);
  });

  test('un son du tour la baisse, sauf pendant une question ; « Couper le son » la coupe net', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    rerender(lecteur({ paysageSEntend: true, attenue: true }));
    act(() => annoncer());
    expect(volumes()[2]).toBe(1);
    rerender(lecteur({ paysageSEntend: true }));
    act(() => annoncer());
    expect([volumes()[0], volumes()[2]]).toEqual([1, 0.5]);
    fireEvent.click(screen.getByRole('button', { name: 'Couper le son' }));
    await waitFor(() => expect(etat()).toBe(''));
    expect(trace.sources.slice(0, 5).every((s) => s.stop.mock.calls[0][0] < 1)).toBe(true);
  });

  test('curseur « Nature » : à zéro, la musique revient et l’écran est prévenu', async () => {
    const onNature = vi.fn();
    render(lecteur({ paysageSEntend: true, onNature }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Nature' }), { target: { value: '0' } });
    await waitFor(() => expect(musique()).toBe(true));
    expect(etat()).toBe('');
    expect(onNature).toHaveBeenLastCalledWith(false);
  });

  test('au camp, la forêt joue sur la musique, qui baisse', async () => {
    render(lecteur({ paysageSEntend: true, auCamp: true }));
    await waitFor(() => expect(etat()).toBe('foret_caducifoliee'));
    await waitFor(() => expect(lecteurs.find((l) => l.src)?.volume).toBeCloseTo(0.7 * 0.4));
  });

  test('un milieu sans paysage : aucun curseur « Nature »', async () => {
    render(lecteur({ paysage: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    expect(screen.queryByRole('slider', { name: 'Nature' })).toBeNull();
    expect(screen.getAllByRole('slider')).toHaveLength(2);
  });
});
