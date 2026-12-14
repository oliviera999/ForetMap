import { describe, test, expect, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import {
  GLChasseLayer,
  ETIQUETTE_MS,
  derniereEmpreinte,
  plumeSousLeVoile,
} from '../../src/gl/components/tenir/GLChasseLayer.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import {
  GLKraaWitness,
  KRAA_ETATS_DU_PACK,
  KRAA_VOL_MS,
} from '../../src/gl/components/tenir/GLKraaWitness.jsx';

const { apiGlMock } = vi.hoisted(() => ({ apiGlMock: vi.fn() }));
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGlMock(...args) }));

// Le sprite du pack : un repère, sans charger le moteur de rendu des mascottes.
vi.mock('../../src/gl/components/GLMascotRenderer.jsx', () => ({
  GLMascotRenderer: ({ mascotId, mascotState }) => (
    <span data-testid="kraa-sprite" data-mascot={mascotId} data-state={mascotState} />
  ),
}));
import { GLVoileLayer } from '../../src/gl/components/tenir/GLVoileLayer.jsx';
import { isOluFrozen, resetOluFreeze } from '../../src/gl/utils/glOluFreeze.js';
import {
  GLMascotCatalogProvider,
  useGLMascotCatalog,
} from '../../src/gl/context/GLMascotCatalogContext.jsx';

function SondeDuCatalogue() {
  const { mascots, temoin, temoinCatalogEntries } = useGLMascotCatalog();
  return (
    <span
      data-testid="sonde-catalogue"
      data-choix={mascots.map((m) => m.id).join(',')}
      data-temoin={temoin?.id || ''}
      data-entrees={temoinCatalogEntries.length}
    />
  );
}

describe('GLMascotCatalogProvider — le choix et le rendu du pack témoin (lot ecrans-10)', () => {
  const temoin = {
    id: 'srv-oiseau',
    label: 'Pack témoin',
    renderer: 'sprite_cut',
    spriteCut: { stateFrames: { idle: { srcs: ['/a.png'] } } },
  };

  test('compte : le catalogue de choix (sans le témoin) et le témoin à part', async () => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ mascots: [{ id: 'srv-gnome' }], assignments: [], temoin });
    render(
      <GLMascotCatalogProvider token="jeton">
        <SondeDuCatalogue />
      </GLMascotCatalogProvider>,
    );
    const sonde = await screen.findByTestId('sonde-catalogue');
    await vi.waitFor(() => expect(sonde).toHaveAttribute('data-temoin', 'srv-oiseau'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/mascots');
    expect(sonde).toHaveAttribute('data-choix', 'srv-gnome');
    expect(sonde).toHaveAttribute('data-entrees', '1');
  });

  // Le catalogue de rendu (`/affichage`, bug du 30/11/2026) : les mascottes des équipes pour
  // qu'elles s'animent, et le témoin toujours à part — jamais une liste de choix montée ici.
  test('tablette d’équipe ou projection : le catalogue de rendu, le témoin à part', async () => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ mascots: [{ id: 'srv-gnome' }], temoin });
    render(
      <GLMascotCatalogProvider token={null} temoinToken="jeton-equipe">
        <SondeDuCatalogue />
      </GLMascotCatalogProvider>,
    );
    const sonde = await screen.findByTestId('sonde-catalogue');
    await vi.waitFor(() => expect(sonde).toHaveAttribute('data-temoin', 'srv-oiseau'));
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/mascots/affichage');
    expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/mascots');
    expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/mascots/temoin');
    expect(sonde).toHaveAttribute('data-choix', 'srv-gnome');
    expect(sonde).toHaveAttribute('data-entrees', '1');
  });

  test('sans jeton ni témoin : rien n’est lu', () => {
    apiGlMock.mockReset();
    render(
      <GLMascotCatalogProvider token={null}>
        <SondeDuCatalogue />
      </GLMascotCatalogProvider>,
    );
    expect(apiGlMock).not.toHaveBeenCalled();
  });
});

const FORBIDDEN =
  /monstre|ennemi|attaque|poursui|corbeau|Krâ|Kraa|Grise|\bfaux\b|raté|perdu|classement/;

afterEach(() => resetOluFreeze());

