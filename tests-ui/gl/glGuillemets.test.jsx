import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  guillemetsInsecables,
  typographieInsecable,
  ESPACE_INSECABLE,
} from '../../src/gl/utils/glGuillemets.js';
import { texteDePagePourMarkdown } from '../../src/gl/components/GLPageTexte.jsx';
import { GLIndicesCaravane } from '../../src/gl/components/tenir/GLIndicesCaravane.jsx';
import { GLOluBulle } from '../../src/gl/components/tenir/GLOluBulle.jsx';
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

  test('typographieInsecable : les signes doubles aussi, et rien d’autre (B9)', () => {
    expect(typographieInsecable('Prêt ? « Oui » : on part ; vite !')).toBe(
      `Prêt${NBSP}? «${NBSP}Oui${NBSP}»${NBSP}: on part${NBSP}; vite${NBSP}!`,
    );
    // Une adresse, une heure, un tableau Markdown, un saut de ligne ne changent pas.
    for (const brut of [
      'https://exemple.org/a?b=c',
      'à 8:30',
      '| a | b |\n| :--- | ---: |',
      'a\n: b',
    ])
      expect(typographieInsecable(brut)).toBe(brut);
    const une = typographieInsecable('Où ? « Là ».');
    expect(typographieInsecable(une)).toBe(une);
    expect(typographieInsecable(null)).toBeNull();
  });

  test('appliquée aux indices de chasse et à la ligne d’Olu', () => {
    const { container } = render(
      <>
        <GLIndicesCaravane
          carnet={{
            pages: [{ zoneKey: 'z', etat: 'endormie', indice: 'Un climat à part : lequel ?' }],
          }}
        />
        <GLOluBulle line={{ moment: 'jet', texte: 'Un double « six » !' }} table />
      </>,
    );
    expect(container.textContent).toContain(`Un climat à part${NBSP}: lequel${NBSP}?`);
    expect(container.textContent).toContain(`Un double «${NBSP}six${NBSP}»${NBSP}!`);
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
