import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  GLSpellCastSpellPicker,
  GLSpellCastTeamPicker,
} from '../../src/gl/components/spell-cast/GLSpellCastPickers.jsx';

const SPELLS = [
  { spell_code: 'PLUIE', nom: 'Pluie', emoji: '🌧️' },
  { spell_code: 'SOLEIL', nom: 'Soleil' },
];

const TEAMS = [
  { id: 1, name: 'Rouges' },
  { id: 2, name: 'Bleus' },
];

describe('GLSpellCastSpellPicker', () => {
  test('rend une tuile par sortilège (nom + emoji avec repli)', () => {
    render(<GLSpellCastSpellPicker chapterSpells={SPELLS} onPick={vi.fn()} />);
    expect(screen.getByText('Pluie')).toBeInTheDocument();
    expect(screen.getByText('Soleil')).toBeInTheDocument();
    expect(screen.getByText('🌧️')).toBeInTheDocument();
    expect(screen.getByText('✨')).toBeInTheDocument(); // repli emoji
  });

  test('remonte onPick(code) en chaîne au clic', () => {
    const onPick = vi.fn();
    render(<GLSpellCastSpellPicker chapterSpells={SPELLS} onPick={onPick} />);
    fireEvent.click(screen.getByText('Pluie'));
    expect(onPick).toHaveBeenCalledWith('PLUIE');
  });

  test('liste vide ne rend aucune tuile', () => {
    render(<GLSpellCastSpellPicker chapterSpells={[]} onPick={vi.fn()} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  // `DEC-115` (lot compte-2) : le prix d'un sort « Tenir » se dit avec la gemme unique ;
  // Progression se paie à la case.
  test('sorts « Tenir » : « 2 » + la gemme + « par case » pour Progression, prix fixe sinon', () => {
    render(
      <GLSpellCastSpellPicker
        chapterSpells={[
          {
            spell_code: 'SL002',
            nom: 'Progression',
            tenir_v2: true,
            cout: 2,
            fenetre: 'apres_jet',
            effet_public: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
          },
          { spell_code: 'SL040', nom: 'Grand Regard', tenir_v2: true, cout: 3, fenetre: 'jeu' },
          { spell_code: 'SL050', nom: 'Lumière', tenir_v2: true, cout: 0, fenetre: 'fin_seance' },
        ]}
        onPick={vi.fn()}
      />,
    );
    const ligne = (nom) =>
      screen
        .getByRole('button', { name: new RegExp(nom) })
        .querySelector('.gl-spell-tile__v2')
        .textContent.replace(/\s+/g, ' ')
        .trim();
    expect(ligne('Progression')).toMatch(/^2 .*par case · /);
    expect(ligne('Grand Regard')).toMatch(/^3 /);
    expect(ligne('Grand Regard')).not.toMatch(/par case/);
    // Sans prix : la ligne commence par la fenêtre, sans séparateur orphelin.
    expect(ligne('Lumière')).not.toMatch(/^·/);
    expect(document.querySelectorAll('[data-testid="gl-gemme"]')).toHaveLength(2);
  });
});

describe('GLSpellCastTeamPicker', () => {
  test('rend un bouton par équipe', () => {
    render(<GLSpellCastTeamPicker teams={TEAMS} selectedTeamId={null} onSelectTeam={vi.fn()} />);
    expect(screen.getByText('Rouges')).toBeInTheDocument();
    expect(screen.getByText('Bleus')).toBeInTheDocument();
  });

  test('affiche un message si aucune équipe disponible', () => {
    render(<GLSpellCastTeamPicker teams={[]} selectedTeamId={null} onSelectTeam={vi.fn()} />);
    expect(screen.getByText(/Aucune équipe disponible/)).toBeInTheDocument();
  });

  test('remonte onSelectTeam(id) au clic', () => {
    const onSelectTeam = vi.fn();
    render(
      <GLSpellCastTeamPicker teams={TEAMS} selectedTeamId={null} onSelectTeam={onSelectTeam} />,
    );
    fireEvent.click(screen.getByText('Bleus'));
    expect(onSelectTeam).toHaveBeenCalledWith(2);
  });

  test('désactive les boutons quand busy', () => {
    render(<GLSpellCastTeamPicker teams={TEAMS} selectedTeamId={1} busy onSelectTeam={vi.fn()} />);
    screen.getAllByRole('button').forEach((btn) => expect(btn.disabled).toBe(true));
  });
});
