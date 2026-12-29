import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

/**
 * Lot G&L ecrans-5 — la musique de plateau joue sur la projection seule, après « Activer le
 * son » ; la piste se résout par la médiathèque (simulée ici) ; volume × 0,4 en 600 ms pendant
 * une question montrée.
 */

const pistes = vi.hoisted(() => ({
  plateau: { url: '/uploads/media-library/audio/2026/11/jungle.mp3', loop: true, gain: 0.7 },
  intro: { url: null, loop: true, gain: 0.7 },
}));
const plateauPistesMock = vi.fn(() => [pistes.plateau]);
const introAudioMock = vi.fn(() => pistes.intro);

vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
}));
vi.mock('../../src/gl/assets/pistes.js', () => ({
  plateauPistes: (...args) => plateauPistesMock(...args),
  introAudio: (...args) => introAudioMock(...args),
}));

import {
  MusicPlayer,
  GL_PROJECTION_SON_KEY,
  readProjectionSonActive,
} from '../../src/gl/components/MusicPlayer.jsx';
import {
  GL_MUSIQUE_ATTENUATION,
  GL_MUSIQUE_ATTENUATION_FADE_MS,
  GL_MUSIQUE_SOUS_UN_SON,
} from '../../src/gl/hooks/useGLPlateauMusic.js';
import { readProjectionVolumes } from '../../src/gl/utils/glProjectionSon.js';
import { playTourSound, resetGlAudioContext } from '../../src/gl/utils/glVoyageurSounds.js';
import { GLBoardChrome } from '../../src/gl/components/GLBoardChrome.jsx';

/** Faux lecteur audio : `play()` résout (ou refuse, comme un navigateur sans geste). */
const lecteurs = [];
let refusLecture = false;
class FauxAudio {
  constructor() {
    this.volume = 0;
    this.src = '';
    this.loop = false;
    this.preload = '';
    this.play = vi.fn(() => {
      if (refusLecture) {
        const err = new Error('play() failed because the user didn’t interact');
        err.name = 'NotAllowedError';
        return Promise.reject(err);
      }
      return Promise.resolve();
    });
    this.pause = vi.fn();
    this.load = vi.fn();
    this.currentTime = 0;
    this.duration = Number.NaN;
    this.ecoutes = {};
    lecteurs.push(this);
  }

  addEventListener(nom, fn) {
    this.ecoutes[nom] = fn;
  }

  /** La lecture en est à `s` secondes. */
  aller(s) {
    this.currentTime = s;
    this.ecoutes.timeupdate?.();
  }

  removeAttribute(nom) {
    if (nom === 'src') this.src = '';
  }
}

