import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { GLRouleauTrouve } from '../../src/gl/components/tenir/GLRouleauTrouve.jsx';
import { ROULEAU_SORT_A_MS } from '../../src/gl/utils/glTrouvaille.js';
import { brancherLesAnimations } from './animationsDeTest.js';

const trouvaille = { cle: 'a', x: 0.4, y: 0.6 };
const rouleau = () => screen.queryByTestId('gl-rouleau-trouve');
const avancer = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('GLRouleauTrouve — le rouleau sort du point fouillé', () => {
  let anims;
  beforeEach(() => {
    vi.useFakeTimers();
    anims = brancherLesAnimations();
  });
  afterEach(() => {
    anims.debrancher();
    vi.useRealTimers();
  });

  test('il attend que l’oiseau creuse, vole sans texte, et s’efface quand la question s’ouvre', () => {
    const { rerender } = render(<GLRouleauTrouve trouvaille={trouvaille} />);
    expect(rouleau()).toBeNull();
    avancer(ROULEAU_SORT_A_MS);
    expect(rouleau()).toHaveAttribute('aria-hidden', 'true');
    expect(rouleau().textContent).toBe('');
    expect(anims.jouees).toHaveLength(1);
    rerender(<GLRouleauTrouve trouvaille={null} />);
    expect(rouleau()).toBeNull();
  });

  test('un toucher avant son départ, ou le mouvement réduit : il ne vole pas', () => {
    const { rerender } = render(<GLRouleauTrouve trouvaille={trouvaille} />);
    rerender(<GLRouleauTrouve trouvaille={null} />);
    avancer(5000);
    expect(rouleau()).toBeNull();
    rerender(<GLRouleauTrouve trouvaille={{ ...trouvaille, cle: 'b' }} prefersReducedMotion />);
    avancer(5000);
    expect(rouleau()).toBeNull();
  });
});
