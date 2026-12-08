import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';
import { GLSpellsEditorPanel } from '../../src/gl/components/admin/GLSpellsEditorPanel.jsx';
import { GLSpellTenirEditor } from '../../src/gl/components/admin/GLSpellTenirEditor.jsx';
import {
  tenirFormToPayload,
  tenirSpellToForm,
  EFFECT_TEMPLATES,
  PAS_LIBRE_LABELS,
  pasLibreDuJson,
  reglerPasLibre,
} from '../../src/gl/utils/glSpellTenirForm.js';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(),
}));

import { apiGL } from '../../src/gl/services/apiGL.js';

const FARCE = {
  spell_code: 'SL036',
  nom: 'Farce',
  emoji: null,
  cible: null,
  effet_court: 'La mascotte danse.',
  famille: 'commun',
  peuple: 'any',
  cout: 1,
  ressource: 'gemmes',
  fenetre: 'jeu',
  limite: { par: 'seance', n: 1, portee: 'equipe' },
  execution: 'auto',
  effet_auto_json: { type: 'mascotte_danse', duree_s: 10 },
  statut: 'officiel',
  modifie_interface_at: null,
};

describe('glSpellTenirForm (pur)', () => {
  test('aller-retour fiche → formulaire → corps du PUT', () => {
    const form = tenirSpellToForm(FARCE);
    expect(form.limiteActive).toBe(true);
    expect(form.effetActif).toBe(true);
    const { payload, errors } = tenirFormToPayload({ ...form, cout: '3' });
    expect(errors).toEqual([]);
    expect(payload.cout).toBe(3);
    expect(payload.limite).toEqual({ par: 'seance', n: 1, portee: 'equipe' });
    expect(payload.effet_auto_json).toEqual({ type: 'mascotte_danse', duree_s: 10 });
  });

  test('contrôles locaux : JSON illisible, coût négatif, limite nulle ; sans limite → null', () => {
    const form = tenirSpellToForm(FARCE);
    const bad = tenirFormToPayload({ ...form, cout: '-1', limite_n: '0', effetJson: '{oups' });
    expect(bad.payload).toBeNull();
    expect(bad.errors.join(' ')).toMatch(/Coût/);
    expect(bad.errors.join(' ')).toMatch(/Limite/);
    expect(bad.errors.join(' ')).toMatch(/illisible/);
    const sans = tenirFormToPayload({ ...form, limiteActive: false, effetActif: false });
    expect(sans.payload.limite).toBeNull();
    expect(sans.payload.effet_auto_json).toBeNull();
  });

  test('chaque modèle d’effet porte son type', () => {
    for (const [type, tpl] of Object.entries(EFFECT_TEMPLATES)) expect(tpl.type).toBe(type);
  });
});

describe('GLSpellsEditorPanel — sort du grimoire v2', () => {
  beforeEach(() => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockImplementation((url, method, body) => {
      const u = String(url);
      if (u === '/api/gl/spell-categories') {
        return Promise.resolve([{ slug: 'mouvement', nom: 'Mouvement' }]);
      }
      if (u.includes('/api/gl/admin/spells?')) {
        return Promise.resolve({
          category: { slug: 'mouvement', nom: 'Mouvement' },
          items: [
            { spell_code: 'SL036', nom: 'Farce', statut: 'officiel', tenir_v2: 1 },
            { spell_code: 'SL001', nom: 'Ancien', statut: 'propose', tenir_v2: 0 },
          ],
        });
      }
      if (u === '/api/gl/admin/spells/tenir' && method === 'POST') {
        return Promise.resolve({
          ok: true,
          spell: { ...FARCE, ...body, spell_code: 'SL051', category_slug: 'mouvement' },
        });
      }
      if (u === '/api/gl/admin/spells/SL036/tenir' && method === 'PUT') {
        return Promise.resolve({
          ok: true,
          spell: { ...FARCE, ...body, modifie_interface_at: '2026-11-29T10:00:00Z' },
          entreeFichier: { code: 'SL036' },
          dansFichier: true,
        });
      }
      if (u === '/api/gl/admin/spells/SL036/tenir') {
        return Promise.resolve({
          spell: FARCE,
          entreeFichier: { code: 'SL036' },
          dansFichier: true,
        });
      }
      if (u === '/api/gl/admin/spells/SL036') {
        return Promise.resolve({ spell: { spell_code: 'SL036', nom: 'Farce' } });
      }
      return Promise.resolve({});
    });
  });

  test('ouvre l’éditeur dédié et enregistre coût, limite et effet', async () => {
    render(<GLSpellsEditorPanel />);
    const item = await screen.findByText('Farce');
    expect(screen.getAllByText('Grimoire').length).toBeGreaterThan(0);
    fireEvent.click(item);
    await screen.findByTestId('gl-spell-tenir-editor');
    const cout = await screen.findByLabelText('Coût en gemmes');
    await waitFor(() => expect(cout).toHaveValue(1));
    fireEvent.change(cout, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      const put = vi
        .mocked(apiGL)
        .mock.calls.find(([u, m]) => u === '/api/gl/admin/spells/SL036/tenir' && m === 'PUT');
      expect(put).toBeTruthy();
      expect(put[2]).toMatchObject({
        cout: 3,
        fenetre: 'jeu',
        limite: { par: 'seance', n: 1, portee: 'equipe' },
        effet_auto_json: { type: 'mascotte_danse', duree_s: 10 },
      });
    });
    expect(await screen.findByText(/protégé de sorts\.json/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revenir à la version du fichier' })).toBeTruthy();
    // Le CRUD historique n'a jamais été appelé en écriture pour ce sort v2.
    expect(
      vi
        .mocked(apiGL)
        .mock.calls.some(([u, m]) => u === '/api/gl/admin/spells/SL036' && m === 'PUT'),
    ).toBe(false);
  });
});

