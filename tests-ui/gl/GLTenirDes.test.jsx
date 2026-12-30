import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import {
  GLTenirDes,
  TENIR_DES_ATTENTE_MAX_MS,
  TENIR_DES_RESULTAT_MS,
  TENIR_DES_ROULEMENT_APRES_MS,
  TENIR_DES_ROULEMENT_MS,
  TENIR_DES_SAUT_MS,
  additionDesDes,
  dureeDuPion,
  jetDeLEquipe,
  totalHorsDesDes,
  useGlTenirDes,
} from '../../src/gl/components/tenir/GLTenirDes.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import { MAP_VIEW_MASCOT_MOVE_MS } from '../../src/shared/mascot/mapViewMascotMotion.js';

const EQUIPE = 2;
const avant = [{ id: 1, teamId: EQUIPE, eventType: 'tour_ouvert', payload: {} }];
const jet = (id, extra = {}) => ({
  id,
  teamId: EQUIPE,
  eventType: 'dice_roll',
  payload: { mode: 'serveur', faces: [5, 3], values: [5, 3], total: 8, serverRoll: true, ...extra },
});
const equipes = (index) => [
  { id: EQUIPE, name: 'Les Lucioles', position_marker_id: index, position_x_pct: index * 10 },
  { id: 9, name: 'Les Hiboux', position_marker_id: 1, position_x_pct: 10 },
];

function lesDes(props) {
  return renderHook((p) => useGlTenirDes(p), { initialProps: props });
}

describe('les dés de la tablette : helpers', () => {
  test('jetDeLEquipe : le dernier jet de l’équipe, après la lecture de départ', () => {
    const evts = [
      ...avant,
      jet(4),
      { id: 5, teamId: 9, eventType: 'dice_roll', payload: { faces: [1, 1], total: 2 } },
      jet(6, { faces: [2], values: [2], total: 2 }),
    ];
    expect(jetDeLEquipe(evts, EQUIPE)).toMatchObject({ id: 6, faces: [2], mode: 'serveur' });
    expect(jetDeLEquipe(evts, EQUIPE, { depuisId: 6 })).toBeNull();
    expect(jetDeLEquipe(evts, 9)).toMatchObject({ id: 5, mode: 'physique' });
    // Au camp, le jet fait avancer l'équipe la plus en retard : c'est son pion qui avance.
    expect(jetDeLEquipe([jet(7, { beneficiaryTeamId: 9 })], EQUIPE).beneficiaireId).toBe(9);
    // Une avance libre n'est pas un jet.
    expect(
      jetDeLEquipe([{ id: 8, teamId: EQUIPE, eventType: 'avance_libre', payload: {} }], EQUIPE),
    ).toBeNull();
  });

  test('additionDesDes : « {a} + {b} = {total} », un seul dé « {a} »', () => {
    expect(additionDesDes({ faces: [5, 3], total: 8 })).toBe('5 + 3 = 8');
    expect(additionDesDes({ faces: [4], total: 4 })).toBe('4');
    // La Cordée peut faire avancer plus loin : le total s'écrit à part, l'addition ne ment pas.
    expect(additionDesDes({ faces: [2, 1], total: 9 })).toBe('2 + 1');
    expect(additionDesDes({ faces: [], total: 7 })).toBe('');
    for (const t of ['5 + 3 = 8', '4']) expect(findForbiddenString(t)).toBeNull();
  });

  test('totalHorsDesDes : seulement quand les faces ne disent pas le total', () => {
    expect(totalHorsDesDes({ faces: [5, 3], total: 8 })).toBeNull();
    expect(totalHorsDesDes({ faces: [4], total: 4 })).toBeNull();
    expect(totalHorsDesDes({ faces: [2, 1], total: 9 })).toBe(9);
    expect(totalHorsDesDes({ faces: [], total: 7 })).toBe(7);
    expect(totalHorsDesDes({ faces: [5, 3] })).toBeNull();
  });

  test('dureeDuPion : un saut par case, borné ; rien en mouvement réduit', () => {
    // Le pas du pion est celui du plateau.
    expect(TENIR_DES_SAUT_MS).toBe(MAP_VIEW_MASCOT_MOVE_MS);
    expect(dureeDuPion(2)).toBe(1100);
    expect(dureeDuPion(10)).toBe(3000);
    expect(dureeDuPion(4, true)).toBe(0);
  });
});

