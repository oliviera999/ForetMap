import { describe, expect, test } from 'vitest';
import { EMOJI_PAR_GROUPE, emojiDuGroupe } from '../../src/shared/glGroupeEmoji.js';

describe('glGroupeEmoji — un emoji par groupe d’espèces (corrections visuelles, étape 17)', () => {
  test('les 21 groupes, et rien pour un groupe inconnu', () => {
    expect(Object.keys(EMOJI_PAR_GROUPE)).toHaveLength(22);
    expect(emojiDuGroupe('Mammifères')).toBe('🐾');
    expect(emojiDuGroupe('Arbustes nains')).toBe(emojiDuGroupe('Arbustes'));
    expect(emojiDuGroupe('mammifère')).toBe('🐾');
    expect(emojiDuGroupe('oiseau')).toBe('🐦');
    expect(emojiDuGroupe('arbuste nain')).toBe(emojiDuGroupe('Arbustes nains'));
    expect(emojiDuGroupe(' Lichens ')).toBe(emojiDuGroupe('Champignons'));
    for (const inconnu of ['Protistes', '', null, 'toString']) {
      expect(emojiDuGroupe(inconnu)).toBe('');
    }
  });
});