describe('GLChasseLayer', () => {
  test('empreintes et contours publics, oiseau témoin muet (aria-hidden, sans texte), Olu gelé', () => {
    const carnet = {
      pages: [
        { zoneKey: 'z1', etat: 'endormie', contour: null },
        { zoneKey: 'z2', etat: 'revelee', contour: { x: 0.4, y: 0.5 } },
      ],
      empreintes: [
        { id: 1, teamId: 7, x: 0.1, y: 0.2, verdict: 'chaud' },
        { id: 2, teamId: 8, x: 0.9, y: 0.9, verdict: 'froid' },
      ],
      kraa: { x: 0.1, y: 0.2, etat: 'chaud', at: '2026-11-06T10:00:00Z' },
    };
    const { container } = render(
      <GLChasseLayer carnet={carnet} teams={[{ id: 7, color: '#111' }]} />,
    );
    expect(container.querySelectorAll('.gl-chasse-empreinte')).toHaveLength(2);
    expect(container.querySelectorAll('.gl-chasse-contour')).toHaveLength(1);
    expect(container.querySelector('polygon')).toBeNull();
    const kraa = screen.getByTestId('gl-kraa');
    expect(kraa).toHaveAttribute('aria-hidden', 'true');
    expect(kraa).toHaveAttribute('data-etat', 'chaud');
    expect(kraa.textContent).toBe('');
    expect(kraa.style.left).toBe('10%');
    expect(isOluFrozen()).toBe(true);
    expect(container.textContent).not.toMatch(FORBIDDEN);
  });

  test('sans carnet : rien ; sans oiseau : pas de silhouette', () => {
    const { container, rerender } = render(<GLChasseLayer carnet={null} />);
    expect(container.innerHTML).toBe('');
    rerender(<GLChasseLayer carnet={{ pages: [], empreintes: [], kraa: null }} />);
    expect(screen.queryByTestId('gl-kraa')).toBeNull();
    act(() => resetOluFreeze());
    expect(isOluFrozen()).toBe(false);
  });
});

