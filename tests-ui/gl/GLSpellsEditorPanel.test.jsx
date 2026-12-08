import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';
import { GLSpellsEditorPanel } from '../../src/gl/components/admin/GLSpellsEditorPanel.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

const SPELL_SL001 = {
  spell_code: 'SL001',
  category_slug: 'vie',
  nom: 'Test',
  emoji: '✨',
  statut: 'officiel',
  caster_kind: 'any',
  approval_mode: 'auto',
  cast_scope: 'any',
  tenir_v2: 0,
};

const SPELL_SL002 = {
  spell_code: 'SL002',
  category_slug: 'vie',
  nom: 'Sève du chêne',
  emoji: '🌿',
  statut: 'officiel',
  tenir_v2: 1,
};

/** Liste servie par le serveur : filtrée par catégorie et par recherche (`q`). */
function listFor(url) {
  const params = new URL(url, 'http://x').searchParams;
  const category = params.get('categorySlug');
  const q = (params.get('q') || '').toLowerCase();
  const all = [
    { ...SPELL_SL001, category_slug: 'vie' },
    { ...SPELL_SL002, category_slug: 'vie' },
  ].filter((row) => row.category_slug === category);
  return all.filter((row) => !q || row.nom.toLowerCase().includes(q));
}

function apiCalls(method) {
  return vi.mocked(apiGL).mock.calls.filter(([, m]) => m === method);
}

