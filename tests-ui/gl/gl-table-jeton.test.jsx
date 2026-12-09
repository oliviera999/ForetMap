import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { GLTenirBandeau } from '../../src/gl/components/tenir/GLTenirBandeau.jsx';
import { GLVitalityBadge } from '../../src/gl/components/GLVitalityDisplay.jsx';

/**
 * Lot ecrans-7, étape 3, puis `DEC-114` (lot fin-1) — la gemme de la bourse. Le jeton de verre
 * (`GLJetonGemme`) a quitté les écrans : partout, la gemme est `GLGemme` (image
 * `GL_icone_gemme`, repli 💎 sans médiathèque, comme ici). Elle n'affiche un compte que là où la
 * bourse se montre déjà : sur l'écran de sa propre équipe (bandeau) et au compte de l'élève
 * (barre). Rien quand le serveur tait le solde (`powerPoints` absent), rien au poste du prof,
 * jamais en projection. Le nom lisible ne change pas.
 */

const team = { id: 2, name: 'Licornes A', type: 'unicorn' };
const lire = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('La table de jeu — la gemme de la bourse (DEC-114)', () => {
  test('le jeton de verre n’existe plus : aucun composant, aucune règle de feuille', () => {
    expect(fs.existsSync(path.join(process.cwd(), 'src/gl/components/GLJetonGemme.jsx'))).toBe(
      false,
    );
    expect(lire('src/gl/styles/gl-table.css')).not.toMatch(/gl-jeton-gemme|--gl-gemme-verre-img/);
  });

  test('écran de sa propre équipe : la gemme unique et le compte de chaque membre servi', () => {
    const membres = [
      { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
      { playerId: 11, teamId: 2, pseudo: 'joueur-b' },
    ];
    render(<GLTenirBandeau team={team} membres={membres} table />);
    const bourses = screen.getByTestId('gl-tenir-bourses');
    const [a, b] = within(bourses).getAllByRole('listitem');
    expect(a).toHaveTextContent('joueur-a');
    expect(a.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(a).toHaveTextContent('💎 4');
    // Le serveur tait ce solde : ni gemme ni compte.
    expect(b).toHaveTextContent('joueur-b');
    expect(b.querySelector('[data-testid="gl-gemme"]')).toBeNull();
  });

  test('poste du prof (écran recopiable) : aucune bourse, aucune gemme', () => {
    const membres = [{ playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 }];
    const { container } = render(
      <GLTenirBandeau team={team} membres={membres} boursesMasquees table />,
    );
    expect(screen.queryByTestId('gl-tenir-bourses')).toBeNull();
    expect(container.querySelector('[data-testid="gl-gemme"]')).toBeNull();
  });

  test('compte de l’élève : la bourse de la barre porte la gemme unique (DEC-114), le nom lisible ne change pas', () => {
    render(<GLVitalityBadge power={3} gemmesSeules />);
    const badge = screen.getByRole('status', { name: '3 gemmes' });
    expect(badge.querySelector('[data-testid="gl-gemme"]')).not.toBeNull();
    expect(badge).toHaveTextContent('3');
  });

  test('projection : jamais une gemme ni une bourse', () => {
    const source = lire('src/gl/components/tenir/GLProjectionView.jsx');
    expect(source).not.toMatch(/GLGemme|GLJetonGemme|💎|powerPoints/);
  });

  test('aucun écran d’élève n’écrit 💎 en dur : la gemme passe par GLGemme', () => {
    // Écrans du prof (console, réglages, administration) hors contrôle.
    const racine = path.join(process.cwd(), 'src/gl');
    const fautes = [];
    const parcourir = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        const rel = path.relative(racine, abs).split(path.sep).join('/');
        if (e.isDirectory()) {
          if (!/^components\/(mj|admin|settings)$/.test(rel)) parcourir(abs);
        } else if (/\.(jsx?|mjs)$/.test(e.name) && !/^utils\/glSettingsForm\.js$/.test(rel)) {
          fs.readFileSync(abs, 'utf8')
            .split('\n')
            .forEach((ligne, i) => {
              const code = ligne.replace(/\/\/.*$/, '');
              if (/💎/.test(code) && !/^\s*\*/.test(code) && rel !== 'components/GLGemme.jsx') {
                fautes.push(`${rel}:${i + 1}`);
              }
            });
        }
      }
    };
    parcourir(racine);
    expect(fautes).toEqual([]);
  });
});
