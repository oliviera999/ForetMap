import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLQcmQuestionEditorPanel } from '../../src/gl/components/admin/GLQcmQuestionEditorPanel.jsx';
import {
  adressePhotoValide,
  appliquerChangementPhoto,
} from '../../src/gl/utils/glQcmEditorForm.js';

/**
 * E13, photo changée (audit G&L 2026-12-01, lot I) — changer l'adresse de la photo gardait le
 * crédit et la licence de l'ancienne. Au changement d'URL, l'éditeur vide ces deux champs et
 * demande de les renseigner ; revenir à l'adresse d'origine les rend.
 *
 * E36 (audit G&L 2026-12-02, lot G) — une adresse retouchée partait à chaque frappe : un champ
 * vidé le temps d'une pause faisait vider six métadonnées par le serveur. L'adresse ne
 * s'enregistre plus qu'à la sortie du champ (ou Entrée), et seulement si elle est valide.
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

describe('adressePhotoValide (aide pure, E36)', () => {
  test('vide, https:// et chemin local /uploads/ : valides', () => {
    expect(adressePhotoValide('')).toBe(true);
    expect(adressePhotoValide('   ')).toBe(true);
    expect(adressePhotoValide(null)).toBe(true);
    expect(adressePhotoValide('https://upload.wikimedia.org/renard.jpg')).toBe(true);
    expect(adressePhotoValide('  https://a.fr/x.jpg  ')).toBe(true);
    expect(adressePhotoValide('/uploads/gl/qcm/renard.jpg')).toBe(true);
  });

  test('http://, adresse incomplète, relative ou avec espaces : invalides', () => {
    expect(adressePhotoValide('http://a.fr/x.jpg')).toBe(false);
    expect(adressePhotoValide('https://')).toBe(false);
    expect(adressePhotoValide('https:/a.fr/x.jpg')).toBe(false);
    expect(adressePhotoValide('renard.jpg')).toBe(false);
    expect(adressePhotoValide('/uploads/')).toBe(false);
    expect(adressePhotoValide('/images/renard.jpg')).toBe(false);
    expect(adressePhotoValide('https://a.fr/mon renard.jpg')).toBe(false);
    expect(adressePhotoValide('javascript:alert(1)')).toBe(false);
  });
});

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
    fireEvent.blur(url);

    expect(screen.getByLabelText('Photo — crédit (auteur / source)')).toHaveValue('');
    expect(screen.getByLabelText('Photo — licence')).toHaveValue('');
    expect(
      screen.getByText('Crédit et licence à renseigner pour la nouvelle photo.'),
    ).toBeInTheDocument();
  });
});

const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('GLQcmQuestionEditorPanel — adresse de photo enregistrée à la sortie du champ (E36)', () => {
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

  const puts = () => apiGlMock.mock.calls.filter(([, method]) => method === 'PUT');

  test('la frappe seule n’enregistre rien ; la sortie du champ enregistre l’adresse', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);

    fireEvent.change(url, { target: { value: 'https://upload.wikimedia.org/fennec.jpg' } });
    expect(url).toHaveValue('https://upload.wikimedia.org/fennec.jpg');
    // Crédit et licence ne sont pas vidés à la frappe.
    expect(screen.getByLabelText('Photo — crédit (auteur / source)')).toHaveValue(
      'Jean Photographe',
    );
    await attendre(1000);
    expect(puts()).toHaveLength(0);

    fireEvent.blur(url);
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    const [, , payload] = puts().at(-1);
    expect(payload).toMatchObject({
      photo_url: 'https://upload.wikimedia.org/fennec.jpg',
      photo_credit: '',
      photo_licence: '',
    });
  }, 8000);

  test('Entrée vaut sortie du champ', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);
    fireEvent.change(url, { target: { value: '/uploads/gl/qcm/fennec.jpg' } });
    fireEvent.keyDown(url, { key: 'Enter' });
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(puts().at(-1)[2]).toMatchObject({ photo_url: '/uploads/gl/qcm/fennec.jpg' });
  }, 8000);

  test('adresse vidée puis remise : aucun PUT intermédiaire, métadonnées gardées', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);

    fireEvent.change(url, { target: { value: '' } });
    await attendre(1000);
    fireEvent.change(url, { target: { value: ORIGINE.photo_url } });
    fireEvent.blur(url);
    await attendre(1000);

    expect(puts().some(([, , payload]) => payload?.photo_url === '')).toBe(false);
    expect(puts()).toHaveLength(0);
    expect(screen.getByLabelText('Photo — crédit (auteur / source)')).toHaveValue(
      'Jean Photographe',
    );
  }, 8000);

  test('adresse vidée à la sortie du champ : retrait de la photo, enregistré', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);
    fireEvent.change(url, { target: { value: '' } });
    fireEvent.blur(url);
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(puts().at(-1)[2]).toMatchObject({ photo_url: '' });
  }, 8000);

  test('adresse invalide : rien n’est enregistré, un message le dit', async () => {
    render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
    const url = await screen.findByDisplayValue(ORIGINE.photo_url);
    fireEvent.change(url, { target: { value: 'http://exemple.fr/fennec.jpg' } });
    fireEvent.blur(url);

    expect(await screen.findByRole('alert')).toHaveTextContent(/https:\/\/|\/uploads\//);
    expect(url).toHaveValue('http://exemple.fr/fennec.jpg');
    await attendre(1000);
    expect(puts()).toHaveLength(0);
    expect(screen.getByLabelText('Photo — crédit (auteur / source)')).toHaveValue(
      'Jean Photographe',
    );
  }, 8000);
});
