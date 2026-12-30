import { useState } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLSpeciesPrefillPanel } from '../../src/gl/components/admin/GLSpeciesPrefillPanel.jsx';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: (...args) => apiGlMock(...args) }));
vi.mock('../../src/shared/platform/image', () => ({
  compressImageWithPreset: async () => 'data:image/jpeg;base64,AAAA',
}));

const REPONSE = {
  fields: {
    name: 'Fennec',
    scientific_name: 'Vulpes zerda (Zimmermann, 1780)',
    size: '35 cm',
    description: 'Petit renard du Sahara.',
    taxon_family: 'Canidae',
  },
  field_sources: {
    name: { source: 'wikipedia', confidence: 0.8 },
    scientific_name: { source: 'gbif', confidence: 0.98 },
    size: { source: 'openai', confidence: 0.4 },
    description: { source: 'wikipedia', confidence: 0.58 },
    taxon_family: { source: 'gbif', confidence: 0.98 },
  },
  photos: [
    { url: 'https://a.test/fennec.jpg', credit: 'Mina', license: 'CC BY 4.0', source: 'gbif' },
  ],
  warnings: ['trefle: indisponible'],
};

let formulaire;
function Banc({ depart }) {
  const [form, setForm] = useState(depart);
  formulaire = form;
  return <GLSpeciesPrefillPanel form={form} setForm={setForm} />;
}
const fiche = (plus = {}) => ({
  species_code: 'SP0001',
  type: 'faune',
  groupe: 'Mammifères',
  nom_commun: 'Renard des sables',
  nom_scientifique: '',
  taille_adulte: '',
  famille: '',
  description_courte: '',
  photo_url: '',
  photo_credit: '',
  photo_licence: '',
  photo_licence_url: '',
  ...plus,
});
const PLANTNET = 'Identifier une plante à partir de photos (Pl@ntNet)';

describe('GLSpeciesPrefillPanel', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue(REPONSE);
  });

  const preSaisir = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Pré-saisir depuis des sources externes' }));
    await screen.findByRole('button', { name: /Reprendre la sélection/ });
  };

  test('rien n’est coché ni écrit d’avance ; la reprise n’écrit que le choix', async () => {
    render(<Banc depart={fiche()} />);
    await preSaisir();
    expect(apiGlMock.mock.calls[0][0]).toContain('/api/gl/species/autofill?q=Renard+des+sables');
    screen.getAllByRole('checkbox', { name: /confiance/ }).forEach((c) => {
      expect(c).not.toBeChecked();
    });
    expect(screen.getByRole('button', { name: 'Reprendre la sélection (0)' })).toBeDisabled();
    expect(formulaire).toEqual(fiche());
    expect(screen.getByText('trefle: indisponible')).toBeInTheDocument();
    expect(screen.getAllByText('gbif', { selector: 'label strong ~ span' })).toHaveLength(2);

    fireEvent.click(screen.getByRole('checkbox', { name: /Nom scientifique/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la sélection (1)' }));
    expect(formulaire).toEqual(fiche({ nom_scientifique: 'Vulpes zerda' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 proposition reprise');
  });

  test('« Cocher les champs encore vides » laisse de côté un champ rempli et un texte à relire', async () => {
    render(<Banc depart={fiche()} />);
    await preSaisir();
    expect(screen.getByText('Renard des sables')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cocher les champs encore vides' }));
    expect(screen.getByRole('checkbox', { name: /Nom commun/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Description/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la sélection (3)' }));
    expect(formulaire).toEqual(
      fiche({ nom_scientifique: 'Vulpes zerda', taille_adulte: '35 cm', famille: 'Canidés' }),
    );
  });

  test('un synonyme signalé par GBIF passe devant les autres avertissements', async () => {
    const synonyme = 'GBIF : statut « SYNONYM » — vérifier le nom accepté.';
    apiGlMock.mockResolvedValue({ ...REPONSE, warnings: ['un', 'deux', 'trois', synonyme] });
    render(<Banc depart={fiche()} />);
    await preSaisir();
    const lignes = screen.getByText(synonyme).closest('ul').querySelectorAll('li');
    expect([...lignes].map((l) => l.textContent)).toEqual([synonyme, 'un', 'deux']);
  });

  test('la photo choisie vient avec son crédit et sa licence', async () => {
    render(<Banc depart={fiche({ photo_licence_url: 'https://ancienne.test' })} />);
    await preSaisir();
    fireEvent.click(screen.getByRole('radio', { name: /Photo 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la sélection (1)' }));
    expect(formulaire).toMatchObject({
      photo_url: 'https://a.test/fennec.jpg',
      photo_credit: 'Mina',
      photo_licence: 'CC BY 4.0',
      photo_licence_url: '',
    });
  });

  test('une panne se dit, la fiche ne bouge pas', async () => {
    apiGlMock.mockRejectedValue(new Error('Impossible de récupérer une pré-saisie'));
    render(<Banc depart={fiche()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pré-saisir depuis des sources externes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de récupérer');
    expect(formulaire).toEqual(fiche());
  });

  test.each([
    ['un animal', { type: 'faune' }, false],
    ['un champignon', { type: 'flore', groupe: 'Champignons' }, false],
    ['un lichen', { type: 'flore', groupe: 'Lichens' }, false],
    ['une plante', { type: 'flore', groupe: 'Herbacées' }, true],
  ])('Pl@ntNet pour %s', (_nom, plus, present) => {
    render(<Banc depart={fiche(plus)} />);
    expect(Boolean(screen.queryByText(PLANTNET))).toBe(present);
  });

  test('Pl@ntNet : la photo part au serveur, la proposition se choisit', async () => {
    apiGlMock.mockResolvedValue({
      predictions: [
        {
          score: 0.91,
          scientificNameWithoutAuthor: 'Bellis perennis',
          commonNames: ['Pâquerette'],
          family: 'Asteraceae',
        },
      ],
    });
    const depart = fiche({ type: 'flore', groupe: 'Herbacées', nom_commun: '' });
    const { container } = render(<Banc depart={depart} />);
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(['x'], 'fleur.jpg', { type: 'image/jpeg' })] },
    });
    await screen.findByText('Fichier : fleur.jpg');
    fireEvent.click(screen.getByText('Lancer l’identification'));
    fireEvent.click(await screen.findByText('Voir ce que la fiche peut reprendre'));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/species/plantnet-identify',
        'POST',
        expect.objectContaining({
          images: [{ organ: 'auto', imageData: 'data:image/jpeg;base64,AAAA' }],
        }),
      ),
    );
    expect(formulaire).toEqual(depart);
    fireEvent.click(screen.getByRole('checkbox', { name: /Nom commun/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la sélection (1)' }));
    expect(formulaire).toEqual({ ...depart, nom_commun: 'Pâquerette' });
  });
});
