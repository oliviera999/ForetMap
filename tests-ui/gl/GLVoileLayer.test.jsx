import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  GLVoileLayer,
  VOILE_FILTRE_CSS,
  VOILE_GLISSEMENT_MS,
  matricePalir,
  partRecouverte,
} from '../../src/gl/components/tenir/GLVoileLayer.jsx';

/**
 * Le voile pâlit la peinture (lot ecrans-9, table de jeu en « Tenir ») : une seconde couche de
 * l'image du plateau, pâlie, révélée par un masque sur le chemin recouvert. Jamais une forme,
 * jamais une teinte sombre, jamais un mot de plus.
 */

const FORBIDDEN =
  /monstre|ennemi|attaque|poursui|rôde|ronge|corbeau|Krâ|Kraa|Grise|\bfaux\b|raté|perdu|classement/i;
const IMAGE = '/uploads/media-library/image/2026/06/plateau-2.jpg';
const markers = [0, 1, 2, 3].map((i) => ({
  id: i + 1,
  order_index: i,
  x_pct: 10 + i * 20,
  y_pct: 50,
}));
const voile = (props = {}) => (
  <GLVoileLayer markers={markers} table imageUrl={IMAGE} position={1} {...props} />
);
const reste = (container) =>
  Number(
    container.querySelector('.gl-voile-masque-chemin').style.getPropertyValue('--gl-voile-reste'),
  );

