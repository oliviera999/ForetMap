// @vitest-environment jsdom
import { describe, test, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

/**
 * Chantier « pages », lot voies-1, étape 8 (DEC-165) : en partie « Tenir », les zones du royaume
 * ne donnent ni contenu ni page à l'arrivée d'une équipe ; hors « Tenir », rien ne change.
 */

const vus = vi.hoisted(() => ({ contenu: [], page: [] }));

vi.mock('../../src/gl/hooks/useGLZoneContentArrival.js', () => ({
  useGLZoneContentArrival: (p) => {
    vus.contenu.push(p.enabled);
    return { popover: null, closePopover: () => {}, handlePositionChange: () => {} };
  },
}));
vi.mock('../../src/gl/hooks/useGLLoreFeuilletArrival.js', () => ({
  useGLLoreFeuilletArrival: (p) => {
    vus.page.push(p.enabled);
    return {
      discovery: null,
      closeDiscovery: () => {},
      handlePositionChange: () => {},
      markRead: () => {},
    };
  },
}));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  plateauBoardImg: () => '/uploads/media-library/image/2026/06/plateau-2.jpg',
  loadGlAssetRuntime: vi.fn(() => Promise.resolve({ keys: {}, images: {}, audio: {} })),
}));

const { GLGameBoard } = await import('../../src/gl/components/GLGameBoard.jsx');

const props = {
  chapter: { map_image_url: '/maps/map-foret.svg' },
  markers: [],
  teams: [{ id: 1, name: 'Eq', type: 'gnome', color: '#65a30d' }],
  gameId: 10,
  watchTeamId: 1,
  loreCarnetEnabled: true,
  canMoveMascot: false,
  canRequestAction: false,
};

function actives(extra) {
  vus.contenu.length = 0;
  vus.page.length = 0;
  render(<GLGameBoard {...props} {...extra} />);
  return { contenu: vus.contenu.at(-1), page: vus.page.at(-1) };
}

describe('GLGameBoard — zones du royaume', () => {
  test('hors « Tenir », l’arrivée dans une zone ouvre toujours son contenu et sa page', () => {
    expect(actives({})).toEqual({ contenu: true, page: true });
  });

  test('en « Tenir », ni contenu ni page', () => {
    expect(actives({ tenirLayers: { voilePosition: -1 } })).toEqual({
      contenu: false,
      page: false,
    });
  });
});