describe('useGlTenirDes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('un jet déjà là à l’ouverture de l’écran ne roule pas', () => {
    const { result } = lesDes({ events: [...avant, jet(4)], teamId: EQUIPE, teams: equipes(3) });
    expect(result.current.vue).toBeNull();
  });

  test('jet vu sur un autre appareil de l’équipe : les mêmes dés roulent, tombent sur les faces servies, puis le pion', () => {
    const teamsAvant = equipes(1);
    const { result, rerender } = lesDes({ events: avant, teamId: EQUIPE, teams: teamsAvant });
    expect(result.current.vue).toBeNull();
    const teamsApres = equipes(9);
    rerender({ events: [...avant, jet(4)], teamId: EQUIPE, teams: teamsApres });
    expect(result.current.vue).toMatchObject({ etape: 'roule', nombre: 2, texte: null });
    // Le pion reste où il était tant que les dés roulent.
    const lucioles = () => result.current.teams.find((t) => t.id === EQUIPE);
    expect(lucioles().position_marker_id).toBe(1);
    expect(result.current.teams.find((t) => t.id === 9)).toBe(teamsApres[1]);

    act(() => vi.advanceTimersByTime(TENIR_DES_ROULEMENT_MS));
    expect(result.current.vue).toMatchObject({ etape: 'pose', faces: [5, 3], texte: '5 + 3 = 8' });
    expect(lucioles().position_marker_id).toBe(1);

    act(() => vi.advanceTimersByTime(TENIR_DES_RESULTAT_MS));
    expect(result.current.vue.etape).toBe('pion');
    // L'addition lue, le pion avance : le plateau reçoit l'état servi.
    expect(result.current.teams).toBe(teamsApres);

    act(() => vi.advanceTimersByTime(dureeDuPion(8)));
    expect(result.current.vue).toBeNull();
  });

  test('sur l’appareil qui lance : les cubes roulent dès le toucher, puis tombent sur les faces', () => {
    const { result, rerender } = lesDes({ events: avant, teamId: EQUIPE, teams: equipes(1) });
    act(() => result.current.attendre(2));
    expect(result.current.vue).toMatchObject({ etape: 'attente', nombre: 2 });
    act(() => vi.advanceTimersByTime(200));
    rerender({ events: [...avant, jet(4)], teamId: EQUIPE, teams: equipes(9) });
    expect(result.current.vue.etape).toBe('roule');
    // 1 s depuis le toucher.
    act(() => vi.advanceTimersByTime(TENIR_DES_ROULEMENT_MS - 200 - 1));
    expect(result.current.vue.etape).toBe('roule');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.vue).toMatchObject({ etape: 'pose', texte: '5 + 3 = 8' });
  });

  test('un jet lent à venir : les cubes roulent encore un peu une fois les faces connues', () => {
    const { result, rerender } = lesDes({ events: avant, teamId: EQUIPE, teams: equipes(1) });
    act(() => result.current.attendre(2));
    act(() => vi.advanceTimersByTime(5000));
    rerender({ events: [...avant, jet(4)], teamId: EQUIPE, teams: equipes(9) });
    act(() => vi.advanceTimersByTime(TENIR_DES_ROULEMENT_APRES_MS - 1));
    expect(result.current.vue.etape).toBe('roule');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.vue.etape).toBe('pose');
  });

  test('aucune attente sans sortie : jet refusé, ou jet qui ne vient pas', () => {
    const { result } = lesDes({ events: avant, teamId: EQUIPE, teams: equipes(1) });
    act(() => result.current.attendre(1));
    expect(result.current.vue).toMatchObject({ etape: 'attente', nombre: 1 });
    act(() => result.current.annuler());
    expect(result.current.vue).toBeNull();
    act(() => result.current.attendre(2));
    act(() => vi.advanceTimersByTime(TENIR_DES_ATTENTE_MAX_MS));
    expect(result.current.vue).toBeNull();
  });

  test('mouvement réduit : les faces tout de suite', () => {
    const { result, rerender } = lesDes({
      events: avant,
      teamId: EQUIPE,
      teams: equipes(1),
      reducedMotion: true,
    });
    rerender({
      events: [...avant, jet(4)],
      teamId: EQUIPE,
      teams: equipes(9),
      reducedMotion: true,
    });
    expect(result.current.vue).toMatchObject({
      etape: 'pose',
      faces: [5, 3],
      texte: '5 + 3 = 8',
      reduit: true,
    });
    act(() => vi.advanceTimersByTime(TENIR_DES_RESULTAT_MS));
    expect(result.current.vue).toBeNull();
  });

  test('dés physiques (faces saisies) : posés tout de suite, sans roulement', () => {
    const { result, rerender } = lesDes({ events: avant, teamId: EQUIPE, teams: equipes(1) });
    rerender({
      events: [...avant, jet(4, { mode: 'physique', serverRoll: false, faces: [1, 1], total: 2 })],
      teamId: EQUIPE,
      teams: equipes(3),
    });
    expect(result.current.vue).toMatchObject({ etape: 'pose', texte: '1 + 1 = 2' });
  });

  test('le jet d’une autre équipe ne roule pas sur cette tablette', () => {
    const { result, rerender } = lesDes({ events: avant, teamId: EQUIPE, teams: equipes(1) });
    rerender({
      events: [...avant, { ...jet(4), teamId: 9 }],
      teamId: EQUIPE,
      teams: equipes(1),
    });
    expect(result.current.vue).toBeNull();
  });
});

