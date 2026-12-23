import { beforeEach, afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGL = vi.fn();
let session = { auth: { userType: 'gl_player', userId: 7 } };
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => session,
}));

import { GLSeuilPages } from '../../src/gl/components/GLSeuilPages.jsx';

const ilYA = (jours) => new Date(Date.now() - jours * 86_400_000).toISOString();
const page = (feuilletCode, plus = {}) => ({
  feuilletCode,
  titre: `Page ${feuilletCode}`,
  texte: 'La mare dort encore sous la brume. Rien ne bouge avant midi.',
  progressStatus: 'discovered',
  luParMoi: false,
  plateauNumber: 1,
  ordreVoyage: 1,
  arriveeLe: ilYA(1),
  ...plus,
});
let carnet = [];
const monter = (props = {}) =>
  render(<GLSeuilPages gameId={1} teamId={2} onNavigateTab={() => {}} {...props} />);
const charge = () => waitFor(() => expect(apiGL).toHaveBeenCalled()).then(() => Promise.resolve());

beforeEach(() => {
  localStorage.clear();
  session = { auth: { userType: 'gl_player', userId: 7 } };
  carnet = [page('a'), page('b', { arriveeLe: ilYA(3) })];
  apiGL.mockReset();
  apiGL.mockImplementation(async (url) =>
    String(url).startsWith('/api/gl/lore/feuillets?') ? { items: carnet, offreGameId: 1 } : {},
  );
});
afterEach(() => vi.useRealTimers());

describe('GLSeuilPages — « n pages neuves »', () => {
  test('dite une fois ; elle mène à « Mes pages »', async () => {
    const onNavigateTab = vi.fn();
    const { unmount } = monter({ onNavigateTab });
    await userEvent.click(
      await screen.findByRole('button', { name: '2 pages neuves dans ton carnet.' }),
    );
    expect(onNavigateTab).toHaveBeenCalledWith('selene-carnet');
    unmount();
    apiGL.mockClear();
    monter();
    await charge();
    expect(screen.queryByTestId('gl-pages-neuves')).toBeNull();
  });

  test('au singulier ; deux comptes du même appareil ne se la prennent pas', async () => {
    carnet = [page('a')];
    monter().unmount();
    const { unmount } = monter();
    expect(await screen.findByText('1 page neuve dans ton carnet.')).toBeInTheDocument();
    unmount();
    session = { auth: { userType: 'gl_player', userId: 8 } };
    monter();
    expect(await screen.findByText('1 page neuve dans ton carnet.')).toBeInTheDocument();
  });

  test('carnet vide ou tout lu : ni ligne, ni page du soir', async () => {
    for (const pages of [[], [page('a', { luParMoi: true })]]) {
      carnet = pages;
      apiGL.mockClear();
      const { container, unmount } = monter();
      await charge();
      expect(container.textContent).toBe('');
      unmount();
    }
  });
});

describe('GLSeuilPages — la page du soir (DEC-185)', () => {
  test('la plus ancienne non lue attend ; elle ne s’ouvre que d’un geste', async () => {
    monter();
    expect(await screen.findByRole('heading', { name: 'Une page t’attend' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'L’ouvrir' }));
    expect(await screen.findByRole('dialog', { name: 'Page b' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Une au plus : la page rangée n'en amène pas une autre.
    expect(screen.queryByTestId('gl-page-du-soir')).toBeNull();
  });

  test('« Plus tard » la range pour aujourd’hui ; elle revient un autre jour', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 7, 19) });
    const premiere = monter();
    await userEvent.click(await screen.findByRole('button', { name: 'Plus tard' }));
    expect(screen.queryByTestId('gl-page-du-soir')).toBeNull();
    premiere.unmount();

    apiGL.mockClear();
    const memeSoir = monter();
    await charge();
    expect(screen.queryByTestId('gl-page-du-soir')).toBeNull();
    memeSoir.unmount();

    vi.setSystemTime(new Date(2026, 11, 8, 19));
    monter();
    expect(await screen.findByTestId('gl-page-du-soir')).toBeInTheDocument();
  });

  test('un autre élève sur la même tablette a la sienne', async () => {
    const premiere = monter();
    await screen.findByTestId('gl-page-du-soir');
    premiere.unmount();
    session = { auth: { userType: 'gl_player', userId: 8 } };
    monter();
    expect(await screen.findByTestId('gl-page-du-soir')).toBeInTheDocument();
  });

  test('réseau en panne : « Mon sac » ne dit rien', async () => {
    apiGL.mockRejectedValue(new Error('Réseau absent'));
    const { container } = monter();
    await charge();
    expect(container.textContent).toBe('');
  });
});
