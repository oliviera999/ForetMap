import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const apiGLMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGLMock(...args),
  getGlSession: () => ({ token: 't', auth: { userType: 'gl_player', userId: 12 } }),
}));
vi.mock('../../src/gl/hooks/useGlHelpContent.js', () => ({
  useGlHelpContent: () => ({ title: '', body: '' }),
}));
vi.mock('../../src/gl/components/GLHelpPanel.jsx', () => ({ GLHelpPanel: () => null }));

import { GLPlayerJournalView } from '../../src/gl/components/GLPlayerJournalView.jsx';

// DEC-113 : dans « Mon journal », « ton journal » (le carnet est celui de Sélène), « le prof »
// (jamais « maître du jeu »), « page » (jamais « feuillet ») ; DEC-118 : « J'ai lu ».
describe('GLPlayerJournalView — les mots (DEC-113)', () => {
  beforeEach(() => {
    apiGLMock.mockReset();
    apiGLMock.mockResolvedValue({
      limits: { maxChars: 0, maxAssets: 0 },
      articles: [],
      imports: [],
    });
  });

  test('intro mot pour mot, journal vide, aucun ancien mot', async () => {
    render(<GLPlayerJournalView gameState={null} onNavigateTab={() => {}} />);
    expect(screen.getByTestId('gl-journal-intro')).toHaveTextContent(
      "Feuillette ton journal : ce que tu as écrit et ce que tu as lu. Écris ce que tu veux, ou ajoute une page, une espèce ou un mot que tu as lu. Le prof peut le lire pour t'accompagner.",
    );
    await waitFor(() =>
      expect(
        screen.getByText('Ton journal est encore vide. Deux façons de le remplir :'),
      ).toBeInTheDocument(),
    );
    const texte = document.body.textContent;
    expect(texte).toMatch(/«\u00a0J'ai lu\u00a0»/);
    expect(texte).not.toMatch(/carnet/i);
    expect(texte).not.toMatch(/maître du jeu/i);
    expect(texte).not.toMatch(/\bfeuillets?\b/i);
    expect(texte).not.toMatch(/Marquer comme/);
  });
});
