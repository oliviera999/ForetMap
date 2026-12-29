import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGlMock(...args) }));
const images = {};
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    loadGlAssetRuntime: () => Promise.resolve({ keys: {}, images: {}, audio: {} }),
    img: (cle) => images[cle] || reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

import {
  GLProjectionRecit,
  RECIT_ATTENTE_MAX_MS,
} from '../../src/gl/components/tenir/projection/GLProjectionRecit.jsx';
import { GLMomentFort } from '../../src/gl/components/tenir/GLMomentFort.jsx';
import { GLProjectionRolesDuJour } from '../../src/gl/components/tenir/projection/GLProjectionRolesDuJour.jsx';
import { GLRecitListe } from '../../src/gl/components/tenir/GLRecitPlanches.jsx';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import {
  cleDuRecit,
  demandeDeRejeu,
  lireRecitVu,
  momentsDOffice,
  phraseDue,
} from '../../src/gl/utils/glRecitProjection.js';

/**
 * Le récit à la projection (chantier « pages », lot recit-1, DEC-167, DEC-170, DEC-186) : avant
 * « Tour {n} », une fois, passable, fermé par une question ; sans compte, rien ne s'écrit.
 */

const scene = (moment, n) => ({
  code: `${moment}-${n}`,
  scene: `recit_01-chap1_${moment}-${n}`,
  texte: `Texte ${moment} ${n}.`,
});
const page = {
  code: 'ouverture-3',
  page: { feuilletCode: 'ep-IV-01', titre: 'L’arrivée', texte: 'Un *scarabée*.\n\nPuis le monde.' },
};
const RECIT = {
  enPlanches: true,
  moments: [
    { moment: 'ouverture', nom: 'Ouverture', planches: [scene('ouverture', 1), page] },
    { moment: 'route', nom: 'En route', planches: [scene('route', 1)] },
    { moment: 'camp', nom: 'Au camp', planches: [scene('camp', 1)] },
  ],
};
const ouvert = (moment, plus = {}) => ({ moment, montre: false, demandes: 0, ...plus });
const tour = (number, phase = 'ouverture') => ({ number, phase });
let phrase = null;
let queue;

const base = { gameId: 9, pret: true, recit: [ouvert('ouverture')], round: tour(1) };
const monter = (props = {}) => {
  const rendu = render(<GLProjectionRecit {...base} queue={queue} {...props} />);
  return {
    ...rendu,
    relire: (suite) => rendu.rerender(<GLProjectionRecit {...base} queue={queue} {...suite} />),
  };
};
const patienter = () => act(async () => vi.advanceTimersByTimeAsync(20));
const suite = async () => {
  await act(async () => vi.advanceTimersByTimeAsync(400));
  fireEvent.click(screen.getByTestId('gl-recit-suite'));
  await patienter();
};
const appelsRecit = () => apiGlMock.mock.calls.filter(([p]) => p.endsWith('/tenir/recit')).length;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  phrase = null;
  queue = createGlOverlayQueue();
  for (const cle of Object.keys(images)) delete images[cle];
  apiGlMock.mockReset();
  apiGlMock.mockImplementation((path) =>
    Promise.resolve(path.endsWith('/phrase-gardee') ? { phraseGardee: phrase } : RECIT),
  );
});
afterEach(() => vi.useRealTimers());

