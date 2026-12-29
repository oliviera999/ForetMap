import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FMQuizQuestionEditorPanel } from '../src/components/pedago/admin/FMQuizQuestionEditorPanel.jsx';
import { FMQuizCatalogPanel } from '../src/components/pedago/admin/FMQuizCatalogPanel.jsx';

/** Reprise de la photo d'une fiche liée dans une question, et filtre « Sans photo, photo disponible ». */

const apiMock = vi.fn();
vi.mock('../src/services/api.js', () => ({ api: (...args) => apiMock(...args) }));

const QUESTION = {
  question_code: 'QF0001',
  theme: 'sciences',
  categorie_slug: 'animaux',
  numero_dans_categorie: 1,
  question: 'Quel insecte fait le miel ?',
  choix_a: 'L’abeille',
  choix_b: 'La mouche',
  choix_c: 'Le carabe',
  reponse_correcte: 'A',
  niveau: 'college',
  statut: 'actif',
  photo_url: null,
  photo_credit: null,
  photo_licence: null,
  photo_legende: null,
};
const PLANTS = [
  {
    plant_id: 7,
    name: 'Abeille domestique',
    scientific_name: 'Apis mellifera',
    photos: [
      {
        id: 1,
        kind: 'photo',
        url: 'https://exemple.org/Apis_mellifera.jpg',
        credit: 'Apis mellifera par A. Autrice',
        licence: 'CC BY 4.0',
      },
    ],
  },
  {
    plant_id: 8,
    name: 'Lavande',
    scientific_name: 'Lavandula',
    photos: [
      {
        id: 2,
        kind: 'photo_flower',
        url: 'https://exemple.org/lavande.jpg',
        credit: 'B. Auteur',
        licence: 'CC0',
      },
    ],
  },
];

let enBase;
let envois;
let plants;

beforeEach(() => {
  enBase = { ...QUESTION };
  envois = [];
  plants = PLANTS;
  apiMock.mockReset();
  apiMock.mockImplementation(async (path, method = 'GET', payload) => {
    if (method === 'PUT') {
      envois.push(payload);
      enBase = { ...enBase, ...payload };
      return { question: enBase };
    }
    if (path.endsWith('/plant-photos')) return { plants };
    if (path.includes('/categories')) return { categories: [{ slug: 'animaux', nom: 'Animaux' }] };
    if (path.includes('/stats')) return { stats: [] };
    if (path.endsWith('/QF0001')) return { question: enBase };
    return { items: [enBase] };
  });
});

const champ = (nom) => screen.getByLabelText(nom).value;
const bloc = () => screen.findByRole('region', { name: 'Reprendre la photo d’une fiche liée' });
const ouvrir = () => render(<FMQuizQuestionEditorPanel initialQuestionCode="QF0001" />);

describe('éditeur — reprendre la photo d’une fiche liée', () => {
  it('montre fiche, crédit et licence, et prévient si le nom est dans la bonne réponse', async () => {
    ouvrir();
    const zone = within(await bloc());
    expect(zone.getByText(/une photo peut donner la réponse/)).toBeTruthy();
    expect(zone.getByRole('button', { name: /Lavande.*fleur.*B\. Auteur — CC0/ })).toBeTruthy();
    const alertes = zone.getAllByText(/figure dans la bonne réponse/);
    expect(alertes).toHaveLength(1);
    expect(alertes[0].textContent).toContain('Abeille');
  });

  it('un clic remplit les champs, crédit sans le nom de l’espèce ; rien n’est enregistré seul', async () => {
    ouvrir();
    const zone = within(await bloc());
    fireEvent.click(zone.getByRole('button', { name: /Abeille domestique/ }));
    expect(champ(/Photo — adresse/)).toBe('https://exemple.org/Apis_mellifera.jpg');
    expect(champ(/Photo — crédit/)).toBe('… par A. Autrice');
    expect(champ('Photo — licence')).toBe('CC BY 4.0');
    expect(champ(/Photo — légende/)).toBe('Abeille domestique');
    expect(zone.getByRole('status').textContent).toMatch(/Rien n’est enregistré.*retiré du crédit/);
    expect(envois).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(envois).toHaveLength(1));
    expect(envois[0].photo_url).toBe('https://exemple.org/Apis_mellifera.jpg');
    await waitFor(() => expect(zone.getByRole('status').textContent).toBe(''));
  });

  it('adresse changée à la main après une reprise : le crédit de la photo reprise est vidé', async () => {
    ouvrir();
    fireEvent.click(within(await bloc()).getByRole('button', { name: /Lavande/ }));
    expect(champ(/Photo — crédit/)).toBe('B. Auteur');
    const adresse = screen.getByLabelText(/Photo — adresse/);
    fireEvent.change(adresse, { target: { value: 'https://exemple.org/autre.jpg' } });
    fireEvent.blur(adresse);
    expect(champ(/Photo — crédit/)).toBe('');
  });

  it('aucune photo à proposer : pas de bloc', async () => {
    plants = [];
    ouvrir();
    await waitFor(() =>
      expect(apiMock.mock.calls.some(([path]) => path.endsWith('/plant-photos'))).toBe(true),
    );
    expect(screen.queryByRole('region', { name: /Reprendre la photo/ })).toBeNull();
  });
});

describe('catalogue — filtre « Sans photo, photo disponible »', () => {
  it('ajoute photo=disponible à la liste, et le retire', async () => {
    render(<FMQuizCatalogPanel />);
    const listes = () =>
      apiMock.mock.calls.map(([path]) => path).filter((p) => p.includes('/admin/questions?'));
    await waitFor(() => expect(listes()).toHaveLength(1));
    expect(listes()[0]).not.toContain('photo=');
    fireEvent.change(screen.getByLabelText('Photo'), { target: { value: 'disponible' } });
    await waitFor(() => expect(listes()).toHaveLength(2));
    expect(listes()[1]).toContain('photo=disponible');
    fireEvent.change(screen.getByLabelText('Photo'), { target: { value: '' } });
    await waitFor(() => expect(listes()).toHaveLength(3));
    expect(listes()[2]).not.toContain('photo=');
  });
});
