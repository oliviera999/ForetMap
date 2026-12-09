import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import {
  isSpellCastReady,
  sumContributionTotals,
  canEditContributionRow,
  needsOtherPlayerConfirm,
  groupRosterByTeam,
  formatSpellCost,
  resolveSpellCastInitialStep,
  buildContributionsSavePayload,
  buildSpellCastResultViewModel,
} from '../../src/gl/utils/glSpellCastRules.js';
import { GLSpellCastWizard } from '../../src/gl/components/GLSpellCastWizard.jsx';

vi.mock('../../src/shared/components/AppDialogsProvider.jsx', () => ({
  useAppDialogs: () => ({ confirm: vi.fn().mockResolvedValue(true), alert: vi.fn() }),
}));
const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

describe('glSpellCastRules', () => {
  it('isSpellCastReady exige égalité stricte par devise', () => {
    expect(isSpellCastReady({ gems: 2, hearts: 0 }, { gems: 2, hearts: 0 })).toBe(true);
    expect(isSpellCastReady({ gems: 1, hearts: 0 }, { gems: 2, hearts: 0 })).toBe(false);
    expect(isSpellCastReady({ gems: 1, hearts: 1 }, { gems: 1, hearts: 1 })).toBe(true);
    expect(isSpellCastReady({ gems: 0, hearts: 0 }, { gems: 0, hearts: 0 })).toBe(false);
  });

  it('sumContributionTotals additionne gemmes et cœurs', () => {
    expect(
      sumContributionTotals([
        { gems: 1, hearts: 0 },
        { playerId: 2, gems: 1, hearts: 1 },
      ]),
    ).toEqual({ gems: 2, hearts: 1 });
  });

  it('canEditContributionRow selon le mode', () => {
    expect(
      canEditContributionRow({
        contributionMode: 'self_only',
        actorPlayerId: 1,
        targetPlayerId: 1,
      }),
    ).toBe(true);
    expect(
      canEditContributionRow({
        contributionMode: 'self_only',
        actorPlayerId: 1,
        targetPlayerId: 2,
      }),
    ).toBe(false);
    expect(
      canEditContributionRow({
        contributionMode: 'coordinator',
        actorPlayerId: 1,
        targetPlayerId: 2,
      }),
    ).toBe(true);
  });

  it('groupRosterByTeam regroupe par équipe', () => {
    const groups = groupRosterByTeam([
      { playerId: 1, teamId: 10, teamName: 'Gnomes' },
      { playerId: 2, teamId: 20, teamName: 'Licornes' },
      { playerId: 3, teamId: 10, teamName: 'Gnomes' },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].players).toHaveLength(2);
    expect(groups[1].players).toHaveLength(1);
  });

  it('formatSpellCost affiche gemmes et cœurs (les gemmes en mots, DEC-114)', () => {
    expect(formatSpellCost({ cout_gemmes: 2, cout_coeurs: 1 })).toBe('2 gemmes · 1 ❤️');
    expect(formatSpellCost({ required: { gems: 1, hearts: 0 } })).toBe('1 gemme');
    expect(formatSpellCost({ required: { gems: 3 } })).not.toContain('💎');
  });

  it('resolveSpellCastInitialStep saute team pour le staff', () => {
    expect(resolveSpellCastInitialStep({ isStaff: true, activeSpellCode: 'SCT01' })).toBe('fund');
    expect(resolveSpellCastInitialStep({ isStaff: false, activeSpellCode: 'SCT01' })).toBe('team');
    expect(resolveSpellCastInitialStep({ isStaff: true, activeSpellCode: null })).toBe('spell');
  });

  it('buildContributionsSavePayload aligne roster et contributions locales', () => {
    const roster = [
      { playerId: 1, teamId: 10 },
      { playerId: 2, teamId: 10 },
    ];
    const payload = buildContributionsSavePayload(roster, [
      { playerId: 1, gems: 2, hearts: 0 },
      { playerId: 2, gems: 0, hearts: 1 },
    ]);
    expect(payload).toEqual([
      { playerId: 1, gems: 2, hearts: 0 },
      { playerId: 2, gems: 0, hearts: 1 },
    ]);
  });

  it('buildSpellCastResultViewModel utilise payload.casters enrichi', () => {
    const vm = buildSpellCastResultViewModel({
      event: {
        id: 42,
        payload: {
          spellCode: 'SCT01',
          spellName: 'Bouclier',
          spellEmoji: '🛡️',
          cost: { gems: 2, hearts: 0 },
          casters: [
            { playerId: 1, displayName: 'Alice', gems: 1, hearts: 0 },
            { playerId: 2, displayName: 'Bob', gems: 1, hearts: 0 },
          ],
        },
      },
    });
    expect(vm.eventId).toBe(42);
    expect(vm.spellName).toBe('Bouclier');
    expect(vm.costLabel).toBe('2 gemmes');
    expect(vm.casters).toHaveLength(2);
    expect(vm.casters[0].contributionLabel).toMatch(/gemme/);
  });

  it('buildSpellCastResultViewModel reconstitue les casters depuis le roster', () => {
    const vm = buildSpellCastResultViewModel({
      event: {
        id: 7,
        payload: {
          spellCode: 'SCT02',
          spellName: 'Soin',
          cost: { gems: 0, hearts: 2 },
          contributions: [{ playerId: 5, gems: 0, hearts: 2 }],
        },
      },
      draft: {
        roster: [{ playerId: 5, pseudo: 'Léa', firstName: '', lastName: '' }],
      },
    });
    expect(vm.casters).toHaveLength(1);
    expect(vm.casters[0].displayName).toBe('Léa');
    expect(vm.casters[0].contributionLabel).toBe('2 ❤️');
  });

  it('needsOtherPlayerConfirm en mode both uniquement', () => {
    expect(
      needsOtherPlayerConfirm({
        contributionMode: 'both',
        actorPlayerId: 1,
        targetPlayerId: 2,
      }),
    ).toBe(true);
    expect(
      needsOtherPlayerConfirm({
        contributionMode: 'coordinator',
        actorPlayerId: 1,
        targetPlayerId: 2,
      }),
    ).toBe(false);
  });
});