/** Un contexte audio qui tourne et ne joue rien. */
function contexteMuet() {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  return class {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    createGain() {
      return { gain: param(), connect: vi.fn() };
    }
    createOscillator() {
      return { frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    }
  };
}

/** Horloge des fondus pilotée à la main (requestAnimationFrame + performance.now). */
let horloge = 0;
let images = [];
function avancer(ms) {
  horloge += ms;
  const lot = images;
  images = [];
  for (const cb of lot) cb(horloge);
}
function finirLesFondus() {
  for (let i = 0; i < 10; i += 1) avancer(1000);
}

const lecteurActif = () => lecteurs.find((l) => l.src && l.play.mock.calls.length > 0);

describe('MusicPlayer (projection)', () => {
  beforeEach(() => {
    lecteurs.length = 0;
    refusLecture = false;
    horloge = 0;
    images = [];
    plateauPistesMock.mockClear();
    // Implémentation remise à chaque test : un test qui la change ne déborde pas sur le suivant.
    plateauPistesMock.mockImplementation(() => [pistes.plateau]);
    introAudioMock.mockClear();
    vi.stubGlobal('Audio', FauxAudio);
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      images.push(cb);
      return images.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(performance, 'now').mockImplementation(() => horloge);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('« Activer le son » : aucune lecture avant le clic ; après, la piste du biome joue et le choix est mémorisé', async () => {
    render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    const bouton = screen.getByRole('button', { name: 'Activer le son' });
    await act(async () => {});
    expect(lecteurs.every((l) => l.play.mock.calls.length === 0)).toBe(true);
    expect(readProjectionSonActive()).toBe(false);

    fireEvent.click(bouton);
    expect(screen.queryByRole('button', { name: 'Activer le son' })).toBeNull();
    expect(localStorage.getItem(GL_PROJECTION_SON_KEY)).toBe('1');
    expect(plateauPistesMock).toHaveBeenCalledWith(1, 'jungle_afc', null);
    // La piste part dans le geste même (la pile du clic).
    const lecteur = lecteurActif();
    expect(lecteur.src).toBe(pistes.plateau.url);
    expect(lecteur.loop).toBe(true);
    act(() => finirLesFondus());
    expect(lecteur.volume).toBeCloseTo(0.7, 5);
  });

  test('son déjà activé sur ce poste : plus rien à activer, la piste repart d’elle-même', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    render(<MusicPlayer plateauNumber={4} biomeSlug="taiga" />);
    expect(screen.queryByRole('button', { name: 'Activer le son' })).toBeNull();
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-son', 'actif');
  });

  test('« Couper le son », puis « Remettre le son » : la musique se tait, le choix reste sur le poste', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const { unmount } = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    const lecteur = lecteurActif();
    act(() => finirLesFondus());
    fireEvent.click(screen.getByRole('button', { name: 'Couper le son' }));
    act(() => finirLesFondus());
    expect(lecteur.volume).toBe(0);
    // Les sons du tour lisent le même choix (`useGlTourSons`) : coupés eux aussi.
    expect(readProjectionSonActive()).toBe(false);
    unmount();
    render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-son', 'coupe');
    fireEvent.click(screen.getByRole('button', { name: 'Remettre le son' }));
    expect(readProjectionSonActive()).toBe(true);
    expect(screen.getByRole('button', { name: 'Couper le son' })).toBeInTheDocument();
  });

  test('le navigateur refuse quand même la lecture : le bouton revient', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    refusLecture = true;
    render(<MusicPlayer plateauNumber={1} biomeSlug="savane" />);
    expect(await screen.findByRole('button', { name: 'Activer le son' })).toBeInTheDocument();
    // Un clic relance la piste.
    refusLecture = false;
    const avant = lecteurs.reduce((n, l) => n + l.play.mock.calls.length, 0);
    fireEvent.click(screen.getByRole('button', { name: 'Activer le son' }));
    expect(lecteurs.reduce((n, l) => n + l.play.mock.calls.length, 0)).toBeGreaterThan(avant);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Activer le son' })).toBeNull(),
    );
  });

  test('question montrée : volume × 0,4 en 600 ms, puis retour au volume normal', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const { rerender } = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    const lecteur = lecteurActif();
    act(() => finirLesFondus());
    expect(lecteur.volume).toBeCloseTo(0.7, 5);

    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" attenue />);
    expect(screen.getByTestId('gl-plateau-music')).toHaveAttribute('data-attenue', 'true');
    act(() => avancer(0));
    act(() => avancer(GL_MUSIQUE_ATTENUATION_FADE_MS / 2));
    // À mi-chemin : entre les deux volumes.
    expect(lecteur.volume).toBeLessThan(0.7);
    expect(lecteur.volume).toBeGreaterThan(0.7 * GL_MUSIQUE_ATTENUATION);
    act(() => avancer(GL_MUSIQUE_ATTENUATION_FADE_MS));
    expect(lecteur.volume).toBeCloseTo(0.7 * GL_MUSIQUE_ATTENUATION, 5);

    rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" attenue={false} />);
    act(() => avancer(0));
    act(() => avancer(GL_MUSIQUE_ATTENUATION_FADE_MS + 1));
    expect(lecteur.volume).toBeCloseTo(0.7, 5);
  });

  test('changement de biome : fondu enchaîné vers la nouvelle piste, l’ancienne se tait', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const { rerender } = render(<MusicPlayer plateauNumber={4} biomeSlug="taiga" />);
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    const premier = lecteurActif();
    act(() => finirLesFondus());
    // La piste dépend du biome, pas du rang de l'appel : `plateauPistes` est rappelé quand l'index
    // de la médiathèque finit de charger (`assetsPrets`), parfois après le changement de biome. Un
    // `mockReturnValueOnce` était alors consommé par ce premier appel et le second rendait la
    // jungle, qui remplaçait la toundra (échec intermittent, audit 01/12 T1).
    const toundra = {
      url: '/uploads/media-library/audio/2026/11/toundra nuit.mp3',
      loop: true,
      gain: 0.7,
    };
    plateauPistesMock.mockImplementation((_plateau, biome) =>
      biome === 'toundra_hiver' ? [toundra] : [pistes.plateau],
    );
    rerender(<MusicPlayer plateauNumber={4} biomeSlug="toundra_hiver" />);
    act(() => finirLesFondus());
    const second = lecteurs.find((l) => l.src.endsWith('toundra nuit.mp3'));
    expect(second).toBeTruthy();
    expect(second.volume).toBeCloseTo(0.7, 5);
    expect(premier.src).toBe('');
    expect(premier.pause).toHaveBeenCalled();
  });

  test('aucune piste (médiathèque absente, intro sans son) : aucun lecteur, aucun bouton cassé', async () => {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    render(<MusicPlayer introActive />);
    await act(async () => {});
    expect(introAudioMock).toHaveBeenCalled();
    expect(lecteurs).toHaveLength(0);
    // Le bouton reste : il commande aussi les sons du tour.
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Couper le son',
      'Volumes',
    ]);
  });

  describe('deux pistes se relaient (audit des sons, 28/12/2026)', () => {
    const une = { url: '/a.mp3', loop: true, gain: 0.4, debut: 1.8, fin: 100 };
    const deux = { url: '/b.mp3', loop: true, gain: 0.5, debut: 0, fin: 50 };
    async function lancer(liste) {
      plateauPistesMock.mockImplementation(() => liste);
      localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
      const vue = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
      await waitFor(() => expect(lecteurActif()).toBeTruthy());
      act(() => finirLesFondus());
      return vue;
    }

    test('la première part au début du son ; avant sa fin, la seconde prend le relais, puis la première revient', async () => {
      await lancer([une, deux]);
      const [a, b] = lecteurs;
      expect(a.currentTime).toBe(1.8);
      expect(a.volume).toBeCloseTo(0.4);
      act(() => a.aller(94));
      expect(b.src).toBe('');
      await act(async () => a.aller(95.2));
      expect(b.src).toBe('/b.mp3');
      // À mi-fondu, les deux s'entendent : aucun silence au raccord.
      act(() => avancer(0));
      act(() => avancer(2500));
      expect(a.volume).toBeGreaterThan(0.1);
      expect(b.volume).toBeGreaterThan(0.1);
      act(() => finirLesFondus());
      expect(b.volume).toBeCloseTo(0.5);
      expect(a.src).toBe('');
      await act(async () => b.aller(46));
      act(() => finirLesFondus());
      expect(a.src).toBe('/a.mp3');
      expect(a.volume).toBeCloseTo(0.4);
    });

    test('la seconde ne vient pas : la première continue, sans insister', async () => {
      await lancer([une, deux]);
      const [a, b] = lecteurs;
      b.play.mockImplementation(() => Promise.reject(new Error('réseau')));
      await act(async () => a.aller(96));
      await act(async () => a.aller(97));
      act(() => finirLesFondus());
      expect(b.play).toHaveBeenCalledTimes(1);
      expect(a.src).toBe('/a.mp3');
      expect(a.volume).toBeCloseTo(0.4);
    });

    test('le son coupé pendant que la suivante arrive : tout se tait', async () => {
      await lancer([une, deux]);
      const [a, b] = lecteurs;
      let arriver;
      b.play.mockImplementation(() => new Promise((ok) => (arriver = ok)));
      act(() => a.aller(96));
      fireEvent.click(screen.getByRole('button', { name: 'Couper le son' }));
      await act(async () => arriver());
      act(() => finirLesFondus());
      expect(a.src).toBe('');
      expect(b.src).toBe('');
    });
  });

  test('sous un son du tour, la musique s’abaisse, puis remonte ; pendant une question, non', async () => {
    window.AudioContext = contexteMuet();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    const { rerender } = render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    const lecteur = lecteurActif();
    act(() => finirLesFondus());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      expect(playTourSound('bonne-reponse', { surface: 'projection' })).toBe(true);
      act(() => avancer(200));
      expect(lecteur.volume).toBeCloseTo(0.7 * GL_MUSIQUE_SOUS_UN_SON.volume);
      act(() => vi.advanceTimersByTime(500));
      act(() => finirLesFondus());
      expect(lecteur.volume).toBeCloseTo(0.7);
      rerender(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" attenue />);
      act(() => finirLesFondus());
      playTourSound('bonne-reponse', { surface: 'projection' });
      act(() => avancer(200));
      expect(lecteur.volume).toBeCloseTo(0.7 * GL_MUSIQUE_ATTENUATION);
    } finally {
      vi.useRealTimers();
      delete window.AudioContext;
      resetGlAudioContext();
    }
  });

  test('« Volumes » : deux curseurs gardés sur ce poste ; « Sons » à zéro, la musique continue', async () => {
    window.AudioContext = contexteMuet();
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
    render(<MusicPlayer plateauNumber={1} biomeSlug="jungle_afc" />);
    await waitFor(() => expect(lecteurActif()).toBeTruthy());
    const lecteur = lecteurActif();
    act(() => finirLesFondus());
    fireEvent.click(screen.getByRole('button', { name: 'Volumes' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Musique' }), { target: { value: '50' } });
    expect(lecteur.volume).toBeCloseTo(0.35);
    fireEvent.change(screen.getByRole('slider', { name: 'Sons' }), { target: { value: '0' } });
    expect(readProjectionVolumes()).toEqual({ musique: 0.5, sons: 0, nature: 1 });
    expect(playTourSound('des', { surface: 'projection' })).toBe(false);
    expect(playTourSound('des', { surface: 'tablette' })).toBe(true);
    expect(lecteur.volume).toBeCloseTo(0.35);
    delete window.AudioContext;
    resetGlAudioContext();
  });

  test('désactivé (partie pas encore lue) : rien ne se monte', () => {
    render(<MusicPlayer enabled={false} plateauNumber={1} />);
    expect(screen.queryByTestId('gl-plateau-music')).toBeNull();
  });
});

describe('plateau des autres écrans', () => {
  test('GLBoardChrome : plus aucun bouton de musique, même avec l’ancien module allumé', () => {
    render(<GLBoardChrome zoneMusicEnabled zoneMusicMuted={false} onZoneMusicToggle={() => {}} />);
    expect(screen.queryByTestId('gl-zone-music-toggle')).toBeNull();
    expect(screen.queryByText('Activer le son')).toBeNull();
  });
});
