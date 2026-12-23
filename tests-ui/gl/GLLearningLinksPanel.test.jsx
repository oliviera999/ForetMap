import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLLearningLinksPanel } from '../../src/gl/components/admin/GLLearningLinksPanel.jsx';

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const SETTINGS = {
  gating: {
    enabled: false,
    granularity: 'player',
    autoMarkOnCorrect: true,
    defaultMode: 'any',
    defaultRequiredCorrect: 1,
    retryCooldownDays: 3,
  },
  resource_types: ['species', 'glossary', 'tutorial'],
  keys: [],
};

const LINK = {
  id: 7,
  question_dataset: 'qcm',
  resource_type: 'species',
  resource_ref: 'ESP001',
  question_code: 'QF001',
  is_gating: 1,
  status: 'approved',
  note: null,
};

describe('GLLearningLinksPanel', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('liste les liens et affiche l’état global inactif', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path.startsWith('/api/gl/learning-links')) return { links: [LINK] };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() => {
      expect(screen.getByText('QF001')).toBeInTheDocument();
    });
    expect(screen.getByText(/inactif/)).toBeInTheDocument();
    expect(screen.getByText(/ESP001/)).toBeInTheDocument();
  });

  test('crée un lien via le formulaire (POST puis rechargement)', async () => {
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path === '/api/gl/learning-links' && method === 'POST') {
        expect(body.resource_ref).toBe('ESP002');
        expect(body.question_code).toBe('QF002');
        expect(body.question_dataset).toBe('qcm');
        return { link: { ...LINK, id: 8, resource_ref: 'ESP002', question_code: 'QF002' } };
      }
      if (path.startsWith('/api/gl/learning-links')) return { links: [LINK] };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() => expect(screen.getByText('QF001')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('code espèce / terme / id tutoriel…'), {
      target: { value: 'ESP002' },
    });
    fireEvent.change(screen.getByPlaceholderText('QF001 / LQCM001…'), {
      target: { value: 'qf002' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le lien' }));

    await waitFor(() => {
      expect(screen.getByText('Lien enregistré.')).toBeInTheDocument();
    });
    expect(
      apiGlMock.mock.calls.some(
        ([path, method]) => path === '/api/gl/learning-links' && method === 'POST',
      ),
    ).toBe(true);
  });

  test('bascule le drapeau bloquant (PATCH is_gating)', async () => {
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path === '/api/gl/learning-links/7' && method === 'PATCH') {
        expect(body).toEqual({ is_gating: false });
        return { link: { ...LINK, is_gating: 0 } };
      }
      if (path.startsWith('/api/gl/learning-links')) return { links: [LINK] };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() => expect(screen.getByText('QF001')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bloquant' }));
    await waitFor(() => {
      expect(
        apiGlMock.mock.calls.some(
          ([path, method]) => path === '/api/gl/learning-links/7' && method === 'PATCH',
        ),
      ).toBe(true);
    });
  });

  test('question désactivée : l’avertissement du serveur est affiché (création et bascule)', async () => {
    const warning = 'Question inactive : ce lien ne conditionnera rien.';
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (method === 'POST' || method === 'PATCH') return { link: LINK, warning };
      if (path.startsWith('/api/gl/learning-links')) return { links: [{ ...LINK, is_gating: 0 }] };
      throw new Error(`appel inattendu: ${path}`);
    });
    const { unmount } = render(<GLLearningLinksPanel />);
    await screen.findByText('QF001');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bloquant' }));
    expect(await screen.findByText(/Question inactive/)).toBeInTheDocument();
    unmount();

    render(<GLLearningLinksPanel />);
    await screen.findByText('QF001');
    fireEvent.change(screen.getByPlaceholderText('code espèce / terme / id tutoriel…'), {
      target: { value: 'ESP002' },
    });
    fireEvent.change(screen.getByPlaceholderText('QF001 / LQCM001…'), {
      target: { value: 'QF002' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le lien' }));
    expect(await screen.findByText(/Lien enregistré\. ⚠️ Question inactive/)).toBeInTheDocument();
  });

  test('enregistre un seuil N pour une ressource (PUT policy threshold)', async () => {
    const linksTwo = [LINK, { ...LINK, id: 8, question_code: 'QF002' }];
    let savedMode = 'inherit';
    apiGlMock.mockImplementation(async (path, method, body) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path.startsWith('/api/gl/learning-links/policy') && method === 'PUT') {
        savedMode = body?.mode || savedMode;
        return {
          policy: body,
          effective: { mode: savedMode, requiredCorrect: body?.required_correct ?? 1 },
        };
      }
      if (path.startsWith('/api/gl/learning-links/policy')) {
        const mode = savedMode === 'inherit' ? 'any' : savedMode;
        return {
          policy: { mode: savedMode, required_correct: 1 },
          effective: { mode, requiredCorrect: 1 },
        };
      }
      if (path.startsWith('/api/gl/learning-links')) return { links: linksTwo };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() => expect(screen.getByText('QF001')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('code ressource…'), {
      target: { value: 'ESP001' },
    });
    await screen.findByRole('button', { name: /Enregistrer la politique/i });
    const modeSelect = screen.getByLabelText(/^Mode$/i);
    fireEvent.change(modeSelect, { target: { value: 'threshold' } });
    const nInput = await screen.findByLabelText(/Nombre de bonnes réponses \(seuil N\)/i);
    fireEvent.change(nInput, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer la politique/i }));
    await waitFor(() => {
      expect(
        apiGlMock.mock.calls.some(
          ([path, method, payload]) =>
            path === '/api/gl/learning-links/policy' &&
            method === 'PUT' &&
            payload?.mode === 'threshold' &&
            payload?.required_correct === 2,
        ),
      ).toBe(true);
    });
  });

  test('supprime un lien (DELETE)', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path === '/api/gl/learning-links/7' && method === 'DELETE') return { success: true };
      if (path.startsWith('/api/gl/learning-links')) return { links: [LINK] };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() => expect(screen.getByText('QF001')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => {
      expect(screen.getByText('Lien supprimé.')).toBeInTheDocument();
    });
  });

  test('affiche l’erreur API (question introuvable)', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/learning-links/settings') return SETTINGS;
      if (path === '/api/gl/learning-links' && method === 'POST') {
        throw new Error('Question introuvable');
      }
      if (path.startsWith('/api/gl/learning-links')) return { links: [] };
      throw new Error(`appel inattendu: ${path}`);
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() =>
      expect(screen.getByText('Aucun lien pour ces filtres.')).toBeInTheDocument(),
    );
    fireEvent.change(screen.getByPlaceholderText('code espèce / terme / id tutoriel…'), {
      target: { value: 'ESP404' },
    });
    fireEvent.change(screen.getByPlaceholderText('QF001 / LQCM001…'), {
      target: { value: 'QF404' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le lien' }));
    await waitFor(() => {
      expect(screen.getByText('Question introuvable')).toBeInTheDocument();
    });
  });
});