describe('GLChasseLayer — table de jeu : les plumes de l’oiseau (lot ecrans-10)', () => {
  const carnet = (extra = {}) => ({
    pages: [],
    empreintes: [
      { id: 1, teamId: 7, x: 0.1, y: 0.2, verdict: 'chaud', sonde: false },
      { id: 2, teamId: 8, x: 0.9, y: 0.9, verdict: 'froid', sonde: false },
      { id: 3, teamId: 7, x: 0.5, y: 0.5, verdict: 'tiede', sonde: true },
    ],
    kraa: { x: 0.5, y: 0.5, etat: 'tiede', at: '2026-11-30T10:00:00Z' },
    ...extra,
  });
  const teams = [
    { id: 7, color: '#3366cc' },
    { id: 8, color: '#cc3366' },
  ];

  test('plus de disque pour une fouille : une plume par empreinte, sonde comprise', () => {
    const { container } = render(<GLChasseLayer carnet={carnet()} teams={teams} table />);
    expect(container.querySelectorAll('.gl-chasse-empreinte')).toHaveLength(0);
    const plumes = screen.getAllByTestId('gl-plume');
    expect(plumes.map((p) => p.getAttribute('data-verdict'))).toEqual(['chaud', 'froid', 'tiede']);
    const sonde = plumes[2];
    expect(sonde).toHaveAttribute('data-sonde', 'true');
    expect(sonde).toHaveAttribute('data-posture', 'penchee');
    expect(sonde.style.getPropertyValue('--gl-team-color')).toBe('#3366cc');
    expect(screen.getByTestId('gl-plumes')).toHaveAttribute('aria-hidden', 'true');
    // L'oiseau reste muet : ni texte, ni nom.
    const kraa = screen.getByTestId('gl-kraa');
    expect(kraa).toHaveAttribute('aria-hidden', 'true');
    expect(kraa.textContent).toBe('');
    expect(container.textContent).not.toMatch(FORBIDDEN);
  });

  test('page tenue : l’oiseau reprend les plumes à moins de 6 % du centre de sa zone', () => {
    const avecPage = carnet({
      pages: [{ zoneKey: 'z1', etat: 'tenue', contour: { x: 0.12, y: 0.22 } }],
    });
    render(<GLChasseLayer carnet={avecPage} teams={teams} table />);
    const verdicts = screen.getAllByTestId('gl-plume').map((p) => p.getAttribute('data-verdict'));
    // La plume « chaud » (à 2,8 % du centre) n'est plus rendue ; les autres restent.
    expect(verdicts).toEqual(['froid', 'tiede']);
    // Rien n'est effacé du carnet : affichage seulement.
    expect(avecPage.empreintes).toHaveLength(3);
  });

  test('page qui tient sous nos yeux : la plume proche s’envole une seconde, puis disparaît', () => {
    vi.useFakeTimers();
    try {
      const sansPage = carnet({
        pages: [{ zoneKey: 'z1', etat: 'trouvee', contour: { x: 0.12, y: 0.22 } }],
      });
      const { rerender } = render(<GLChasseLayer carnet={sansPage} teams={teams} table />);
      expect(screen.getAllByTestId('gl-plume')).toHaveLength(3);
      const tenue = { ...sansPage, pages: [{ ...sansPage.pages[0], etat: 'tenue' }] };
      rerender(<GLChasseLayer carnet={tenue} teams={teams} table />);
      const envol = screen
        .getAllByTestId('gl-plume')
        .find((p) => p.getAttribute('data-verdict') === 'chaud');
      expect(envol).toHaveClass('is-envol');
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(screen.getAllByTestId('gl-plume')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('sous le voile, la plume pâlit avec la peinture', () => {
    const chemin = [
      { x_pct: 0, y_pct: 20 },
      { x_pct: 30, y_pct: 20 },
    ];
    expect(plumeSousLeVoile({ x: 10, y: 22 }, chemin, [])).toBe(true);
    expect(plumeSousLeVoile({ x: 10, y: 40 }, chemin, [])).toBe(false);
    expect(plumeSousLeVoile({ x: 70, y: 70 }, [], [{ x: 72, y: 71 }])).toBe(true);
    render(<GLChasseLayer carnet={carnet()} teams={teams} table cheminRecouvert={chemin} />);
    const [chaud, froid] = screen.getAllByTestId('gl-plume');
    expect(chaud).toHaveClass('is-sous-voile');
    expect(froid).not.toHaveClass('is-sous-voile');
  });

  test('interrupteur coupé : le disque d’avant, aucune plume', () => {
    const { container } = render(<GLChasseLayer carnet={carnet()} teams={teams} />);
    expect(container.querySelectorAll('.gl-chasse-empreinte')).toHaveLength(3);
    expect(screen.queryByTestId('gl-plume')).toBeNull();
    expect(screen.getByTestId('gl-kraa')).not.toHaveAttribute('data-phase');
  });
});

describe('GLChasseLayer — les plumes se lisent de loin (lot L2 du tableau)', () => {
  const teams = [
    { id: 7, name: 'Licornes A', color: '#3366cc' },
    { id: 8, name: 'Gnomes B', color: '#cc3366' },
  ];
  const empreintes = [
    { id: 1, teamId: 7, roundNumber: 2, x: 0.1, y: 0.2, verdict: 'chaud' },
    { id: 4, teamId: 8, roundNumber: 3, x: 0.9, y: 0.9, verdict: 'froid' },
    { id: 6, teamId: 7, roundNumber: 3, x: 0.5, y: 0.5, verdict: 'tiede' },
  ];
  const carnet = (liste = empreintes) => ({ pages: [], empreintes: liste, kraa: null });
  const plumeDe = (id) =>
    screen.getAllByTestId('gl-plume').find((p) => p.getAttribute('data-empreinte-id') === id);

  test('derniereEmpreinte : le plus grand id parmi celles du tour en cours', () => {
    expect(derniereEmpreinte(empreintes, 3)).toBe(empreintes[2]);
    expect(derniereEmpreinte(empreintes, 2)).toBe(empreintes[0]);
    expect(derniereEmpreinte(empreintes, 4)).toBeNull();
    expect(derniereEmpreinte(empreintes, null)).toBeNull();
    expect(derniereEmpreinte(null, 3)).toBeNull();
    // L'ordre servi (id décroissant) n'importe pas ; un id numérique en chaîne se compare en nombre.
    expect(
      derniereEmpreinte(
        [
          { id: '10', roundNumber: 1 },
          { id: '9', roundNumber: 1 },
        ],
        1,
      ).id,
    ).toBe('10');
  });

  test('ancienne : un tour passé ; dernière : la plus récente du tour en cours', () => {
    render(<GLChasseLayer carnet={carnet()} teams={teams} table tourCourant={3} />);
    expect(plumeDe('1')).toHaveClass('is-ancienne');
    expect(plumeDe('1')).not.toHaveClass('is-derniere');
    expect(plumeDe('4')).not.toHaveClass('is-ancienne');
    expect(plumeDe('4')).not.toHaveClass('is-derniere');
    expect(plumeDe('6')).toHaveClass('is-derniere');
    expect(plumeDe('6')).not.toHaveClass('is-ancienne');
    // Halo par verdict ; la plume froide du tour en cours a le sien.
    expect(plumeDe('4')).toHaveClass('gl-plume--halo-froid');
    expect(plumeDe('4').querySelector('.gl-plume__halo')).not.toBeNull();
    expect(plumeDe('1').querySelector('.gl-plume__halo')).toBeNull();
  });

  test('tour inconnu : ni ancienne, ni dernière (rien de plus qu’avant)', () => {
    render(<GLChasseLayer carnet={carnet()} teams={teams} table />);
    for (const p of screen.getAllByTestId('gl-plume')) {
      expect(p).not.toHaveClass('is-ancienne');
      expect(p).not.toHaveClass('is-derniere');
    }
  });

  test('projection : « Licornes A : tiède » au-dessus de la nouvelle plume, 5 s, puis plus rien', () => {
    vi.useFakeTimers();
    try {
      const debut = empreintes.slice(0, 2);
      const { rerender } = render(
        <GLChasseLayer carnet={carnet(debut)} teams={teams} table projection tourCourant={3} />,
      );
      // Au premier rendu (rechargement), rien ne s'annonce.
      expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
      rerender(<GLChasseLayer carnet={carnet()} teams={teams} table projection tourCourant={3} />);
      const etiquette = screen.getByTestId('gl-plume-etiquette');
      expect(etiquette.textContent).toBe('Licornes A : tiède');
      expect(etiquette).toHaveAttribute('data-empreinte-id', '6');
      expect(etiquette.style.getPropertyValue('--gl-plume-x')).toBe('50%');
      expect(findForbiddenString(etiquette.textContent)).toBeNull();
      expect(etiquette.textContent).not.toMatch(FORBIDDEN);
      act(() => {
        vi.advanceTimersByTime(ETIQUETTE_MS - 100);
      });
      expect(screen.getByTestId('gl-plume-etiquette')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
      // L'anneau reste sur la dernière plume.
      expect(plumeDe('6')).toHaveClass('is-derniere');
      expect(ETIQUETTE_MS).toBe(5000);
    } finally {
      vi.useRealTimers();
    }
  });

  test('chaque verdict a son mot ; une page : « une page »', () => {
    const debut = empreintes.slice(0, 2);
    const { rerender } = render(
      <GLChasseLayer carnet={carnet(debut)} teams={teams} table projection tourCourant={3} />,
    );
    rerender(
      <GLChasseLayer
        carnet={carnet([
          ...debut,
          { id: 9, teamId: 8, roundNumber: 3, x: 0.3, y: 0.7, verdict: 'zone' },
        ])}
        teams={teams}
        table
        projection
        tourCourant={3}
      />,
    );
    expect(screen.getByTestId('gl-plume-etiquette').textContent).toBe('Gnomes B : une page');
  });

  test('près du bord haut et gauche : l’étiquette passe dessous et s’aligne sur la plume', () => {
    const debut = empreintes.slice(0, 2);
    const { rerender } = render(
      <GLChasseLayer carnet={carnet(debut)} teams={teams} table projection tourCourant={3} />,
    );
    const coin = { id: 11, teamId: 7, roundNumber: 3, x: 0.05, y: 0.05, verdict: 'chaud' };
    rerender(
      <GLChasseLayer
        carnet={carnet([...debut, coin])}
        teams={teams}
        table
        projection
        tourCourant={3}
      />,
    );
    const etiquette = screen.getByTestId('gl-plume-etiquette');
    expect(etiquette).toHaveClass('gl-plume-etiquette--dessous');
    expect(etiquette).toHaveClass('gl-plume-etiquette--gauche');
    expect(etiquette).not.toHaveClass('gl-plume-etiquette--droite');
    expect(etiquette.textContent).toBe('Licornes A : chaud');
  });

  test('hors projection (tablette) : l’anneau, jamais d’étiquette', () => {
    const debut = empreintes.slice(0, 2);
    const { rerender } = render(
      <GLChasseLayer carnet={carnet(debut)} teams={teams} table tourCourant={3} />,
    );
    rerender(<GLChasseLayer carnet={carnet()} teams={teams} table tourCourant={3} />);
    expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
    expect(plumeDe('6')).toHaveClass('is-derniere');
  });

  test('une empreinte d’un tour passé qui arrive : aucune étiquette', () => {
    const debut = empreintes.slice(1);
    const { rerender } = render(
      <GLChasseLayer carnet={carnet(debut)} teams={teams} table projection tourCourant={3} />,
    );
    rerender(
      <GLChasseLayer
        carnet={carnet([
          ...debut,
          { id: 12, teamId: 7, roundNumber: 2, x: 0.2, y: 0.3, verdict: 'chaud' },
        ])}
        teams={teams}
        table
        projection
        tourCourant={3}
      />,
    );
    expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
    expect(plumeDe('12')).toHaveClass('is-ancienne');
  });

  test('le tour qui arrive après le carnet n’annonce pas une fouille déjà là', () => {
    const { rerender } = render(
      <GLChasseLayer carnet={carnet()} teams={teams} table projection tourCourant={null} />,
    );
    rerender(<GLChasseLayer carnet={carnet()} teams={teams} table projection tourCourant={3} />);
    expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
  });

  test('table coupée (disque) : halo par verdict, tours passés pâlis', () => {
    const { container } = render(<GLChasseLayer carnet={carnet()} teams={teams} tourCourant={3} />);
    const disques = [...container.querySelectorAll('.gl-chasse-empreinte')];
    expect(disques).toHaveLength(3);
    const [ancien, froid, tiede] = disques;
    expect(ancien).toHaveClass('is-ancienne');
    expect(froid).not.toHaveClass('is-ancienne');
    expect(tiede).not.toHaveClass('is-ancienne');
    const halos = [...container.querySelectorAll('.gl-chasse-halo')];
    // Pas de halo pour un tour passé.
    expect(halos.map((h) => h.getAttribute('class'))).toEqual([
      'gl-chasse-halo gl-plume--halo-froid',
      'gl-chasse-halo gl-plume--halo-tiede',
    ]);
    expect(screen.queryByTestId('gl-plume-etiquette')).toBeNull();
  });
});

describe('GLKraaWitness — table de jeu : l’oiseau vole et se pose (lot ecrans-10)', () => {
  const pack = { id: 'srv-oiseau', label: 'Pack témoin' };
  const kraa = (etat, at, x = 0.3) => ({ x, y: 0.4, etat, at });

  test('sans pack : la silhouette ; il vole 0,9 s, joue le verdict 1,6 s, puis reste perché', () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(<GLKraaWitness kraa={kraa('froid', 'a')} table />);
      const oiseau = () => screen.getByTestId('gl-kraa');
      // Premier rendu : déjà posé, rien ne rejoue.
      expect(oiseau()).toHaveAttribute('data-phase', 'perche');
      expect(oiseau()).toHaveAttribute('data-rendu', 'silhouette');
      rerender(<GLKraaWitness kraa={kraa('chaud', 'b', 0.6)} table />);
      expect(oiseau()).toHaveAttribute('data-phase', 'vol');
      expect(oiseau()).toHaveClass('is-vol');
      expect(oiseau().style.getPropertyValue('--gl-kraa-x')).toBe('60%');
      expect(isOluFrozen()).toBe(true);
      act(() => {
        vi.advanceTimersByTime(KRAA_VOL_MS);
      });
      expect(oiseau()).toHaveAttribute('data-phase', 'pose');
      expect(oiseau()).toHaveClass('is-playing');
      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(oiseau()).toHaveAttribute('data-phase', 'perche');
      expect(oiseau().querySelector('svg.gl-kraa__svg')).not.toBeNull();
      expect(oiseau().textContent).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  test('avec le pack du témoin : le sprite, l’état du verdict en se posant, puis idle', () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <GLKraaWitness kraa={kraa('froid', 'a')} table pack={pack} packEntries={[]} />,
      );
      const oiseau = () => screen.getByTestId('gl-kraa');
      expect(oiseau()).toHaveAttribute('data-rendu', 'pack');
      expect(oiseau()).toHaveAttribute('data-etat-pack', 'idle');
      rerender(<GLKraaWitness kraa={kraa('zone', 'b')} table pack={pack} packEntries={[]} />);
      // En vol, la silhouette aux ailes battantes.
      expect(oiseau()).toHaveAttribute('data-rendu', 'silhouette');
      act(() => {
        vi.advanceTimersByTime(KRAA_VOL_MS);
      });
      expect(oiseau()).toHaveAttribute('data-rendu', 'pack');
      expect(oiseau()).toHaveAttribute('data-etat-pack', 'dig');
      expect(screen.getByTestId('kraa-sprite')).toHaveAttribute('data-state', 'dig');
      expect(screen.getByTestId('kraa-sprite')).toHaveAttribute('data-mascot', 'srv-oiseau');
      act(() => {
        vi.advanceTimersByTime(1600);
      });
      expect(oiseau()).toHaveAttribute('data-etat-pack', 'idle');
      expect(oiseau()).toHaveAttribute('aria-hidden', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  test('la table verdict → état du pack', () => {
    expect(KRAA_ETATS_DU_PACK).toEqual({
      froid: 'idle_side',
      tiede: 'search',
      chaud: 'happy_jump',
      zone: 'dig',
      page_trouvee: 'treasure',
      page_tenue: 'celebrate',
      deja_trouvee: 'sleep',
    });
  });

  test('mouvement réduit : posé, sans vol ni état animé', () => {
    const { rerender } = render(
      <GLKraaWitness kraa={kraa('froid', 'a')} table prefersReducedMotion pack={pack} />,
    );
    rerender(
      <GLKraaWitness kraa={kraa('chaud', 'b', 0.7)} table prefersReducedMotion pack={pack} />,
    );
    const oiseau = screen.getByTestId('gl-kraa');
    expect(oiseau).toHaveAttribute('data-phase', 'perche');
    expect(oiseau).toHaveClass('gl-kraa--reduced');
    expect(oiseau).toHaveAttribute('data-etat-pack', 'idle');
  });
});

// La table de jeu (voile qui pâlit) est testée dans `GLVoileLayer.test.jsx` (lot ecrans-9) ;
// ici, l'affichage d'avant, rendu quand l'interrupteur de la table est coupé.
describe('GLVoileLayer — interrupteur coupé : la bande grise d’avant', () => {
  const markers = [0, 1, 2, 3].map((i) => ({
    id: i + 1,
    order_index: i,
    x_pct: 10 + i * 20,
    y_pct: 50,
  }));

  test('position −1 : rien ; position 1 : bande sur les cases 0–1, légende « le voile »', () => {
    const { container, rerender } = render(<GLVoileLayer markers={markers} position={-1} />);
    expect(container.innerHTML).toBe('');
    rerender(<GLVoileLayer markers={markers} position={1} />);
    const layer = screen.getByRole('img', { name: 'le voile' });
    expect(layer).toHaveAttribute('data-position', '1');
    expect(container.querySelectorAll('.gl-voile-case')).toHaveLength(2);
    expect(container.querySelector('.gl-voile-bande')).toHaveAttribute('points', '10,50 30,50');
    expect(container.textContent).not.toMatch(FORBIDDEN);
    // Hors projection : ni modificateur, ni contour.
    expect(layer.classList.contains('gl-voile-layer--projection')).toBe(false);
    expect(container.querySelector('.gl-voile-contour')).toBeNull();
  });

  test('variante « projection » : bande cernée d’un contour, toujours sans pictogramme', () => {
    const { container } = render(
      <GLVoileLayer markers={markers} position={2} variante="projection" />,
    );
    const layer = screen.getByRole('img', { name: 'le voile' });
    expect(layer.getAttribute('class')).toBe('gl-voile-layer gl-voile-layer--projection');
    const contour = container.querySelector('.gl-voile-contour');
    const bande = container.querySelector('.gl-voile-bande');
    expect(contour).toHaveAttribute('points', '10,50 30,50 50,50');
    expect(bande).toHaveAttribute('points', '10,50 30,50 50,50');
    // Le contour passe sous la bande.
    expect(contour.compareDocumentPosition(bande) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Rien d'autre qu'une ligne et des disques : ni image, ni texte, ni visage.
    expect([...layer.children].map((n) => n.tagName.toLowerCase()).sort()).toEqual(
      ['circle', 'circle', 'circle', 'polyline', 'polyline'].sort(),
    );
    expect(container.textContent).toBe('');
  });

  test('variante « projection », une seule case recouverte : pas de ligne, pas de contour', () => {
    const { container } = render(
      <GLVoileLayer markers={markers} position={0} variante="projection" />,
    );
    expect(container.querySelectorAll('.gl-voile-case')).toHaveLength(1);
    expect(container.querySelector('.gl-voile-contour')).toBeNull();
  });
});
