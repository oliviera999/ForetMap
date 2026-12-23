import { describe, expect, test } from 'vitest';
import {
  PAGE_ETATS,
  pageEstTrouvee,
  pageEtatLabel,
  pageEtatLigne,
  pagesTenues,
} from '../../src/shared/glPageEtats.js';

/** Une seule source pour les mots d'état d'une page (`DEC-181`, textes.md § 5). */
describe('glPageEtats', () => {
  const A = { name: 'Les Racines' };
  const B = { name: 'Les Lucioles' };

  test('un mot par état, le même partout ; un état inconnu ne s’écrit pas', () => {
    expect(PAGE_ETATS).toEqual({
      endormie: 'dort',
      revelee: 'dort · une piste sur le paysage',
      palie: 'pâlie',
      trouvee: 'trouvée',
      reparee: 'trouvée',
      tenue: 'tenue',
    });
    expect(pageEtatLabel('trouvee')).toBe('trouvée');
    expect(pageEtatLabel('inconnu')).toBe('');
    expect(pageEtatLabel('toString')).toBe('');
    expect(pageEtatLabel(null)).toBe('');
  });

  test('la ligne d’état nomme l’équipe qui a trouvé ou qui tient, jamais une autre', () => {
    expect(pageEtatLigne({ etat: 'endormie' })).toBe('dort');
    expect(pageEtatLigne({ etat: 'revelee', reveleePar: A })).toBe(
      'dort · une piste sur le paysage',
    );
    expect(pageEtatLigne({ etat: 'trouvee', trouveePar: A })).toBe('trouvée par Les Racines');
    expect(pageEtatLigne({ etat: 'reparee', trouveePar: A })).toBe('trouvée par Les Racines');
    expect(pageEtatLigne({ etat: 'tenue', trouveePar: A, tenuePar: B })).toBe(
      'tenue par Les Lucioles',
    );
    expect(pageEtatLigne({ etat: 'palie', trouveePar: A })).toBe('pâlie');
    expect(pageEtatLigne({ etat: 'trouvee' })).toBe('trouvée');
    expect(pageEtatLigne(null)).toBe('');
  });

  test('une page pâlie ou révélée n’est pas trouvée', () => {
    expect(['endormie', 'revelee', 'palie'].some((etat) => pageEstTrouvee({ etat }))).toBe(false);
    expect(['trouvee', 'reparee', 'tenue'].every((etat) => pageEstTrouvee({ etat }))).toBe(true);
    expect(pageEstTrouvee(null)).toBe(false);
  });

  test('la partie repliée compte juste', () => {
    expect(pagesTenues(1)).toBe('1 page tenue');
    expect(pagesTenues(4)).toBe('4 pages tenues');
  });
});
