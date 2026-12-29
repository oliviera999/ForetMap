import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// Fiche G&L modifiée ailleurs pendant qu'elle est ouverte : le prof choisit, sa saisie reste.
vi.mock('../../src/gl/components/GLFeuilletIllustration.jsx', () => ({
  GLFeuilletIllustration: () => null,
}));
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn() }));

import { apiGL } from '../../src/gl/services/apiGL.js';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';
import { EDIT_CONFLICT_DECLINED_MESSAGE } from '../../src/shared/editRevision.js';
import { GLFeuilletEditorDialog } from '../../src/gl/components/admin/GLFeuilletEditorDialog.jsx';
import { GLQcmQuestionEditorPanel } from '../../src/gl/components/admin/GLQcmQuestionEditorPanel.jsx';
import { GLSpeciesEditorPanel } from '../../src/gl/components/admin/GLSpeciesEditorPanel.jsx';
import { GLSpellsEditorPanel } from '../../src/gl/components/admin/GLSpellsEditorPanel.jsx';
import { GLSpellTenirEditor } from '../../src/gl/components/admin/GLSpellTenirEditor.jsx';

/**
 * Serveur factice d'une seule fiche, avec le contrat de `lib/glEditRevision.js`.
 * `store.ailleurs(champs)` : quelqu'un d'autre l'enregistre.
 */
function servir({ url, entityKey, fiche, routes = {} }) {
  const store = { revision: 10, fiche: { ...fiche } };
  store.ailleurs = (champs) => {
    Object.assign(store.fiche, champs);
    store.revision += 1;
  };
  store.ecritures = () => vi.mocked(apiGL).mock.calls.filter(([, method]) => method);
  const ecrire = (body, champs) => {
    if (body.expected_revision !== undefined && body.expected_revision !== store.revision) {
      throw Object.assign(new Error('modifiée'), {
        status: 409,
        body: { code: 'edit_conflict', current_revision: store.revision },
      });
    }
    store.ailleurs(champs);
    return { ok: true, [entityKey]: { ...store.fiche }, edit_revision: store.revision };
  };
  vi.mocked(apiGL).mockImplementation(async (path, method, body) => {
    if (path === url && !method) {
      return { [entityKey]: { ...store.fiche }, edit_revision: store.revision };
    }
    if (method) {
      const { expected_revision: _r, open_code: _o, codes: _c, patch, ...champs } = body;
      return ecrire(body, patch || champs);
    }
    const route = Object.keys(routes).find((debut) => path.startsWith(debut));
    return route ? routes[route] : {};
  });
  return store;
}

const monter = (ui) => render(<AppDialogsProvider>{ui}</AppDialogsProvider>);
const fenetre = () => screen.findByRole('dialog', { name: 'Fiche modifiée entre-temps' });

beforeEach(() => {
  vi.mocked(apiGL).mockReset();
});

