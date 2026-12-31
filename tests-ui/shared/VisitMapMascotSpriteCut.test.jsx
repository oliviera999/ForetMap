// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import VisitMapMascotSpriteCut, {
  collectSpriteCutFrameUrls,
  whenSpriteCutSrcReady,
  resetSpriteCutPreloadForTests,
  spriteCutPreloadedCount,
} from '../../src/shared/mascot/VisitMapMascotSpriteCut.jsx';
import { VISIT_MASCOT_STATE } from '../../src/shared/mascot/visitMascotState.js';

vi.mock('../../src/shared/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => true,
}));

describe('collectSpriteCutFrameUrls', () => {
  it('agrège et déduplique toutes les frames de tous les états', () => {
    const urls = collectSpriteCutFrameUrls({
      stateFrames: {
        idle: { srcs: ['/a.png', '/b.png'] },
        walking: { srcs: ['/b.png', '/c.png'] },
        inspect: { srcs: [''] },
      },
    });
    expect(urls).toEqual(['/a.png', '/b.png', '/c.png']);
  });

  it('se limite aux états demandés', () => {
    const cut = { stateFrames: { idle: { srcs: ['/a.png'] }, dig: { srcs: ['/d.png'] } } };
    expect(collectSpriteCutFrameUrls(cut, ['idle', 'absent'])).toEqual(['/a.png']);
  });

  it('charge d’abord les poses du premier pas, quel que soit l’ordre du pack', () => {
    const urls = collectSpriteCutFrameUrls({
      stateFrames: {
        dance: { srcs: ['/danse.png'] },
        walking: { srcs: ['/marche.png'] },
        angry: { srcs: ['/colere.png'] },
        idle: { srcs: ['/repos.png'] },
      },
    });
    expect(urls).toEqual(['/repos.png', '/marche.png', '/danse.png', '/colere.png']);
  });

  it('tolère un pack vide ou mal formé', () => {
    expect(collectSpriteCutFrameUrls(null)).toEqual([]);
    expect(collectSpriteCutFrameUrls({})).toEqual([]);
    expect(collectSpriteCutFrameUrls({ stateFrames: { idle: {} } })).toEqual([]);
  });
});

