import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

/**
 * Le paysage sonore : pendant le jeu, un animal du milieu passe de temps à autre. La musique ne
 * s'arrête jamais pour lui, elle baisse un peu.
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
import {
  GL_PAYSAGE_DISCRETION,
  GL_PAYSAGE_RETENUE,
} from '../../src/gl/hooks/useGlPaysageSonore.js';
import { GL_MUSIQUE_SOUS_LA_NATURE } from '../../src/gl/hooks/useGLPlateauMusic.js';
import {
  GL_PAYSAGE_ENTREE_S,
  GL_PAYSAGE_PASSAGE,
  GL_PAYSAGE_PAUSE_S,
  GL_PAYSAGE_REPORT_S,
} from '../../src/gl/utils/glPaysageMoteur.js';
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
const passage = () => screen.getByTestId('gl-plateau-music').getAttribute('data-passage');
const musique = () => lecteurs.some((l) => l.src);
const volumeMusique = () => lecteurs.find((l) => l.src)?.volume;
const pret = (milieu = 'foret_caducifoliee') => waitFor(() => expect(etat()).toBe(milieu));
const passer = (secondes) => act(() => vi.advanceTimersByTimeAsync(secondes * 1000));
/** Jusqu'au milieu du premier passage : le vent et l'animal s'entendent. */
const jusquAuPassage = () => passer(GL_PAYSAGE_ENTREE_S + GL_PAYSAGE_PASSAGE.ventAvant + 0.5);
/** Volumes, dans l'ordre de branchement : ensemble, vivants, place (sous un son), vent, l'animal. */
const volumes = () => trace.gains.map((g) => g.gain.value);

describe('MusicPlayer : le paysage sonore', () => {
  let reponse;
  beforeEach(() => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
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

  test('la musique ne s’arrête jamais ; un animal passe, elle baisse un peu, puis remonte', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: false }));
    await waitFor(() => expect(volumeMusique()).toBeCloseTo(0.7));
    expect(etat()).toBe('');
    rerender(lecteur({ paysageSEntend: true }));
    await pret();
    expect(trace.sources).toHaveLength(0);
    expect([musique(), passage()]).toEqual([true, 'false']);
    await jusquAuPassage();
    expect(trace.sources).toHaveLength(2);
    expect(passage()).toBe('true');
    const sousLaNature = 0.7 * GL_MUSIQUE_SOUS_LA_NATURE.volume;
    await waitFor(() => expect(volumeMusique()).toBeCloseTo(sousLaNature));
    await passer(20);
    expect(passage()).toBe('false');
    await waitFor(() => expect(volumeMusique()).toBeCloseTo(0.7));
    rerender(lecteur({ paysageSEntend: false }));
    await waitFor(() => expect(etat()).toBe(''));
    await passer(600);
    expect(trace.sources).toHaveLength(2);
    expect(musique()).toBe(true);
  });

  test('un fichier manque, ou le contexte attend un geste : la musique seule', async () => {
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
    await pret();
  });

  test('la caravane change de milieu : celui d’avant reste jusqu’à ce que le nouveau soit prêt', async () => {
    const lande = paysageDuMoment({ biomeSlug: 'landes' });
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await pret();
    await jusquAuPassage();
    let livrer;
    const attente = new Promise((resolve) => (livrer = resolve));
    reponse = () => attente;
    rerender(lecteur({ paysageSEntend: true, paysage: lande }));
    await act(async () => {});
    expect(trace.sources.some((s) => s.stop.mock.calls.length)).toBe(false);
    await act(async () => livrer({ ok: true, arrayBuffer: () => new ArrayBuffer(8) }));
    await waitFor(() => expect(trace.sources.every((s) => s.stop.mock.calls.length)).toBe(true));
    expect([etat(), passage(), trace.sources.length]).toEqual(['landes', 'false', 2]);
    // Un animal vient de passer : le nouveau milieu attend son tour, lui aussi.
    await passer(GL_PAYSAGE_PAUSE_S.min + GL_PAYSAGE_PASSAGE.ventAvant + 0.5);
    expect(trace.sources).toHaveLength(4);
    expect(musique()).toBe(true);
  });

  test('le nouveau milieu ne se charge pas : la musique, pas les sons du milieu d’avant', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await pret();
    reponse = () => Promise.resolve({ ok: false, status: 404 });
    rerender(lecteur({ paysageSEntend: true, paysage: paysageDuMoment({ biomeSlug: 'savane' }) }));
    await waitFor(() => expect(etat()).toBe(''));
    await jusquAuPassage();
    expect(trace.sources).toHaveLength(0);
    expect(musique()).toBe(true);
  });

  test('pendant une question, aucun passage ne commence ; celui qui joue baisse', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true, attenue: true }));
    await pret();
    await jusquAuPassage();
    expect(trace.sources).toHaveLength(0);
    rerender(lecteur({ paysageSEntend: true }));
    await passer(GL_PAYSAGE_REPORT_S + GL_PAYSAGE_PASSAGE.ventAvant + 0.5);
    expect(trace.sources).toHaveLength(2);
    expect(volumes()[0]).toBeCloseTo(GL_PAYSAGE_DISCRETION);
    rerender(lecteur({ paysageSEntend: true, attenue: true }));
    expect(volumes()[0]).toBeCloseTo(0.4 * GL_PAYSAGE_DISCRETION);
    await waitFor(() => expect(volumeMusique()).toBeCloseTo(0.7 * 0.4));
  });

  test('le voile qui avance retient l’animal, pas le vent', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await pret();
    await jusquAuPassage();
    const [ensemble, , , vent] = volumes();
    rerender(lecteur({ paysageSEntend: true, palir: 1 }));
    expect(volumes()[1]).toBe(GL_PAYSAGE_RETENUE.volume);
    expect([volumes()[0], volumes()[3]]).toEqual([ensemble, vent]);
    await passer(4);
    expect(volumes()[1]).toBe(1);
  });

  test('un son du tour la baisse, sauf pendant une question ; « Couper le son » la coupe net', async () => {
    const { rerender } = render(lecteur({ paysageSEntend: true }));
    await pret();
    await jusquAuPassage();
    rerender(lecteur({ paysageSEntend: true, attenue: true }));
    act(() => annoncer());
    expect(volumes()[2]).toBe(1);
    rerender(lecteur({ paysageSEntend: true }));
    act(() => annoncer());
    expect(volumes()[2]).toBe(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Couper le son' }));
    await waitFor(() => expect(etat()).toBe(''));
    expect(trace.sources.every((s) => s.stop.mock.calls.at(-1)[0] < 1)).toBe(true);
    expect(passage()).toBe('false');
  });

  test('curseur « Nature » : à zéro, plus aucun passage, et l’écran est prévenu', async () => {
    const onNature = vi.fn();
    render(lecteur({ paysageSEntend: true, onNature }));
    await pret();
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Nature' }), { target: { value: '0' } });
    await waitFor(() => expect(etat()).toBe(''));
    await jusquAuPassage();
    expect(trace.sources).toHaveLength(0);
    expect(musique()).toBe(true);
    expect(onNature).toHaveBeenLastCalledWith(false);
  });

  test('un milieu sans paysage : aucun curseur « Nature »', async () => {
    render(lecteur({ paysage: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    expect(screen.queryByRole('slider', { name: 'Nature' })).toBeNull();
    expect(screen.getAllByRole('slider')).toHaveLength(2);
  });
});