describe('GLVoileLayer — table de jeu : le voile pâlit la peinture', () => {
  test('position −1 : rien', () => {
    const { container } = render(voile({ position: -1 }));
    expect(container.innerHTML).toBe('');
  });

  test('position 1 : la couche pâlie de l’image, masquée sur les cases 0 et 1', () => {
    const { container } = render(voile());
    const layer = screen.getByRole('img', { name: 'le voile' });
    expect(layer).toHaveAttribute('data-position', '1');
    expect(layer).toHaveAttribute('data-mode', 'palir');
    // La même image du plateau, filtrée et masquée.
    const image = container.querySelector('image.gl-voile-palir');
    expect(image).toHaveAttribute('href', IMAGE);
    expect(image).toHaveAttribute('preserveAspectRatio', 'none');
    const masqueId = image.getAttribute('mask').match(/url\(#(.+)\)/)[1];
    const masque = container.querySelector(`mask[id="${masqueId}"]`);
    expect(masque).not.toBeNull();
    const filtreId = image.getAttribute('filter').match(/url\(#(.+)\)/)[1];
    expect(container.querySelector(`filter[id="${filtreId}"] feColorMatrix`)).not.toBeNull();
    // Le masque suit le chemin : trait de 14, recouvert jusqu'à la case 1 (un tiers du chemin).
    const chemin = masque.querySelector('.gl-voile-masque-chemin');
    expect(chemin).toHaveAttribute('points', '10,50 30,50 50,50 70,50');
    expect(chemin).toHaveAttribute('stroke-width', '14');
    expect(chemin).toHaveAttribute('pathLength', '100');
    expect(reste(container)).toBeCloseTo(66.667, 2);
    // La case de départ est toujours sous le voile dès qu'il est sur le plateau.
    expect(masque.querySelector('.gl-voile-masque-case')).toHaveAttribute('cx', '10');
    // Bord fibreux et flou.
    const bord = masque
      .querySelector('g[filter]')
      .getAttribute('filter')
      .match(/url\(#(.+)\)/)[1];
    const filtreBord = container.querySelector(`filter[id="${bord}"]`);
    expect(filtreBord.querySelector('feTurbulence')).toHaveAttribute('baseFrequency', '0.9');
    expect(filtreBord.querySelector('feGaussianBlur')).toHaveAttribute('stdDeviation', '2.5');
  });

  test('plus de bande grise, ni de disques, ni de contour ; aucun mot', () => {
    const { container } = render(voile({ variante: 'projection', position: 2 }));
    expect(container.querySelector('.gl-voile-bande')).toBeNull();
    expect(container.querySelector('.gl-voile-case')).toBeNull();
    expect(container.querySelector('.gl-voile-contour')).toBeNull();
    expect(container.textContent).toBe('');
    expect(container.innerHTML).not.toMatch(FORBIDDEN);
    expect(screen.getByRole('img', { name: 'le voile' }).classList).toContain(
      'gl-voile-layer--projection',
    );
  });

  test('aucune couleur sombre : seuls des fils dorés au bord, sans icône', () => {
    const { container } = render(voile());
    const fils = container.querySelectorAll('.gl-voile-fils .gl-voile-fil');
    expect(fils.length).toBeGreaterThan(0);
    const bord = container.querySelector('.gl-voile-fils');
    expect(bord.style.getPropertyValue('--gl-voile-x')).toBe('30');
    expect(bord.style.getPropertyValue('--gl-voile-y')).toBe('50');
    // Pas d'image hors de la peinture du plateau (l'icône du voile n'accompagne que des mots).
    expect(container.querySelectorAll('image')).toHaveLength(1);
    expect(container.querySelector('img')).toBeNull();
    // Dans le masque, du blanc seulement : il révèle, il n'assombrit pas.
    const remplis = [...container.querySelectorAll('mask [fill], mask [stroke]')].flatMap((n) =>
      [n.getAttribute('fill'), n.getAttribute('stroke')].filter((v) => v && v !== 'none'),
    );
    expect(new Set(remplis)).toEqual(new Set(['white']));
  });

  test('une page pâlie : un cercle de plus dans le masque, de rayon 6, autour de son centre', () => {
    const carnet = {
      pages: [
        { zoneKey: 'z1', etat: 'palie', contour: { x: 0.4, y: 0.3 } },
        { zoneKey: 'z2', etat: 'tenue', contour: { x: 0.6, y: 0.7 } },
        { zoneKey: 'z3', etat: 'palie', contour: null },
      ],
    };
    const { container } = render(voile({ carnet }));
    const palies = container.querySelectorAll('mask .gl-voile-page-palie');
    expect(palies).toHaveLength(1);
    expect(palies[0]).toHaveAttribute('cx', '40');
    expect(palies[0]).toHaveAttribute('cy', '30');
    expect(palies[0]).toHaveAttribute('r', '6');
  });

  test('le voile avance : le masque change de longueur (le glissement est une transition CSS)', () => {
    const { container, rerender } = render(voile({ position: 1 }));
    expect(reste(container)).toBeCloseTo(66.667, 2);
    rerender(voile({ position: 2 }));
    expect(reste(container)).toBeCloseTo(33.333, 2);
    rerender(voile({ position: 3 }));
    expect(reste(container)).toBe(0);
    expect(VOILE_GLISSEMENT_MS).toBe(1600);
  });

  test('mouvement réduit : le modificateur qui coupe la transition', () => {
    const { container, rerender } = render(voile());
    expect(container.querySelector('svg').classList.contains('gl-voile-layer--direct')).toBe(false);
    rerender(voile({ prefersReducedMotion: true }));
    expect(container.querySelector('svg').classList.contains('gl-voile-layer--direct')).toBe(true);
  });

  test('interrupteur coupé (`table` faux) : la bande grise d’avant', () => {
    const { container } = render(<GLVoileLayer markers={markers} position={1} imageUrl={IMAGE} />);
    expect(container.querySelector('.gl-voile-bande')).toHaveAttribute('points', '10,50 30,50');
    expect(container.querySelector('image')).toBeNull();
    expect(container.querySelector('mask')).toBeNull();
  });
});

describe('GLVoileLayer — calculs', () => {
  test('partRecouverte : longueur cumulée, bornée', () => {
    expect(partRecouverte(markers, -1)).toBe(0);
    expect(partRecouverte(markers, 0)).toBe(0);
    expect(partRecouverte(markers, 1)).toBeCloseTo(33.333, 2);
    expect(partRecouverte(markers, 9)).toBe(100);
    expect(partRecouverte([markers[0]], 0)).toBe(100);
    const coude = [
      { x_pct: 0, y_pct: 0 },
      { x_pct: 30, y_pct: 0 },
      { x_pct: 30, y_pct: 10 },
    ];
    expect(partRecouverte(coude, 1)).toBeCloseTo(75, 5);
  });

  test('matricePalir reproduit la chaîne CSS « gris 0,9, sépia 0,25, lumière 1,15, contraste 0,75 »', () => {
    expect(VOILE_FILTRE_CSS).toBe('grayscale(0.9) sepia(0.25) brightness(1.15) contrast(0.75)');
    const m = matricePalir();
    expect(m).toHaveLength(20);
    // Ligne alpha intacte, décalage du contraste 0,125 sur chaque canal.
    expect(m.slice(15)).toEqual([0, 0, 0, 1, 0]);
    expect([m[4], m[9], m[14]]).toEqual([0.125, 0.125, 0.125]);
    // Blanc pur : reste clair (pâlir, jamais assombrir) ; noir pur : relevé à 0,125.
    const applique = (rgb) =>
      [0, 1, 2].map(
        (i) => m[i * 5] * rgb[0] + m[i * 5 + 1] * rgb[1] + m[i * 5 + 2] * rgb[2] + m[i * 5 + 4],
      );
    expect(applique([1, 1, 1]).every((v) => v > 0.95)).toBe(true);
    expect(applique([0, 0, 0])).toEqual([0.125, 0.125, 0.125]);
    // Un vert franc perd presque toute sa couleur.
    const [r, g, b] = applique([0.1, 0.7, 0.2]);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(0.12);
  });
});