describe('GLTenirDes', () => {
  test('faces affichées = faces servies ; l’addition pour un lecteur d’écran seulement', () => {
    const { container } = render(
      <GLTenirDes vue={{ etape: 'pose', faces: [5, 3], nombre: 2, texte: '5 + 3 = 8' }} />,
    );
    const cubes = screen.getAllByTestId('gl-dice-cube');
    expect(cubes.map((c) => c.getAttribute('data-value'))).toEqual(['5', '3']);
    expect(cubes[0]).not.toHaveClass('is-rolling');
    const addition = screen.getByTestId('gl-tenir-des-texte');
    expect(addition).toHaveTextContent('5 + 3 = 8');
    expect(addition).toHaveClass('gl-visually-hidden');
    expect(addition.closest('[aria-live="polite"]')).not.toBeNull();
    // Rien d'écrit sous les dés.
    expect(container.querySelector('.gl-tenir-des__texte')).toBeNull();
  });

  test('un total que les dés ne disent pas : ce nombre seul se voit', () => {
    render(<GLTenirDes vue={{ etape: 'pose', faces: [2, 1], texte: '2 + 1', total: 9 }} />);
    expect(screen.getByTestId('gl-tenir-des-total')).toHaveTextContent(/^9$/);
    expect(screen.getByTestId('gl-tenir-des-total')).not.toHaveClass('gl-visually-hidden');
    expect(screen.getByTestId('gl-tenir-des-texte')).toHaveClass('gl-visually-hidden');
  });

  test('un seul dé : « {a} »', () => {
    render(<GLTenirDes vue={{ etape: 'pion', faces: [4], nombre: 1, texte: '4' }} />);
    expect(screen.getAllByTestId('gl-dice-cube')).toHaveLength(1);
    expect(screen.getByTestId('gl-tenir-des-texte')).toHaveTextContent(/^4$/);
  });

  test('pendant le roulement : les cubes roulent, sans face ni addition', () => {
    render(<GLTenirDes vue={{ etape: 'roule', faces: [5, 3], nombre: 2, texte: null }} />);
    const cubes = screen.getAllByTestId('gl-dice-cube');
    expect(cubes).toHaveLength(2);
    for (const c of cubes) {
      expect(c).toHaveClass('is-rolling');
      expect(c).toHaveAttribute('data-value', '');
    }
    expect(screen.queryByTestId('gl-tenir-des-texte')).toBeNull();
  });

  test('mouvement réduit, en attente du jet : des cubes posés, sans roulement', () => {
    render(
      <GLTenirDes vue={{ etape: 'attente', faces: [], nombre: 2, texte: null, reduit: true }} />,
    );
    const cubes = screen.getAllByTestId('gl-dice-cube-placeholder');
    expect(cubes).toHaveLength(2);
    expect(cubes[0]).not.toHaveClass('is-rolling');
  });
});