describe('whenSpriteCutSrcReady', () => {
  beforeEach(() => {
    resetSpriteCutPreloadForTests();
    vi.stubGlobal(
      'Image',
      class {
        constructor() {
          this._src = '';
          this.complete = false;
          this.naturalWidth = 0;
          this.onload = null;
        }
        set src(v) {
          this._src = v;
          // Simule un asset déjà en cache : ready synchrone.
          this.complete = true;
          this.naturalWidth = 32;
          if (typeof this.onload === 'function') this.onload();
        }
        get src() {
          return this._src;
        }
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('applique synchronement si l’image est déjà complète', () => {
    const onReady = vi.fn();
    const cleanup = whenSpriteCutSrcReady('/cached.png', onReady);
    expect(onReady).toHaveBeenCalledWith('/cached.png');
    cleanup();
  });

  it('n’applique plus après cleanup', () => {
    let deferredOnload = null;
    vi.stubGlobal(
      'Image',
      class {
        constructor() {
          this.complete = false;
          this.naturalWidth = 0;
          this.onload = null;
        }
        set src(_v) {
          deferredOnload = () => {
            this.complete = true;
            this.naturalWidth = 16;
            if (typeof this.onload === 'function') this.onload();
          };
        }
      },
    );
    const onReady = vi.fn();
    const cleanup = whenSpriteCutSrcReady('/late.png', onReady);
    cleanup();
    deferredOnload?.();
    expect(onReady).not.toHaveBeenCalled();
  });
});

// Lot reseau-1 de G&L (DEC-128) : une image chargée ne repart jamais au réseau en changeant
// d'état ou de frame — un seul élément `Image` par URL et par écran, gardé vivant.
describe('préchargement des frames : un seul chargement par image', () => {
  let crees;
  let enAttente;
  beforeEach(() => {
    resetSpriteCutPreloadForTests();
    crees = [];
    enAttente = [];
    vi.stubGlobal(
      'Image',
      class {
        constructor() {
          this.complete = false;
          this.naturalWidth = 0;
          this.onload = null;
          this.onerror = null;
          crees.push(this);
        }
        set src(v) {
          this._src = v;
          enAttente.push(this);
        }
        get src() {
          return this._src;
        }
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSpriteCutPreloadForTests();
  });
  const charger = (img) => {
    img.complete = true;
    img.naturalWidth = 20;
    img.onload?.();
  };

  it('attendre deux fois la même frame ne crée qu’une image, et les deux attentes aboutissent', () => {
    const a = vi.fn();
    const b = vi.fn();
    whenSpriteCutSrcReady('/f0.png', a);
    whenSpriteCutSrcReady('/f0.png', b);
    expect(crees).toHaveLength(1);
    charger(enAttente[0]);
    expect(a).toHaveBeenCalledWith('/f0.png');
    expect(b).toHaveBeenCalledWith('/f0.png');
    // Plus tard (frame suivante, changement d'état) : servie aussitôt, sans nouvelle image.
    const c = vi.fn();
    whenSpriteCutSrcReady('/f0.png', c);
    expect(c).toHaveBeenCalledWith('/f0.png');
    expect(crees).toHaveLength(1);
    expect(spriteCutPreloadedCount()).toBe(1);
  });

  it('une image en erreur sort de la table : elle sera retentée', () => {
    whenSpriteCutSrcReady('/casse.png', () => {});
    enAttente[0].onerror?.();
    expect(spriteCutPreloadedCount()).toBe(0);
    whenSpriteCutSrcReady('/casse.png', () => {});
    expect(crees).toHaveLength(2);
  });

  it('le composant précharge tout le pack une fois ; un changement d’état ne recrée aucune image', async () => {
    const pack = {
      id: 'pack-reseau',
      renderer: 'sprite_cut',
      spriteCut: {
        frameWidth: 40,
        frameHeight: 48,
        stateFrames: {
          idle: { srcs: ['/r-idle-0.png', '/r-idle-1.png'], fps: 2 },
          walking: { srcs: ['/r-walk-0.png'], fps: 8 },
        },
      },
    };
    const { rerender } = render(
      <VisitMapMascotSpriteCut
        mascotId="pack-reseau"
        mascotState={VISIT_MASCOT_STATE.IDLE}
        mascotConfig={pack}
        fallback={<span>fb</span>}
      />,
    );
    expect(crees).toHaveLength(3);
    await act(async () => {
      enAttente.forEach(charger);
    });
    await act(async () => {
      rerender(
        <VisitMapMascotSpriteCut
          mascotId="pack-reseau"
          mascotState={VISIT_MASCOT_STATE.WALKING}
          mascotConfig={pack}
          fallback={<span>fb</span>}
        />,
      );
    });
    await act(async () => {
      rerender(
        <VisitMapMascotSpriteCut
          mascotId="pack-reseau"
          mascotState={VISIT_MASCOT_STATE.IDLE}
          mascotConfig={pack}
          fallback={<span>fb</span>}
        />,
      );
    });
    expect(crees).toHaveLength(3);
  });
});

describe('VisitMapMascotSpriteCut', () => {
  beforeEach(() => {
    resetSpriteCutPreloadForTests();
    vi.stubGlobal(
      'Image',
      class {
        constructor() {
          this.complete = false;
          this.naturalWidth = 0;
          this.onload = null;
        }
        set src(v) {
          this._src = v;
          this.complete = true;
          this.naturalWidth = 40;
          queueMicrotask(() => {
            if (typeof this.onload === 'function') this.onload();
          });
        }
        get src() {
          return this._src;
        }
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const pack = {
    id: 'test-cut',
    renderer: 'sprite_cut',
    fallbackSilhouette: 'fox',
    spriteCut: {
      frameWidth: 40,
      frameHeight: 48,
      stateFrames: {
        idle: { srcs: ['/idle-0.png'], fps: 1 },
        walking: { srcs: ['/walk-0.png', '/walk-1.png'], fps: 8 },
        inspect: { srcs: ['/inspect-0.png'], fps: 3 },
      },
    },
  };

  it('garde l’ancienne frame peinte au changement d’état (pas de trou blanc)', async () => {
    const fallback = <span data-testid="fallback">fb</span>;
    const { container, rerender } = render(
      <VisitMapMascotSpriteCut
        mascotId="test-cut"
        mascotState={VISIT_MASCOT_STATE.IDLE}
        mascotConfig={pack}
        fallback={fallback}
      />,
    );

    await waitFor(() => {
      expect(container.querySelector('img')?.getAttribute('src')).toBe('/idle-0.png');
    });

    await act(async () => {
      rerender(
        <VisitMapMascotSpriteCut
          mascotId="test-cut"
          mascotState={VISIT_MASCOT_STATE.INSPECT}
          mascotConfig={pack}
          fallback={fallback}
        />,
      );
    });

    // Pendant / juste après le rerender : une img reste peinte (idle ou inspect), jamais absente
    // si on avait déjà une frame — pas de phase blanche.
    expect(container.querySelector('img')).toBeTruthy();
    await waitFor(() => {
      expect(container.querySelector('img')?.getAttribute('src')).toBe('/inspect-0.png');
    });
  });

  it('avant la première image : `attente` si elle est donnée, sinon la silhouette', () => {
    vi.stubGlobal('Image', class {}); // jamais chargée
    const props = { mascotId: 'test-cut', mascotState: VISIT_MASCOT_STATE.IDLE };
    const fallback = <span data-testid="fallback">fb</span>;
    const silhouette = render(
      <VisitMapMascotSpriteCut {...props} mascotConfig={pack} fallback={fallback} />,
    );
    expect(silhouette.queryByTestId('fallback')).toBeTruthy();
    silhouette.unmount();
    const vide = render(
      <VisitMapMascotSpriteCut {...props} mascotConfig={pack} fallback={fallback} attente={null} />,
    );
    expect(vide.queryByTestId('fallback')).toBeNull();
    vide.unmount();
    // Un pack sans image garde sa silhouette : ce n'est plus une attente.
    const casse = render(
      <VisitMapMascotSpriteCut {...props} mascotConfig={null} fallback={fallback} attente={null} />,
    );
    expect(casse.queryByTestId('fallback')).toBeTruthy();
  });

  it('ne remonte pas le conteneur sprite via une key d’état', async () => {
    const { container, rerender } = render(
      <VisitMapMascotSpriteCut
        mascotId="test-cut"
        mascotState={VISIT_MASCOT_STATE.IDLE}
        mascotConfig={pack}
        fallback={<span>fb</span>}
      />,
    );
    await waitFor(() =>
      expect(container.querySelector('.visit-map-mascot-sprite-cut')).toBeTruthy(),
    );
    const before = container.querySelector('.visit-map-mascot-sprite-cut');

    await act(async () => {
      rerender(
        <VisitMapMascotSpriteCut
          mascotId="test-cut"
          mascotState={VISIT_MASCOT_STATE.WALKING}
          mascotConfig={pack}
          fallback={<span>fb</span>}
        />,
      );
    });

    const after = container.querySelector('.visit-map-mascot-sprite-cut');
    // Même nœud DOM : plus de key={spriteAnimKey} qui détruisait l’img à chaque état.
    expect(after).toBe(before);
  });
});