describe('espèce (enregistrement automatique)', () => {
  const URL_FICHE = '/api/gl/admin/species/SP0001';
  const FICHE = {
    species_code: 'SP0001',
    biome_slug: 'sahara',
    type: 'faune',
    nom_commun: 'Fennec',
    statut: 'actif',
  };
  const servirEspece = () =>
    servir({
      url: URL_FICHE,
      entityKey: 'species',
      fiche: FICHE,
      routes: {
        '/api/gl/biomes': [{ slug: 'sahara', nom: 'Sahara' }],
        '/api/gl/admin/species?': { items: [FICHE] },
      },
    });

  async function ouvrir() {
    monter(<GLSpeciesEditorPanel />);
    fireEvent.click(await screen.findByRole('button', { name: /Fennec/ }));
    const nom = await screen.findByLabelText(/Nom commun/i);
    await waitFor(() => expect(nom).toHaveValue('Fennec'));
    return nom;
  }

  test('envoie la révision ouverte, puis celle rendue par le serveur', async () => {
    const store = servirEspece();
    const nom = await ouvrir();
    fireEvent.change(nom, { target: { value: 'Fennec un' } });
    await waitFor(() => expect(store.ecritures()).toHaveLength(1), { timeout: 3000 });
    fireEvent.change(nom, { target: { value: 'Fennec deux' } });
    await waitFor(() => expect(store.ecritures()).toHaveLength(2), { timeout: 3000 });
    expect(store.ecritures().map(([, , body]) => body.expected_revision)).toEqual([10, 11]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('« Écraser sa version » : la saisie part sans contrôle, la suite reprend', async () => {
    const store = servirEspece();
    const nom = await ouvrir();
    store.ailleurs({ nom_commun: 'Fennec du connecteur' });
    fireEvent.change(nom, { target: { value: 'Fennec à moi' } });
    expect(await fenetre()).toHaveTextContent('Fiche « SP0001 »');
    expect(store.fiche.nom_commun).toBe('Fennec du connecteur');
    fireEvent.click(screen.getByRole('button', { name: 'Écraser sa version' }));
    await waitFor(() => expect(store.fiche.nom_commun).toBe('Fennec à moi'));

    fireEvent.click(await screen.findByRole('button', { name: 'Archiver' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Archiver' })).find((b) =>
        b.closest('dialog, [role="dialog"]'),
      ),
    );
    await waitFor(() => expect(store.fiche.statut).toBe('inactif'));
    expect(store.ecritures().find(([, method]) => method === 'PATCH')[2]).toMatchObject({
      expected_revision: 12,
    });
  });

  test('« Ne pas enregistrer » : saisie gardée, plus d’envoi, la rouvrir repart à jour', async () => {
    const store = servirEspece();
    const nom = await ouvrir();
    store.ailleurs({ nom_commun: 'Fennec du connecteur' });
    fireEvent.change(nom, { target: { value: 'Fennec à moi' } });
    await fenetre();
    fireEvent.click(screen.getByRole('button', { name: 'Ne pas enregistrer' }));
    expect(await screen.findByText(EDIT_CONFLICT_DECLINED_MESSAGE)).toBeInTheDocument();
    expect(nom).toHaveValue('Fennec à moi');
    fireEvent.change(nom, { target: { value: 'Fennec encore' } });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(store.ecritures()).toHaveLength(1);
    expect(store.fiche.nom_commun).toBe('Fennec du connecteur');

    fireEvent.click(screen.getByRole('button', { name: /SP0001/ }));
    await waitFor(() => expect(nom).toHaveValue('Fennec du connecteur'));
    expect(screen.queryByText(EDIT_CONFLICT_DECLINED_MESSAGE)).toBeNull();
    fireEvent.change(nom, { target: { value: 'Fennec relu' } });
    await waitFor(() => expect(store.fiche.nom_commun).toBe('Fennec relu'), { timeout: 3000 });
  });
});

test('question de science : le conflit est demandé par le même dialogue', async () => {
  const store = servir({
    url: '/api/gl/admin/qcm/questions/QF0001',
    entityKey: 'question',
    fiche: { question_code: 'QF0001', question: 'Avant ?', biome_slug: 'sahara', statut: 'actif' },
    routes: {
      '/api/gl/biomes': [],
      '/api/gl/qcm/categories': [],
      '/api/gl/admin/qcm/questions?': { items: [] },
    },
  });
  monter(<GLQcmQuestionEditorPanel initialQuestionCode="QF0001" />);
  const enonce = await screen.findByDisplayValue('Avant ?');
  store.ailleurs({ question: 'Ailleurs ?' });
  fireEvent.change(enonce, { target: { value: 'Moi ?' } });
  expect(await fenetre()).toHaveTextContent('Fiche « QF0001 »');
  fireEvent.click(screen.getByRole('button', { name: 'Écraser sa version' }));
  await waitFor(() => expect(store.fiche.question).toBe('Moi ?'));
});

test('feuillet : réordonner puis enregistrer ne se prend pas pour un conflit', async () => {
  const store = servir({
    url: '/api/gl/lore/admin/feuillets/cop-1',
    entityKey: 'feuillet',
    fiche: { feuilletCode: 'cop-1', type: 'feuillet', titre: 'Page', liasse: 'I', statut: 'actif' },
    routes: { '/api/gl/biomes': [], '/api/gl/chapters': [] },
  });
  monter(
    <GLFeuilletEditorDialog
      code="cop-1"
      allItems={[
        { feuillet_code: 'cop-1', titre: 'Page', liasse: 'I', ordre_liasse: 1 },
        { feuillet_code: 'cop-2', titre: 'Suite', liasse: 'I', ordre_liasse: 2 },
      ]}
      onClose={() => {}}
    />,
  );
  const titre = await screen.findByRole('textbox', { name: 'Titre' });
  await waitFor(() => expect(titre).toHaveValue('Page'));
  fireEvent.click(await screen.findByRole('button', { name: "Enregistrer l'ordre" }));
  await screen.findByText('Ordre de la liasse enregistré.');
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await screen.findByText('Feuillet enregistré.');
  expect(store.ecritures().map(([, , body]) => body.expected_revision)).toEqual([10, 11]);

  store.ailleurs({ titre: 'Page du connecteur' });
  fireEvent.change(titre, { target: { value: 'Page à moi' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await fenetre();
  fireEvent.click(screen.getByRole('button', { name: 'Ne pas enregistrer' }));
  expect(await screen.findByText(EDIT_CONFLICT_DECLINED_MESSAGE)).toBeInTheDocument();
  expect(titre).toHaveValue('Page à moi');
  expect(store.fiche.titre).toBe('Page du connecteur');
});

test('sort du grimoire : refus, saisie gardée, puis « Recharger la version à jour »', async () => {
  const store = servir({
    url: '/api/gl/admin/spells/SL036/tenir',
    entityKey: 'spell',
    fiche: {
      spell_code: 'SL036',
      nom: 'Farce',
      effet_court: 'Danse.',
      peuple: 'any',
      cout: 1,
      execution: 'prof',
      statut: 'officiel',
    },
  });
  monter(<GLSpellTenirEditor code="SL036" />);
  const cout = await screen.findByLabelText('Coût en gemmes');
  await waitFor(() => expect(cout).toHaveValue(1));
  store.ailleurs({ cout: 5 });
  fireEvent.change(cout, { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await fenetre();
  fireEvent.click(screen.getByRole('button', { name: 'Ne pas enregistrer' }));
  expect(await screen.findByText(EDIT_CONFLICT_DECLINED_MESSAGE)).toBeInTheDocument();
  expect(cout).toHaveValue(3);

  fireEvent.click(screen.getByRole('button', { name: 'Recharger la version à jour' }));
  await waitFor(() => expect(cout).toHaveValue(5));
  expect(screen.queryByText(EDIT_CONFLICT_DECLINED_MESSAGE)).toBeNull();
  fireEvent.change(cout, { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(store.fiche.cout).toBe(4));
});

test('édition en masse du sort ouvert : la frappe suivante n’est pas un conflit', async () => {
  const sort = {
    spell_code: 'SL001',
    category_slug: 'vie',
    nom: 'Baume',
    statut: 'officiel',
    caster_kind: 'any',
    tenir_v2: 0,
  };
  const store = servir({
    url: '/api/gl/admin/spells/SL001',
    entityKey: 'spell',
    fiche: sort,
    routes: {
      '/api/gl/spell-categories': [{ slug: 'vie', nom: 'Vie' }],
      '/api/gl/admin/spells?': { items: [sort] },
    },
  });
  monter(<GLSpellsEditorPanel />);
  fireEvent.click(await screen.findByRole('button', { name: /Baume/ }));
  await screen.findByDisplayValue('SL001');
  fireEvent.click(screen.getByLabelText('Sélectionner Baume'));
  fireEvent.change(screen.getByLabelText('Réglage'), { target: { value: 'caster_kind' } });
  fireEvent.change(screen.getByLabelText('Nouvelle valeur'), { target: { value: 'gnome' } });
  fireEvent.click(screen.getByRole('button', { name: 'Appliquer à 1' }));
  await waitFor(() => expect(store.ecritures()).toHaveLength(2), { timeout: 3000 });
  const [masse, fiche] = store.ecritures().map(([, , body]) => body);
  expect(masse).toMatchObject({ codes: ['SL001'], open_code: 'SL001', expected_revision: 10 });
  expect(fiche).toMatchObject({ caster_kind: 'gnome', expected_revision: 11 });
  expect(screen.queryByRole('dialog')).toBeNull();
});
