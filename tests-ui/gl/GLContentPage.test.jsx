import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GLContentPage } from '../../src/gl/components/GLContentPage.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  clearGlSession: vi.fn(() => {
    localStorage.removeItem('gl_session');
  }),
}));

describe('GLContentPage', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('affiche le titre après chargement world', async () => {
    apiGlMock.mockResolvedValue({
      slug: 'world',
      title: 'Le monde de Gnomes & Licornes',
      bodyMarkdown: 'Bienvenue dans **Gnomes & Licornes**.',
    });

    render(
      <GLContentPage
        slug="world"
        fallbackTitle="Le monde de Gnomes & Licornes"
        auth={{ permissions: ['gl.read'] }}
        brandSlots={{}}
      />,
    );

    expect(screen.getByText('Chargement…')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /monde de Gnomes/i })).toBeTruthy();
    });
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/content/world');
    const body = document.querySelector('.gl-editorial-body.scroll-reveal');
    expect(body?.classList.contains('is-visible')).toBe(true);
  });

  test('401 : boutons Réessayer et Se reconnecter', async () => {
    const err = new Error('Session expirée — reconnectez-vous.');
    err.status = 401;
    apiGlMock.mockRejectedValue(err);

    render(
      <GLContentPage slug="world" fallbackTitle="Monde" auth={{ permissions: ['gl.read'] }} />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Session expirée/i)).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Se reconnecter' })).toBeTruthy();
  });

  test('Réessayer relance le chargement sans reload complet', async () => {
    apiGlMock.mockRejectedValueOnce(new Error('Service indisponible')).mockResolvedValueOnce({
      slug: 'world',
      title: 'Monde OK',
      bodyMarkdown: 'Contenu',
    });

    render(
      <GLContentPage slug="world" fallbackTitle="Monde" auth={{ permissions: ['gl.read'] }} />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Service indisponible/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Monde OK' })).toBeTruthy();
    });
    // Le contenu est rechargé exactement deux fois (échec initial + réessai), sans reload complet.
    // (Le carnet peut émettre en plus un appel /api/gl/learning/me — non compté ici.)
    const contentCalls = apiGlMock.mock.calls.filter((c) => c[0] === '/api/gl/content/world');
    expect(contentCalls).toHaveLength(2);
  });

  // DEC-118 : « Le monde » ne porte plus de bouton de validation ; une autre page, « J'ai lu ».
  test('« Le monde » : aucun bouton de validation', async () => {
    apiGlMock.mockResolvedValue({ slug: 'world', title: 'Le monde', bodyMarkdown: 'Texte.' });
    render(
      <GLContentPage slug="world" fallbackTitle="Monde" auth={{ permissions: ['gl.read'] }} />,
    );
    await screen.findByRole('heading', { level: 2, name: 'Le monde' });
    expect(screen.queryByRole('button', { name: /J['’]ai lu|Marquer comme/ })).toBeNull();
  });

  test('une autre page de contenu : un seul bouton « J’ai lu »', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).startsWith('/api/gl/content/')
        ? { slug: 'rules', title: 'Les règles', bodyMarkdown: 'Texte.' }
        : {},
    );
    render(
      <GLContentPage slug="rules" fallbackTitle="Règles" auth={{ permissions: ['gl.read'] }} />,
    );
    await screen.findByRole('heading', { level: 2, name: 'Les règles' });
    expect(await screen.findAllByRole('button', { name: "J'ai lu" })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Marquer comme/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Marque-le comme appris/);
  });

  test('visiteur sans compte : pas de « J’ai lu », le serveur ne garderait rien (D2)', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).startsWith('/api/gl/content/')
        ? { slug: 'rules', title: 'Les règles', bodyMarkdown: 'Texte.' }
        : {},
    );
    render(
      <GLContentPage
        slug="rules"
        fallbackTitle="Règles"
        auth={{ userType: 'gl_guest', permissions: ['gl.read'] }}
      />,
    );
    await screen.findByRole('heading', { level: 2, name: 'Les règles' });
    expect(screen.queryByRole('button', { name: "J'ai lu" })).toBeNull();
  });
});
