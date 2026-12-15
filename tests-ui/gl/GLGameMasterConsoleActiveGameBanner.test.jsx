import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import GLGameMasterConsoleActiveGameBanner from '../../src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx';

const baseForm = {
  name: 'Partie active',
  chapterId: '1',
  classId: '1',
  zoneContentRetrigger: '',
  loreFeuilletRetrigger: '',
  loreEffacementEnabled: '',
  loreGemmeCostsEnabled: '',
  loreHeartRewardsEnabled: '',
};

function renderBanner(overrides = {}) {
  const props = {
    game: { id: 42, name: 'Partie active', chapter_id: 1 },
    gameStatus: 'draft',
    activeClassLabel: '6e A',
    activeChapterTitle: 'Chapitre test',
    teams: [{ id: 1 }, { id: 2 }],
    chapters: [
      { id: 1, title: 'Chapitre test', plateau_number: 1 },
      { id: 2, title: 'Chapitre deux', plateau_number: 2 },
    ],
    activeClasses: [{ id: 1, name: '6e A' }],
    editGameForm: baseForm,
    setEditGameForm: vi.fn(),
    setStatus: vi.fn(),
    saveGameEdits: vi.fn((event) => event?.preventDefault?.()),
    busy: false,
    ...overrides,
  };
  return { props, ...render(<GLGameMasterConsoleActiveGameBanner {...props} />) };
}

