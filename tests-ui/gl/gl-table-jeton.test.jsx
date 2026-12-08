import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { GLTenirBandeau } from '../../src/gl/components/tenir/GLTenirBandeau.jsx';
import { GLVitalityBadge } from '../../src/gl/components/GLVitalityDisplay.jsx';
import { GLJetonGemme } from '../../src/gl/components/GLJetonGemme.jsx';

/**
 * Lot ecrans-7, étape 3 — les gemmes en jetons de verre. Le jeton n'affiche un compte que là où
 * la bourse se montre déjà : sur l'écran de sa propre équipe (bandeau) et au compte de l'élève
 * (barre). Rien quand le serveur tait le solde (`powerPoints` absent), rien au poste du prof,
 * jamais en projection. L'émoji reste dans le DOM (caché par la feuille sous `.gl-table`) : le
 * nom lisible ne change pas.
 */

const team = { id: 2, name: 'Licornes A', type: 'unicorn' };
const lire = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('La table de jeu — le jeton de verre', () => {
  test('le jeton : l’émoji et le verre, tous deux décoratifs', () => {
    const { container } = render(<GLJetonGemme />);
    const jeton = container.querySelector('.gl-jeton-gemme');
    expect(jeton).toHaveAttribute('aria-hidden', 'true');
    expect(jeton.querySelector('.gl-jeton-gemme__emoji').textContent).toBe('💎');
    expect(jeton.querySelector('.gl-jeton-gemme__verre')).not.toBeNull();
  });

  test('écran de sa propre équipe : un jeton et le compte de chaque membre servi', () => {
    const membres = [
      { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
      { playerId: 11, teamId: 2, pseudo: 'joueur-b' },
    ];
    render(<GLTenirBandeau team={team} membres={membres} table />);
    const bourses = screen.getByTestId('gl-tenir-bourses');
    const [a, b] = within(bourses).getAllByRole('listitem');
    expect(a).toHaveTextContent('joueur-a');
    expect(a.querySelector('.gl-jeton-gemme')).not.toBeNull();
    expect(a).toHaveTextContent('💎 4');
    // Le serveur tait ce solde : ni jeton ni compte.
    expect(b).toHaveTextContent('joueur-b');
    expect(b.querySelector('.gl-jeton-gemme')).toBeNull();
  });

  test('poste du prof (écran recopiable) : aucune bourse, aucun jeton', () => {
    const membres = [{ playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 }];
    const { container } = render(
      <GLTenirBandeau team={team} membres={membres} boursesMasquees table />,
    );
    expect(screen.queryByTestId('gl-tenir-bourses')).toBeNull();
    expect(container.querySelector('.gl-jeton-gemme')).toBeNull();
  });

  test('compte de l’élève : la bourse de la barre porte la gemme unique (DEC-114), le nom lisible ne change pas', () => {
    render(<GLVitalityBadge power={3} gemmesSeules />);
    const badge = screen.getByRole('status', { name: '3 gemmes' });
    expect(badge.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(badge.querySelector('.gl-jeton-gemme')).toBeNull();
    expect(badge).toHaveTextContent('3');
  });

  test('projection : jamais un jeton ni une bourse', () => {
    const source = lire('src/gl/components/tenir/GLProjectionView.jsx');
    expect(source).not.toMatch(/GLJetonGemme|💎|powerPoints/);
  });

  test('la feuille cache l’émoji et montre le jeton sous .gl-table seulement', () => {
    const css = lire('src/gl/styles/gl-table.css');
    expect(css).toMatch(/\.gl-jeton-gemme__verre\s*\{\s*display:\s*none;/);
    expect(css).toMatch(/\.gl-table \.gl-jeton-gemme__emoji\s*\{\s*display:\s*none;/);
    expect(css).toMatch(/\.gl-table \.gl-jeton-gemme__verre\s*\{[^}]*width:\s*1\.2em;/);
  });
});
