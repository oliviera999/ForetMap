import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

/**
 * Relecture de la vague 1 (plan « le tour au tableau », 14/12/2026) — Olu se tait en projection
 * pendant que la classe regarde les dés et le verdict, comme pendant une péripétie, une question
 * ou son retour. Le hook est simulé : on ne teste ici que le silence.
 */
const oluArgs = vi.fn();
const ligne = {
  current: { id: 'olu-17', texte: 'Vous en avez parlé, puis vous avez choisi. Belle équipe.' },
};
vi.mock('../../src/gl/hooks/useGlTenirOlu.js', () => ({
  useGlTenirOlu: (args) => {
    oluArgs(args);
    return { line: ligne.current, speakerName: 'Olu', frozen: false };
  },
}));
vi.mock('../../src/gl/components/tenir/GLOluBulle.jsx', () => ({
  GLOluBulle: ({ line }) => <p data-testid="olu-bulle-texte">{line.texte}</p>,
}));

const { GLProjectionOlu, OLU_QUI_LA_TROUVEE, OLU_SE_TAIT } =
  await import('../../src/gl/components/tenir/projection/GLProjectionOlu.jsx');

afterEach(() => {
  act(() => glOverlayQueue.reset());
  oluArgs.mockClear();
  ligne.current = {
    id: 'olu-17',
    texte: 'Vous en avez parlé, puis vous avez choisi. Belle équipe.',
  };
});

describe('GLProjectionOlu — Olu se tait quand le jeu passe', () => {
  test('les surcouches qui le font taire : péripétie, question, retour, dés, verdict, carte de la case', () => {
    expect([...OLU_SE_TAIT].sort()).toEqual([
      'case',
      'des',
      'peripetie',
      'question',
      'retour',
      'verdict',
    ]);
  });

  test('sans surcouche : la bulle parle', () => {
    render(<GLProjectionOlu gameId={1} />);
    expect(screen.getByTestId('gl-projection-olu-bulle')).toHaveTextContent('Belle équipe.');
  });

  for (const kind of ['des', 'verdict']) {
    test(`pendant « ${kind} » : la bulle se tait, puis revient`, () => {
      render(<GLProjectionOlu gameId={1} />);
      let id;
      act(() => {
        id = glOverlayQueue.request(kind);
      });
      expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
      act(() => glOverlayQueue.release(id));
      expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
    });
  }

  test('projection-4 (DEC-139) : le tour, la phase d’abord, et la pause quand Olu se tait', () => {
    const round = { number: 2, phase: 'jeu', oluErreur: { texte: 'Une bêtise.' } };
    const { rerender } = render(<GLProjectionOlu gameId={1} round={round} />);
    expect(oluArgs.mock.calls.at(-1)[0]).toMatchObject({
      round,
      phaseDAbord: true,
      enPause: false,
    });
    rerender(<GLProjectionOlu gameId={1} round={round} masquee />);
    expect(oluArgs.mock.calls.at(-1)[0].enPause).toBe(true);
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    rerender(<GLProjectionOlu gameId={1} round={round} />);
    let id;
    act(() => {
      id = glOverlayQueue.request('des');
    });
    expect(oluArgs.mock.calls.at(-1)[0].enPause).toBe(true);
    act(() => glOverlayQueue.release(id));
    expect(oluArgs.mock.calls.at(-1)[0].enPause).toBe(false);
  });

  test('pendant une fouille ou une lecture au tableau : jamais la bêtise du jour (DEC-107)', () => {
    ligne.current = { id: 'erreur-2', texte: 'Une bêtise.', moment: 'erreur' };
    const { rerender } = render(<GLProjectionOlu gameId={1} />);
    expect(screen.getByTestId('olu-bulle-texte')).toHaveTextContent('Une bêtise.');
    rerender(<GLProjectionOlu gameId={1} reflexion />);
    expect(screen.queryByTestId('olu-bulle-texte')).toBeNull();
    // Une autre ligne reste dite pendant la fouille.
    ligne.current = { id: 'olu-pf-chercher', texte: 'Lisez un indice.', moment: 'premiere_fois' };
    rerender(<GLProjectionOlu gameId={1} reflexion />);
    expect(screen.getByTestId('olu-bulle-texte')).toHaveTextContent('Lisez un indice.');
  });

  test('pilotée : « Qui l’a trouvée ? » et une équipe par bouton, avec la bêtise du jour', () => {
    const onDesigner = vi.fn();
    ligne.current = { id: 'erreur-2', texte: 'Une bêtise.', moment: 'erreur' };
    render(
      <GLProjectionOlu
        gameId={1}
        designer={{ equipes: [{ id: 3, name: 'Licornes A' }], occupe: false, onDesigner }}
      />,
    );
    const bloc = screen.getByTestId('gl-projection-olu-designer');
    expect(bloc).toHaveTextContent(OLU_QUI_LA_TROUVEE);
    act(() => screen.getByRole('button', { name: 'Licornes A' }).click());
    expect(onDesigner).toHaveBeenCalledWith(3);
  });

  // Chantier « corrections visuelles » : les boutons restaient seuls sous le plateau.
  test('« Qui l’a trouvée ? » jamais sans la bêtise du jour', () => {
    const designer = { equipes: [{ id: 3, name: 'Licornes A' }], onDesigner: vi.fn() };
    const { rerender } = render(<GLProjectionOlu gameId={1} designer={designer} />);
    // Sous une autre phrase d'Olu.
    expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
    expect(screen.queryByTestId('gl-projection-olu-designer')).toBeNull();
    // Olu n'a rien à dire.
    ligne.current = null;
    rerender(<GLProjectionOlu gameId={1} designer={designer} />);
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    // Pendant une fouille, une lecture ou une question.
    ligne.current = { id: 'erreur-2', texte: 'Une bêtise.', moment: 'erreur' };
    rerender(<GLProjectionOlu gameId={1} designer={designer} reflexion />);
    expect(screen.queryByTestId('gl-projection-olu-designer')).toBeNull();
    rerender(<GLProjectionOlu gameId={1} designer={designer} masquee />);
    expect(screen.queryByTestId('gl-projection-olu-designer')).toBeNull();
  });

  test('« Pages à faire tenir » après le jet, à la place de la bêtise ; une autre ligne passe devant', () => {
    ligne.current = { id: 'erreur-2', texte: 'Une bêtise.', moment: 'erreur' };
    const pages = <p data-testid="pages">Pages</p>;
    const { rerender } = render(<GLProjectionOlu gameId={1} pages={pages} aLance={false} />);
    expect(screen.queryByTestId('pages')).toBeNull();
    rerender(<GLProjectionOlu gameId={1} pages={pages} aLance />);
    expect(screen.getByTestId('pages')).toBeTruthy();
    expect(screen.queryByTestId('gl-projection-olu-bulle')).toBeNull();
    ligne.current = { id: 'olu-17', texte: 'Belle équipe.' };
    rerender(<GLProjectionOlu gameId={1} pages={pages} aLance />);
    expect(screen.queryByTestId('pages')).toBeNull();
    expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
  });

  test('une annonce (gain) ne la fait pas taire', () => {
    render(<GLProjectionOlu gameId={1} />);
    act(() => {
      glOverlayQueue.request('gain');
    });
    expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
  });
});
