import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Panneaux d'aide et d'introduction (audit du 20/12/2026, E4) : mêmes attentes pour les quatre
// documents enregistrés automatiquement.

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }));
vi.mock('../../src/services/api', () => ({
  api: (...args) => apiMock(...args),
  withAppBase: (url) => String(url || ''),
  AccountDeletedError: class AccountDeletedError extends Error {},
}));
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiMock(...args),
  clearGlSession: vi.fn(),
}));
const { confirmMock } = vi.hoisted(() => ({ confirmMock: vi.fn() }));
vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({ confirm: confirmMock }),
}));

import { ForetMapHelpContentAdminPanel } from '../../src/components/help/ForetMapHelpContentAdminPanel.jsx';
import { HelpNarratorAdminPanel } from '../../src/components/help/HelpNarratorAdminPanel.jsx';
import { GLHelpContentAdminPanel } from '../../src/gl/components/admin/GLHelpContentAdminPanel.jsx';
import { GLIntroAdminPanel } from '../../src/gl/components/admin/GLIntroAdminPanel.jsx';

/** Document dont le champ témoin vaut `text`. */
const helpFm = (text) => ({ tooltips: { 'map.zoom': { text } }, panels: {} });
const narrator = (text) => ({
  enabled: true,
  speakerName: text,
  fallbackSilhouette: 'olu',
  portraits: {},
});
const helpGl = (text) => ({ entries: { 'tab:rules': { title: text, body: '' } } });
const introGl = (text) => ({
  enabled: true,
  opening: { kicker: text },
  finale: {},
  audio: {},
  scenes: [],
});

const PANELS = [
  {
    name: 'ForetMapHelpContentAdminPanel',
    Panel: ForetMapHelpContentAdminPanel,
    path: '/api/settings/admin/help-content',
    doc: helpFm,
    resetButton: 'Réinitialiser aux défauts',
    savedMessage: 'Bulles d’aide enregistrées.',
    resetMessage: 'Textes réinitialisés.',
    resetReload: false,
    retry: false,
  },
  {
    name: 'HelpNarratorAdminPanel',
    Panel: HelpNarratorAdminPanel,
    path: '/api/settings/admin/help-narrator',
    doc: narrator,
    resetButton: 'Réinitialiser le narrateur',
    savedMessage: null,
    resetMessage: 'Narrateur réinitialisé.',
    resetReload: false,
    retry: false,
  },
  {
    name: 'GLHelpContentAdminPanel',
    Panel: GLHelpContentAdminPanel,
    path: '/api/gl/admin/content/help',
    doc: helpGl,
    resetButton: 'Réinitialiser aux défauts',
    savedMessage: 'Bulles d’aide GL enregistrées.',
    resetMessage: 'Textes réinitialisés.',
    resetReload: true,
    retry: true,
  },
  {
    name: 'GLIntroAdminPanel',
    Panel: GLIntroAdminPanel,
    path: '/api/gl/admin/content/intro',
    doc: introGl,
    resetButton: 'Réinitialiser',
    savedMessage: 'Intro enregistrée.',
    resetMessage: 'Intro réinitialisée.',
    resetReload: true,
    retry: true,
  },
];

let stored;
let failures;

function serve({ path, doc }) {
  stored = doc('Texte chargé');
  failures = {};
  apiMock.mockImplementation(async (url, method = 'GET', body) => {
    if (url !== path && url !== `${path}/reset`) return { items: [] };
    const step = url === path ? method : 'RESET';
    if (failures[step]) throw new Error(failures[step]);
    if (step === 'PUT') stored = body;
    if (step === 'RESET') stored = doc('Texte par défaut');
    return stored;
  });
}

const calls = (step) =>
  apiMock.mock.calls.filter(([url, method = 'GET']) =>
    step === 'RESET' ? url.endsWith('/reset') : method === step && !url.includes('media-library'),
  );

async function wait(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  apiMock.mockReset();
  confirmMock.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(PANELS)('$name', (panel) => {
  const { Panel, path, doc } = panel;

  async function mount() {
    serve(panel);
    render(<Panel />);
    await wait(0);
  }

  test('charge le document sans rien réécrire, puis enregistre la frappe', async () => {
    await mount();
    expect(calls('GET')).toEqual([[path]]);
    await wait(3000);
    expect(calls('PUT')).toEqual([]);

    fireEvent.change(screen.getByDisplayValue('Texte chargé'), { target: { value: 'Saisie' } });
    await wait(799);
    expect(calls('PUT')).toEqual([]);
    await wait(1);
    expect(calls('PUT')).toEqual([[path, 'PUT', expect.objectContaining(doc('Saisie'))]]);
    if (panel.savedMessage) expect(screen.getByText(panel.savedMessage)).toBeInTheDocument();
    await wait(3000);
    expect(calls('PUT')).toHaveLength(1);
  });

  test('réinitialise après confirmation, sans renvoyer le texte par défaut', async () => {
    await mount();
    confirmMock.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: panel.resetButton }));
    await wait(0);
    expect(calls('RESET')).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: panel.resetButton }));
    await wait(0);
    expect(confirmMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ confirmLabel: 'Réinitialiser', danger: true }),
    );
    expect(calls('RESET')).toEqual([[`${path}/reset`, 'POST']]);
    expect(calls('GET')).toHaveLength(panel.resetReload ? 2 : 1);
    expect(screen.getByDisplayValue('Texte par défaut')).toBeInTheDocument();
    expect(screen.getByText(panel.resetMessage)).toBeInTheDocument();
    await wait(3000);
    expect(calls('PUT')).toEqual([]);

    // La saisie qui suit part toujours.
    fireEvent.change(screen.getByDisplayValue('Texte par défaut'), { target: { value: 'Après' } });
    await wait(800);
    expect(calls('PUT')).toHaveLength(1);
  });

  test('réinitialisation refusée : message, bouton rendu, texte gardé', async () => {
    await mount();
    failures.RESET = 'Refusé';
    fireEvent.click(screen.getByRole('button', { name: panel.resetButton }));
    await wait(0);
    expect(screen.getByText(/Refusé/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: panel.resetButton })).toBeEnabled();
    expect(screen.getByDisplayValue('Texte chargé')).toBeInTheDocument();
  });

  test('chargement raté : aucun formulaire, aucune écriture', async () => {
    serve(panel);
    failures.GET = 'Panne';
    render(<Panel />);
    await wait(3000);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(calls('PUT')).toEqual([]);
    const retry = screen.queryByRole('button', { name: 'Réessayer' });
    expect(Boolean(retry)).toBe(panel.retry);
    if (!retry) return;
    expect(screen.getByText(/Panne/)).toBeInTheDocument();
    failures = {};
    fireEvent.click(retry);
    await wait(0);
    expect(screen.getByDisplayValue('Texte chargé')).toBeInTheDocument();
    expect(screen.queryByText(/Panne/)).toBeNull();
  });
});
