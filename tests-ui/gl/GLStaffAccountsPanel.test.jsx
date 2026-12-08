import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';
import { GLStaffAccountsPanel } from '../../src/gl/components/admin/GLStaffAccountsPanel.jsx';
import { GLUsersAdminView } from '../../src/gl/components/GLUsersAdminView.jsx';

// Recours A9 (décision du prof du 01/12/2026) : « Détacher du compte » (nom du logiciel) sur un compte
// maître du jeu, réservé à l'administrateur du jeu.

const apiGlMock = vi.fn();

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
  getGlToken: () => 'tok',
}));

vi.mock('../../src/services/api.js', () => ({
  withAppBase: (path) => path,
}));

// E33 (audit du 02/12/2026) — marque factice : le nom affiché vient de `getBuildBrand()`,
// jamais d'une chaîne en dur.
globalThis.__FORETMAP_BRAND__ = { appName: 'Bois Vivant' };

const lie = {
  id: 7,
  email: 'mj.adresse@ecole.local',
  displayName: 'Ancien MJ',
  role: 'mj',
  isActive: true,
  foretmapUserId: 'teacher-old',
  linkedForetmapUser: {
    id: 'teacher-old',
    exists: true,
    displayName: 'Prof Ancien',
    isActive: false,
  },
};
const libre = {
  id: 8,
  email: 'mj.libre@ecole.local',
  displayName: 'MJ libre',
  role: 'mj',
  isActive: true,
  foretmapUserId: null,
  linkedForetmapUser: null,
};
const moi = {
  ...lie,
  id: 1,
  displayName: 'Moi admin',
  role: 'admin',
  foretmapUserId: 'me',
  linkedForetmapUser: { id: 'me', exists: true, displayName: 'Moi', isActive: true },
};

describe('GLStaffAccountsPanel', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    window.confirm = vi.fn(() => true);
  });

  test('bouton seulement sur un compte lié qui n’est pas le sien', async () => {
    apiGlMock.mockResolvedValue({ items: [moi, lie, libre] });
    render(<GLStaffAccountsPanel currentAdminId="1" />);
    await waitFor(() => expect(screen.getByText('Ancien MJ')).toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: 'Détacher du compte Bois Vivant' })).toHaveLength(
      1,
    );
    expect(screen.getByText(/Prof Ancien \(désactivé\)/)).toBeInTheDocument();
    expect(screen.getByText('Aucun compte Bois Vivant lié')).toBeInTheDocument();
  });

  test('détacher : confirmation, appel de la route, rechargement', async () => {
    let detache = false;
    apiGlMock.mockImplementation(async (path, method) => {
      if (method === 'POST') {
        detache = true;
        return { ...lie, foretmapUserId: null, linkedForetmapUser: null };
      }
      return {
        items: [detache ? { ...lie, foretmapUserId: null, linkedForetmapUser: null } : lie],
      };
    });
    render(<GLStaffAccountsPanel currentAdminId="1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Détacher du compte Bois Vivant' }));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/admin/staff/7/detacher-foretmap', 'POST'),
    );
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/est détaché de son compte Bois Vivant/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Détacher du compte Bois Vivant' }),
    ).not.toBeInTheDocument();
  });

  test('annuler la confirmation n’appelle pas la route', async () => {
    window.confirm = vi.fn(() => false);
    apiGlMock.mockResolvedValue({ items: [lie] });
    render(<GLStaffAccountsPanel currentAdminId="1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Détacher du compte Bois Vivant' }));
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/admin/staff/7/detacher-foretmap', 'POST');
  });
});

/** E40 bis (audit G&L du 03/12) : le bouton rouge dit « Détacher », pas « Supprimer ». */
describe('GLStaffAccountsPanel — libellé du bouton de confirmation (E40 bis)', () => {
  test('détacher : le bouton de la confirmation dit « Détacher »', async () => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ items: [lie] });
    render(
      <AppDialogsProvider>
        <GLStaffAccountsPanel currentAdminId="1" />
      </AppDialogsProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Détacher du compte Bois Vivant' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Détacher' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });
});

describe('GLStaffAccountsPanel — sans nom de logiciel configuré', () => {
  test('formulation de repli, sans nom vide', async () => {
    const saved = globalThis.__FORETMAP_BRAND__;
    globalThis.__FORETMAP_BRAND__ = { appName: '' };
    try {
      apiGlMock.mockReset();
      apiGlMock.mockResolvedValue({ items: [lie, libre] });
      render(<GLStaffAccountsPanel currentAdminId="1" />);
      expect(
        await screen.findByRole('button', { name: 'Détacher du compte enseignant' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Aucun compte enseignant lié')).toBeInTheDocument();
      expect(screen.getByText(/Compte enseignant lié : Prof Ancien/)).toBeInTheDocument();
      expect(screen.getByText(/appartient à un seul enseignant\./)).toBeInTheDocument();
    } finally {
      globalThis.__FORETMAP_BRAND__ = saved;
    }
  });
});

describe('GLUsersAdminView — comptes maître du jeu', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/admin/staff') return { items: [lie] };
      return [];
    });
  });

  test('visible pour l’administrateur du jeu', async () => {
    render(<GLUsersAdminView auth={{ userType: 'gl_admin', roleSlug: 'gl_admin', userId: '1' }} />);
    expect(await screen.findByText('Comptes maître du jeu')).toBeInTheDocument();
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/admin/staff'));
  });

  test('absent pour un MJ', async () => {
    render(<GLUsersAdminView auth={{ userType: 'gl_admin', roleSlug: 'gl_mj', userId: '2' }} />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalledWith('/api/gl/admin/classes'));
    expect(screen.queryByText('Comptes maître du jeu')).not.toBeInTheDocument();
    expect(apiGlMock).not.toHaveBeenCalledWith('/api/gl/admin/staff');
  });
});
