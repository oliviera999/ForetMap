import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const imgMock = vi.fn(() => null);
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    img: (cle) => imgMock(cle) || original.GL_ASSET_PLACEHOLDER_URL,
  };
});

import {
  GLPeripetieOverlay,
  PERIPETIE_DECOR_MS,
} from '../../src/gl/components/tenir/GLPeripetieOverlay.jsx';
import { brancherLesAnimations } from './animationsDeTest.js';
import {
  GLSpellCastEffectParams,
  neededParams,
  buildDraftOptions,
} from '../../src/gl/components/spell-cast/GLSpellCastEffectParams.jsx';

describe('GLPeripetieOverlay', () => {
  test('plein écran, compte à rebours de 30 s, « On passe » renvoie la péripétie', () => {
    vi.useFakeTimers();
    const onPasser = vi.fn();
    const peripetie = { id: 'per-1', texte: 'Une mangouste a volé le dé.' };
    render(<GLPeripetieOverlay peripetie={peripetie} teamName="Gnomes A" onPasser={onPasser} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Une mangouste a volé le dé.')).toBeInTheDocument();
    expect(screen.getByText('30 s')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('27 s')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'On passe' }));
    expect(onPasser).toHaveBeenCalledWith(peripetie);
    vi.useRealTimers();
  });

  test('sans péripétie : rien', () => {
    const { container } = render(<GLPeripetieOverlay peripetie={null} onPasser={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  // Lot L4a : la projection montre la péripétie sans pouvoir la passer.
  describe('passable={false} (projection)', () => {
    test('pas de « On passe » ; à 0 s, elle se ferme sans jamais appeler onPasser', () => {
      vi.useFakeTimers();
      const onPasser = vi.fn();
      const peripetie = { id: 'per-3', texte: 'Une mangouste a volé le dé.' };
      render(
        <GLPeripetieOverlay
          peripetie={peripetie}
          teamName="Gnomes A"
          onPasser={onPasser}
          passable={false}
        />,
      );
      expect(screen.getByText('Une mangouste a volé le dé.')).toBeInTheDocument();
      expect(screen.getByText('30 s')).toBeInTheDocument();
      expect(screen.queryByRole('button')).toBeNull();
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      expect(onPasser).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    test('fermée, elle ne revient pas au rechargement ; une nouvelle repart de 30 s', () => {
      vi.useFakeTimers();
      const onPasser = vi.fn();
      const premiere = { id: 'per-4', texte: 'Premier texte.' };
      const { rerender } = render(
        <GLPeripetieOverlay peripetie={premiere} onPasser={onPasser} passable={false} />,
      );
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      // Rechargement : même péripétie, nouvel objet.
      rerender(
        <GLPeripetieOverlay peripetie={{ ...premiere }} onPasser={onPasser} passable={false} />,
      );
      expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
      rerender(
        <GLPeripetieOverlay
          peripetie={{ id: 'per-5', texte: 'Second texte.' }}
          onPasser={onPasser}
          passable={false}
        />,
      );
      expect(screen.getByText('Second texte.')).toBeInTheDocument();
      expect(screen.getByText('30 s')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByText('25 s')).toBeInTheDocument();
      expect(onPasser).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    test('par défaut (passable) : à 0 s, une nouvelle péripétie n’est pas passée d’office', () => {
      vi.useFakeTimers();
      const onPasser = vi.fn();
      const premiere = { id: 'per-6', texte: 'Premier.' };
      const { rerender } = render(<GLPeripetieOverlay peripetie={premiere} onPasser={onPasser} />);
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      expect(onPasser).toHaveBeenCalledTimes(1);
      const seconde = { id: 'per-7', texte: 'Seconde.' };
      rerender(<GLPeripetieOverlay peripetie={seconde} onPasser={onPasser} />);
      expect(onPasser).toHaveBeenCalledTimes(1);
      expect(screen.getByText('30 s')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'On passe' })).toBeInTheDocument();
      vi.useRealTimers();
    });
  });

  // Lot ecrans-11, étape 4 : la péripétie illustrée par la scène du monde traversé.
  describe('illustrée (table de jeu)', () => {
    const peripetie = { id: 'per-2', texte: 'Une mangouste a volé le dé.' };
    const savane = { biome: 'savane', saison: null, nuit: false };
    beforeEach(() => {
      imgMock.mockReset();
      imgMock.mockImplementation(() => null);
    });

    test('elle arrive : le décor peint se voit seul un moment, puis la carte se déroule', () => {
      vi.useFakeTimers();
      const animations = brancherLesAnimations();
      imgMock.mockImplementation((cle) =>
        cle === 'joie_savane_balade-matriarche-suricates' ? '/uploads/savane.webp' : null,
      );
      const ecran = (p) => <GLPeripetieOverlay peripetie={p} table monde={savane} />;
      const { rerender } = render(ecran(null));
      rerender(ecran(peripetie));
      act(() => vi.advanceTimersByTime(PERIPETIE_DECOR_MS - 1));
      expect(screen.getByTestId('gl-peripetie-overlay')).toHaveClass('is-decor');
      act(() => vi.advanceTimersByTime(1));
      expect(screen.getByTestId('gl-peripetie-overlay')).not.toHaveClass('is-decor');
      expect(animations.jouees[0].el).toBe(screen.getByTestId('gl-peripetie-carte'));
      animations.debrancher();
      vi.useRealTimers();
    });

    test('avec scène : l’image en fond, le texte sur une carte de parchemin ; 30 s et « On passe » inchangés', () => {
      vi.useFakeTimers();
      imgMock.mockImplementation((cle) =>
        cle === 'joie_savane_balade-matriarche-suricates' ? '/uploads/savane.webp' : null,
      );
      const onPasser = vi.fn();
      render(<GLPeripetieOverlay peripetie={peripetie} table monde={savane} onPasser={onPasser} />);
      expect(screen.getByTestId('gl-peripetie-overlay')).toHaveAttribute('role', 'dialog');
      const scene = screen.getByTestId('gl-peripetie-scene');
      expect(scene).toHaveAttribute('data-scene', 'image');
      expect(scene.style.getPropertyValue('--gl-peripetie-scene')).toContain(
        '/uploads/savane.webp',
      );
      const carte = screen.getByTestId('gl-peripetie-carte');
      expect(carte).toHaveTextContent('Une mangouste a volé le dé.');
      expect(carte).toHaveTextContent('30 s');
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      expect(onPasser).toHaveBeenCalledWith(peripetie);
      fireEvent.click(screen.getByRole('button', { name: 'On passe' }));
      expect(onPasser).toHaveBeenCalledTimes(2);
      vi.useRealTimers();
    });

    test('sans scène (clé absente, biome hors table) : fond parchemin', () => {
      for (const monde of [
        savane,
        { biome: 'mangrove', saison: null, nuit: false },
        { biome: 'foret_caducifoliee', saison: null, nuit: false },
        null,
      ]) {
        const { unmount } = render(
          <GLPeripetieOverlay peripetie={peripetie} table monde={monde} onPasser={vi.fn()} />,
        );
        expect(screen.getByTestId('gl-peripetie-scene')).toHaveAttribute('data-scene', 'parchemin');
        expect(screen.getByTestId('gl-peripetie-carte')).toHaveTextContent('On passe');
        unmount();
      }
    });

    test('interrupteur coupé (sans table) : l’affichage d’avant, sans scène ni carte', () => {
      imgMock.mockImplementation(() => '/uploads/savane.webp');
      render(<GLPeripetieOverlay peripetie={peripetie} monde={savane} onPasser={vi.fn()} />);
      expect(screen.queryByTestId('gl-peripetie-scene')).toBeNull();
      expect(screen.queryByTestId('gl-peripetie-carte')).toBeNull();
      expect(screen.getByTestId('gl-peripetie-overlay')).toHaveTextContent('Péripétie');
    });
  });
});

describe('GLSpellCastEffectParams', () => {
  test('paramètres déduits du sort : Progression (sens), Bourrasque (cible), Cordée (partenaire), Nommer (page), Héritage', () => {
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL002',
        ressource: 'gemmes',
        cible: 'pion_equipe',
      }),
    ).toEqual(['delta']);
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL039',
        ressource: 'gemmes',
        cible: 'autre_equipe',
      }),
    ).toEqual(['cible']);
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL045',
        peuple: 'pacte',
        ressource: 'gemmes',
        cible: 'deux_equipes',
      }),
    ).toEqual(['partenaire']);
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL041',
        ressource: 'gemmes',
        cible: 'zone_palie',
      }),
    ).toEqual(['zoneKey']);
    expect(
      neededParams({ tenir_v2: true, spell_code: 'SL033', ressource: 'gemmes', cible: 'eleve' }),
    ).toEqual(['heritage']);
    // Une seule monnaie (M1) : une ancienne valeur `choix` ne fait plus rien demander.
    expect(
      neededParams({ tenir_v2: true, spell_code: 'SL005', ressource: 'choix', cible: 'equipe' }),
    ).toEqual([]);
    expect(neededParams({ spell_code: 'SCT01' })).toEqual([]);
    // Par type d'effet (part publique servie par le serveur), quel que soit le code du sort.
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL051',
        effet_public: { type: 'move_delta', choix: [-2, 2] },
      }),
    ).toEqual(['delta']);
    expect(
      neededParams({
        tenirV2: true,
        spellCode: 'SL052',
        effetPublic: { type: 'move_delta', choix: [2] },
      }),
    ).toEqual([]);
    expect(
      neededParams({ tenir_v2: true, spell_code: 'SL002', effet_public: { type: 'reroll' } }),
    ).toEqual([]);
    expect(
      neededParams({
        tenir_v2: true,
        spell_code: 'SL053',
        cible: 'eleve',
        effet_public: { type: 'heritage' },
      }),
    ).toEqual(['heritage']);
    // Plus de ressource à choisir : le brouillon n'en porte pas, même si on en fournit une.
    expect(buildDraftOptions({ ressource: 'coeurs', delta: 1 })).toEqual({
      partnerTeamId: undefined,
      effectParams: { delta: 1 },
    });
    expect(buildDraftOptions({ beneficiairePlayerId: 4 }).effectParams).toEqual({
      beneficiairePlayerId: 4,
      ressource: 'gemmes',
    });
  });

  test('le bouton « Continuer » attend les paramètres requis', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const spell = {
      tenir_v2: true,
      spell_code: 'SL039',
      ressource: 'gemmes',
      cible: 'autre_equipe',
      fenetre: 'jeu',
      limite: { par: 'tour', n: 1, portee: 'equipe' },
    };
    const teams = [
      { id: 1, name: 'Gnomes A', type: 'gnome' },
      { id: 2, name: 'Licornes A', type: 'unicorn' },
    ];
    const { rerender } = render(
      <GLSpellCastEffectParams
        spell={spell}
        teams={teams}
        teamId={2}
        value={{}}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByText(/Fenêtre : phase jeu/)).toBeInTheDocument();
    expect(screen.getByText(/Limite : 1 fois par tour et par équipe/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Équipe visée'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith({ targetTeamId: 1 });
    rerender(
      <GLSpellCastEffectParams
        spell={spell}
        teams={teams}
        teamId={2}
        value={{ targetTeamId: 1 }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(onSubmit).toHaveBeenCalledWith({ targetTeamId: 1 });
  });
});
