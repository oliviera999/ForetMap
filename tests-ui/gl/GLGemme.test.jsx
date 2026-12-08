import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// La médiathèque de test : `GL_icone_gemme` n'y est que quand `images.gemme` est vrai.
const images = vi.hoisted(() => ({ gemme: false }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.gemme && cle === 'GL_icone_gemme'
        ? '/uploads/media-library/icone_gemme.webp'
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

import { GLGemme, GL_GEMME_ICONE } from '../../src/gl/components/GLGemme.jsx';
import { GLVitalityBadge } from '../../src/gl/components/GLVitalityDisplay.jsx';

/** `DEC-114` (lot compte-1) : une seule représentation de la gemme, `GLGemme`. */
describe('GLGemme — une seule gemme', () => {
  beforeEach(() => {
    images.gemme = false;
  });
  afterEach(() => cleanup());

  test('la médiathèque a l’image : une image décorative, de 1 em par défaut', () => {
    images.gemme = true;
    render(<GLGemme />);
    const gemme = screen.getByTestId('gl-gemme');
    expect(gemme.tagName).toBe('IMG');
    expect(gemme).toHaveAttribute('src', '/uploads/media-library/icone_gemme.webp');
    expect(gemme).toHaveAttribute('alt', '');
    expect(gemme).toHaveAttribute('aria-hidden', 'true');
    expect(gemme.style.getPropertyValue('--gl-gemme-cote')).toBe('1em');
  });

  test('la taille se règle par prop (un nombre vaut des pixels)', () => {
    images.gemme = true;
    render(<GLGemme taille={24} />);
    expect(screen.getByTestId('gl-gemme').style.getPropertyValue('--gl-gemme-cote')).toBe('24px');
  });

  test('sans l’image : l’émoji 💎, décoratif', () => {
    render(<GLGemme />);
    const gemme = screen.getByTestId('gl-gemme');
    expect(gemme.tagName).toBe('SPAN');
    expect(gemme).toHaveTextContent('💎');
    expect(gemme).toHaveAttribute('aria-hidden', 'true');
  });

  test('la clé de la médiathèque est celle de la décision', () => {
    expect(GL_GEMME_ICONE).toBe('GL_icone_gemme');
  });

  test('la bourse de la barre porte la gemme, le nombre en texte à côté, plus de pièce', () => {
    images.gemme = true;
    render(<GLVitalityBadge power={3} gemmesSeules />);
    const badge = screen.getByRole('status', { name: '3 gemmes' });
    expect(badge.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(badge.querySelector('.gl-jeton-gemme')).toBeNull();
    expect(badge).toHaveTextContent('3');
  });
});
