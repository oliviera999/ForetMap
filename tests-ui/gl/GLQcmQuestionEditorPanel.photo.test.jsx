import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLQcmQuestionEditorPanel } from '../../src/gl/components/admin/GLQcmQuestionEditorPanel.jsx';
import { appliquerChangementPhoto } from '../../src/gl/utils/glQcmEditorForm.js';

/**
 * E13, photo changée (audit G&L 2026-12-01, lot I) — changer l'adresse de la photo gardait le
 * crédit et la licence de l'ancienne. Au changement d'URL, l'éditeur vide ces deux champs et
 * demande de les renseigner ; revenir à l'adresse d'origine les rend.
 */

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const ORIGINE = {
  photo_url: 'https://upload.wikimedia.org/renard.jpg',
  photo_credit: 'Jean Photographe',
  photo_licence: 'CC BY-SA 4.0',
};

describe('appliquerChangementPhoto (aide pure)', () => {
  test('nouvelle adresse : crédit et licence vidés, avis affiché', () => {
    const { form, avis } = appliquerChangementPhoto(
      { ...ORIGINE, question: 'Q' },
      'https://upload.wikimedia.org/fennec.jpg',
      ORIGINE,
    );
    expect(form).toEqual({
      question: 'Q',
      photo_url: 'https://upload.wikimedia.org/fennec.jpg',
      photo_credit: '',
      photo_licence: '',
    });
    expect(avis).toBe(true);
  });

  test('crédit déjà ressaisi pour la nouvelle photo : gardé', () => {
    const { form } = appliquerChangementPhoto(
      { photo_url: 'https://a/fennec.jpg', photo_credit: 'Marie', photo_licence: '' },
      'https://a/fennec2.jpg',
      ORIGINE,
    );
    expect(form.photo_credit).toBe('Marie');
  });

  test('retour à l’adresse d’origine : crédit et licence rendus, sans avis', () => {
    const { form, avis } = appliquerChangementPhoto(
      { photo_url: 'https://a/x.jpg', photo_credit: '', photo_licence: '' },
      ORIGINE.photo_url,
      ORIGINE,
    );
    expect(form).toEqual(ORIGINE);
    expect(avis).toBe(false);
  });

  test('adresse vidée : pas d’avis', () => {
    expect(appliquerChangementPhoto({ ...ORIGINE }, '', ORIGINE).avis).toBe(false);
  });
});

function biomeQuestion(overrides = {}) {
  return {
    question_code: 'QF777',
    biome_slug: 'foret',
    categorie_slug: 'faune',
    numero_dans_categorie: 1,
    question: 'Quel animal ?',
    choix_a: 'Renard',
    choix_b: 'Ours',
    choix_c: '',
    choix_d: '',
    choix_e: '',
    reponse_correcte: 'A',
    reponse_texte: '',
    niveau: 'base',
    difficulte: null,
    difficulte_label: '',
    notes_pedagogiques: '',
    tags: '',
    mots_cles: '',
    photo_legende: '',
    statut: 'actif',
    feedback_correct: '',
    feedback_a: '',
    feedback_b: '',
    feedback_c: '',
    feedback_d: '',
    feedback_e: '',
    ...ORIGINE,
    ...overrides,
  };
}

describe('GLQcmQuestionEditorPanel — photo changée (E13)', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method, payload) => {
      if (path === '/api/gl/biomes') return [{ slug: 'foret', nom: 'Forêt' }];
      if (path === '/api/gl/qcm/categories') return [{ slug: 'faune', nom: 'Faune' }];
      if (path.startsWith('/api/gl/admin/qcm/questions?')) return { items: [] };
      if (path === '/api/gl/admin/qcm/questions/QF777' && method === 'PUT') {
        return { question: biomeQuestion(payload) };
      }
      if (path === '/api/gl/admin/qcm/questions/QF777') return { question: biomeQuestion() };
      return {};
    });
  });

  test('changer l’adresse vide crédit et licence et affiche le message', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);
    expect(screen.getByDisplayValue('Jean Photographe')).toBeInTheDocument();

    fireEvent.change(url, { target: { value: 'https://upload.wikimedia.org/fennec.jpg' } });

    expect(screen.getByLabelText('Photo — crédit (auteur / source)')).toHaveValue('');
    expect(screen.getByLabelText('Photo — licence')).toHaveValue('');
    expect(
      screen.getByText('Crédit et licence à renseigner pour la nouvelle photo.'),
    ).toBeInTheDocument();
  });
});
