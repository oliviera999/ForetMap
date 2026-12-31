import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { GLGameBoard } from '../../src/gl/components/GLGameBoard.jsx';
import { GLBoardMascot } from '../../src/gl/components/GLBoardMascot.jsx';
import { GLKraaWitness, KRAA_VOL_MS } from '../../src/gl/components/tenir/GLKraaWitness.jsx';
import {
  GLMascottesCalmeProvider,
  GLMascottesVivantesProvider,
  creerMagasinDeGestes,
} from '../../src/gl/context/GLMascottesVivantesContext.jsx';
import { ID_OISEAU } from '../../src/gl/utils/glMascottesVivantes.js';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

// Le dessin : un repère qui dit l'état et le rythme demandés, sans charger d'images.
vi.mock('../../src/gl/components/GLMascotRenderer.jsx', () => ({
  GLMascotRenderer: ({ mascotId, mascotState, rythme }) => (
    <span
      data-testid={`dessin-${mascotId}`}
      data-state={mascotState || 'idle'}
      data-rythme={rythme ? `${rythme.phase}|${rythme.vitesse}` : ''}
    />
  ),
}));

const etats = Object.fromEntries(
  'idle walking map_read inspect idle_side idle_back play wave talk sleep build forage eat dance examine celebrate happy_jump search'
    .split(' ')
    .map((e) => [e, { srcs: [`/${e}_0.png`, `/${e}_1.png`, `/${e}_2.png`], fps: 3 }]),
);
const { catalogue } = vi.hoisted(() => ({ catalogue: { value: {} } }));
vi.mock('../../src/gl/context/GLMascotCatalogContext.jsx', () => ({
  useGLMascotCatalog: () => catalogue.value,
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
}));
vi.mock('../../src/gl/components/GLBoardMarkers.jsx', () => ({ GLBoardMarkers: () => null }));
vi.mock('../../src/gl/components/GLBoardChrome.jsx', () => ({ GLBoardChrome: () => null }));
const reduit = { value: false };
vi.mock('../../src/gl/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => reduit.value,
}));

