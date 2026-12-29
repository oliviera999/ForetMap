import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

/**
 * Lot ecrans-11, étape 5 — quand le voile avance, la musique pâlit : les deux lecteurs passent
 * par un filtre passe-bas (8 000 → 600 Hz), le volume suit × 0,5 pendant 3 s puis revient en 2 s.
 * Aucun son n'est ajouté. Sans musique (son pas activé), rien.
 */

const pistes = vi.hoisted(() => ({
  plateau: { url: '/uploads/media-library/audio/2026/11/jungle.mp3', loop: true, gain: 0.7 },
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
}));
vi.mock('../../src/gl/assets/pistes.js', () => ({
  plateauPistes: () => [pistes.plateau],
  introAudio: () => ({ url: null, loop: true, gain: 0.7 }),
}));

import { MusicPlayer } from '../../src/gl/components/MusicPlayer.jsx';
import { GL_MUSIQUE_PALIR } from '../../src/gl/hooks/useGLPlateauMusic.js';
import { resetGlAudioContext } from '../../src/gl/utils/glVoyageurSounds.js';

const lecteurs = [];
class FauxAudio {
  constructor() {
    this.volume = 0;
    this.src = '';
    this.loop = false;
    this.play = vi.fn(() => Promise.resolve());
    this.pause = vi.fn();
    this.load = vi.fn();
    lecteurs.push(this);
  }

  removeAttribute(nom) {
    if (nom === 'src') this.src = '';
  }
}

/** Contexte audio factice : garde le filtre et les sources branchées. */
const trace = { filtres: [], sources: 0, contextes: 0, etat: 'running' };
class FauxContexte {
  constructor() {
    trace.contextes += 1;
    this.state = trace.etat;
    this.currentTime = 10;
    this.destination = {};
  }
  resume() {
    return Promise.resolve();
  }
  createBiquadFilter() {
    const f = {
      type: '',
      frequency: {
        value: 0,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
      },
      connect: vi.fn(),
    };
    trace.filtres.push(f);
    return f;
  }
  createMediaElementSource() {
    trace.sources += 1;
    return { connect: vi.fn() };
  }
}

let horloge = 0;
let images = [];
function avancer(ms) {
  horloge += ms;
  const lot = images;
  images = [];
  for (const cb of lot) cb(horloge);
}
const finirLesFondus = () => {
  for (let i = 0; i < 10; i += 1) avancer(1000);
};
const lecteurActif = () => lecteurs.find((l) => l.src && l.play.mock.calls.length > 0);

describe('useGLPlateauMusic — la musique pâlit quand le voile avance', () => {
  beforeEach(() => {
    lecteurs.length = 0;
    trace.filtres = [];
    trace.sources = 0;
    trace.contextes = 0;
    trace.etat = 'running';
    horloge = 0;
    images = [];
    localStorage.clear();
    resetGlAudioContext();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('Audio', FauxAudio);
    vi.stubGlobal('AudioContext', FauxContexte);
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      images.push(cb);
      return images.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(performance, 'now').mockImplementation(() => horloge);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetGlAudioContext();
  });

  async function activer(palir = 0) {
    const vue = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={palir} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Activer le son' }));
    await act(async () => {});
    act(() => finirLesFondus());
    return vue;
  }

  test('le filtre passe-bas est demandé, le volume tombe à × 0,5 puis revient ; aucun son ajouté', async () => {
    const { rerender } = await activer(0);
    const lecteur = lecteurActif();
    expect(lecteur.volume).toBeCloseTo(0.7);
    const lectures = lecteurs.reduce((n, l) => n + l.play.mock.calls.length, 0);

    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={1} />);
    expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-palir', '1');
    // Les deux lecteurs branchés une fois sur un filtre passe-bas.
    expect(trace.filtres).toHaveLength(1);
    expect(trace.sources).toBe(2);
    const filtre = trace.filtres[0];
    expect(filtre.type).toBe('lowpass');
    const rampes = filtre.frequency.exponentialRampToValueAtTime.mock.calls.map(([v]) => v);
    expect(rampes).toEqual([GL_MUSIQUE_PALIR.frequenceBasse, GL_MUSIQUE_PALIR.frequenceHaute]);
    expect(filtre.frequency.exponentialRampToValueAtTime.mock.calls[1][1]).toBeCloseTo(10 + 5);

    act(() => avancer(GL_MUSIQUE_PALIR.descenteMs));
    expect(lecteur.volume).toBeCloseTo(0.35);
    act(() => vi.advanceTimersByTime(GL_MUSIQUE_PALIR.tenueMs));
    act(() => finirLesFondus());
    expect(lecteur.volume).toBeCloseTo(0.7);
    // Aucune lecture de plus : la musique pâlit, rien ne s'ajoute.
    expect(lecteurs.reduce((n, l) => n + l.play.mock.calls.length, 0)).toBe(lectures);

    // Le voile avance encore : le même filtre, rien de rebranché.
    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={2} />);
    expect(trace.filtres).toHaveLength(1);
    expect(trace.sources).toBe(2);
  });

  test('sans musique (son pas activé) : rien, aucun contexte audio créé', async () => {
    const { rerender } = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={0} />);
    await act(async () => {});
    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={1} />);
    expect(trace.contextes).toBe(0);
    expect(trace.filtres).toHaveLength(0);
  });

  test('contexte audio suspendu : pas de filtre (la musique se tairait), le volume pâlit seul', async () => {
    trace.etat = 'suspended';
    const { rerender } = await activer(0);
    const lecteur = lecteurActif();
    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" palir={1} />);
    expect(trace.filtres).toHaveLength(0);
    expect(trace.sources).toBe(0);
    act(() => avancer(GL_MUSIQUE_PALIR.descenteMs));
    expect(lecteur.volume).toBeCloseTo(0.35);
  });
});
