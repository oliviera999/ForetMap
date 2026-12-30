import { describe, expect, test } from 'vitest';
import { glCladeOptions } from '../../src/gl/utils/glCladeOptions.js';

const ARBRE = [
  { id: 'vivant', parent_id: null, name: 'Êtres vivants', label_simple: 'Êtres vivants' },
  { id: 'animaux', parent_id: 'vivant', name: 'Animaux (métazoaires)', label_simple: 'Animaux' },
  { id: 'champignons', parent_id: 'vivant', name: 'Champignons', label_simple: null },
  { id: 'insectes', parent_id: 'animaux', name: 'Insectes', label_simple: 'Insectes' },
];
const D = '\u00a0\u00a0\u00a0';

describe('glCladeOptions', () => {
  test('chaque groupe sous celui qui le contient, décalé', () => {
    expect(glCladeOptions(ARBRE)).toEqual([
      { id: 'vivant', label: 'Êtres vivants' },
      { id: 'animaux', label: `${D}Animaux (métazoaires) — Animaux` },
      { id: 'insectes', label: `${D}${D}Insectes` },
      { id: 'champignons', label: `${D}Champignons` },
    ]);
  });

  test('parent absent : à la racine ; liste vide : le groupe de la fiche reste proposé', () => {
    expect(glCladeOptions([{ id: 'x', parent_id: 'perdu', name: 'X' }])).toEqual([
      { id: 'x', label: 'X' },
    ]);
    expect(glCladeOptions([], 'insectes')).toEqual([{ id: 'insectes', label: 'insectes' }]);
    expect(glCladeOptions(null)).toEqual([]);
  });
});
