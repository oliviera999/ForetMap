// @vitest-environment jsdom
import { describe, it, test, expect, beforeAll, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { GLBoardMascot } from '../../src/gl/components/GLBoardMascot.jsx';
import {
  FANION_LISERES,
  composerLeNom,
  contraste,
  coteDuFanion,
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
    expect(nomDuFanion('Equipe Licornes du grand gué')).toBe('Licornes du grand gué');
    expect(nomDuFanion('Les Gardiennes du très grand gué de la forêt')).toBe(
      'Les Gardiennes du très grand gu…',
    );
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

  test('un nom de 23 caractères se lit en entier ; deux lignes sur un petit plateau', () => {
    const nom = 'Les Lanternes de mousse';
    // Tablette : une ligne à 13 px. Téléphone : deux lignes, corps réduit.
    expect(composerLeNom(nom, { place: 500, plateau: 764 })).toEqual({ lignes: [nom], corps: 13 });
    expect(composerLeNom(nom, { place: 250, plateau: 376 })).toEqual({
      lignes: ['Les Lanternes', 'de mousse'],
      corps: 11,
    });
    // Rien ne tient : chaque ligne est coupée, avec « … ».
    const serre = composerLeNom(nom, { place: 50, plateau: 376 });
    expect(serre.lignes[0]).toMatch(/^Les.*…$/);
    render(
      <GLBoardMascot
        {...baseProps}
        team={{ ...equipe, name: nom }}
        position={{ xp: 14, yp: 50 }}
        largeurPx={34}
        plateau={{ largeur: 376, hauteur: 213 }}
        figurine
        nomme
      />,
    );
    const fanion = screen.getByTestId('gl-board-mascot-fanion');
    expect(fanion.textContent).toBe(nom);
    expect(fanion.querySelectorAll('.gl-board-mascot__ligne')).toHaveLength(2);
  });

  test('le fanion reste dans l’image : vers la gauche à droite du plateau, hampe courte en haut', () => {
    expect(coteDuFanion(20)).toBe('droite');
    expect(coteDuFanion(90)).toBe('gauche');
    const { container } = render(
      <GLBoardMascot
        {...baseProps}
        team={equipe}
        position={{ xp: 90, yp: 15 }}
        largeurPx={64}
        plateau={{ largeur: 764, hauteur: 430 }}
        figurine
        nomme
      />,
    );
    expect(container.querySelector('.gl-fanion')).toHaveClass('gl-fanion--gauche');
    // Pied à 64,5 px du haut, descendu de 33 px (l'équipe nommée est plus grande) : la hampe, plus
    // longue d'ordinaire, s'arrête sous la bordure peinte (34,4 px).
    expect(
      parseFloat(
        screen.getByTestId('gl-board-mascot-fanion').style.getPropertyValue('--gl-fanion-h'),
      ),
    ).toBeLessThanOrEqual(64);
  });

  test('au départ, les petits fanions flottent vers l’extérieur du groupe', () => {
    const rendu = (x) => {
      const { container, unmount } = render(
        <GLBoardMascot
          {...baseProps}
          team={equipe}
          largeurPx={64}
          plateau={{ largeur: 764, hauteur: 430 }}
          eventail={{ x, y: 0, rang: 1 }}
          figurine
        />,
      );
      const gauche = container.querySelector('.gl-fanion').classList.contains('gl-fanion--gauche');
      unmount();
      return gauche;
    };
    expect(rendu(-0.38)).toBe(true);
    expect(rendu(0.38)).toBe(false);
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

  test('la mascotte se retourne : le fanion reste lisible ; taille du pion posée', () => {
    const { container } = render(
      <GLBoardMascot
        {...baseProps}
        team={equipe}
        figurine
        motion={{ faceRight: false }}
        largeurPx={63.4}
      />,
    );
    expect(
      screen.getByTestId('gl-board-mascot-fanion').style.getPropertyValue('--gl-fanion-sens'),
    ).toBe('-1');
    const racine = container.querySelector('[data-gl-board-mascot]');
    expect(racine.style.getPropertyValue('--gl-pion-l')).toBe('63px');
    // Fanion : à l'échelle au-delà de 930 px de plateau, jamais plus petit.
    expect(racine.style.getPropertyValue('--gl-fanion-k')).toBe('1.00');
  });

  test('debout sur sa case en marche comme à l’arrivée ; l’équipe nommée un peu plus grande', () => {
    const pion = (props) => {
      const { container, unmount } = render(
        <GLBoardMascot {...baseProps} team={equipe} largeurPx={60} {...props} />,
      );
      const racine = container.querySelector('[data-gl-board-mascot]');
      const lu = {
        ancre: container.querySelector('.visit-map-mascot-inner').style.transform,
        largeur: racine.style.getPropertyValue('--gl-pion-l'),
        fanion: racine.style.getPropertyValue('--gl-fanion-k'),
      };
      unmount();
      return lu;
    };
    const marche = pion({ figurine: true });
    const arret = pion({ figurine: true, motion: { snapCenter: true } });
    expect(arret.ancre).toBe(marche.ancre);
    expect(arret.ancre).toContain('-100%');
    expect(marche.largeur).toBe('60px');
    expect(pion({ figurine: true, nomme: true })).toMatchObject({
      largeur: '69px',
      fanion: '1.00',
    });
    // Hors « Tenir » : centrée sur le repère à l'arrivée, comme avant.
    expect(pion({ motion: { snapCenter: true } }).ancre).toContain('-50%, -50%');
  });

  test('le nom monte au-dessus d’une équipe voisine, et ne change de côté que s’il tient entier', () => {
    const hampe = (props) => {
      const { unmount } = render(
        <GLBoardMascot
          {...baseProps}
          team={{ ...equipe, name: 'Les Lanternes de mousse' }}
          figurine
          nomme
          position={{ xp: 13, yp: 85 }}
          largeurPx={38}
          plateau={{ largeur: 376, hauteur: 210 }}
          {...props}
        />,
      );
      const fanion = screen.getByTestId('gl-board-mascot-fanion');
      const lu = {
        h: parseInt(fanion.style.getPropertyValue('--gl-fanion-h'), 10),
        gauche: fanion.classList.contains('gl-board-mascot__fanion--gauche'),
        nom: fanion.textContent,
      };
      unmount();
      return lu;
    };
    const seul = hampe({ voisins: [] });
    const entoure = hampe({ voisins: [{ xp: 26, yp: 74, eventail: null }] });
    expect(entoure.h).toBeGreaterThan(seul.h);
    // À gauche, il n'y a pas la place du nom.
    expect(entoure.gauche).toBe(false);
    expect(entoure.nom).toBe('Les Lanternes de mousse');
  });

  test('hors « Tenir » ou interrupteur coupé : les pilules d’aujourd’hui', () => {
    render(<GLBoardMascot {...baseProps} team={equipe} voileLabel="sous le voile" />);
    expect(screen.getByTestId('gl-board-mascot-titre').textContent).toBe('Gardiennes du gué');
    expect(screen.getByTestId('gl-board-mascot-voile').textContent).toBe('sous le voile');
    expect(screen.queryByTestId('gl-board-mascot-fanion')).toBeNull();
    expect(screen.queryByTestId('gl-board-mascot-socle')).toBeNull();
  });
});
