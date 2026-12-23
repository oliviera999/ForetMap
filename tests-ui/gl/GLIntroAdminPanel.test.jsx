import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GLIntroAdminPanel } from '../../src/gl/components/admin/GLIntroAdminPanel.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  clearGlSession: vi.fn(),
}));

// E10 — on capture les fonctions passées à la médiathèque pour vérifier leur contrat
// (`fetchItems` rend un tableau ; `removeItem(relativePath)` envoie `relative_path`).
const mediaMenuProps = [];
vi.mock('../../src/shared/components/MediaLibraryMenu.jsx', () => ({
  MediaLibraryMenu: (props) => {
    mediaMenuProps.push(props);
    return <div data-testid="stub-media-library" />;
  },
}));

const INTRO = {
  enabled: true,
  opening: {
    kicker: 'Avant la traversée',
    titleHtml: '<em>La boîte</em>',
    credit: 'Lycée Lyautey',
    button: 'Ouvrir',
    foot: 'Appuyez sur une touche',
  },
  finale: { button: 'Entrer dans le royaume' },
  audio: { loopKey: 'GL_intro_loop', finalKey: 'GL_intro_final' },
  scenes: [{ id: 's1', voice: 'copiste', text: 'Le copiste referme le registre.' }],
};

beforeEach(() => {
  apiGlMock.mockReset();
  mediaMenuProps.length = 0;
});

describe('GLIntroAdminPanel — anti-wipe après un chargement raté', () => {
  test('un GET en échec n’expose aucun formulaire et n’écrit rien', async () => {
    apiGlMock.mockImplementation((url, method) => {
      if (url === '/api/gl/admin/content/intro' && !method) {
        return Promise.reject(new Error('Chargement de l’intro impossible'));
      }
      return Promise.reject(new Error(`Appel inattendu: ${method || 'GET'} ${url}`));
    });

    render(<GLIntroAdminPanel />);

    expect(await screen.findByText(/Chargement de l’intro impossible/)).toBeTruthy();
    // Sans fiche chargée, l'enregistrement automatique écrirait un brouillon vide
    // (scenes: [], textes vides) par-dessus l'intro en base.
    expect(screen.queryByText("Écran d'ouverture")).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aperçu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
    expect(apiGlMock.mock.calls.some(([, method]) => method === 'PUT')).toBe(false);
  });

  test('« Réessayer » recharge et rouvre le formulaire', async () => {
    let attempt = 0;
    apiGlMock.mockImplementation((url, method) => {
      if (url === '/api/gl/admin/content/intro' && !method) {
        attempt += 1;
        return attempt === 1
          ? Promise.reject(new Error('Réseau indisponible'))
          : Promise.resolve(INTRO);
      }
      return Promise.reject(new Error(`Appel inattendu: ${method || 'GET'} ${url}`));
    });

    render(<GLIntroAdminPanel />);
    expect(await screen.findByText(/Réseau indisponible/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Avant la traversée')).toBeTruthy();
    });
    expect(apiGlMock.mock.calls.some(([, method]) => method === 'PUT')).toBe(false);
  });

  test('après un chargement réussi, le formulaire porte bien les valeurs chargées', async () => {
    apiGlMock.mockImplementation((url, method) => {
      if (url === '/api/gl/admin/content/intro' && !method) return Promise.resolve(INTRO);
      return Promise.reject(new Error(`Appel inattendu: ${method || 'GET'} ${url}`));
    });

    render(<GLIntroAdminPanel />);

    expect(await screen.findByDisplayValue('Avant la traversée')).toBeTruthy();
    expect(screen.getByDisplayValue('Entrer dans le royaume')).toBeTruthy();
  });
});

describe('GLIntroAdminPanel — médiathèque (E10)', () => {
  test('la liste est un tableau et la suppression envoie relative_path', async () => {
    const ITEM = { relativePath: 'media-library/gl/GL_intro_1.png', url: '/uploads/x.png' };
    apiGlMock.mockImplementation((url, method, body) => {
      if (url === '/api/gl/admin/content/intro' && !method) return Promise.resolve(INTRO);
      if (url === '/api/gl/admin/media-library' && !method) {
        return Promise.resolve({ items: [ITEM] });
      }
      if (url === '/api/gl/admin/media-library' && method === 'DELETE') {
        return body?.relative_path
          ? Promise.resolve({ ok: true })
          : Promise.reject(new Error('relative_path requis'));
      }
      return Promise.reject(new Error(`Appel inattendu: ${method || 'GET'} ${url}`));
    });

    render(<GLIntroAdminPanel />);
    await screen.findByDisplayValue('Avant la traversée');
    const props = mediaMenuProps.at(-1);
    expect(props).toBeTruthy();

    const rows = await props.fetchItems();
    expect(Array.isArray(rows)).toBe(true);
    expect(rows).toEqual([ITEM]);

    await expect(props.removeItem(ITEM.relativePath)).resolves.toEqual({ ok: true });
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/admin/media-library', 'DELETE', {
      relative_path: ITEM.relativePath,
    });
  });
});