const entree = (id) => ({ id, renderer: 'sprite_cut', spriteCut: { stateFrames: etats } });
const TEMOIN = 'srv-temoin';
const EQUIPES = [1, 2, 3, 4].map((id) => ({
  id,
  name: `Équipe ${id}`,
  type: id < 3 ? 'gnome' : 'unicorn',
  color: '#65a30d',
  mascot_id: `srv-${id}`,
  position_marker_id: id,
}));
const MARKERS = [1, 2, 3, 4, 5].map((id) => ({
  id,
  label: `Case ${id}`,
  x_pct: id * 15,
  y_pct: 50,
  order_index: id,
}));
const plateau = {
  chapter: { map_image_url: '/maps/map-foret.svg' },
  markers: MARKERS,
  teams: EQUIPES,
  gameId: 7,
  canMoveMascot: false,
  canRequestAction: false,
  selectedTeamId: null,
  currentTeamId: 1,
  tableDeJeu: true,
  presentation: 'projection',
  tenirLayers: {
    carnet: { pages: [], empreintes: [], kraa: { x: 0.5, y: 0.5, etat: 'froid', at: 'a' } },
    voilePosition: -1,
  },
  evenements: [],
};
const etatDe = (id) => screen.getByTestId(`dessin-${id}`).dataset.state;
const DESSINS = [...EQUIPES.map((t) => t.mascot_id), TEMOIN];
const avancer = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
/** Les gestes vus pendant `ms`, relevés toutes les 200 ms : `{ dessin: Set(états) }`. */
async function releve(ms) {
  const vus = Object.fromEntries(DESSINS.map((id) => [id, new Set()]));
  let ensemble = 0;
  for (let t = 0; t < ms; t += 200) {
    await avancer(200);
    const actifs = DESSINS.filter((id) => etatDe(id) !== 'idle');
    ensemble = Math.max(ensemble, actifs.length);
    actifs.forEach((id) => vus[id].add(etatDe(id)));
  }
  return { vus, ensemble };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
  vi.stubGlobal(
    'Image',
    class {
      set src(_v) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  reduit.value = false;
  catalogue.value = {
    extraCatalogEntries: EQUIPES.map((t) => entree(t.mascot_id)),
    temoin: { id: TEMOIN },
    temoinCatalogEntries: [entree(TEMOIN)],
  };
});
afterEach(() => {
  glOverlayQueue.reset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Le plateau : des mascottes vivantes', () => {
  test('chaque équipe et l’oiseau font un geste en 40 s, deux à la fois au plus', async () => {
    render(<GLGameBoard {...plateau} />);
    const { vus, ensemble } = await releve(40000);
    DESSINS.forEach((id) => expect(vus[id].size, id).toBeGreaterThan(0));
    expect(ensemble).toBeLessThanOrEqual(2);
    // L'oiseau n'a que son répertoire : jamais un état de verdict, jamais un regard sur la carte.
    vus[TEMOIN].forEach((e) => expect(['eat', 'idle_back', 'play', 'build', 'dance']).toContain(e));
    const rythmes = new Set(DESSINS.map((id) => screen.getByTestId(`dessin-${id}`).dataset.rythme));
    expect(rythmes.size).toBe(DESSINS.length);
  });

  test('une question posée, une page ouverte, la fouille armée : rien que la respiration', async () => {
    const { rerender } = render(<GLGameBoard {...plateau} />);
    let demande;
    act(() => {
      demande = glOverlayQueue.request('question');
    });
    await avancer(1000);
    expect((await releve(30000)).ensemble).toBe(0);
    act(() => glOverlayQueue.release(demande));
    expect((await releve(20000)).ensemble).toBeGreaterThan(0);

    rerender(<GLGameBoard {...plateau} fouilleMode onFouille={() => {}} />);
    await avancer(1000);
    expect((await releve(30000)).ensemble).toBe(0);
  });

  test('la lecture en cours vient du conteneur (`GLMascottesCalmeProvider`)', async () => {
    render(
      <GLMascottesCalmeProvider value>
        <GLGameBoard {...plateau} />
      </GLMascottesCalmeProvider>,
    );
    expect((await releve(30000)).ensemble).toBe(0);
  });

  test('mouvement réduit : rien', async () => {
    reduit.value = true;
    render(<GLGameBoard {...plateau} />);
    expect((await releve(30000)).ensemble).toBe(0);
  });

  test('une page tenue : la joie, une fois ; l’état du dernier évènement ne dure plus', async () => {
    const evt = { id: 5, teamId: 3, eventType: 'page_tenue', payload: {} };
    // L'ancienne machine d'états resterait « joyeuse » jusqu'à l'évènement suivant.
    const mascotStateMachine = { getStateForTeam: () => 'happy' };
    const { rerender, unmount } = render(
      <GLGameBoard {...plateau} mascotStateMachine={mascotStateMachine} />,
    );
    expect(DESSINS.map(etatDe)).not.toContain('happy');
    rerender(<GLGameBoard {...plateau} evenements={[evt]} />);
    expect(['celebrate', 'happy_jump']).toContain(etatDe('srv-3'));
    await avancer(3000);
    expect(['celebrate', 'happy_jump']).not.toContain(etatDe('srv-3'));
    unmount();
    // Rechargement : l'évènement est déjà là, il ne se rejoue pas.
    render(<GLGameBoard {...plateau} evenements={[evt]} />);
    expect([...(await releve(6000)).vus['srv-3']]).not.toContain('celebrate');
  });
});

describe('Un pion, un oiseau', () => {
  const vieAvec = () => ({ graine: '7', magasin: creerMagasinDeGestes() });

  test('le geste se joue au repos seulement ; la marche prime', () => {
    const vie = vieAvec();
    const pion = (motion) => (
      <GLMascottesVivantesProvider value={vie}>
        <GLBoardMascot team={EQUIPES[0]} position={{ xp: 50, yp: 50 }} motion={motion} />
      </GLMascottesVivantesProvider>
    );
    const { rerender, container } = render(pion({}));
    act(() => vie.magasin.poser(1, 'map_read'));
    expect(etatDe('srv-1')).toBe('map_read');
    rerender(pion({ walking: true }));
    expect(etatDe('srv-1')).not.toBe('map_read');
    const style = container.querySelector('[data-gl-board-mascot]').style;
    expect(style.getPropertyValue('--gl-souffle')).toMatch(/^2\.\d+s$/);
    expect(style.getPropertyValue('--gl-souffle-depart')).toMatch(/^-?\d\.\d+s$/);
  });

  test('hors d’un plateau vivant, le pion est rendu comme avant', () => {
    const { container } = render(
      <GLBoardMascot team={EQUIPES[0]} position={{ xp: 50, yp: 50 }} motion={{}} />,
    );
    expect(screen.getByTestId('dessin-srv-1').dataset.rythme).toBe('');
    expect(
      container.querySelector('[data-gl-board-mascot]').style.getPropertyValue('--gl-souffle'),
    ).toBe('');
  });

  test('l’oiseau : son geste perché, jamais pendant le vol ni le verdict', async () => {
    const vie = vieAvec();
    const oiseau = (at) => (
      <GLMascottesVivantesProvider value={vie}>
        <GLKraaWitness
          table
          kraa={{ x: at === 'a' ? 0.2 : 0.7, y: 0.4, etat: 'froid', at }}
          pack={{ id: TEMOIN }}
          packEntries={[entree(TEMOIN)]}
        />
      </GLMascottesVivantesProvider>
    );
    const { rerender } = render(oiseau('a'));
    await avancer(100);
    act(() => vie.magasin.poser(ID_OISEAU, 'eat'));
    expect(etatDe(TEMOIN)).toBe('eat');
    rerender(oiseau('b'));
    expect(etatDe(TEMOIN)).not.toBe('eat');
    await avancer(KRAA_VOL_MS + 100);
    expect(etatDe(TEMOIN)).not.toBe('eat');
  });
});
