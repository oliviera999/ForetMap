// @vitest-environment jsdom
import { describe, it, test, expect, beforeAll, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { GLBoardMascot } from '../../src/gl/components/GLBoardMascot.jsx';
import {
  FANION_LISERES,
  contraste,
  couleursDuFanion,
  nomDuFanion,
} from '../../src/gl/utils/glFanion.js';
import { PALETTE_DES_FANIONS } from '../../src/shared/glFanionsCore.js';
import { VISIT_MASCOT_STATE } from '../../src/shared/mascot/visitMascotState.js';

const team = { id: 1, mascot_id: 'gl-gnome-mousse', name: 'Équipe A' };
const baseProps = {
  team,
  position: { xp: 50, yp: 50 },
  motion: { walking: true, happy: false, faceRight: true },
  mascotState: VISIT_MASCOT_STATE.IDLE,
};

describe('GLBoardMascot', () => {
  beforeAll(() => {
    if (document.getElementById('visit-map-mascot-test-css')) return;
    const style = document.createElement('style');
    style.id = 'visit-map-mascot-test-css';
    style.textContent = '.visit-map-mascot { position: absolute; width: 0; height: 0; }';
    document.head.appendChild(style);
  });

  it('rend la mascotte sans cadre blanc (classes visit-map-mascot)', () => {
    const { container } = render(<GLBoardMascot {...baseProps} />);
    const root = container.querySelector('[data-gl-board-mascot]');
    expect(root).toBeTruthy();
    expect(root.className).toMatch(/visit-map-mascot/);
    expect(root.className).toMatch(/visit-map-mascot--walking/);
    expect(root.className).not.toMatch(/gl-board-team/);
    expect(container.querySelector('.visit-map-mascot-inner')).toBeTruthy();
    expect(container.querySelector('.visit-map-mascot-rive-shell')).toBeTruthy();
    expect(container.querySelector('.gl-mascot-svg')).toBeTruthy();
    expect(window.getComputedStyle(root).position).toBe('absolute');
  });

  it('sélectionne l’équipe au clic sur la mascotte quand selectable', () => {
    const onSelect = vi.fn();
    render(<GLBoardMascot {...baseProps} selectable isSelected onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sélectionner Équipe A' }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});

// Lot ecrans-9 : en « Tenir », table de jeu allumée, l'équipe est une figurine sur socle.
describe('GLBoardMascot — figurine (`figurine`)', () => {
  const equipe = { ...team, titre: 'Gardiennes du gué', color: '#65a30d' };

  test('socle et fanion au nom de l’équipe ; plus de pilule de titre ni de voile', () => {
    const { container } = render(
      <GLBoardMascot {...baseProps} team={equipe} figurine nomme voileLabel="voile à 3 cases" />,
    );
    expect(screen.getByTestId('gl-board-mascot-socle')).toBeTruthy();
    const fanion = screen.getByTestId('gl-board-mascot-fanion');
    // DEC-128 : « Équipe » en tête ne se répète pas sur le fanion ; le nom entier au survol.
    expect(fanion.textContent).toBe('A');
    expect(fanion.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('[data-gl-board-mascot]').getAttribute('title')).toBe(
      'Équipe A',
    );
    expect(fanion.querySelector('.gl-fanion').style.getPropertyValue('--gl-fanion-fond')).toBe(
      '#65a30d',
    );
    expect(screen.queryByTestId('gl-board-mascot-titre')).toBeNull();
    expect(screen.queryByTestId('gl-board-mascot-voile')).toBeNull();
    expect(container.textContent).not.toMatch(/voile/);
    expect(container.textContent).not.toMatch(/Gardiennes/);
    expect(container.querySelector('.gl-board-mascot--figurine')).not.toBeNull();
  });

  test('sous le voile : le fanion pâlit, aucun mot à l’écran, l’étiquette reste accessible', () => {
    const { container } = render(
      <GLBoardMascot
        {...baseProps}
        team={equipe}
        figurine
        sousVoile
        voileLabel="sous le voile"
        selectable
        onSelect={() => {}}
      />,
    );
    const fanion = screen.getByTestId('gl-board-mascot-fanion');
    expect(fanion.classList.contains('gl-board-mascot__fanion--voile')).toBe(true);
    expect(fanion.dataset.sousVoile).toBe('true');
    expect(container.textContent).not.toMatch(/sous le voile/);
    expect(
      screen.getByRole('button', {
        name: 'Sélectionner Équipe A, Gardiennes du gué, sous le voile',
      }),
    ).toBeTruthy();
  });

  test('DEC-128 : sans « Équipe » ni « Equipe » en tête ; coupé à la fin seulement s’il dépasse', () => {
    expect(nomDuFanion('Equipe Gnomes 189')).toBe('Gnomes 189');
    expect(nomDuFanion('Équipe Licornes 787')).toBe('Licornes 787');
    expect(nomDuFanion('équipe  Gnomes 45')).toBe('Gnomes 45');
    // Deux équipes du même peuple ne portent plus le même fanion.
    expect(nomDuFanion('Equipe Gnomes 189')).not.toBe(nomDuFanion('Equipe Gnomes 45'));
    // Un mot qui commence par « Équipe » sans espace, ou le seul mot « Équipe », reste entier.
    expect(nomDuFanion('Équipeurs')).toBe('Équipeurs');
    expect(nomDuFanion('Équipe')).toBe('Équipe');
    expect(nomDuFanion('Equipe Licornes du grand gué')).toBe('Licornes du…');
  });

  test('DEC-195 : sans `nomme`, un petit fanion sans mot ; pointe des Gnomes, queue des Licornes', () => {
    const { rerender } = render(<GLBoardMascot {...baseProps} team={equipe} figurine />);
    const tissu = () => screen.getByTestId('gl-board-mascot-fanion').querySelector('.gl-fanion');
    expect(tissu().textContent).toBe('');
    expect(tissu()).toHaveClass('gl-fanion--pointe');
    expect(tissu()).not.toHaveClass('gl-board-mascot__tissu--nom');
    rerender(<GLBoardMascot {...baseProps} team={{ ...equipe, type: 'unicorn' }} figurine nomme />);
    expect(tissu().textContent).toBe('A');
    expect(tissu()).toHaveClass('gl-fanion--fendu', 'gl-board-mascot__tissu--nom');
  });

  test('un nom de 20 caractères est coupé à 12, avec « … »', () => {
    expect(nomDuFanion('Les Gardiens du Gué!')).toHaveLength(12);
    expect(nomDuFanion('Les Gardiens du Gué!')).toBe('Les Gardien…');
    expect(nomDuFanion('Les Racines')).toBe('Les Racines');
    render(
      <GLBoardMascot
        {...baseProps}
        team={{ ...equipe, name: 'Les Gardiens du Gué!' }}
        figurine
        nomme
      />,
    );
    expect(screen.getByTestId('gl-board-mascot-fanion').textContent).toBe('Les Gardien…');
  });

  test('contraste AA du fanion : encre foncée sur couleur claire, claire sur couleur foncée', () => {
    const clair = couleursDuFanion('#fde047');
    expect(clair.encre).toBe('#000000');
    expect(contraste(clair.fond, clair.encre)).toBeGreaterThanOrEqual(4.5);
    const fonce = couleursDuFanion('#1e3a8a');
    expect(fonce.encre).toBe('#ffffff');
    expect(contraste(fonce.fond, fonce.encre)).toBeGreaterThanOrEqual(4.5);
    // Toute couleur, même un gris moyen : l'une des deux encres passe l'AA.
    for (const c of ['#777777', '#808080', '#22c55e', '#7c3aed', '#ef4444', '#0ea5e9']) {
      const { fond, encre } = couleursDuFanion(c);
      expect(contraste(fond, encre)).toBeGreaterThanOrEqual(4.5);
    }
    // Liseré (`DEC-195`) : brun sur un tissu clair, crème sur un tissu foncé.
    const { creme, brun } = FANION_LISERES;
    expect(PALETTE_DES_FANIONS.map((c) => couleursDuFanion(c).lisere)).toEqual([
      creme,
      brun,
      creme,
      brun,
      brun,
      creme,
    ]);
    // Couleur absente ou illisible : la couleur des épingles.
    expect(couleursDuFanion(null).fond).toBe('#22c55e');
  });

  test('la mascotte se retourne : le fanion reste lisible ; taille minimale posée', () => {
    const { container } = render(
      <GLBoardMascot
        {...baseProps}
        team={equipe}
        figurine
        motion={{ faceRight: false }}
        tailleMinPx={63.4}
      />,
    );
    expect(
      screen.getByTestId('gl-board-mascot-fanion').style.getPropertyValue('--gl-fanion-sens'),
    ).toBe('-1');
    const racine = container.querySelector('[data-gl-board-mascot]');
    expect(racine.style.getPropertyValue('--gl-figurine-min')).toBe('63px');
    // Fanion : à l'échelle au-delà de 930 px de plateau, jamais plus petit.
    expect(racine.style.getPropertyValue('--gl-fanion-k')).toBe('1.00');
  });

  test('hors « Tenir » ou interrupteur coupé : les pilules d’aujourd’hui', () => {
    render(<GLBoardMascot {...baseProps} team={equipe} voileLabel="sous le voile" />);
    expect(screen.getByTestId('gl-board-mascot-titre').textContent).toBe('Gardiennes du gué');
    expect(screen.getByTestId('gl-board-mascot-voile').textContent).toBe('sous le voile');
    expect(screen.queryByTestId('gl-board-mascot-fanion')).toBeNull();
    expect(screen.queryByTestId('gl-board-mascot-socle')).toBeNull();
  });
});
