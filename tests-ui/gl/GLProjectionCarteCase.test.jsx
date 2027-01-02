import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { GLProjectionCarteCase } from '../../src/gl/components/tenir/projection/GLProjectionCarteCase.jsx';
import {
  CARTE_CASE_ATTENTE_MAX_MS,
  CARTE_CASE_MS,
  carteDeLaCase,
  placerCarteDeCase,
  textePuis,
} from '../../src/gl/components/tenir/projection/glCarteDeLaCase.js';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot case-1 (`DEC-138`) — la carte de la case en projection : à l'arrivée d'une équipe, le nom,
 * la description (base) et l'effet (moteur) de la case, accrochés à elle ; jamais sur une case
 * question, au départ, au camp ni avec une péripétie ; fermée à 8 s, au geste suivant, d'un
 * toucher en pilotée, ou par une question (file des surcouches).
 */

const MARKERS = [
  {
    id: 1,
    event_type: 'start',
    label: 'Départ',
    description: 'Le départ.',
    x_pct: 8,
    y_pct: 80,
    order_index: 0,
  },
  {
    id: 2,
    event_type: 'behavior',
    label: 'Éclaircie bienvenue',
    description: 'Le soleil perce les nuages : la caravane reprend courage.',
    x_pct: 22,
    y_pct: 30,
    order_index: 1,
  },
  {
    id: 3,
    event_type: 'quiz',
    label: 'Question',
    description: 'Une question.',
    x_pct: 40,
    y_pct: 40,
    order_index: 2,
  },
  {
    id: 4,
    event_type: 'behavior',
    label: 'Clairière',
    description: 'Une clairière tranquille.',
    x_pct: 78,
    y_pct: 72,
    order_index: 3,
  },
  {
    id: 5,
    event_type: 'behavior',
    label: 'Sans texte',
    description: '',
    x_pct: 60,
    y_pct: 50,
    order_index: 4,
  },
  {
    id: 6,
    event_type: 'story',
    label: 'Le camp',
    description: 'Le camp.',
    x_pct: 92,
    y_pct: 18,
    order_index: 5,
  },
];

const AVANT = [{ id: 10, eventType: 'tour_ouvert', teamId: null, payload: { roundNumber: 1 } }];
const jet = (id, total = 4, teamId = 7) => ({
  id,
  eventType: 'dice_roll',
  teamId,
  payload: { total, faces: [total], mode: 'serveur' },
});
const move = (id, markerId, payload = {}, teamId = 7) => ({
  id,
  eventType: 'move',
  teamId,
  payload: { markerId, fromDice: true, ...payload },
});
const effet = (id, markerId, effectSummary, teamId = 7) => ({
  id,
  eventType: 'marker_effect',
  teamId,
  payload: { markerId, effectSummary },
});

const ARRIVEE_A_EFFET = [
  ...AVANT,
  jet(11),
  move(12, 2),
  effet(13, 2, 'L’équipe avance de 2 cases.'),
  move(14, 4, { fromDice: undefined, source: 'marker_effect', markerLabel: 'Clairière' }),
];