describe('GLSpellTenirEditor — sort éteint par un réglage', () => {
  test('Relance, réglage éteint : l’éditeur le dit ; allumé, la ligne disparaît', async () => {
    const RELANCE = { ...FARCE, spell_code: 'SL005', nom: 'Relance', fenetre: 'apres_jet' };
    let eteint = true;
    vi.mocked(apiGL).mockImplementation((url) =>
      String(url) === '/api/gl/admin/spells/SL005/tenir'
        ? Promise.resolve({ spell: RELANCE, dansFichier: true, eteintParReglage: eteint })
        : Promise.resolve({}),
    );
    const { unmount } = render(<GLSpellTenirEditor code="SL005" />);
    expect(await screen.findByTestId('gl-spell-tenir-eteint')).toHaveTextContent(
      'Éteint par le réglage « Sort Relance » (Réglages → Tenir).',
    );
    unmount();
    eteint = false;
    render(<GLSpellTenirEditor code="SL005" />);
    await screen.findByLabelText('Coût en gemmes');
    expect(screen.queryByTestId('gl-spell-tenir-eteint')).toBeNull();
  });
});

describe('GLSpellTenirEditor — Progression, déplacement libre', () => {
  const PROGRESSION = {
    ...FARCE,
    spell_code: 'SL002',
    nom: 'Progression',
    cout: 2,
    fenetre: 'apres_jet',
    limite: { par: 'tour', n: 1, portee: 'equipe' },
    effet_auto_json: {
      type: 'move_delta',
      pas_libre: true,
      cout_par_case: 2,
      max_cases: 6,
      appliquer_case: false,
    },
  };

  test('prix de la case et plafond se règlent en clair ; l’enregistrement garde les trois champs', async () => {
    vi.mocked(apiGL).mockImplementation((url, method, body) => {
      if (String(url) !== '/api/gl/admin/spells/SL002/tenir') return Promise.resolve({});
      return Promise.resolve(
        method === 'PUT'
          ? { ok: true, spell: { ...PROGRESSION, ...body }, dansFichier: true }
          : { spell: PROGRESSION, dansFichier: true },
      );
    });
    render(<GLSpellTenirEditor code="SL002" />);
    const prix = await screen.findByLabelText('Prix d’une case (gemmes)');
    const plafond = screen.getByLabelText('Cases au plus par lancement (0 = sans plafond)');
    await waitFor(() => expect(prix).toHaveValue(2));
    expect(plafond).toHaveValue(6);
    fireEvent.change(plafond, { target: { value: '0' } });
    fireEvent.change(prix, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      const put = vi.mocked(apiGL).mock.calls.find(([, m]) => m === 'PUT');
      expect(put).toBeTruthy();
      expect(put[2].effet_auto_json).toEqual({
        type: 'move_delta',
        pas_libre: true,
        cout_par_case: 3,
        max_cases: 0,
        appliquer_case: false,
      });
    });
  });

  test('modèle et réglages (pur) : la forme libre, un champ vidé ou illisible ne change rien', () => {
    expect(EFFECT_TEMPLATES.move_delta).toEqual({
      type: 'move_delta',
      pas_libre: true,
      cout_par_case: 2,
      max_cases: 6,
      appliquer_case: false,
    });
    const json = JSON.stringify(EFFECT_TEMPLATES.move_delta);
    expect(pasLibreDuJson(json).cout_par_case).toBe(2);
    expect(pasLibreDuJson('{"type":"move_delta","choix":[-1,1]}')).toBe(null);
    expect(pasLibreDuJson('{oups')).toBe(null);
    expect(JSON.parse(reglerPasLibre(json, 'max_cases', '4')).max_cases).toBe(4);
    expect(reglerPasLibre(json, 'max_cases', '')).toBe(json);
    expect(reglerPasLibre(json, 'max_cases', '2.5')).toBe(json);
    expect(reglerPasLibre(json, 'autre', '2')).toBe(json);
    expect(Object.values(PAS_LIBRE_LABELS)).toEqual([
      'Prix d’une case (gemmes)',
      'Cases au plus par lancement (0 = sans plafond)',
    ]);
  });
});

