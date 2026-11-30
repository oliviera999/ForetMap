import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  FIL_COULEUR,
  FIL_HALO_ZONE_OPACITE,
  GLTrameFils,
  caseLaPlusProche,
  filsDeLaTrame,
} from '../../src/gl/components/tenir/GLTrameFils.jsx';

/**
 * Le fil doré de la Trame (lot ecrans-9) : chaque page tenue est reliée à la case du chemin la
 * plus proche, le même or pour toutes les équipes.
 */

const markers = [
  { id: 1, x_pct: 10, y_pct: 50 },
  { id: 2, x_pct: 30, y_pct: 50 },
  { id: 3, x_pct: 50, y_pct: 80 },
  { id: 4, x_pct: 80, y_pct: 20 },
];
const carnet = {
  pages: [
    { zoneKey: 'z1', etat: 'tenue', contour: { x: 0.32, y: 0.4 }, teamId: 1 },
    { zoneKey: 'z2', etat: 'tenue', contour: { x: 0.75, y: 0.1 }, teamId: 2 },
    { zoneKey: 'z3', etat: 'trouvee', contour: { x: 0.5, y: 0.5 } },
    { zoneKey: 'z4', etat: 'palie', contour: { x: 0.2, y: 0.2 } },
    { zoneKey: 'z5', etat: 'tenue', contour: null },
    { zoneKey: 'z6', etat: 'endormie' },
  ],
};

describe('GLTrameFils', () => {
  test('un fil par page tenue, aucun pour une page trouvée, pâlie ou sans centre', () => {
    const { container } = render(<GLTrameFils carnet={carnet} markers={markers} />);
    const fils = [...container.querySelectorAll('.gl-trame-fil')];
    expect(fils.map((f) => f.getAttribute('data-zone-key'))).toEqual(['z1', 'z2']);
    expect(container.querySelectorAll('.gl-trame-fil__trait')).toHaveLength(2);
  });

  test('le fil joint la case la plus proche, en courbe douce', () => {
    const { container } = render(<GLTrameFils carnet={carnet} markers={markers} />);
    const traits = [...container.querySelectorAll('.gl-trame-fil__trait')];
    expect(traits.map((t) => t.getAttribute('data-marker-id'))).toEqual(['2', '4']);
    expect(traits[0].getAttribute('d')).toMatch(/^M32 40 Q[\d.-]+ [\d.-]+ 30 50$/);
    expect(caseLaPlusProche(markers, 75, 10).id).toBe(4);
    expect(caseLaPlusProche([], 1, 1)).toBeNull();
  });

  test('aucune couleur d’équipe : le même or partout, un halo léger sur la zone', () => {
    const { container } = render(<GLTrameFils carnet={carnet} markers={markers} />);
    const couleurs = [...container.querySelectorAll('.gl-trame-fil__trait')].map((t) =>
      t.getAttribute('stroke'),
    );
    expect(new Set(couleurs)).toEqual(new Set([FIL_COULEUR]));
    expect(FIL_COULEUR).toBe('#c9a227');
    expect(container.innerHTML).not.toMatch(/--gl-team-color|team/i);
    const halos = container.querySelectorAll('.gl-trame-fil__halo');
    expect(halos).toHaveLength(2);
    expect(halos[0]).toHaveAttribute('cx', '32');
    expect(halos[0]).toHaveAttribute('cy', '40');
    const stop = container.querySelector('radialGradient stop');
    expect(Number(stop.getAttribute('stop-opacity'))).toBe(FIL_HALO_ZONE_OPACITE);
    expect(FIL_HALO_ZONE_OPACITE).toBe(0.18);
  });

  test('décor seulement : `aria-hidden` et `pointer-events: none`', () => {
    render(<GLTrameFils carnet={carnet} markers={markers} />);
    const calque = screen.getByTestId('gl-trame-fils');
    expect(calque).toHaveAttribute('aria-hidden', 'true');
    expect(calque).toHaveAttribute('pointer-events', 'none');
    expect(calque.textContent).toBe('');
  });

  test('mouvement réduit : le modificateur qui coupe le tracé ; au camp, le scintillement', () => {
    const { container, rerender } = render(<GLTrameFils carnet={carnet} markers={markers} />);
    const calque = () => container.querySelector('svg');
    expect(calque().classList.contains('gl-trame-fils--direct')).toBe(false);
    expect(calque().classList.contains('gl-trame-fils--camp')).toBe(false);
    rerender(<GLTrameFils carnet={carnet} markers={markers} prefersReducedMotion auCamp />);
    expect(calque().classList.contains('gl-trame-fils--direct')).toBe(true);
    expect(calque().classList.contains('gl-trame-fils--camp')).toBe(true);
  });

  test('aucune page tenue, ou aucune case : rien', () => {
    const { container, rerender } = render(
      <GLTrameFils carnet={{ pages: [carnet.pages[2]] }} markers={markers} />,
    );
    expect(container.innerHTML).toBe('');
    rerender(<GLTrameFils carnet={carnet} markers={[]} />);
    expect(container.innerHTML).toBe('');
    expect(filsDeLaTrame(null, markers)).toEqual([]);
  });
});
