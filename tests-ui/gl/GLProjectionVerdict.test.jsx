import { describe, test, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { GLProjectionVerdict } from '../../src/gl/components/tenir/projection/GLProjectionVerdict.jsx';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

/**
 * Lot L4a — le verdict d'une question en projection : « bonne réponse ! » ou « pas encore »,
 * jamais « faux » ; le retour servi s'il existe, sans répéter le verdict ; rien sans retour.
 */

describe('GLProjectionVerdict', () => {
  test('bonne réponse : le nom de l’équipe et le retour', () => {
    render(
      <GLProjectionVerdict
        verdict={{ id: 1, correct: true, retour: 'Bonne réponse ! Le calao avale les figues.' }}
        equipe="Les Racines"
        queue={createGlOverlayQueue()}
      />,
    );
    const v = screen.getByTestId('gl-projection-verdict');
    expect(v).toHaveAttribute('data-correct', 'true');
    expect(screen.getByRole('heading')).toHaveTextContent('Les Racines : bonne réponse !');
    expect(screen.getByTestId('gl-projection-verdict-retour').textContent).toBe(
      'Le calao avale les figues.',
    );
  });

  test('pas encore — jamais « faux » ; « Pas encore » une seule fois', () => {
    render(
      <GLProjectionVerdict
        verdict={{ id: 2, correct: false, retour: 'Pas encore. Le vent ne mange pas de figues.' }}
        equipe="Les Racines"
        queue={createGlOverlayQueue()}
      />,
    );
    const v = screen.getByTestId('gl-projection-verdict');
    expect(screen.getByRole('heading')).toHaveTextContent('Les Racines : pas encore');
    expect(v.textContent.match(/pas encore/gi)).toHaveLength(1);
    expect(findForbiddenString(v.textContent)).toBeNull();
    expect(v.textContent).not.toMatch(/\bnon\b/i);
  });

  test('sans retour (partie d’avant le lot L3) : le titre seul', () => {
    render(
      <GLProjectionVerdict
        verdict={{ id: 3, correct: false, retour: null }}
        equipe="Les Crinières"
        queue={createGlOverlayQueue()}
      />,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Les Crinières : pas encore');
    expect(screen.queryByTestId('gl-projection-verdict-retour')).toBeNull();
  });

  test('aucun mot interdit, quel que soit le verdict', () => {
    for (const correct of [true, false]) {
      const { unmount } = render(
        <GLProjectionVerdict
          verdict={{ id: 4, correct, retour: null }}
          equipe="Les Racines"
          queue={createGlOverlayQueue()}
        />,
      );
      expect(
        findForbiddenString(screen.getByTestId('gl-projection-verdict').textContent),
      ).toBeNull();
      unmount();
    }
  });

  test('une question qui s’ouvre le ferme d’office (onEvict)', () => {
    const queue = createGlOverlayQueue();
    const onEvict = vi.fn();
    render(
      <GLProjectionVerdict
        verdict={{ id: 5, correct: true, retour: null }}
        onEvict={onEvict}
        queue={queue}
      />,
    );
    expect(screen.getByTestId('gl-projection-verdict')).toBeTruthy();
    act(() => {
      queue.request('question');
    });
    expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
    expect(onEvict).toHaveBeenCalledTimes(1);
  });

  test('sans verdict : rien', () => {
    const { container } = render(<GLProjectionVerdict queue={createGlOverlayQueue()} />);
    expect(container.innerHTML).toBe('');
  });
});
