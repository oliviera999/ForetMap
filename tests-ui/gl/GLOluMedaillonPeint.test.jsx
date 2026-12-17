import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const imgMock = vi.fn(() => null);
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    img: (cle) => imgMock(cle) || original.GL_ASSET_PLACEHOLDER_URL,
  };
});
const narrateur = { current: { enabled: true, speakerName: 'OLU', portraits: {} } };
vi.mock('../../src/gl/hooks/useGlNarrator.js', () => ({
  useGlNarrator: () => ({ narrator: narrateur.current }),
}));

import {
  GLOluMedaillonPeint,
  GL_OLU_PORTRAIT,
  nomDOlu,
} from '../../src/gl/components/GLOluMedaillonPeint.jsx';
import { GLHelpPanel } from '../../src/gl/components/GLHelpPanel.jsx';

/** Lot coherence-1, étape 3 : « Olu », jamais « OLU » ; le médaillon peint dans l'aide. */
describe('Olu : le nom et le médaillon peint (coherence-1)', () => {
  beforeEach(() => {
    imgMock.mockReset();
    imgMock.mockImplementation(() => null);
    narrateur.current = { enabled: true, speakerName: 'OLU', portraits: {} };
  });

  test('nomDOlu : « OLU » devient « Olu », vide reste vide', () => {
    expect(nomDOlu('OLU')).toBe('Olu');
    expect(nomDOlu('Olu')).toBe('Olu');
    expect(nomDOlu('')).toBe('');
    expect(nomDOlu(null)).toBe('');
  });

  test('avec l’image de la médiathèque : le médaillon peint', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    render(<GLOluMedaillonPeint />);
    const m = screen.getByTestId('gl-olu-medaillon-peint');
    expect(m.querySelector('img')).toHaveAttribute('src', '/uploads/olu.webp');
    expect(m).toHaveAttribute('aria-hidden', 'true');
  });

  test('narrateur éteint : rien', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    narrateur.current = { enabled: false };
    const { container } = render(<GLOluMedaillonPeint />);
    expect(container).toBeEmptyDOMElement();
  });

  test('l’aide contextuelle porte le médaillon peint', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    render(<GLHelpPanel helpKey="k" title="Aide" body="Un texte." />);
    expect(screen.getByTestId('gl-olu-medaillon-peint')).toBeTruthy();
  });
});
