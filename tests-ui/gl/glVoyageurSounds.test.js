import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  noteFrequency,
  soundScore,
  playVoyageurSound,
  setVoyageurSoundsAllowed,
  setVoyageurSfxMuted,
  isVoyageurSfxMuted,
  playTourSound,
  resetGlAudioContext,
  noteDuMotif,
  motifDuPlateau,
  GL_MOTIFS_PAR_PLATEAU,
  GL_TOUR_SONS,
  GL_TOUR_SONS_NIVEAU,
  GL_TOUR_SONS_VOLUME,
  GL_SON_DEMARRAGE_MS,
  sonnerLeSablier,
} from '../../src/gl/utils/glVoyageurSounds.js';

function fakeAudioContext() {
  const created = { oscillators: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  class FakeCtx {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return { gain: param(), connect: vi.fn() };
    }
    createOscillator() {
      created.oscillators += 1;
      return { type: '', frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    }
  }
  return { FakeCtx, created };
}

describe('glVoyageurSounds', () => {
  beforeEach(() => {
    localStorage.clear();
    setVoyageurSoundsAllowed(true);
  });
  afterEach(() => {
    delete window.AudioContext;
  });

  test('noteFrequency : la4 = 440 Hz, do4 ≈ 261,6 Hz', () => {
    expect(noteFrequency('A4')).toBe(440);
    expect(noteFrequency('C4')).toBeCloseTo(261.63, 1);
    expect(noteFrequency('C5')).toBeCloseTo(523.25, 1);
  });

  test('partitions : courtes, une par événement, cri selon le peuple', () => {
    for (const kind of [
      'gain-proche',
      'gain-loin',
      'level-up',
      'spell',
      'loupe',
      'gesture-salut',
      'gesture-danse',
    ]) {
      const score = soundScore(kind);
      expect(score.length).toBeGreaterThan(0);
      const end = Math.max(...score.map((n) => n.at + n.dur));
      expect(end).toBeLessThanOrEqual(0.6);
    }
    expect(soundScore('gesture-cri', { people: 'unicorn' })[0].type).toBe('sine');
    expect(soundScore('gesture-cri', { people: 'gnome' })[0].type).toBe('sawtooth');
    expect(soundScore('inconnu')).toEqual([]);
  });

  test('joue avec un contexte audio, se tait si l’élève ou l’admin a coupé', () => {
    const { FakeCtx, created } = fakeAudioContext();
    window.AudioContext = FakeCtx;
    expect(playVoyageurSound('level-up')).toBe(true);
    expect(created.oscillators).toBe(4);

    setVoyageurSfxMuted(true);
    expect(isVoyageurSfxMuted()).toBe(true);
    expect(playVoyageurSound('level-up')).toBe(false);

    setVoyageurSfxMuted(false);
    setVoyageurSoundsAllowed(false);
    expect(playVoyageurSound('level-up')).toBe(false);
  });
});

/** Contexte audio factice complet : oscillateurs, bruit, filtres ; garde le volume maître. */
function fauxContexteComplet() {
  const trace = { oscillateurs: 0, bruits: 0, filtres: 0, maitres: [] };
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  class Ctx {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.sampleRate = 8000;
      this.destination = { nom: 'destination' };
    }
    createGain() {
      const g = { gain: param(), connect: vi.fn() };
      g.connect.mockImplementation((cible) => {
        if (cible === this.destination) trace.maitres.push(g.gain.value);
      });
      return g;
    }
    createOscillator() {
      trace.oscillateurs += 1;
      return { type: '', frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    }
    createBufferSource() {
      trace.bruits += 1;
      return { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    }
    createBiquadFilter() {
      trace.filtres += 1;
      return { type: '', frequency: param(), Q: { value: 0 }, connect: vi.fn() };
    }
    createBuffer(canaux, longueur) {
      const data = new Float32Array(longueur);
      return { getChannelData: () => data };
    }
  }
  return { Ctx, trace };
}

const fin = (score) => Math.max(...score.map((n) => n.at + n.dur));

describe('glVoyageurSounds — les sons du tour (lot ecrans-11)', () => {
  beforeEach(() => {
    localStorage.clear();
    setVoyageurSoundsAllowed(true);
    resetGlAudioContext();
  });
  afterEach(() => {
    delete window.AudioContext;
    resetGlAudioContext();
  });

  test('une partition par moment, courte (le camp seul est lent)', () => {
    const options = { plateau: 1, index: 2, trouvees: 5, people: 'gnome' };
    for (const kind of GL_TOUR_SONS) {
      const score = soundScore(kind, options);
      expect(`${kind} ${score.length > 0}`).toBe(`${kind} true`);
      if (kind === 'camp' || kind === 'carnet-complet') continue;
      expect(`${kind} ${fin(score) <= 0.7}`).toBe(`${kind} true`);
      for (const note of score) expect(note.dur).toBeLessThanOrEqual(0.6);
    }
    expect(fin(soundScore('carnet-complet', options))).toBeLessThanOrEqual(1.5);
    // Bonne réponse : 0,4 s.
    expect(fin(soundScore('bonne-reponse'))).toBeCloseTo(0.4, 5);
    // Le camp : lentement, une note par page trouvée, sans trou.
    const camp = soundScore('camp', { plateau: 1, trouvees: 5 });
    expect(camp).toHaveLength(5);
    expect(camp.map((x) => x.at)).toEqual([0, 0.35, 0.7, 1.05, 1.4].map((v) => expect.closeTo(v)));
    expect(soundScore('camp', { plateau: 1, trouvees: 0 })).toEqual([]);
  });

  test('les Gnomes sonnent bois, les Licornes sonnent verre', () => {
    const gnome = soundScore('des', { people: 'gnome' });
    const licorne = soundScore('des', { people: 'unicorn' });
    expect(gnome.every((x) => x.timbre === 'bois')).toBe(true);
    expect(licorne.every((x) => x.timbre === 'verre')).toBe(true);
    // Trois claquements, trois tintements.
    expect(new Set(gnome.map((x) => x.at)).size).toBe(3);
    expect(new Set(licorne.map((x) => x.at)).size).toBe(3);
    // Page tenue : le bois et le verre ensemble.
    const tenue = soundScore('page-tenue');
    expect(new Set(tenue.map((x) => x.timbre))).toEqual(new Set(['bois', 'verre']));
    expect(new Set(tenue.map((x) => x.at))).toEqual(new Set([0]));
  });

  test('les sons de l’oiseau n’ont que du bruit filtré : ni note, ni voix, ni cri', () => {
    for (const kind of ['oiseau-pose', 'chapardeur']) {
      const score = soundScore(kind);
      expect(score.length).toBeGreaterThanOrEqual(3);
      for (const note of score) {
        expect(note.noise).toBe(true);
        expect(note.freq).toBeUndefined();
        expect(note.to).toBeUndefined();
        expect(note.dur).toBeLessThanOrEqual(0.15);
      }
    }
  });

  test('« Pas encore » monte d’une quarte et ne descend jamais', () => {
    const score = soundScore('pas-encore');
    expect(score).toHaveLength(2);
    expect(score[1].freq).toBeGreaterThan(score[0].freq);
    expect(score[1].freq / score[0].freq).toBeCloseTo(4 / 3, 1);
    expect(score.every((x) => !x.to)).toBe(true);
  });

  test('motifs pentatoniques de 8 notes ; la neuvième page reprend le motif une octave plus haut', () => {
    for (const motif of Object.values(GL_MOTIFS_PAR_PLATEAU)) {
      expect(motif).toHaveLength(8);
      // Au plus cinq hauteurs différentes (sans l'octave).
      expect(new Set(motif.map((note) => note.replace(/\d$/, ''))).size).toBeLessThanOrEqual(5);
    }
    expect(soundScore('page-trouvee', { plateau: 2, index: 0 })[0].freq).toBeCloseTo(
      noteDuMotif(2, 0),
    );
    expect(noteDuMotif(1, 8)).toBeCloseTo(noteDuMotif(1, 0) * 2);
    expect(noteDuMotif(1, 12)).toBeCloseTo(noteDuMotif(1, 4) * 2);
    expect(motifDuPlateau(99)).toBe(GL_MOTIFS_PAR_PLATEAU[1]);
    expect(soundScore('lumiere-palier', { plateau: 3 })).toHaveLength(8);
  });

  test('volumes : la projection, la tablette 7 dB plus bas, rien sur le compte d’un élève', () => {
    const { Ctx, trace } = fauxContexteComplet();
    window.AudioContext = Ctx;
    expect(GL_TOUR_SONS_VOLUME).toEqual({ projection: 0.22, tablette: 0.1, console: 0.22 });
    const niveau = GL_TOUR_SONS_NIVEAU['bonne-reponse'];
    expect(playTourSound('bonne-reponse', { surface: 'projection' })).toBe(true);
    expect(playTourSound('bonne-reponse', { surface: 'tablette' })).toBe(true);
    expect(trace.maitres[0]).toBeCloseTo(0.22 * niveau);
    expect(trace.maitres[1]).toBeCloseTo(0.1 * niveau);
    expect(playTourSound('bonne-reponse', { surface: 'compte' })).toBe(false);
    expect(playTourSound('bonne-reponse', {})).toBe(false);
    expect(trace.maitres).toHaveLength(2);
    // L'oiseau : des sources de bruit et leurs filtres, aucun oscillateur.
    const avant = trace.oscillateurs;
    expect(playTourSound('oiseau-pose', { surface: 'projection' })).toBe(true);
    expect(trace.oscillateurs).toBe(avant);
    expect(trace.bruits).toBe(3);
    expect(trace.filtres).toBe(3);
  });

  test('chaque son a son niveau, et aucun ne sature', () => {
    for (const kind of GL_TOUR_SONS) {
      const peuples = kind === 'des' ? ['gnome', 'unicorn'] : [null];
      for (const people of peuples) {
        const cle = people ? `des-${people === 'gnome' ? 'gnome' : 'licorne'}` : kind;
        expect(GL_TOUR_SONS_NIVEAU[cle], cle).toBeGreaterThan(0);
        // Majorant de la crête : les notes qui partent au même instant s'ajoutent.
        const parInstant = {};
        for (const x of soundScore(kind, { people, plateau: 1, trouvees: 8 })) {
          if (!x.noise) parInstant[x.at] = (parInstant[x.at] || 0) + x.gain;
        }
        const crete = Math.max(0, ...Object.values(parInstant));
        expect(crete * GL_TOUR_SONS_VOLUME.projection * GL_TOUR_SONS_NIVEAU[cle]).toBeLessThan(1);
      }
    }
  });

  test('S6 : un écran jamais touché n’empile rien ; un contexte qui démarre joue son premier son', async () => {
    const { Ctx, trace } = fauxContexteComplet();
    let partir;
    window.AudioContext = class extends Ctx {
      constructor() {
        super();
        this.state = 'suspended';
      }
      resume() {
        return new Promise((ok) => {
          const avant = partir;
          partir = () => {
            avant?.();
            this.state = 'running';
            ok();
          };
        });
      }
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (let i = 0; i < 6; i += 1) {
        expect(playTourSound('bonne-reponse', { surface: 'projection' })).toBe(false);
      }
      vi.setSystemTime(Date.now() + GL_SON_DEMARRAGE_MS + 1000);
      partir();
      await Promise.resolve();
      await Promise.resolve();
      expect(trace.oscillateurs).toBe(0);
      // Premier son dans un geste : le contexte part aussitôt, le son joue.
      resetGlAudioContext();
      partir = null;
      playTourSound('bonne-reponse', { surface: 'projection' });
      partir();
      await Promise.resolve();
      await Promise.resolve();
      expect(trace.oscillateurs).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('S1 : le sablier passe par le moteur commun, une fois par poste', () => {
    const { Ctx, trace } = fauxContexteComplet();
    window.AudioContext = Ctx;
    expect(sonnerLeSablier('console')).toBe(true);
    expect(trace.maitres[0]).toBeLessThan(0.7);
    // La projection du même navigateur finit son décompte un instant après : elle se tait.
    expect(sonnerLeSablier('projection')).toBe(false);
    localStorage.clear();
    setVoyageurSoundsAllowed(false);
    expect(sonnerLeSablier('console')).toBe(false);
  });

  test('rien si le prof ou l’élève a coupé', () => {
    const { Ctx } = fauxContexteComplet();
    window.AudioContext = Ctx;
    setVoyageurSoundsAllowed(false);
    expect(playTourSound('des', { surface: 'projection', people: 'gnome' })).toBe(false);
    setVoyageurSoundsAllowed(true);
    setVoyageurSfxMuted(true);
    expect(playTourSound('des', { surface: 'tablette', people: 'gnome' })).toBe(false);
  });
});
