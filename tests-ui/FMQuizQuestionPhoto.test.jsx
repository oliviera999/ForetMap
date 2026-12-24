import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FMQuizQuestionEditorPanel } from '../src/components/pedago/admin/FMQuizQuestionEditorPanel.jsx';

/**
 * Photo d'une question du quiz (E13, E36), mêmes règles que le QCM G&L (champ partagé
 * `QuestionPhotoUrlField`), avec l'enregistrement manuel de ForêtMap.
 */

const apiMock = vi.fn();
vi.mock('../src/services/api.js', () => ({ api: (...args) => apiMock(...args) }));

const QUESTION = {
  question_code: 'QF0001',
  theme: 'sciences',
  categorie_slug: 'arbres',
  numero_dans_categorie: 1,
  question: 'Quel arbre ?',
  choix_a: 'Pin',
  choix_b: 'Cèdre',
  choix_c: 'Chêne',
  reponse_correcte: 'A',
  niveau: 'college',
  statut: 'actif',
  photo_url: 'https://exemple.org/pin.jpg',
  photo_credit: 'Ancien auteur',
  photo_licence: 'CC BY 4.0',
};

let enBase;
let envois;

beforeEach(() => {
  enBase = { ...QUESTION };
  envois = [];
  apiMock.mockReset();
  apiMock.mockImplementation(async (path, method = 'GET', payload) => {
    if (method === 'PUT') {
      envois.push(payload);
      enBase = { ...enBase, ...payload };
      return { question: enBase };
    }
    if (path.includes('/categories')) return { categories: [{ slug: 'arbres', nom: 'Arbres' }] };
    if (path.includes('/stats')) return { stats: [] };
    if (path.endsWith('/QF0001')) return { question: enBase };
    return { items: [enBase] };
  });
});

const adresse = () => screen.getByLabelText(/Photo — adresse/);
const credit = () => screen.getByLabelText(/Photo — crédit/);
const licence = () => screen.getByLabelText('Photo — licence');
const enregistrer = () => fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

function saisirAdresse(value) {
  fireEvent.change(adresse(), { target: { value } });
  fireEvent.blur(adresse());
}

async function ouvrir() {
  render(<FMQuizQuestionEditorPanel initialQuestionCode="QF0001" />);
  await screen.findByRole('button', { name: 'Enregistrer' });
  await waitFor(() => expect(adresse().value).toBe(enBase.photo_url));
}

describe('FMQuizQuestionEditorPanel — photo de la question', () => {
  it('nouvelle adresse : crédit et licence de l’ancienne photo vidés, avis affiché', async () => {
    await ouvrir();
    saisirAdresse('https://exemple.org/cedre.jpg');
    expect(credit().value).toBe('');
    expect(licence().value).toBe('');
    expect(screen.getByText(/Crédit et licence à renseigner/)).toBeTruthy();
    enregistrer();
    await waitFor(() => expect(envois).toHaveLength(1));
    expect(envois[0].photo_url).toBe('https://exemple.org/cedre.jpg');
    expect(envois[0].photo_credit || '').toBe('');
    expect(envois[0].photo_licence || '').toBe('');
  });

  it('adresse refusée : message, et « Enregistrer » n’envoie rien', async () => {
    await ouvrir();
    saisirAdresse('http://exemple.org/cedre.jpg');
    expect(screen.getByRole('alert').textContent).toMatch(/https:\/\//);
    enregistrer();
    await screen.findByRole('button', { name: 'Enregistrer' });
    expect(envois).toHaveLength(0);
    expect(credit().value).toBe('Ancien auteur');

    saisirAdresse('/uploads/quiz/cedre.jpg');
    expect(screen.queryByRole('alert')).toBeNull();
    enregistrer();
    await waitFor(() => expect(envois).toHaveLength(1));
    expect(envois[0].photo_url).toBe('/uploads/quiz/cedre.jpg');
  });

  it('deux photos changées de suite sans rouvrir la fiche : le crédit de la première est vidé', async () => {
    await ouvrir();
    saisirAdresse('https://exemple.org/cedre.jpg');
    fireEvent.change(credit(), { target: { value: 'Autrice du cèdre' } });
    enregistrer();
    await screen.findByText('Question mise à jour.');
    saisirAdresse('https://exemple.org/chene.jpg');
    expect(credit().value).toBe('');
  });

  it('question ancienne, adresse hors règle : modifiable, et l’adresse d’origine peut être remise', async () => {
    enBase.photo_url = 'http://exemple.org/ancienne.jpg';
    await ouvrir();
    fireEvent.change(screen.getByLabelText('Énoncé de la question'), {
      target: { value: 'Énoncé repris ?' },
    });
    enregistrer();
    await waitFor(() => expect(envois).toHaveLength(1));
    expect(envois[0].photo_url).toBe('http://exemple.org/ancienne.jpg');
    saisirAdresse('');
    saisirAdresse('http://exemple.org/ancienne.jpg');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(adresse().value).toBe('http://exemple.org/ancienne.jpg');
    expect(credit().value).toBe('Ancien auteur');
  });
});