describe('GLGameMasterConsoleActiveGameBanner', () => {
  beforeEach(() => vi.clearAllMocks());

  test('ne rend rien sans partie chargée', () => {
    const { container } = render(
      <GLGameMasterConsoleActiveGameBanner game={null} teams={[]} editGameForm={baseForm} />,
    );
    expect(container.firstChild).toBeNull();
  });

  test('affiche le titre, la classe, le chapitre et le décompte d’équipes', () => {
    renderBanner();
    expect(screen.getByText('Partie active')).toBeInTheDocument();
    expect(screen.getByText('#42')).toBeInTheDocument();
    expect(screen.getAllByText('6e A').length).toBeGreaterThan(0);
    expect(screen.getByText('2 équipes')).toBeInTheDocument();
  });

  test('singulier pour une seule équipe', () => {
    renderBanner({ teams: [{ id: 1 }] });
    expect(screen.getByText('1 équipe')).toBeInTheDocument();
  });

  test('le cycle de vie appelle setStatus avec la bonne action', () => {
    const { props } = renderBanner();
    fireEvent.click(screen.getByText('Démarrer'));
    expect(props.setStatus).toHaveBeenCalledWith('start');
  });

  test('démarrer désactivé pour une partie en cours', () => {
    renderBanner({ gameStatus: 'live' });
    expect(screen.getByText('Démarrer').closest('button')).toBeDisabled();
    expect(screen.getByText('Terminer').closest('button')).not.toBeDisabled();
  });

  test('chapitre et classe verrouillés hors brouillon/pause', () => {
    renderBanner({ gameStatus: 'live' });
    expect(screen.getByText(/Chapitre modifiable uniquement/)).toBeInTheDocument();
    expect(screen.getByText(/Classe modifiable uniquement/)).toBeInTheDocument();
  });

  test('P4 : jeu classique en pause, chapitre modifiable, aide sur la case départ (chemin numéroté)', () => {
    renderBanner({
      gameStatus: 'paused',
      editGameForm: { ...baseForm, boardMovementMode: 'numbered_path' },
    });
    expect(screen.getByDisplayValue('Plateau 1 — Chapitre test')).not.toBeDisabled();
    expect(screen.getByText(/replace les équipes sur la case départ/)).toBeInTheDocument();
  });

  test('recette du 15/12 : le texte du dé virtuel du jeu classique ne s’affiche pas pour une partie « Tenir »', () => {
    const { unmount } = renderBanner({
      gameStatus: 'draft',
      editGameForm: { ...baseForm, boardMovementMode: 'numbered_path' },
    });
    expect(screen.getByText(/dé virtuel/)).toBeInTheDocument();
    unmount();
    renderBanner({
      gameStatus: 'draft',
      tenirMode: true,
      editGameForm: { ...baseForm, boardMovementMode: 'numbered_path' },
    });
    expect(screen.queryByText(/dé virtuel/)).not.toBeInTheDocument();
  });

  test('J30 : jeu classique en pause, déplacement libre, aide sans « case départ »', () => {
    renderBanner({ gameStatus: 'paused' });
    expect(screen.queryByText(/case départ/)).not.toBeInTheDocument();
    expect(screen.getByText(/n’auront plus de position/)).toBeInTheDocument();
    expect(screen.getByText(/posez-les sur le nouveau plateau/)).toBeInTheDocument();
  });

  describe('P4 : confirmation avant un changement de chapitre', () => {
    let confirmSpy;
    beforeEach(() => {
      confirmSpy = vi.spyOn(window, 'confirm');
    });
    afterEach(() => confirmSpy.mockRestore());

    function chooseChapter(id) {
      fireEvent.change(screen.getByDisplayValue('Plateau 1 — Chapitre test'), {
        target: { value: id },
      });
    }

    test('pause, jeu classique : refus → rien ne change, rien ne part', async () => {
      confirmSpy.mockReturnValue(false);
      const { props } = renderBanner({ gameStatus: 'paused' });
      await act(async () => chooseChapter('2'));
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(confirmSpy.mock.calls[0][0]).toMatch(/n’auront plus de position/);
      expect(props.setEditGameForm).not.toHaveBeenCalled();
    });

    test('pause, chemin numéroté : acceptation → le chapitre passe au formulaire', async () => {
      confirmSpy.mockReturnValue(true);
      const { props } = renderBanner({
        gameStatus: 'paused',
        editGameForm: { ...baseForm, boardMovementMode: 'numbered_path' },
      });
      await act(async () => chooseChapter('2'));
      expect(confirmSpy.mock.calls[0][0]).toMatch(/repartiront de la case départ/);
      await waitFor(() => expect(props.setEditGameForm).toHaveBeenCalledTimes(1));
      const updater = props.setEditGameForm.mock.calls[0][0];
      expect(updater(baseForm).chapterId).toBe('2');
    });

    test('brouillon : aucune confirmation', async () => {
      const { props } = renderBanner({ gameStatus: 'draft' });
      await act(async () => chooseChapter('2'));
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(props.setEditGameForm).toHaveBeenCalledTimes(1);
    });

    test('« Tenir » en brouillon : aucune confirmation', async () => {
      const { props } = renderBanner({ gameStatus: 'draft', tenirMode: true });
      await act(async () => chooseChapter('2'));
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(props.setEditGameForm).toHaveBeenCalledTimes(1);
    });

    test('pause : revenir au chapitre de la partie ne demande rien', async () => {
      const { props } = renderBanner({
        gameStatus: 'paused',
        editGameForm: { ...baseForm, chapterId: '2' },
      });
      fireEvent.change(screen.getByDisplayValue('Plateau 2 — Chapitre deux'), {
        target: { value: '1' },
      });
      await act(async () => {});
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(props.setEditGameForm).toHaveBeenCalledTimes(1);
    });
  });

  test('P4 : « Tenir » en pause, chapitre verrouillé avec son aide', () => {
    renderBanner({ gameStatus: 'paused', tenirMode: true });
    expect(screen.getByDisplayValue('Plateau 1 — Chapitre test')).toBeDisabled();
    expect(
      screen.getByText(/« Tenir à deux » : chapitre modifiable uniquement en brouillon/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/replace les équipes/)).not.toBeInTheDocument();
  });

  test('P4 : « Tenir » en brouillon, chapitre modifiable', () => {
    renderBanner({ gameStatus: 'draft', tenirMode: true });
    expect(screen.getByDisplayValue('Plateau 1 — Chapitre test')).not.toBeDisabled();
  });

  test('indicateur auto-save sans bouton Enregistrer', () => {
    renderBanner({ gameSaveStatus: 'saved' });
    expect(screen.queryByText('Enregistrer la partie')).not.toBeInTheDocument();
    expect(screen.getByText('Enregistré ✓')).toBeInTheDocument();
  });

  test('éditer le nom remonte vers setEditGameForm', () => {
    const { props } = renderBanner();
    const input = screen.getByDisplayValue('Partie active');
    fireEvent.change(input, { target: { value: 'Nouveau nom' } });
    expect(props.setEditGameForm).toHaveBeenCalled();
  });
});
