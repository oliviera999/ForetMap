import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGLMock(...args) }));

/**
 * Le portrait d'Olu quand le réseau de la classe hésite : l'index de la médiathèque se redemande,
 * et le même médaillon sert dans tout le jeu (DEC-196).
 */

const INDEX = { olu_portrait: { relativePath: 'media-library/image/olu.webp' } };
const PEINT = '/uploads/media-library/image/olu.webp';
const NARRATEUR = {
  enabled: true,
  speakerName: 'OLU',
  fallbackSilhouette: 'olu',
  portraits: { neutre: { bust: '/ancien.jpg' }, parle: { bust: '/ancien-parle.jpg' } },
};
const reponse = (status, corps = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => corps,
});

let index;
const avancer = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/** Modules neufs à chaque test : l'index lu est gardé pour toute la séance. */
async function charger() {
  vi.resetModules();
  const [bulle, feuillet] = await Promise.all([
    import('../../src/gl/components/tenir/GLOluBulle.jsx'),
    import('../../src/gl/components/GLFeuilletPopover.jsx'),
  ]);
  return { ...bulle, ...feuillet };
}
const ligne = { moment: 'fouille', expression: 'curieux', texte: 'On fouille.' };
const medaillon = () => screen.getByTestId('gl-olu-medaillon');

beforeEach(() => {
  index = [];
  apiGLMock.mockReset();
  apiGLMock.mockResolvedValue(NARRATEUR);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      if (!String(url).endsWith('/_keys.json')) return reponse(404);
      const suivante = index.length > 1 ? index.shift() : index[0];
      return suivante();
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const lectures = () =>
  fetch.mock.calls.filter(([url]) => String(url).endsWith('/_keys.json')).length;

describe('Le portrait peint d’Olu', () => {
  test.each([
    ['serveur occupé (503)', () => reponse(503)],
    [
      'réseau coupé',
      () => {
        throw new TypeError('réseau');
      },
    ],
  ])('%s : le médaillon revient de lui-même', async (_nom, panne) => {
    const { GLOluBulle } = await charger();
    vi.useFakeTimers();
    index = [panne, () => reponse(200, INDEX)];
    render(<GLOluBulle line={ligne} table />);
    await avancer(0);
    expect(medaillon()).toHaveAttribute('data-repli', 'true');
    await avancer(1600);
    expect(medaillon()).not.toHaveAttribute('data-repli');
    expect(medaillon().querySelector('img')).toHaveAttribute('src', PEINT);
    // Lu une fois pour toutes : plus aucune demande.
    await avancer(60_000);
    expect(lectures()).toBe(2);
  });

  test('installation sans médiathèque (404) : le repli, sans redemander', async () => {
    const { GLOluBulle } = await charger();
    vi.useFakeTimers();
    index = [() => reponse(404)];
    render(<GLOluBulle line={ligne} table />);
    await avancer(60_000);
    expect(medaillon()).toHaveAttribute('data-repli', 'true');
    expect(lectures()).toBe(1);
  });

  test('un feuillet : le même médaillon, devant les portraits du réglage partagé', async () => {
    const { GLFeuilletPopover } = await charger();
    index = [() => reponse(200, INDEX)];
    render(
      <GLFeuilletPopover open titre="La Trame" popover="J’ai noté ceci." onClose={() => {}} />,
    );
    await vi.waitFor(() =>
      expect(document.querySelector('.gl-narrator-scene__portrait img')).toHaveAttribute(
        'src',
        PEINT,
      ),
    );
    const portrait = document.querySelector('.gl-narrator-scene__portrait');
    expect(portrait).toHaveClass('fm-mascot-speaker--medaillon');
    expect(portrait.style.width).toBe(portrait.style.height);
    expect(portrait).toHaveAttribute('aria-hidden', 'true');
  });
});