describe('GLSpellsEditorPanel', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockImplementation(async (url, method = 'GET', body) => {
      if (url === '/api/gl/spell-categories') {
        return [
          { slug: 'vie', nom: 'Vie' },
          { slug: 'mouvement', nom: 'Mouvement' },
        ];
      }
      if (String(url).includes('/api/gl/admin/spells?')) {
        return { items: listFor(url) };
      }
      if (url === '/api/gl/admin/spells/SL001' && method === 'GET') return { spell: SPELL_SL001 };
      if (url === '/api/gl/admin/spells/SL002' && method === 'GET') return { spell: SPELL_SL002 };
      if (url === '/api/gl/admin/spells/SL002/tenir') {
        return {
          spell: {
            ...SPELL_SL002,
            effet_court: 'Une gemme.',
            famille: 'commun',
            peuple: 'any',
            cout: 1,
            ressource: 'gemmes',
            fenetre: 'jeu',
            limite: null,
            execution: 'auto',
            effet_auto_json: null,
          },
          dansFichier: true,
        };
      }
      if (url === '/api/gl/admin/spells/SL001' && method === 'PUT') {
        return { ok: true, spell: { ...SPELL_SL001, ...body } };
      }
      if (url === '/api/gl/admin/spells/bulk') {
        return { ok: true, updated: body.codes.length, requested: body.codes.length };
      }
      if (method === 'POST') throw new Error('Ce sort existe déjà');
      return {};
    });
  });

  async function openSpell(name) {
    render(<GLSpellsEditorPanel />);
    await waitFor(() => expect(screen.getByText(name)).toBeInTheDocument());
    fireEvent.click(screen.getByText(name));
  }

  test('affiche le panneau et la liste des sorts', async () => {
    render(<GLSpellsEditorPanel />);
    await waitFor(() => {
      expect(screen.getByText(/Saisie manuelle — sortilèges/i)).toBeInTheDocument();
      expect(screen.getByText('Test')).toBeInTheDocument();
    });
  });

  test('changer de catégorie avec une fiche ouverte la ferme sans POST (E15)', async () => {
    await openSpell('Test');
    await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());

    const [filterSelect] = screen.getAllByLabelText('Catégorie');
    fireEvent.change(filterSelect, { target: { value: 'mouvement' } });

    await waitFor(() => expect(screen.queryByDisplayValue('SL001')).not.toBeInTheDocument());
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(apiCalls('POST')).toHaveLength(0);
    expect(apiCalls('PUT')).toHaveLength(0);
  });

  test('sort du grimoire ouvert : une recherche qui l’exclut garde l’éditeur dédié (E16)', async () => {
    await openSpell('Sève du chêne');
    await waitFor(() => expect(apiGL).toHaveBeenCalledWith('/api/gl/admin/spells/SL002/tenir'));
    expect(screen.queryByLabelText('Code sort')).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Nom ou code…'), { target: { value: 'test' } });
    await waitFor(() => expect(screen.queryByText('Sève du chêne')).not.toBeInTheDocument());

    expect(screen.queryByLabelText('Code sort')).not.toBeInTheDocument();
  });

  test('la catégorie choisie dans la fiche est enregistrée et le filtre suit (E11)', async () => {
    await openSpell('Test');
    await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());

    const [, formSelect] = screen.getAllByLabelText('Catégorie');
    fireEvent.change(formSelect, { target: { value: 'mouvement' } });

    await waitFor(
      () =>
        expect(apiGL).toHaveBeenCalledWith(
          '/api/gl/admin/spells/SL001',
          'PUT',
          expect.objectContaining({ category_slug: 'mouvement' }),
        ),
      { timeout: 3000 },
    );
    await waitFor(() => expect(screen.getAllByLabelText('Catégorie')[0]).toHaveValue('mouvement'));
    expect(apiCalls('POST')).toHaveLength(0);
  });

  test('édition en masse : la fiche ouverte reprend la valeur, la frappe ne la défait pas (E11)', async () => {
    await openSpell('Test');
    await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Sélectionner Test'));
    fireEvent.change(screen.getByLabelText('Réglage'), { target: { value: 'caster_kind' } });
    fireEvent.change(screen.getByLabelText('Nouvelle valeur'), { target: { value: 'gnome' } });
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer à 1' }));
    await waitFor(() => expect(screen.getByText(/Édition en masse : 1/)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Test modifié' } });

    await waitFor(
      () =>
        expect(apiGL).toHaveBeenCalledWith(
          '/api/gl/admin/spells/SL001',
          'PUT',
          expect.objectContaining({ nom: 'Test modifié' }),
        ),
      { timeout: 3000 },
    );
    for (const [, , body] of apiCalls('PUT')) {
      expect(body.caster_kind).toBe('gnome');
    }
  });

  test('catégorie changée pendant l’enregistrement : le filtre est gardé, la fiche reste fermée (E23)', async () => {
    let releasePut;
    const base = vi.mocked(apiGL).getMockImplementation();
    vi.mocked(apiGL).mockImplementation(async (url, method = 'GET', body) => {
      if (url === '/api/gl/admin/spells/SL001' && method === 'PUT') {
        return new Promise((resolve) => {
          releasePut = () => resolve({ ok: true, spell: { ...SPELL_SL001, ...body } });
        });
      }
      return base(url, method, body);
    });
    await openSpell('Test');
    await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Test modifié' } });
    await waitFor(() => expect(apiCalls('PUT')).toHaveLength(1), { timeout: 3000 });

    const [filterSelect] = screen.getAllByLabelText('Catégorie');
    fireEvent.change(filterSelect, { target: { value: 'mouvement' } });
    await waitFor(() => expect(screen.queryByDisplayValue('SL001')).not.toBeInTheDocument());

    releasePut();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getAllByLabelText('Catégorie')[0]).toHaveValue('mouvement');
    expect(screen.queryByDisplayValue('SL001')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('Test modifié')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(apiCalls('PUT')).toHaveLength(1);
    expect(apiCalls('POST')).toHaveLength(0);
  });

  test('quitter un sort du grimoire modifié : le bouton dit « Abandonner les réglages » (E40)', async () => {
    render(
      <AppDialogsProvider>
        <GLSpellsEditorPanel />
      </AppDialogsProvider>,
    );
    await waitFor(() => expect(screen.getByText('Sève du chêne')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Sève du chêne'));
    const cout = await screen.findByLabelText('Coût en gemmes');
    await waitFor(() => expect(cout).toHaveValue(1));
    fireEvent.change(cout, { target: { value: '4' } });
    fireEvent.click(screen.getByText('Test'));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Abandonner les réglages' }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });

  describe('grimoire : réglages non enregistrés (E37)', () => {
    async function openTenirModifie() {
      await openSpell('Sève du chêne');
      const cout = await screen.findByLabelText('Coût en gemmes');
      await waitFor(() => expect(cout).toHaveValue(1));
      fireEvent.change(cout, { target: { value: '4' } });
      return cout;
    }

    test('clic sur un autre sort refusé : l’éditeur et les réglages sont gardés', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await openTenirModifie();
      fireEvent.click(screen.getByText('Test'));
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.getByTestId('gl-spell-tenir-editor')).toBeInTheDocument();
      expect(screen.getByLabelText('Coût en gemmes')).toHaveValue(4);
      expect(apiGL).not.toHaveBeenCalledWith('/api/gl/admin/spells/SL001');
      confirmSpy.mockRestore();
    });

    test('clic sur un autre sort accepté : le sort change', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      await openTenirModifie();
      fireEvent.click(screen.getByText('Test'));
      await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());
      expect(screen.queryByTestId('gl-spell-tenir-editor')).not.toBeInTheDocument();
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      confirmSpy.mockRestore();
    });

    test('« + Nouveau sort » et « + Nouveau sort du grimoire » refusés : éditeur gardé', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await openTenirModifie();
      fireEvent.click(screen.getByRole('button', { name: '+ Nouveau sort' }));
      fireEvent.click(screen.getByRole('button', { name: '+ Nouveau sort du grimoire' }));
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(2));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.getByLabelText('Coût en gemmes')).toHaveValue(4);
      confirmSpy.mockRestore();
    });

    test('catégorie changée refusée : filtre et éditeur gardés ; acceptée : fiche fermée', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await openTenirModifie();
      const [filterSelect] = screen.getAllByLabelText('Catégorie');
      fireEvent.change(filterSelect, { target: { value: 'mouvement' } });
      await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.getAllByLabelText('Catégorie')[0]).toHaveValue('vie');
      expect(screen.getByLabelText('Coût en gemmes')).toHaveValue(4);

      confirmSpy.mockReturnValue(true);
      fireEvent.change(screen.getAllByLabelText('Catégorie')[0], {
        target: { value: 'mouvement' },
      });
      await waitFor(() =>
        expect(screen.queryByTestId('gl-spell-tenir-editor')).not.toBeInTheDocument(),
      );
      expect(screen.getAllByLabelText('Catégorie')[0]).toHaveValue('mouvement');
      confirmSpy.mockRestore();
    });

    test('sans réglage en cours : aucune confirmation', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await openSpell('Sève du chêne');
      const cout = await screen.findByLabelText('Coût en gemmes');
      await waitFor(() => expect(cout).toHaveValue(1));
      fireEvent.click(screen.getByText('Test'));
      await waitFor(() => expect(screen.getByDisplayValue('SL001')).toBeInTheDocument());
      expect(confirmSpy).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });
  });
});