// Audit du 03/12/2026, S32 : dans l'assistant du prof, une erreur à l'ouverture du pot laissait
// une étape « fund » sans pot, et « Ne pas lancer » rouvrait un pot de Bourrasque sans cible.
describe('GLSpellCastWizard — prof, sort qui vise une autre équipe', () => {
  const BOURRASQUE = {
    spell_code: 'SL039',
    nom: 'Bourrasque',
    tenir_v2: true,
    cible: 'autre_equipe',
    cout_gemmes: 2,
    effet_public: { type: 'move_delta_cible', choix: [3] },
  };
  const EQUIPES = [
    { id: 5, name: 'Licornes A', type: 'unicorn' },
    { id: 6, name: 'Gnomes A', type: 'gnome' },
    { id: 7, name: 'Gnomes B', type: 'gnome' },
  ];
  const POT = {
    id: 9,
    spellCode: 'SL039',
    teamId: 5,
    required: { gems: 2, hearts: 0 },
    roster: [{ playerId: 1, teamId: 5, teamName: 'Licornes A', pseudo: 'joueur-a' }],
    presents: [1],
    exclus: [],
    contributions: [{ playerId: 1, gems: 2, hearts: 0 }],
    casterKind: 'any',
  };

  function Banc({ startDraft, cancelDraft = vi.fn() }) {
    const [draft, setDraft] = useState(null);
    const spellCast = {
      draft,
      busy: false,
      error: '',
      startDraft: async (payload) => {
        await startDraft(payload);
        setDraft(POT);
      },
      cancelDraft: (id) => {
        cancelDraft(id);
        setDraft(null);
      },
      saveContributions: vi.fn(),
      launch: vi.fn(),
      exclure: vi.fn(),
      reset: vi.fn(),
    };
    return (
      <GLSpellCastWizard
        open
        onClose={() => {}}
        spellCode="SL039"
        teams={EQUIPES}
        gameId={7}
        playerId={null}
        currentTeamId={5}
        isStaff
        spellCast={spellCast}
        chapterSpells={[BOURRASQUE]}
      />
    );
  }

  async function choisirCibleEtContinuer() {
    await waitFor(() => screen.getByTestId('gl-spell-cast-params'));
    await waitFor(() => screen.getByRole('option', { name: 'Gnomes A' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  }

  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ moments: [], ciblesParSort: { SL039: [6, 7] } });
  });

  it('erreur à l’ouverture du pot → retour à l’étape des paramètres', async () => {
    const startDraft = vi.fn().mockRejectedValue(new Error('refus'));
    render(<Banc startDraft={startDraft} />);
    await choisirCibleEtContinuer();
    await waitFor(() =>
      expect(startDraft).toHaveBeenCalledWith({
        spellCode: 'SL039',
        teamId: 5,
        effectParams: { targetTeamId: 6 },
      }),
    );
    await waitFor(() => screen.getByTestId('gl-spell-cast-params'));
    expect(screen.queryByRole('button', { name: 'Ne pas lancer' })).toBeNull();
  });

  it('« Ne pas lancer » → retour aux paramètres, aucun pot rouvert sans cible', async () => {
    const startDraft = vi.fn().mockResolvedValue(undefined);
    const cancelDraft = vi.fn();
    render(<Banc startDraft={startDraft} cancelDraft={cancelDraft} />);
    await choisirCibleEtContinuer();
    const nePas = await screen.findByRole('button', { name: 'Ne pas lancer' });
    fireEvent.click(nePas);
    expect(cancelDraft).toHaveBeenCalledWith(9);
    await waitFor(() => screen.getByTestId('gl-spell-cast-params'));
    expect(startDraft).toHaveBeenCalledTimes(1);
    // Les paramètres repartent de zéro : la cible est à choisir de nouveau.
    await waitFor(() => screen.getByRole('option', { name: 'Gnomes A' }));
    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });
});
