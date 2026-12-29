import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// L'illustration charge un runtime d'assets GL (import lourd / async) : on la neutralise.
vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  GLFeuilletIllustration: () => null,
}));

import { GLFeuilletEditorDialog } from '../../src/gl/components/admin/GLFeuilletEditorDialog.jsx';

vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({ confirm: vi.fn().mockResolvedValue(true), alert: vi.fn() }),
}));

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const DETAIL = {
  feuilletCode: 'cop-cover',
  type: 'copiste',
  titre: 'Couverture',
  incipit: 'Au seuil du royaume…',
  texte: 'Le corps du feuillet.',
  biomeSlug: 'sahara',
  liasse: 'I',
  modeApparition: 'cover',
  statut: 'actif',
};

function mockApi(overrides = {}) {
  apiGlMock.mockImplementation(async (path, method) => {
    if (overrides[`${method || 'GET'} ${path}`]) return overrides[`${method || 'GET'} ${path}`];
    if (path === '/api/gl/biomes') return [{ slug: 'sahara', nom: 'Sahara' }];
    if (path === '/api/gl/chapters') return [];
    if (path === '/api/gl/lore/admin/feuillets/overview') return { items: [] };
    if (path === '/api/gl/lore/admin/feuillets/cop-cover') {
      if (method === 'PUT') return { ok: true, feuillet: { ...DETAIL, titre: 'Couverture bis' } };
      if (method === 'PATCH') return { ok: true, feuillet: { ...DETAIL, statut: 'inactif' } };
      return { feuillet: DETAIL };
    }
    return {};
  });
}

describe('GLFeuilletEditorDialog', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    mockApi();
  });

  test('ouvre en aperçu : contenu joueur + caractéristiques, sans bouton Enregistrer', async () => {
    render(<GLFeuilletEditorDialog code="cop-cover" initialMode="preview" onClose={() => {}} />);

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/lore/admin/feuillets/cop-cover');
    });

    // Rendu joueur du feuillet (titre + incipit + corps).
    expect(await screen.findByRole('heading', { name: 'Couverture' })).toBeInTheDocument();
    expect(screen.getByText('Au seuil du royaume…')).toBeInTheDocument();
    expect(screen.getByText('Le corps du feuillet.')).toBeInTheDocument();
    // Caractéristiques résumées.
    expect(screen.getByText('copiste')).toBeInTheDocument();
    expect(screen.getByText('cover')).toBeInTheDocument();
    // Pas d'enregistrement possible tant qu'on n'est pas passé en édition.
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
  });

  test("bascule vers l'édition et enregistre (PUT) le feuillet", async () => {
    render(<GLFeuilletEditorDialog code="cop-cover" initialMode="preview" onClose={() => {}} />);
    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/lore/admin/feuillets/cop-cover');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Édition' }));

    const titre = await screen.findByRole('textbox', { name: 'Titre' });
    expect(titre).toHaveValue('Couverture');
    fireEvent.change(titre, { target: { value: 'Couverture bis' } });

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/lore/admin/feuillets/cop-cover',
        'PUT',
        expect.objectContaining({ titre: 'Couverture bis' }),
      );
    });
    expect(await screen.findByText('Feuillet enregistré.')).toBeInTheDocument();
  });

  test('prévient le parent après enregistrement (rechargement de la liste)', async () => {
    const onSaved = vi.fn();
    render(
      <GLFeuilletEditorDialog
        code="cop-cover"
        initialMode="edit"
        onSaved={onSaved}
        onClose={() => {}}
      />,
    );

    await screen.findByRole('textbox', { name: 'Titre' });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  test('E9 — après réordonnancement, l’enregistrement suivant envoie le nouveau rang', async () => {
    mockApi({
      'GET /api/gl/lore/admin/feuillets/cop-cover': { feuillet: { ...DETAIL, ordreLiasse: 1 } },
    });
    const allItems = [
      { feuillet_code: 'cop-cover', titre: 'Couverture', liasse: 'I', ordre_liasse: 1 },
      { feuillet_code: 'cop-p2', titre: 'Page deux', liasse: 'I', ordre_liasse: 2 },
    ];
    render(
      <GLFeuilletEditorDialog
        code="cop-cover"
        initialMode="edit"
        allItems={allItems}
        onClose={() => {}}
      />,
    );
    await screen.findByRole('textbox', { name: 'Titre' });

    fireEvent.click(await screen.findByRole('button', { name: 'Descendre Couverture' }));
    fireEvent.click(screen.getByRole('button', { name: "Enregistrer l'ordre" }));
    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/lore/admin/feuillets/reorder', 'PUT', {
        updates: [
          { code: 'cop-p2', ordreLiasse: 1 },
          { code: 'cop-cover', ordreLiasse: 2 },
        ],
        open_code: 'cop-cover',
      });
    });
    await screen.findByText('Ordre de la liasse enregistré.');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/lore/admin/feuillets/cop-cover',
        'PUT',
        expect.objectContaining({ ordre_liasse: '2' }),
      );
    });
  });

  test('E9 — « Archiver » ne change que le statut : la saisie en cours est gardée', async () => {
    render(<GLFeuilletEditorDialog code="cop-cover" initialMode="edit" onClose={() => {}} />);
    const titre = await screen.findByRole('textbox', { name: 'Titre' });
    fireEvent.change(titre, { target: { value: 'Titre en cours de saisie' } });

    fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
    await screen.findByText('Feuillet archivé.');
    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('Titre en cours de saisie');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/lore/admin/feuillets/cop-cover',
        'PUT',
        expect.objectContaining({ titre: 'Titre en cours de saisie', statut: 'inactif' }),
      );
    });
  });

  test('feuillet introuvable : message d’erreur, pas de crash', async () => {
    apiGlMock.mockImplementation(async (path) => {
      if (path === '/api/gl/biomes') return [];
      if (path === '/api/gl/lore/admin/feuillets/zzz') throw new Error('Feuillet introuvable');
      return {};
    });

    render(<GLFeuilletEditorDialog code="zzz" initialMode="preview" onClose={() => {}} />);

    expect(await screen.findByText('Feuillet introuvable')).toBeInTheDocument();
  });

  test('échec du GET : Enregistrer / Archiver indisponibles (anti-wipe EMPTY_FORM)', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/biomes') return [];
      if (path === '/api/gl/lore/admin/feuillets/cop-cover' && !method) {
        throw new Error('Réseau indisponible');
      }
      return {};
    });

    render(<GLFeuilletEditorDialog code="cop-cover" initialMode="edit" onClose={() => {}} />);

    expect(await screen.findByText('Réseau indisponible')).toBeInTheDocument();
    // Sans fiche chargée, un PUT enverrait EMPTY_FORM et écraserait toutes les colonnes.
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archiver' })).toBeNull();
    expect(apiGlMock.mock.calls.some((call) => call[1] === 'PUT' || call[1] === 'PATCH')).toBe(
      false,
    );
  });

  test('réponse GET sans feuillet : mutations bloquées', async () => {
    apiGlMock.mockImplementation(async (path, method) => {
      if (path === '/api/gl/biomes') return [];
      if (path === '/api/gl/lore/admin/feuillets/cop-cover' && !method) {
        return { ok: true };
      }
      return {};
    });

    render(<GLFeuilletEditorDialog code="cop-cover" initialMode="edit" onClose={() => {}} />);

    expect(await screen.findByText('Feuillet introuvable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
  });
});
