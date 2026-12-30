import { describe, test, expect } from 'vitest';
import { reponseDonnee } from '../../src/gl/utils/glReponseDonnee.js';
import { majusculeInitiale } from '../../src/gl/utils/glMajuscule.js';

/** Audit de l'interface du 30/12/2026, U4 (« Votre réponse : … ») et B13 (l'effet des sorts). */
describe('reponseDonnee', () => {
  const question = {
    question: 'Qui mange les graines ?',
    choices: [
      { id: 0, text: 'La loutre' },
      { id: 1, text: 'Le verdier' },
    ],
  };
  test('l’énoncé et le choix envoyé, même d’identifiant 0', () => {
    expect(reponseDonnee(question, 0)).toEqual({
      enonce: 'Qui mange les graines ?',
      choix: 'La loutre',
    });
  });
  test('sans question, rien à rappeler ; un choix inconnu laisse l’énoncé seul', () => {
    expect(reponseDonnee(null, 0)).toBeNull();
    expect(reponseDonnee(question, 9)).toEqual({ enonce: 'Qui mange les graines ?', choix: '' });
  });
});

describe('majusculeInitiale', () => {
  test('la première lettre seulement, accent compris', () => {
    expect(majusculeInitiale('écarte le voile')).toBe('Écarte le voile');
    expect(majusculeInitiale('Sentier')).toBe('Sentier');
    expect(majusculeInitiale('')).toBe('');
  });
});
