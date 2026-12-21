import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ouvre la question QF777 et rend le champ d'adresse de la photo, une fois React à l'arrêt.
 *
 * Test instable (≈ 2 échecs sur 5 sous charge, CI de PR sans rapport) : `findByDisplayValue`
 * rendait la main dès que le DOM affichait la fiche chargée, alors que les effets de ce rendu
 * (`PhotoUrlField` : brouillon remis à `null` au changement de fiche, origine de la photo ;
 * autosave : ligne de base) n'étaient pas encore passés — React les programme dans une tâche à
 * part, que le `setTimeout(0)` de Testing Library ne précède pas toujours. La frappe du test
 * arrivait avant eux et l'effet de changement de fiche l'effaçait : pas d'avis, pas de PUT.
 * Le chargement (réponses simulées immédiates) se termine ici à l'intérieur d'`act`, qui
 * applique rendus **et** effets avant de rendre la main.
 */
async function ouvrirQuestion() {
  render(<GLQcmQuestionEditorPanel initialQuestionCode="QF777" />);
  await act(async () => {
    await attendre(0);
  });
  return screen.getByDisplayValue(ORIGINE.photo_url);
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
    const url = await ouvrirQuestion();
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
    const url = await ouvrirQuestion();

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
    const url = await ouvrirQuestion();
    fireEvent.change(url, { target: { value: '/uploads/gl/qcm/fennec.jpg' } });
    fireEvent.keyDown(url, { key: 'Enter' });
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(puts().at(-1)[2]).toMatchObject({ photo_url: '/uploads/gl/qcm/fennec.jpg' });
  }, 8000);

  test('adresse vidée puis remise : aucun PUT intermédiaire, métadonnées gardées', async () => {
    const url = await ouvrirQuestion();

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
    const url = await ouvrirQuestion();
    fireEvent.change(url, { target: { value: '' } });
    fireEvent.blur(url);
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(puts().at(-1)[2]).toMatchObject({ photo_url: '' });
  }, 8000);

  test('adresse invalide : rien n’est enregistré, un message le dit', async () => {
    const url = await ouvrirQuestion();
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

/**
 * E38 (audit G&L du 03/12) — pendant le POST de création, l'adresse collée sans quitter le champ
 * était effacée à la réponse (le code sélectionné passe de rien au code créé) : la sortie du champ
 * n'enregistrait plus rien et l'avis « Crédit et licence à renseigner » disparaissait. Ouvrir une
 * question existante depuis une fiche neuve vide toujours le brouillon.
 */
describe('GLQcmQuestionEditorPanel — adresse saisie pendant la création (E38)', () => {
  const NOUVELLE = 'https://upload.wikimedia.org/fennec.jpg';
  let postCreate;

  beforeEach(() => {
    postCreate = null;
    apiGlMock.mockReset();
    apiGlMock.mockImplementation(async (path, method, payload) => {
      if (path === '/api/gl/biomes') return [{ slug: 'foret', nom: 'Forêt' }];
      if (path === '/api/gl/qcm/categories') return [{ slug: 'faune', nom: 'Faune' }];
      if (path.startsWith('/api/gl/admin/qcm/questions?')) {
        return { items: [biomeQuestion({ question_code: 'QF100', question: 'Autre question' })] };
      }
      if (path === '/api/gl/admin/qcm/questions/next-code') return { question_code: 'QF777' };
      if (path === '/api/gl/admin/qcm/questions' && method === 'POST') {
        return new Promise((resolve) => {
          postCreate = () => resolve({ question: biomeQuestion({ ...payload }) });
        });
      }
      if (path === '/api/gl/admin/qcm/questions/QF777' && method === 'PUT') {
        return { question: biomeQuestion(payload) };
      }
      if (path === '/api/gl/admin/qcm/questions/QF100') {
        return { question: biomeQuestion({ question_code: 'QF100', question: 'Autre question' }) };
      }
      return {};
    });
  });

  const puts = () => apiGlMock.mock.calls.filter(([, method]) => method === 'PUT');

  async function nouvelleQuestionAvecPostEnVol() {
    render(<GLQcmQuestionEditorPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nouvelle question' }));
    await screen.findByDisplayValue('QF777');
    fireEvent.change(screen.getByLabelText('Énoncé de la question'), {
      target: { value: 'Quel animal ?' },
    });
    await waitFor(() => expect(postCreate).toBeTypeOf('function'), { timeout: 3000 });
  }

  test('l’adresse collée pendant le POST reste, et part à la sortie du champ', async () => {
    await nouvelleQuestionAvecPostEnVol();
    const url = screen.getByLabelText('Photo — adresse (URL)');
    fireEvent.change(url, { target: { value: NOUVELLE } });

    await act(async () => {
      postCreate();
      await attendre(0);
    });
    expect(url).toHaveValue(NOUVELLE);

    fireEvent.blur(url);
    await waitFor(() => expect(puts().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(puts().at(-1)[2]).toMatchObject({ photo_url: NOUVELLE });
  }, 8000);

  test('l’avis « Crédit et licence à renseigner » ne disparaît pas à la réponse du POST', async () => {
    await nouvelleQuestionAvecPostEnVol();
    const url = screen.getByLabelText('Photo — adresse (URL)');
    fireEvent.change(url, { target: { value: NOUVELLE } });
    fireEvent.blur(url);
    expect(
      screen.getByText('Crédit et licence à renseigner pour la nouvelle photo.'),
    ).toBeInTheDocument();

    await act(async () => {
      postCreate();
      await attendre(0);
    });
    expect(
      screen.getByText('Crédit et licence à renseigner pour la nouvelle photo.'),
    ).toBeInTheDocument();
  }, 8000);

  test('ouvrir une question existante depuis une fiche neuve vide le brouillon', async () => {
    render(<GLQcmQuestionEditorPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nouvelle question' }));
    await screen.findByDisplayValue('QF777');
    const url = screen.getByLabelText('Photo — adresse (URL)');
    fireEvent.change(url, { target: { value: 'http://invalide' } });

    fireEvent.click(await screen.findByText(/Autre question/));
    await screen.findByDisplayValue('QF100');
    await waitFor(() =>
      expect(screen.getByLabelText('Photo — adresse (URL)')).toHaveValue(ORIGINE.photo_url),
    );
  }, 8000);
});
