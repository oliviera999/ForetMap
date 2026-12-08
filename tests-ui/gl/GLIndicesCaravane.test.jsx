import { describe, test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import {
  GLIndicesCaravane,
  NOM_DES_INDICES,
} from '../../src/gl/components/tenir/GLIndicesCaravane.jsx';
import { ETATS_QUI_DORMENT, indicesQuiDorment } from '../../src/gl/utils/glTenirMoment.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const LONG =
  'Là où un bec coiffé d’un casque creux amplifie les cris, et sème plus loin les fruits qu’il avale';

/** Le carnet servi : six états possibles, dans l'ordre des zones. */
const carnet = {
  total: 6,
  pages: [
    { zoneKey: 'z1', etat: 'endormie', indice: LONG },
    { zoneKey: 'z2', etat: 'trouvee', titre: 'Le fennec', indice: 'Près des dunes.' },
    { zoneKey: 'z3', etat: 'revelee', indice: 'Sous les grands arbres.' },
    { zoneKey: 'z4', etat: 'tenue', titre: 'La loutre', indice: 'Au bord de l’eau.' },
    { zoneKey: 'z5', etat: 'palie', indice: 'Dans la brume du matin.' },
    { zoneKey: 'z6', etat: 'reparee', titre: 'Le lynx', indice: 'Entre deux rochers.' },
    { zoneKey: 'z7', etat: 'endormie', indice: '  ' },
    { zoneKey: 'z8', etat: 'endormie', indice: 'Là où la rivière fait un coude.' },
  ],
};

describe('indicesQuiDorment', () => {
  test('seulement les pages jamais trouvées, numérotées 1, 2, 3… dans l’ordre du carnet', () => {
    expect(ETATS_QUI_DORMENT).toEqual(['endormie', 'revelee']);
    expect(indicesQuiDorment(carnet)).toEqual([
      { cle: 'z1', numero: 1, texte: LONG },
      { cle: 'z3', numero: 2, texte: 'Sous les grands arbres.' },
      { cle: 'z8', numero: 3, texte: 'Là où la rivière fait un coude.' },
    ]);
  });

  test('une page sans état connu dort encore ; sans carnet, rien', () => {
    expect(indicesQuiDorment({ pages: [{ zoneKey: 'a', indice: 'Ici.' }] })).toEqual([
      { cle: 'a', numero: 1, texte: 'Ici.' },
    ]);
    expect(indicesQuiDorment(null)).toEqual([]);
    expect(indicesQuiDorment({})).toEqual([]);
    expect(indicesQuiDorment({ pages: 'x' })).toEqual([]);
  });
});

describe('GLIndicesCaravane', () => {
  test('une ligne par page qui dort : le chiffre dans une pastille, le texte entier', () => {
    render(<GLIndicesCaravane carnet={carnet} />);
    const liste = screen.getByRole('list', { name: NOM_DES_INDICES });
    expect(liste).toHaveAttribute('data-testid', 'gl-indices-caravane');
    const lignes = within(liste).getAllByRole('listitem');
    expect(lignes).toHaveLength(3);
    expect(lignes.map((l) => l.querySelector('.gl-indices__numero').textContent)).toEqual([
      '1',
      '2',
      '3',
    ]);
    // Le texte de l'indice tel qu'il est servi : ni coupé, ni complété.
    expect(lignes[0].querySelector('.gl-indices__texte').textContent).toBe(LONG);
    expect(liste.textContent).not.toContain('…');
  });

  test('ni page trouvée, ni page tenue, ni titre, ni état : seulement des indices', () => {
    render(<GLIndicesCaravane carnet={carnet} />);
    const texte = screen.getByTestId('gl-indices-caravane').textContent;
    for (const absent of [
      'Près des dunes.',
      'Au bord de l’eau.',
      'Dans la brume du matin.',
      'Entre deux rochers.',
      'Le fennec',
      'La loutre',
      'dort encore',
      'revelee',
      'endormie',
      'z1',
    ]) {
      expect(texte).not.toContain(absent);
    }
    expect(findForbiddenString(texte)).toBeNull();
    expect(findForbiddenString(NOM_DES_INDICES)).toBeNull();
  });

  test('lecture seule : rien ne se touche', () => {
    render(<GLIndicesCaravane carnet={carnet} />);
    const liste = screen.getByTestId('gl-indices-caravane');
    expect(within(liste).queryByRole('button')).toBeNull();
    expect(within(liste).queryByRole('link')).toBeNull();
  });

  test('deux tailles : « carte » (défile dans la carte, au clavier aussi) et « liste »', () => {
    const { rerender } = render(<GLIndicesCaravane carnet={carnet} />);
    const liste = () => screen.getByTestId('gl-indices-caravane');
    expect(liste()).toHaveAttribute('data-taille', 'carte');
    expect(liste()).toHaveClass('gl-indices--carte');
    expect(liste()).toHaveAttribute('tabindex', '0');
    rerender(<GLIndicesCaravane carnet={carnet} taille="liste" />);
    expect(liste()).toHaveAttribute('data-taille', 'liste');
    expect(liste()).toHaveClass('gl-indices--liste');
    expect(liste()).not.toHaveAttribute('tabindex');
    // Une taille inconnue retombe sur la carte.
    rerender(<GLIndicesCaravane carnet={carnet} taille="projection" />);
    expect(liste()).toHaveAttribute('data-taille', 'carte');
  });

  test('aucune page ne dort, ou carnet pas encore lu : rien', () => {
    const { container, rerender } = render(<GLIndicesCaravane carnet={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <GLIndicesCaravane
        carnet={{ pages: [{ zoneKey: 'z1', etat: 'tenue', indice: 'Près des dunes.' }] }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