describe('GLSpellsEditorPanel — nouveau sort du grimoire', () => {
  test('crée un sort de toute pièce à partir d’un modèle d’effet', async () => {
    vi.mocked(apiGL).mockImplementation((url, method, body) => {
      const u = String(url);
      if (u === '/api/gl/spell-categories')
        return Promise.resolve([{ slug: 'mouvement', nom: 'Mouvement' }]);
      if (u.includes('/api/gl/admin/spells?')) {
        return Promise.resolve({ category: { slug: 'mouvement' }, items: [] });
      }
      if (u === '/api/gl/admin/spells/tenir' && method === 'POST') {
        return Promise.resolve({
          ok: true,
          spell: { ...body, spell_code: 'SL051', category_slug: 'mouvement' },
        });
      }
      return Promise.resolve({ spell: null });
    });
    render(<GLSpellsEditorPanel />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Nouveau sort du grimoire' }));
    await screen.findByTestId('gl-spell-tenir-editor');
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Grand Pas' } });
    fireEvent.change(screen.getByLabelText('Coût en gemmes'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Exécution'), { target: { value: 'auto' } });
    fireEvent.click(screen.getByLabelText('Effet automatique'));
    fireEvent.change(screen.getByLabelText('Partir d’un modèle'), {
      target: { value: 'move_delta' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Créer le sort' }));
    await waitFor(() => {
      const post = vi
        .mocked(apiGL)
        .mock.calls.find(([u, m]) => u === '/api/gl/admin/spells/tenir' && m === 'POST');
      expect(post).toBeTruthy();
      expect(post[2]).toMatchObject({
        nom: 'Grand Pas',
        cout: 2,
        execution: 'auto',
        effet_auto_json: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
      });
    });
    expect(await screen.findByText(/SL051 créé/)).toBeInTheDocument();
  });
});

describe('GLSpellTenirEditor — réglages non enregistrés signalés au panneau (E37)', () => {
  test('onDirtyChange : faux au chargement, vrai à la saisie, faux après l’enregistrement', async () => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockImplementation((url, method, body) => {
      if (method === 'PUT') {
        return Promise.resolve({ ok: true, spell: { ...FARCE, ...body }, dansFichier: true });
      }
      return Promise.resolve({ spell: FARCE, dansFichier: true });
    });
    const onDirtyChange = vi.fn();
    render(<GLSpellTenirEditor code="SL036" onDirtyChange={onDirtyChange} />);
    const cout = await screen.findByLabelText('Coût en gemmes');
    await waitFor(() => expect(cout).toHaveValue(1));
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    fireEvent.change(cout, { target: { value: '3' } });
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  });
});

/** E40 (audit G&L du 03/12) : le bouton rouge dit ce qu'il fait, pas « Supprimer ». */
describe('GLSpellTenirEditor — libellé du bouton de confirmation (E40)', () => {
  test('« Revenir à la version du fichier » : le bouton dit « Remettre la version du fichier »', async () => {
    vi.mocked(apiGL).mockReset();
    vi.mocked(apiGL).mockResolvedValue({
      spell: { ...FARCE, modifie_interface_at: '2026-12-01T10:00:00Z' },
      dansFichier: true,
    });
    render(
      <AppDialogsProvider>
        <GLSpellTenirEditor code="SL036" />
      </AppDialogsProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Revenir à la version du fichier' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Remettre la version du fichier' }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
  });
});