describe('carteDeLaCase — quand et quoi', () => {
  test('case à effet qui déplace : nom, description, effet du moteur, « Puis : … »', () => {
    const c = carteDeLaCase({ events: ARRIVEE_A_EFFET, markers: MARKERS, depuisId: 10 });
    expect(c).toMatchObject({
      teamId: 7,
      markerId: 2,
      jetId: 11,
      source: 'jet',
      libelle: 'Éclaircie bienvenue',
      description: 'Le soleil perce les nuages : la caravane reprend courage.',
      effet: 'L’équipe avance de 2 cases.',
      puis: 'Puis : Clairière. Cette case ne se joue pas.',
      fermee: false,
    });
  });

  test('case sans effet : la description seule ; aucun effet écrit ici', () => {
    const c = carteDeLaCase({
      events: [...AVANT, jet(11), move(12, 4)],
      markers: MARKERS,
      depuisId: 10,
    });
    expect(c).toMatchObject({ libelle: 'Clairière', effet: '', puis: '' });
  });

  test('case « Défi d’équipe » : la carte porte les deux mains', () => {
    const markers = MARKERS.map((m) =>
      m.id === 4 ? { ...m, event_config: { tenir: { defi: true } } } : m,
    );
    const c = carteDeLaCase({ events: [...AVANT, jet(11), move(12, 4)], markers, depuisId: 10 });
    expect(c).toMatchObject({ symbole: 'GL_symbole_defi', libelle: 'Clairière' });
  });

  test('jamais `effet_mecanique` (champ d’auteur de l’ancien jeu)', () => {
    const markers = MARKERS.map((m) => (m.id === 4 ? { ...m, effet_mecanique: '+1 cœur' } : m));
    const c = carteDeLaCase({ events: [...AVANT, jet(11), move(12, 4)], markers, depuisId: 10 });
    expect(c.effet).toBe('');
    expect(JSON.stringify(c)).not.toContain('cœur');
  });

  test('pas de carte : case question, départ, camp, péripétie, jet annulé, case muette', () => {
    const sans = (events) =>
      carteDeLaCase({ events: [...AVANT, ...events], markers: MARKERS, depuisId: 10 });
    expect(sans([jet(11), move(12, 3)])).toBeNull();
    expect(sans([jet(11), move(12, 1)])).toBeNull();
    expect(sans([jet(11), move(12, 6)])).toBeNull();
    expect(
      sans([jet(11), move(12, 4), { id: 13, eventType: 'arrivee_camp', teamId: 7, payload: {} }]),
    ).toBeNull();
    expect(
      sans([
        jet(11),
        move(12, 4),
        { id: 13, eventType: 'peripetie', teamId: 7, payload: { markerId: 4 } },
      ]),
    ).toBeNull();
    expect(
      sans([jet(11), move(12, 4), { id: 13, eventType: 'jet_annule', teamId: 7, payload: {} }]),
    ).toBeNull();
    expect(sans([jet(11), move(12, 5)])).toBeNull();
  });

  test('équipe posée par un sort ou par l’effet d’une case : pas une arrivée', () => {
    const sort = move(12, 4, { fromDice: undefined, spell: 'bourrasque' });
    expect(carteDeLaCase({ events: [...AVANT, sort], markers: MARKERS, depuisId: 10 })).toBeNull();
  });

  test('case de plus d’une bonne réponse, et vent de la caravane', () => {
    const bonus = move(12, 4, { fromDice: undefined, bonus: true });
    expect(
      carteDeLaCase({ events: [...AVANT, bonus], markers: MARKERS, depuisId: 10 }),
    ).toMatchObject({
      source: 'bonus',
      jetId: 0,
    });
    const vent = {
      id: 12,
      eventType: 'vent_caravane',
      teamId: 7,
      payload: { markerId: 4, cases: 3 },
    };
    expect(
      carteDeLaCase({ events: [...AVANT, vent], markers: MARKERS, depuisId: 10 }),
    ).toMatchObject({
      source: 'vent',
      cases: 3,
      effet: '',
    });
  });

  test('avance libre du prof : aucun dé à attendre ; un jet d’un tour passé ne compte pas', () => {
    const libre = { id: 11, eventType: 'avance_libre', teamId: 7, payload: { cases: 3 } };
    expect(
      carteDeLaCase({ events: [...AVANT, libre, move(12, 4)], markers: MARKERS, depuisId: 10 }),
    ).toMatchObject({ jetId: 0, cases: 3 });
    const ancien = [jet(5, 6), move(6, 2), ...AVANT, libre, move(12, 4)];
    expect(carteDeLaCase({ events: ancien, markers: MARKERS, depuisId: 10 }).jetId).toBe(0);
  });

  test('jet en suspens (Relance possible) : rien tant que l’arrivée n’est pas gardée', () => {
    const suspendu = [
      ...AVANT,
      jet(11),
      move(12, 4),
      { id: 13, eventType: 'arrivee_suspendue', teamId: 7, payload: {} },
    ];
    expect(carteDeLaCase({ events: suspendu, markers: MARKERS, depuisId: 10 })).toBeNull();
    const garde = [
      ...suspendu,
      { id: 14, eventType: 'arrivee_gardee', teamId: 7, payload: {} },
      effet(15, 4, 'Rien ne change.'),
    ];
    expect(carteDeLaCase({ events: garde, markers: MARKERS, depuisId: 10 })).toMatchObject({
      effet: 'Rien ne change.',
    });
  });

  test('ce qui était déjà là à la première lecture ne se montre pas', () => {
    expect(carteDeLaCase({ events: ARRIVEE_A_EFFET, markers: MARKERS, depuisId: 14 })).toBeNull();
  });

  test('le geste suivant de l’équipe ou de la caravane ferme la carte', () => {
    const fouille = { id: 15, eventType: 'fouille', teamId: 7, payload: {} };
    expect(
      carteDeLaCase({ events: [...ARRIVEE_A_EFFET, fouille], markers: MARKERS, depuisId: 10 })
        .fermee,
    ).toBe(true);
    const main = { id: 15, eventType: 'turn_change', teamId: 8, payload: {} };
    expect(
      carteDeLaCase({ events: [...ARRIVEE_A_EFFET, main], markers: MARKERS, depuisId: 10 }).fermee,
    ).toBe(true);
    const autre = { id: 15, eventType: 'fouille', teamId: 8, payload: {} };
    expect(
      carteDeLaCase({ events: [...ARRIVEE_A_EFFET, autre], markers: MARKERS, depuisId: 10 }).fermee,
    ).toBe(false);
  });

  test('« Puis : … » ne double pas le point final d’un libellé', () => {
    expect(textePuis('Éclaircie !')).toBe('Puis : Éclaircie ! Cette case ne se joue pas.');
    expect(textePuis('')).toBe('');
  });

  test('aucun mot interdit dans ce que la carte écrit', () => {
    const c = carteDeLaCase({ events: ARRIVEE_A_EFFET, markers: MARKERS, depuisId: 10 });
    expect(findForbiddenString(c.puis)).toBeNull();
  });
});

