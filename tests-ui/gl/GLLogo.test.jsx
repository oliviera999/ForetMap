import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { GLLogo, glLogoUrl } from '../../src/gl/components/GLLogo.jsx';

const fichier = (p) => glLogoUrl(p).replace(/\?.*$/, '');

describe('GLLogo (DEC-194)', () => {
  test('un fichier par fond : clair sur sombre, foncé sur clair', () => {
    expect(fichier()).toBe('/gl/logo/gl-logo-clair.svg');
    expect(fichier({ fond: 'clair', couple: 'tresse', forme: 'logotype' })).toBe(
      '/gl/logo/gl-logotype-tresse-fonce.svg',
    );
    // Le médaillon porte son propre fond.
    expect(fichier({ forme: 'medaillon' })).toBe('/gl/logo/gl-medaillon.svg');
  });

  test('chaque combinaison a son fichier', () => {
    for (const fond of ['sombre', 'clair'])
      for (const couple of ['barbe', 'tresse'])
        for (const forme of ['tetes', 'logotype', 'medaillon']) {
          const url = fichier({ fond, couple, forme });
          expect(fs.existsSync(path.join(process.cwd(), 'public', url)), url).toBe(true);
        }
  });

  test('la place est réservée ; un logo de la charte prime', () => {
    const { rerender } = render(<GLLogo alt="Le jeu" />);
    const logo = screen.getByRole('img', { name: 'Le jeu' });
    expect(logo).toHaveAttribute('width', '822');
    expect(logo).toHaveAttribute('height', '633');
    rerender(<GLLogo alt="Le jeu" logoUrl="/uploads/logo.webp" />);
    expect(logo).toHaveAttribute('src', '/uploads/logo.webp');
    expect(logo).not.toHaveAttribute('width');
  });
});
