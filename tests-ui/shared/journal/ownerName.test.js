import { describe, expect, test } from 'vitest';
import { deNom } from '../../../src/shared/journal/ownerName.js';
import { FM_JOURNAL_UI } from '../../../src/components/journal/journalUi.js';
import { GL_JOURNAL_UI } from '../../../src/gl/components/journalUi.js';

describe('nom du propriétaire dans un titre (commun ForetMap / G&L)', () => {
  test('élision devant une voyelle, accentuée ou ligaturée ; « h » et consonnes gardent « de »', () => {
    for (const [nom, attendu] of [
      ['Éva', 'd’Éva'],
      ['ines', 'd’ines'],
      ['Œdipe', 'd’Œdipe'],
      ['Hugo', 'de Hugo'],
      ['Léa', 'de Léa'],
    ]) {
      expect(deNom(nom)).toBe(attendu);
    }
  });

  test('les deux produits partagent la règle, chacun avec son mot', () => {
    expect(FM_JOURNAL_UI.words.titleOf('Éva')).toBe('Carnet d’Éva');
    expect(FM_JOURNAL_UI.words.titleOf('')).toBe('Mon carnet');
    expect(GL_JOURNAL_UI.words.titleOf('Éva')).toBe('Journal d’Éva');
    expect(GL_JOURNAL_UI.words.titleOf('')).toBe('Mon journal');
  });
});