describe('ce qui se joue d’office (pur)', () => {
  const recit = [ouvert('ouverture', { montre: true }), ouvert('route'), ouvert('camp')];
  test('« En route » à l’ouverture d’un tour, « Au camp » une fois le tour clos ou la fin venue', () => {
    expect(momentsDOffice({ recit, round: tour(3) })).toEqual(['route']);
    expect(momentsDOffice({ recit, round: tour(3, 'jeu') })).toEqual([]);
    expect(momentsDOffice({ recit, round: tour(3, 'clos') })).toEqual(['camp']);
    expect(momentsDOffice({ recit, round: tour(3, 'clos'), auCamp: true })).toEqual(['camp']);
    expect(momentsDOffice({ recit, round: tour(3), vus: { route: [] } })).toEqual([]);
    expect(momentsDOffice({ recit: null, round: tour(3) })).toEqual([]);
  });
  test('la phrase gardée : dès le tour 2, à l’ouverture, une fois par tour', () => {
    expect(phraseDue({ round: tour(1) })).toBe(false);
    expect(phraseDue({ round: tour(2) })).toBe(true);
    expect(phraseDue({ round: tour(2), vue: 2 })).toBe(false);
    expect(phraseDue({ round: tour(3), vue: 2 })).toBe(true);
    expect(phraseDue({ round: tour(3, 'jeu') })).toBe(false);
  });
  test('« Montrer » se lit entre deux lectures, jamais à la première', () => {
    const un = demandeDeRejeu([ouvert('ouverture', { demandes: 2 })], null);
    expect(un.moment).toBe(null);
    expect(demandeDeRejeu([ouvert('ouverture', { demandes: 2 })], un.connues).moment).toBe(null);
    expect(demandeDeRejeu([ouvert('ouverture', { demandes: 3 })], un.connues).moment).toBe(
      'ouverture',
    );
  });
});