// Lot 4 : la case « Bloquant » du formulaire n'est plus précochée, et un bouton rend
// bloquants d'un geste les liens approuvés de la ressource sélectionnée.
describe('GLLearningLinksPanel — lot 4', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('la case « Bloquant » du formulaire est décochée par défaut', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path.startsWith('/api/gl/learning-links/settings')) return { gating: { enabled: false } };
      if (path.startsWith('/api/gl/learning-links/policy')) return { policy: null, effective: {} };
      return { links: [] };
    });
    render(<GLLearningLinksPanel />);
    await waitFor(() =>
      expect(screen.getByText('Aucun lien pour ces filtres.')).toBeInTheDocument(),
    );
    expect(screen.getByRole('checkbox', { name: /Bloquant \(la réussite/ })).not.toBeChecked();
  });

  test('rend bloquants les liens approuvés de la ressource choisie (POST /gating)', async () => {
    const calls = [];
    apiGlMock.mockImplementation(async (path, method = 'GET', body) => {
      calls.push([path, method, body]);
      if (path.startsWith('/api/gl/learning-links/settings')) return { gating: { enabled: true } };
      if (path.startsWith('/api/gl/learning-links/policy')) {
        return { policy: null, effective: { mode: 'any', requiredCorrect: 1 } };
      }
      if (path === '/api/gl/learning-links/gating') return { success: true, updated: 1 };
      return {
        links: [
          {
            id: 1,
            question_dataset: 'qcm',
            resource_type: 'species',
            resource_ref: 'ESP001',
            question_code: 'QF001',
            is_gating: 0,
            status: 'approved',
            origin: 'auto',
          },
        ],
      };
    });
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<GLLearningLinksPanel />);
    await waitFor(() => expect(screen.getByText('QF001')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('code ressource…'), {
      target: { value: 'ESP001' },
    });
    const button = await screen.findByRole('button', {
      name: /Rendre bloquantes les 1 question\(s\) approuvée\(s\)/,
    });
    fireEvent.click(button);
    await waitFor(() => {
      expect(
        calls.some(
          ([path, method, body]) =>
            path === '/api/gl/learning-links/gating' &&
            method === 'POST' &&
            body.resourceType === 'species' &&
            body.resourceRef === 'ESP001' &&
            body.is_gating === true,
        ),
      ).toBe(true);
    });
    expect(confirmSpy.mock.calls[0][0]).toMatch(/Ensuite :/);
    confirmSpy.mockRestore();
  });
});