describe('placerCarteDeCase — du côté opposé au pion', () => {
  const plateau = { w: 1000, h: 560 };
  const carte = { w: 300, h: 140 };
  test('case à gauche en haut : carte à droite, vers le bas', () => {
    const p = placerCarteDeCase({ centre: { x: 200, y: 150 }, plateau, carte, ecart: 40 });
    expect(p).toMatchObject({ cote: 'droite', vers: 'bas' });
    expect(p.left).toBeGreaterThanOrEqual(240);
  });
  test('case à droite en bas : carte à gauche, vers le haut', () => {
    const p = placerCarteDeCase({ centre: { x: 800, y: 450 }, plateau, carte, ecart: 40 });
    expect(p).toMatchObject({ cote: 'gauche', vers: 'haut' });
    expect(p.left + carte.w).toBeLessThanOrEqual(760);
  });
  test('jamais hors du plateau', () => {
    const p = placerCarteDeCase({ centre: { x: 480, y: 540 }, plateau, carte, ecart: 40 });
    expect(p.left).toBeGreaterThanOrEqual(0);
    expect(p.top).toBeGreaterThanOrEqual(0);
    expect(p.left + carte.w).toBeLessThanOrEqual(plateau.w);
    expect(p.top + carte.h).toBeLessThanOrEqual(plateau.h);
  });
  test('jamais par-dessus un pion : la place suivante est prise', () => {
    const pion = { left: 260, top: 160, right: 320, bottom: 240 };
    const p = placerCarteDeCase({
      centre: { x: 200, y: 150 },
      plateau,
      carte,
      ecart: 40,
      pions: [pion],
    });
    const rect = { left: p.left, top: p.top, right: p.left + carte.w, bottom: p.top + carte.h };
    const chevauche =
      rect.left < pion.right &&
      pion.left < rect.right &&
      rect.top < pion.bottom &&
      pion.top < rect.bottom;
    expect(chevauche).toBe(false);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/** Première lecture (rien), puis l'arrivée : la carte paraît. */
function monter(props = {}, events = ARRIVEE_A_EFFET) {
  const queue = props.queue || createGlOverlayQueue();
  const vue = render(
    <GLProjectionCarteCase
      pret
      events={AVANT}
      markers={MARKERS}
      animer={false}
      queue={queue}
      {...props}
    />,
  );
  vue.rerender(
    <GLProjectionCarteCase
      pret
      events={events}
      markers={MARKERS}
      animer={false}
      queue={queue}
      {...props}
    />,
  );
  return { ...vue, queue };
}

describe('GLProjectionCarteCase — à l’écran', () => {
  test('case à effet : nom, description, effet, « Puis : … », anneau sur la case', () => {
    vi.useFakeTimers();
    monter();
    const carte = screen.getByTestId('gl-projection-carte-case');
    expect(carte).toHaveAttribute('data-marker-id', '2');
    expect(screen.getByTestId('gl-projection-carte-case-titre')).toHaveTextContent(
      'Éclaircie bienvenue',
    );
    expect(screen.getByTestId('gl-projection-carte-case-description')).toHaveTextContent(
      'Le soleil perce les nuages : la caravane reprend courage.',
    );
    expect(screen.getByTestId('gl-projection-carte-case-effet')).toHaveTextContent(
      'L’équipe avance de 2 cases.',
    );
    expect(screen.getByTestId('gl-projection-carte-case-puis')).toHaveTextContent(
      'Puis : Clairière. Cette case ne se joue pas.',
    );
    expect(screen.getByTestId('gl-projection-carte-case-anneau')).toBeInTheDocument();
    // Case dans la moitié gauche, en haut : la carte à droite, vers le bas.
    expect(carte).toHaveAttribute('data-cote', 'droite');
    expect(carte).toHaveAttribute('data-vers', 'bas');
  });

  test('case dans la moitié droite, en bas : la carte à gauche, vers le haut', () => {
    vi.useFakeTimers();
    monter({}, [...AVANT, jet(11), move(12, 4)]);
    const carte = screen.getByTestId('gl-projection-carte-case');
    expect(carte).toHaveAttribute('data-cote', 'gauche');
    expect(carte).toHaveAttribute('data-vers', 'haut');
  });

  test('absente : première lecture, case question, départ, camp, péripétie', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <GLProjectionCarteCase
        pret
        events={ARRIVEE_A_EFFET}
        markers={MARKERS}
        animer={false}
        queue={createGlOverlayQueue()}
      />,
    );
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    rerender(
      <GLProjectionCarteCase
        pret
        events={ARRIVEE_A_EFFET}
        markers={MARKERS}
        animer={false}
        queue={createGlOverlayQueue()}
      />,
    );
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    for (const events of [
      [...AVANT, jet(11), move(12, 3)],
      [...AVANT, jet(11), move(12, 1)],
      [...AVANT, jet(11), move(12, 6)],
      [...AVANT, jet(11), move(12, 4), { id: 13, eventType: 'peripetie', teamId: 7, payload: {} }],
    ]) {
      const vue = monter({}, events);
      expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
      vue.unmount();
    }
  });

  test(`fermée après ${CARTE_CASE_MS} ms`, () => {
    vi.useFakeTimers();
    monter();
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(CARTE_CASE_MS - 10);
    });
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
  });

  test('fermée au geste suivant : un évènement de l’équipe, ou une fouille armée', () => {
    vi.useFakeTimers();
    const { rerender, queue } = monter();
    rerender(
      <GLProjectionCarteCase
        pret
        events={[...ARRIVEE_A_EFFET, { id: 15, eventType: 'chasse_sonde', teamId: 7, payload: {} }]}
        markers={MARKERS}
        animer={false}
        queue={queue}
      />,
    );
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();

    const autre = monter({ queue: createGlOverlayQueue() });
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
    autre.rerender(
      <GLProjectionCarteCase
        pret
        events={ARRIVEE_A_EFFET}
        markers={MARKERS}
        animer={false}
        queue={autre.queue}
        geste
      />,
    );
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
  });

  test('une sonde armée d’office à l’arrivée ne la ferme pas', () => {
    vi.useFakeTimers();
    monter({ geste: true });
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
  });

  test('pilotée : un toucher la ferme ; lecture seule : rien à toucher', () => {
    vi.useFakeTimers();
    monter({ pilotee: true });
    const bouton = screen.getByTestId('gl-projection-carte-case-fermer');
    expect(bouton.tagName).toBe('BUTTON');
    fireEvent.click(bouton);
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
  });

  test('lecture seule : la carte n’est pas un bouton', () => {
    vi.useFakeTimers();
    monter();
    expect(screen.queryByTestId('gl-projection-carte-case-fermer')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('après les dés et le pion : la carte attend `jetFiniJusqua`', () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    const props = { pret: true, markers: MARKERS, animer: true, pionAttendu: true, queue };
    const { rerender } = render(
      <GLProjectionCarteCase {...props} events={AVANT} jetFiniJusqua={10} />,
    );
    rerender(<GLProjectionCarteCase {...props} events={ARRIVEE_A_EFFET} jetFiniJusqua={10} />);
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    rerender(<GLProjectionCarteCase {...props} events={ARRIVEE_A_EFFET} jetFiniJusqua={11} />);
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
  });

  test('sans dés en projection (surface « Tablettes ») : la carte attend le pion', () => {
    vi.useFakeTimers();
    const delai = vi.fn(() => 1000);
    monter({ animer: true, delaiDuPion: delai });
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    expect(delai).toHaveBeenCalledWith(4);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
  });

  test('file des surcouches : une question la ferme d’office', () => {
    vi.useFakeTimers();
    const { queue } = monter();
    expect(queue.activeKind()).toBe('case');
    act(() => {
      queue.request('question');
    });
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
  });

  test('file des surcouches : elle attend la fin des dés, puis paraît', () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    let des;
    act(() => {
      des = queue.request('des');
    });
    monter({ queue });
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    act(() => {
      queue.release(des);
    });
    expect(screen.getByTestId('gl-projection-carte-case')).toBeInTheDocument();
  });

  test(`sans place dans la file : oubliée après ${CARTE_CASE_ATTENTE_MAX_MS} ms`, () => {
    vi.useFakeTimers();
    const queue = createGlOverlayQueue();
    let des;
    act(() => {
      des = queue.request('des');
    });
    monter({ queue });
    act(() => {
      vi.advanceTimersByTime(CARTE_CASE_ATTENTE_MAX_MS + 10);
    });
    act(() => {
      queue.release(des);
    });
    expect(screen.queryByTestId('gl-projection-carte-case')).toBeNull();
    expect(queue.activeKind()).toBeNull();
  });
});
