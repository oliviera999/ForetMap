import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';

/**
 * Relecture de la vague 1 (plan « le tour au tableau », 14/12/2026) — Olu se tait en projection
 * pendant que la classe regarde les dés et le verdict, comme pendant une péripétie, une question
 * ou son retour. Le hook est simulé : on ne teste ici que le silence.
 */
vi.mock('../../src/gl/hooks/useGlTenirOlu.js', () => ({
  useGlTenirOlu: () => ({
    line: { id: 'olu-17', texte: 'Vous en avez parlé, puis vous avez choisi. Belle équipe.' },
    speakerName: 'Olu',
    frozen: false,
  }),
}));
vi.mock('../../src/gl/components/tenir/GLOluBulle.jsx', () => ({
  GLOluBulle: ({ line }) => <p data-testid="olu-bulle-texte">{line.texte}</p>,
}));

const { GLProjectionOlu, OLU_SE_TAIT } =
  await import('../../src/gl/components/tenir/projection/GLProjectionOlu.jsx');

afterEach(() => {
  act(() => glOverlayQueue.reset());
});

describe('GLProjectionOlu — Olu se tait quand le jeu passe', () => {
  test('les surcouches qui le font taire : péripétie, question, retour, dés, verdict', () => {
    expect([...OLU_SE_TAIT].sort()).toEqual(['des', 'peripetie', 'question', 'retour', 'verdict']);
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

  test('une annonce (gain) ne la fait pas taire', () => {
    render(<GLProjectionOlu gameId={1} />);
    act(() => {
      glOverlayQueue.request('gain');
    });
    expect(screen.getByTestId('gl-projection-olu-bulle')).toBeTruthy();
  });
});
