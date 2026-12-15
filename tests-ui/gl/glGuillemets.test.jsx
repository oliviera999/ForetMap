import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { guillemetsInsecables, ESPACE_INSECABLE } from '../../src/gl/utils/glGuillemets.js';
import { texteDePagePourMarkdown } from '../../src/gl/components/GLPageTexte.jsx';
import { GLTenirQuestionCard } from '../../src/gl/components/tenir/GLTenirQuestionCard.jsx';

// Chantier « recette », lot tablette-5 (DEC-128) : plus de guillemet seul en bout de ligne.
const NBSP = ' ';

describe('guillemetsInsecables', () => {
  test('une espace insécable (U+00A0) après « et avant »', () => {
    expect(ESPACE_INSECABLE).toBe(NBSP);
    expect(guillemetsInsecables('La réponse se trouve dans la fiche « Arganier ».')).toBe(
      `La réponse se trouve dans la fiche «${NBSP}Arganier${NBSP}».`,
    );
    // Sans espace, ou avec une espace fine : la même espace insécable, une seule.
    expect(guillemetsInsecables('le mot «biome» du glossaire')).toBe(
      `le mot «${NBSP}biome${NBSP}» du glossaire`,
    );
    expect(guillemetsInsecables('aux autres mâles « ce coin  »')).toBe(
      `aux autres mâles «${NBSP}ce coin${NBSP}»`,
    );
  });

  test('un texte sans guillemets, vide ou absent, est rendu tel quel', () => {
    expect(guillemetsInsecables('Pas encore : la page dort encore ici.')).toBe(
      'Pas encore : la page dort encore ici.',
    );
    expect(guillemetsInsecables('')).toBe('');
    expect(guillemetsInsecables(null)).toBeNull();
    expect(guillemetsInsecables(undefined)).toBeUndefined();
  });

  test('un saut de ligne voulu n’est pas avalé', () => {
    expect(guillemetsInsecables('« un\n» deux')).toBe(`«${NBSP}un\n${NBSP}» deux`);
  });

  test('appliquée aux pages et aux retours de question', () => {
    expect(texteDePagePourMarkdown('Il dit « ce coin est à moi ».')).toBe(
      `Il dit «${NBSP}ce coin est à moi${NBSP}».`,
    );
    render(
      <GLTenirQuestionCard
        question={{ questionCode: 'Q1', question: 'Où ?', choices: [] }}
        feedback="Pas encore. Relis la fiche « Arganier »."
        onAnswer={() => {}}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe(
      `Pas encore. Relis la fiche «${NBSP}Arganier${NBSP}».`,
    );
  });
});