describe('GLProjectionRecit', () => {
  test('les planches l’une après l’autre, puis plus rien ; rechargée, elle ne rejoue pas', async () => {
    images['recit_01-chap1_ouverture-1'] = '/scene-1.webp';
    const { container, unmount } = monter();
    await patienter();
    expect(screen.getByText('Texte ouverture 1.')).toBeTruthy();
    expect(container.querySelector('.gl-recit__image img').getAttribute('src')).toBe(
      '/scene-1.webp',
    );
    expect(screen.getByTestId('gl-recit-passer').textContent).toBe('Passer');
    await suite();
    expect(screen.getByTestId('gl-recit-page').textContent).toContain('L’arrivée');
    expect(container.querySelector('.gl-recit__page em').textContent).toBe('scarabée');
    await suite();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(queue.activeKind()).toBe(null);
    expect(lireRecitVu(9).moments).toEqual({ ouverture: ['ep-IV-01'] });
    unmount();
    monter();
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
  });

  test('espace, flèche et clic avancent ; un double appui n’avance que d’une planche', async () => {
    const trois = [scene('ouverture', 1), scene('ouverture', 2), scene('ouverture', 3)];
    apiGlMock.mockResolvedValue({ moments: [{ moment: 'ouverture', planches: trois }] });
    monter();
    await patienter();
    const planche = () => screen.getByTestId('gl-recit').dataset.planche;
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: ' ' });
    expect(planche()).toBe('ouverture-2');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(planche()).toBe('ouverture-1');
    await act(async () => vi.advanceTimersByTimeAsync(400));
    fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true });
    expect(planche()).toBe('ouverture-1');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(planche()).toBe('ouverture-2');
    await act(async () => vi.advanceTimersByTimeAsync(400));
    fireEvent.click(screen.getByTestId('gl-recit'));
    expect(planche()).toBe('ouverture-3');
  });

  test('« Passer » : le compte du prof l’écrit, la page pas encore lue n’est pas « lue »', async () => {
    const api = vi.fn(() => Promise.resolve({}));
    const { relire } = monter({ api });
    await patienter();
    fireEvent.click(screen.getByTestId('gl-recit-passer'));
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('/api/gl/games/9/tenir/recit/ouverture/montre', 'POST', {
      pages: [],
    });
    // La relecture d'avant l'écriture ne le renvoie pas.
    relire({ api, recit: [ouvert('ouverture')] });
    await patienter();
    expect(api).toHaveBeenCalledTimes(1);
  });

  test('sans compte du prof, rien ne s’écrit ; le compte arrivé ensuite dit les pages lues', async () => {
    const { relire } = monter();
    await patienter();
    await suite();
    await suite();
    expect(window.localStorage.getItem(cleDuRecit(9))).toContain('ep-IV-01');
    expect(apiGlMock.mock.calls.every(([, methode]) => !methode)).toBe(true);
    const api = vi.fn(() => Promise.reject(new Error('refus')));
    relire({ api });
    await patienter();
    expect(api.mock.calls[0][2]).toEqual({ pages: ['ep-IV-01'] });
  });

  test('une question qui s’ouvre ferme la planche, sans la rejouer ; le reste attend le tour suivant', async () => {
    const recit = [ouvert('ouverture'), ouvert('route')];
    const { relire } = monter({ recit, round: tour(3) });
    await patienter();
    expect(screen.getByTestId('gl-recit')).toBeTruthy();
    let id;
    await act(async () => {
      id = queue.request('question');
    });
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    await act(async () => queue.release(id));
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(queue.activeKind()).toBe(null);
    relire({ recit, round: tour(4) });
    await patienter();
    expect(screen.getByText('Texte route 1.')).toBeTruthy();
  });

  test('le passage en jeu ferme les planches : ce qui se montrait est tenu pour montré', async () => {
    const { relire } = monter();
    await patienter();
    relire({ round: tour(1, 'jeu') });
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    relire({ round: tour(2) });
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
  });

  test('image absente ou illisible : le texte seul, sur parchemin', async () => {
    images['recit_01-chap1_ouverture-1'] = '/cassee.webp';
    const { container } = monter();
    await patienter();
    fireEvent.error(container.querySelector('.gl-recit__image img'));
    const planche = screen.getByTestId('gl-recit-scene');
    expect(planche.dataset.image).toBe('non');
    expect(planche.className).toContain('gl-recit__scene--texte');
    expect(planche.textContent).toBe('Texte ouverture 1.');
  });

  test('la page est titrée de la main de Sélène ; signée, sa signature est sous le texte', async () => {
    const signee = {
      code: 'camp-1',
      page: { feuilletCode: 'ep-IV-08', titre: 'Allez', texte: 'Voilà.', signature: '— S.' },
    };
    const planches = [page, signee];
    apiGlMock.mockResolvedValue({
      enPlanches: true,
      moments: [{ moment: 'ouverture', nom: 'Ouverture', planches }],
    });
    monter();
    await patienter();
    expect(screen.getByRole('heading', { name: 'L’arrivée' })).toHaveClass('gl-main-selene');
    expect(screen.queryByTestId('gl-page-signature')).toBeNull();
    await suite();
    expect(screen.getByRole('heading', { name: 'Allez' })).toHaveClass('gl-main-selene');
    const signature = screen.getByTestId('gl-page-signature');
    expect(signature).toHaveTextContent('— S.');
    expect(signature.previousElementSibling).toHaveClass('gl-recit__page-texte');
  });

  test('« Le récit » : la liste suit la même règle', () => {
    const planches = [
      page,
      {
        code: 'c',
        page: { feuilletCode: 'ep-IV-08', titre: 'Allez', texte: 'V.', signature: '— S.' },
      },
    ];
    render(<GLRecitListe moments={[{ moment: 'ouverture', nom: 'Ouverture', planches }]} />);
    const [sans, avec] = screen.getAllByTestId('gl-recit-liste-page');
    expect(sans.querySelector('h4')).toHaveClass('gl-main-selene');
    expect(sans.textContent).not.toContain('— S.');
    expect(avec.lastElementChild).toHaveTextContent('— S.');
  });

  test('récit qui n’arrive pas : la place est rendue, le tour continue', async () => {
    apiGlMock.mockImplementation(() => new Promise(() => {}));
    monter();
    expect(queue.activeKind()).toBe('recit');
    await act(async () => vi.advanceTimersByTimeAsync(RECIT_ATTENTE_MAX_MS + 10));
    expect(queue.activeKind()).toBe(null);
    expect(lireRecitVu(9).moments).toEqual({});
  });

  test('« Montrer » rejoue un moment ouvert, même en jeu ; une première lecture ne rejoue rien', async () => {
    const montre = (demandes) => [ouvert('ouverture', { montre: true, demandes })];
    const api = vi.fn(() => Promise.resolve({}));
    const { relire } = monter({ recit: montre(4), round: tour(5, 'jeu'), api });
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(appelsRecit()).toBe(0);
    relire({ recit: montre(5), round: tour(5, 'jeu'), api });
    await patienter();
    expect(screen.getByText('Texte ouverture 1.')).toBeTruthy();
    await suite();
    await suite();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(api).toHaveBeenCalledWith(expect.any(String), 'POST', { pages: ['ep-IV-01'] });
    relire({ recit: montre(5), round: tour(5, 'souffle'), api });
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
  });

  test('un moment rejoué se ferme quand le tour avance', async () => {
    const montre = (demandes) => [ouvert('ouverture', { montre: true, demandes })];
    const { relire } = monter({ recit: montre(0), round: tour(5, 'jeu') });
    await patienter();
    relire({ recit: montre(1), round: tour(5, 'jeu') });
    await patienter();
    expect(screen.getByTestId('gl-recit')).toBeTruthy();
    relire({ recit: montre(1), round: tour(5, 'souffle') });
    await patienter();
    expect(screen.queryByTestId('gl-recit')).toBe(null);
    expect(queue.activeKind()).toBe(null);
  });

  test('avant « Tour {n} » : le moment du tour et les rôles attendent, puis passent', async () => {
    const roles = [
      {
        id: 7,
        name: 'Les Racines',
        type: 'gnome',
        rolesDuJour: [{ playerId: 1, role: 'operateur' }],
      },
    ];
    let suspendu = false;
    function Ecran({ round }) {
      return (
        <>
          <GLProjectionRecit
            gameId={9}
            pret
            recit={[ouvert('ouverture')]}
            round={round}
            queue={queue}
          />
          <GLMomentFort round={round} carnet={null} suspendu={suspendu} queue={queue} />
          <GLProjectionRolesDuJour
            round={round}
            equipesDuTour={roles}
            suspendu={suspendu}
            queue={queue}
          />
        </>
      );
    }
    const rendu = render(<Ecran round={null} />);
    suspendu = true;
    rendu.rerender(<Ecran round={tour(1)} />);
    await patienter();
    expect(screen.getByTestId('gl-recit')).toBeTruthy();
    expect(screen.queryByTestId('gl-moment-fort')).toBe(null);
    // Trente secondes de lecture : « Tour 1 » n'est pas oublié.
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    fireEvent.click(screen.getByTestId('gl-recit-passer'));
    suspendu = false;
    rendu.rerender(<Ecran round={tour(1)} />);
    await patienter();
    expect(screen.getByTestId('gl-moment-fort').textContent).toBe('Tour 1');
    await act(async () => vi.advanceTimersByTimeAsync(3100));
    expect(screen.getByTestId('gl-projection-roles')).toBeTruthy();
  });

  describe('la phrase gardée', () => {
    beforeEach(() => {
      phrase = { phrase: 'Partout, des fils.', titre: 'L’arrivée', feuilletCode: 'ep-IV-01' };
    });
    test('après les planches, vingt secondes, sans nombre ni nom', async () => {
      monter({ recit: [ouvert('route')], round: tour(3) });
      await patienter();
      expect(screen.queryByTestId('gl-phrase-gardee')).toBe(null);
      await suite();
      const carte = screen.getByTestId('gl-phrase-gardee');
      expect(carte.querySelector('figure').textContent).toBe(
        'La phrase gardée« Partout, des fils. »Sélène, « L’arrivée »',
      );
      await act(async () => vi.advanceTimersByTimeAsync(19_900));
      expect(screen.getByTestId('gl-phrase-gardee')).toBeTruthy();
      await act(async () => vi.advanceTimersByTimeAsync(200));
      expect(screen.queryByTestId('gl-phrase-gardee')).toBe(null);
      expect(queue.activeKind()).toBe(null);
      expect(lireRecitVu(9).phrase).toBe(3);
    });
    test('d’un clic ; et pas deux fois au même tour', async () => {
      const { unmount } = monter({ recit: [], round: tour(2) });
      await patienter();
      fireEvent.click(screen.getByTestId('gl-phrase-gardee'));
      await patienter();
      expect(screen.queryByTestId('gl-phrase-gardee')).toBe(null);
      unmount();
      monter({ recit: [], round: tour(2) });
      await patienter();
      expect(screen.queryByTestId('gl-phrase-gardee')).toBe(null);
    });
    test('aucune phrase : rien, et la place est rendue', async () => {
      phrase = null;
      monter({ recit: [], round: tour(2) });
      expect(queue.activeKind()).toBe('recit');
      await patienter();
      expect(queue.activeKind()).toBe(null);
      expect(screen.queryByTestId('gl-phrase-gardee')).toBe(null);
    });
  });
});
