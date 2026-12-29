import { describe, expect, it } from 'vitest';
import {
  champsPhotoRepris,
  masquerNoms,
  nomDansBonneReponse,
  nomsDeFiche,
} from '../../src/utils/quizPlantPhotoReuse.js';

const ANETH = { name: 'Aneth', scientific_name: 'Anethum graveolens' };
const TALITRE = { name: 'Talitre (puce de mer)', scientific_name: 'Talitrus saltator' };

describe('noms d’une fiche', () => {
  it('nom, parenthèse, nom latin et genre ; « sp. » et « × » ignorés', () => {
    expect(nomsDeFiche(TALITRE)).toEqual([
      'Talitre',
      'puce de mer',
      'Talitrus saltator',
      'Talitrus',
    ]);
    expect(nomsDeFiche({ name: 'Laitue', scientific_name: 'Lactuca sp.' })).toEqual([
      'Laitue',
      'Lactuca',
    ]);
    expect(nomsDeFiche({ name: 'Fraisier', scientific_name: 'Fragaria × ananassa' })).toContain(
      'Fragaria ananassa',
    );
  });
});

describe('masquerNoms', () => {
  it('retire le nom de l’espèce et garde l’auteur', () => {
    expect(
      masquerNoms('Illustration_Anethum_graveolens0.jpg : Otto Wilhelm Thomé', nomsDeFiche(ANETH)),
    ).toBe('Illustration_…0.jpg : Otto Wilhelm Thomé');
  });

  it('accents, œ et pluriel ; un mot plus long n’est pas touché', () => {
    expect(masquerNoms('Œillets d’Émile, abeillement', ['oeillet', 'Abeille'])).toBe(
      '… d’Émile, abeillement',
    );
  });
});

describe('nomDansBonneReponse', () => {
  const form = (choix_b, reponse_texte = '') => ({
    reponse_correcte: 'B',
    choix_a: 'Le talitre',
    choix_b,
    reponse_texte,
  });

  it('cherche dans la bonne réponse seulement', () => {
    expect(nomDansBonneReponse(form('La puce'), TALITRE)).toBe('');
    expect(nomDansBonneReponse(form('Les Talitres sauteurs'), TALITRE)).toBe('Talitre');
    expect(nomDansBonneReponse(form('Elle', 'Talitrus saltator'), TALITRE)).toBe(
      'Talitrus saltator',
    );
  });

  it('le premier mot du nom suffit, sauf s’il est trop courant', () => {
    expect(nomDansBonneReponse(form('L’abeille'), { name: 'Abeille domestique' })).toBe('Abeille');
    expect(nomDansBonneReponse(form('Un grand oiseau'), { name: 'Grand dauphin' })).toBe('');
  });
});

describe('champsPhotoRepris', () => {
  it('remplit adresse, crédit, licence et légende', () => {
    const photo = { url: 'https://a.org/Aneth.jpg', credit: 'M. Auteur', licence: 'CC BY 4.0' };
    expect(champsPhotoRepris(ANETH, photo)).toEqual({
      champs: {
        photo_url: 'https://a.org/Aneth.jpg',
        photo_credit: 'M. Auteur',
        photo_licence: 'CC BY 4.0',
        photo_legende: 'Aneth',
      },
      avis: [],
    });
  });

  it('prévient : nom retiré du crédit, licence absente, nom dans un fichier du site', () => {
    const { champs, avis } = champsPhotoRepris(ANETH, {
      url: '/uploads/media-library/image/aneth-1.jpg',
      credit: 'Aneth, par M. Auteur',
      licence: null,
    });
    expect(champs.photo_credit).toBe('…, par M. Auteur');
    expect(avis).toHaveLength(3);
  });
});
