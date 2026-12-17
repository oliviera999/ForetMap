import { describe, test, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

// Les cartes Job ont une image dans la médiathèque de test.
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      /^GL_carte_job_/.test(String(cle))
        ? `/uploads/media-library/${cle}.webp`
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

const { GLProjectionRolesDuJour, rolesDuJourAMontrer, TITRE_ROLES_DU_JOUR } =
  await import('../../src/gl/components/tenir/projection/GLProjectionRolesDuJour.jsx');
const { createGlOverlayQueue } = await import('../../src/gl/utils/glOverlayQueue.js');

const ROUND = { number: 4, phase: 'ouverture', ordre: [6, 5] };
const EQUIPES = [
  {
    id: 5,
    name: 'Licornes A',
    type: 'unicorn',
    effectif: 3,
    rolesDuJour: [
      { playerId: 1, role: 'gestionnaire', prenom: 'Inès' },
      { playerId: 2, role: 'eclaireur', prenom: 'Malo' },
      { playerId: 3, role: 'secretaire', prenom: 'Lou' },
      { playerId: 1, role: 'assistant', prenom: 'Inès' },
    ],
  },
  {
    id: 6,
    name: 'Gnomes B',
    type: 'gnome',
    effectif: 5,
    rolesDuJour: [
      { playerId: 7, role: 'gestionnaire', prenom: 'Zoé' },
      { playerId: 8, role: 'eclaireur', prenom: 'Noé' },
      { playerId: 9, role: 'operateur', prenom: 'Léa' },
      { playerId: 10, role: 'secretaire', prenom: 'Tom' },
      { playerId: 11, role: 'assistant', prenom: 'Ana' },
    ],
  },
];

function monter(props = {}) {
  const queue = createGlOverlayQueue();
  const utils = render(
    <GLProjectionRolesDuJour
      round={ROUND}
      equipesDuTour={EQUIPES}
      teams={[]}
      queue={queue}
      {...props}
    />,
  );
  return { ...utils, queue };
}

describe('GLProjectionRolesDuJour — les rôles du jour à la projection (lot roles-1)', () => {
  test('pendant l’ouverture : une colonne par équipe, dans l’ordre du tour, rôle et prénom', () => {
    monter();
    expect(screen.getByText(TITRE_ROLES_DU_JOUR)).toBeTruthy();
    const colonnes = screen.getAllByTestId('gl-projection-roles-equipe');
    expect(colonnes.map((c) => c.getAttribute('data-team-id'))).toEqual(['6', '5']);
    expect(colonnes[0].textContent).toContain('Gnomes B');
    expect(colonnes[0].textContent).toContain('Opératrice ou Opérateur');
    expect(colonnes[0].textContent).toContain('Léa');
    // Deux rôles portés par la même élève : affichés ensemble, une seule ligne, deux cartes.
    const ines = screen
      .getAllByTestId('gl-projection-roles-role')
      .find((li) => li.getAttribute('data-roles') === 'gestionnaire assistant');
    expect(ines.textContent).toContain('Gestionnaire et Assistante ou Assistant');
    expect(ines.textContent).toContain('Inès');
    const cartes = ines.querySelectorAll('img');
    expect([...cartes].map((i) => i.getAttribute('src'))).toEqual([
      '/uploads/media-library/GL_carte_job_licorne_gestionnaire.webp',
      '/uploads/media-library/GL_carte_job_licorne_assistant.webp',
    ]);
    // Lecture seule : rien à toucher.
    expect(screen.getByTestId('gl-projection-roles').getAttribute('role')).toBe('status');
  });

  test('hors ouverture, ou sans rôles du jour : rien', () => {
    expect(rolesDuJourAMontrer({ round: { ...ROUND, phase: 'jeu' }, equipesDuTour: EQUIPES })).toBe(
      false,
    );
    expect(rolesDuJourAMontrer({ round: ROUND, equipesDuTour: [{ id: 1 }] })).toBe(false);
    const { rerender, queue } = monter();
    rerender(
      <GLProjectionRolesDuJour
        round={{ ...ROUND, phase: 'jeu' }}
        equipesDuTour={EQUIPES}
        queue={queue}
      />,
    );
    expect(screen.queryByTestId('gl-projection-roles')).toBeNull();
  });

  test('en pilotée, un toucher le ferme pour ce tour ; il revient au tour suivant', () => {
    const { rerender, queue } = monter({ fermable: true });
    const moment = screen.getByTestId('gl-projection-roles');
    expect(moment.getAttribute('role')).toBe('button');
    act(() => {
      fireEvent.click(moment);
    });
    expect(screen.queryByTestId('gl-projection-roles')).toBeNull();
    rerender(
      <GLProjectionRolesDuJour round={ROUND} equipesDuTour={EQUIPES} queue={queue} fermable />,
    );
    expect(screen.queryByTestId('gl-projection-roles')).toBeNull();
    rerender(
      <GLProjectionRolesDuJour
        round={{ ...ROUND, number: 5 }}
        equipesDuTour={EQUIPES}
        queue={queue}
        fermable
      />,
    );
    expect(screen.getByTestId('gl-projection-roles')).toBeTruthy();
  });

  test('aucun mot qui reproche : ni « doit », ni « oublié », ni « pas fait »', () => {
    monter();
    const texte = screen.getByTestId('gl-projection-roles').textContent;
    expect(texte).not.toMatch(/doit|oubli|pas fait|·/i);
  });
});
