import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { GLProjectionLink } from '../../src/gl/components/mj/GLProjectionLink.jsx';
import { GLTourScreen } from '../../src/gl/components/mj/GLTourScreen.jsx';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'tok',
}));
vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({
    confirm: vi.fn().mockResolvedValue(true),
    prompt: vi.fn().mockResolvedValue(''),
  }),
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket: null, release() {} }),
  subscribeGlGame: () => () => {},
}));
vi.mock('../../src/gl/components/GLMapView.jsx', () => ({
  GLMapView: () => <div data-testid="plateau" />,
}));

// Jeton factice construit à l'exécution (garde-fou `check-sensitive-files`) : un JWT d'un seul
// tenant, long, comme celui qui débordait du bandeau du tour.
const JETON = ['eyJhbGciOiJIUzI1NiJ9', 'x'.repeat(240), 'signature'].join('.');
const RELATIF = `gl.html?projection=${encodeURIComponent(JETON)}`;
const ABSOLU = new URL(RELATIF, window.location.href).toString();

describe('GLProjectionLink', () => {
  const clipboardAvant = navigator.clipboard;
  let writeText;
  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { value: clipboardAvant, configurable: true });
  });

  test('le lien est un vrai <a> qui ouvre l’adresse complète dans un nouvel onglet', () => {
    render(<GLProjectionLink url={RELATIF} />);
    const lien = screen.getByRole('link', { name: 'Ouvrir la projection' });
    expect(lien.tagName).toBe('A');
    expect(lien).toHaveAttribute('href', ABSOLU);
    expect(lien).toHaveAttribute('target', '_blank');
    expect(lien).toHaveAttribute('rel', 'noopener noreferrer');
    // L'adresse reste lisible (tronquée à l'écran), entière dans l'infobulle.
    const adresse = screen.getByTestId('gl-projection-link-url');
    expect(adresse).toHaveTextContent(ABSOLU);
    expect(adresse).toHaveAttribute('title', ABSOLU);
    expect(adresse).toHaveClass('gl-projection-link__url');
  });

  test('« Copier le lien » copie l’adresse complète', async () => {
    render(<GLProjectionLink url={RELATIF} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copier le lien' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(ABSOLU));
    expect(await screen.findByRole('status')).toHaveTextContent('Lien copié.');
  });

  test('sans adresse, rien ne s’affiche', () => {
    const { container } = render(<GLProjectionLink url="" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('GLTourScreen — « Lien de projection »', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method) => {
      if (path.endsWith('/tenir/tour')) {
        return {
          gameId: 7,
          roundNumber: 1,
          surface: 'tablettes',
          desMode: 'physique',
          round: {
            number: 1,
            phase: 'jeu',
            ordre: [1],
            equipeActiveId: 1,
            operateurs: {},
            absences: [],
            effets: [],
            fenetresFouille: {},
            desEnAttente: [],
          },
          teams: [{ id: 1, name: 'Gnomes A', type: 'gnome', pathIndex: 0, auCamp: false }],
          campIndex: 11,
          lumiere: { total: 0, paliers: [] },
        };
      }
      if (path.includes('/journal/')) return { events: [], teams: [] };
      if (method === 'POST' && path.endsWith('/projection-token')) {
        return { ok: true, token: JETON, expiresIn: 43200, url: RELATIF };
      }
      return { ok: true };
    });
  });

  test('le bouton affiche un lien cliquable, plus une adresse en texte brut', async () => {
    render(
      <GLTourScreen
        game={{ id: 7 }}
        teams={[{ id: 1, name: 'Gnomes A', type: 'gnome' }]}
        roster={[]}
        tenir={{ enabled: true, surface: 'tablettes', settings: {}, retraits: [] }}
        token="tok"
        onReloadGame={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Lien de projection' }));
    const lien = await screen.findByRole('link', { name: 'Ouvrir la projection' });
    expect(lien).toHaveAttribute('href', ABSOLU);
    expect(lien).toHaveAttribute('target', '_blank');
    expect(screen.getByTestId('gl-projection-link')).toBeInTheDocument();
  });
});
