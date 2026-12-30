import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  GL_SONS_DES_SORTS,
  GL_SONS_ENREGISTRES,
  cleEnregistree,
} from '../../src/gl/utils/glSonsEnregistres.js';
import {
  GL_SON_CHARGEMENT_MS,
  debloquerSons,
  dureeDuSon,
  playTourSound,
  playVoyageurSound,
  resetGlAudioContext,
  setVoyageurSoundsAllowed,
} from '../../src/gl/utils/glVoyageurSounds.js';
import sorts from '../../data/gl/tenir/sorts.json';

/**
 * Les sons enregistrés (30/12/2026) : joués quand le fichier est là, remplacés par le son calculé
 * quand il manque ou tarde. Jamais de silence, jamais les deux.
 */

const TAMPON = { enregistrement: true };

/** Contexte factice : note les enregistrements joués, les notes et le volume de sortie. */
function contexte() {
  const trace = { enregistrements: 0, notes: 0, departs: [], maitres: [] };
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  class Ctx {
    currentTime = 0;
    state = 'running';
    sampleRate = 8000;
    destination = {};
    createGain() {
      const g = { gain: param(), connect: vi.fn() };
      g.connect.mockImplementation((cible) => {
        if (cible === this.destination) trace.maitres.push(g.gain.value);
      });
      return g;
    }
    createOscillator() {
      trace.notes += 1;
      const start = (t) => trace.departs.push(t);
      return { type: '', frequency: param(), connect: vi.fn(), start, stop: vi.fn() };
    }
    createBufferSource() {
      const source = { buffer: null, playbackRate: { value: 1 }, connect: vi.fn(), stop: vi.fn() };
      source.start = () => {
        if (source.buffer === TAMPON) trace.enregistrements += 1;
        else trace.notes += 1;
      };
      return source;
    }
    createBiquadFilter() {
      return { type: '', frequency: param(), Q: { value: 0 }, connect: vi.fn() };
    }
    createBuffer(canaux, longueur) {
      const data = new Float32Array(longueur);
      return { getChannelData: () => data };
    }
    decodeAudioData() {
      return Promise.resolve(TAMPON);
    }
  }
  window.AudioContext = Ctx;
  return trace;
}

const reponse = (ok = true) => ({
  ok,
  status: ok ? 200 : 404,
  arrayBuffer: async () => new ArrayBuffer(8),
});
const attendre = () => vi.advanceTimersByTimeAsync(0);

describe('les sons enregistrés', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setVoyageurSoundsAllowed(true);
    resetGlAudioContext();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.AudioContext;
    resetGlAudioContext();
  });

  test('chaque sort nommé existe au catalogue et a un fichier ; les autres gardent le son commun', () => {
    const codes = new Set((sorts.sorts || sorts).map((s) => s.code));
    for (const [code, cle] of Object.entries(GL_SONS_DES_SORTS)) {
      expect(codes.has(code), code).toBe(true);
      expect(GL_SONS_ENREGISTRES[cle], cle).toBeGreaterThan(0);
    }
    expect(cleEnregistree('sort-lance', { sort: 'SL027' })).toBeNull();
    expect(cleEnregistree('des', { people: 'unicorn' })).toBe('des-verre');
    expect(cleEnregistree('des', { people: 'gnome' })).toBe('des-bois');
    // L'oiseau, la réussite, le camp : jamais un fichier.
    for (const kind of ['oiseau-pose', 'chapardeur', 'bonne-reponse', 'pas-encore', 'camp']) {
      expect(cleEnregistree(kind), kind).toBeNull();
    }
  });

  test('chargés d’avance au premier toucher, puis joués seuls, une fois chacun', async () => {
    const lire = vi.fn(async () => reponse());
    vi.stubGlobal('fetch', lire);
    const trace = contexte();
    debloquerSons();
    await attendre();
    expect(lire).toHaveBeenCalledTimes(Object.keys(GL_SONS_ENREGISTRES).length);
    playTourSound('des', { surface: 'projection', people: 'gnome' });
    playTourSound('fouille', { surface: 'tablette' });
    playTourSound('sort-lance', { surface: 'tablette', sort: 'SL037' });
    playVoyageurSound('page-ouverte');
    expect(trace.enregistrements).toBe(4);
    expect(trace.notes).toBe(0);
    // Fichiers à −20 LUFS : rendus tels quels au tableau, 7 dB dessous sur la tablette.
    expect(trace.maitres[0]).toBeCloseTo(1, 1);
    expect(trace.maitres[2]).toBeCloseTo(0.455, 2);
    expect(lire).toHaveBeenCalledTimes(Object.keys(GL_SONS_ENREGISTRES).length);
  });

  test('page trouvée : le papier, puis la note du motif', async () => {
    vi.stubGlobal('fetch', async () => reponse());
    const trace = contexte();
    playTourSound('page-trouvee', { surface: 'projection', plateau: 1, index: 2 });
    await attendre();
    expect(trace.enregistrements).toBe(1);
    expect(trace.notes).toBeGreaterThan(0);
    expect(Math.min(...trace.departs)).toBeGreaterThan(0.4);
    expect(dureeDuSon('page-trouvee', { plateau: 1, index: 2 })).toBeGreaterThan(700);
  });

  test('fichier absent : le son calculé joue, et le fichier est redemandé la fois suivante', async () => {
    const lire = vi.fn(async () => reponse(false));
    vi.stubGlobal('fetch', lire);
    const trace = contexte();
    playTourSound('des', { surface: 'projection', people: 'gnome' });
    await attendre();
    expect(trace.enregistrements).toBe(0);
    expect(trace.notes).toBeGreaterThan(0);
    playTourSound('des', { surface: 'projection', people: 'gnome' });
    await attendre();
    expect(lire).toHaveBeenCalledTimes(2);
  });

  test('réseau lent : le son calculé après l’attente, et pas les deux', async () => {
    let arriver;
    vi.stubGlobal('fetch', () => new Promise((ok) => (arriver = ok)));
    const trace = contexte();
    playTourSound('sort-lance', { surface: 'projection', sort: 'SL038' });
    await vi.advanceTimersByTimeAsync(GL_SON_CHARGEMENT_MS);
    const notes = trace.notes;
    expect(notes).toBeGreaterThan(0);
    arriver(reponse());
    await attendre();
    expect(trace.enregistrements).toBe(0);
    expect(trace.notes).toBe(notes);
  });

  test('le son coupé pendant le chargement : rien ne joue', async () => {
    let arriver;
    vi.stubGlobal('fetch', () => new Promise((ok) => (arriver = ok)));
    const trace = contexte();
    playTourSound('fouille', { surface: 'projection' });
    setVoyageurSoundsAllowed(false);
    arriver(reponse());
    await vi.advanceTimersByTimeAsync(GL_SON_CHARGEMENT_MS);
    expect(trace.enregistrements + trace.notes).toBe(0);
  });
});
