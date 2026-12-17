import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  GLVoileLayer,
  VOILE_ANNEAU,
  VOILE_BRUME,
  VOILE_GLISSEMENT_MS,
  VOILE_IMAGE_DEFAUT,
  VOILE_LISERE,
  VOILE_TRAIT,
  partRecouverte,
  repereVoile,
} from '../../src/gl/components/tenir/GLVoileLayer.jsx';

/**
 * Le voile pâlit et efface la peinture (lot ecrans-9 ; rendu A « effacement », `DEC-140`, lot
 * voile-1) : une seconde couche de l'image du plateau, floutée, grise et éclaircie, et une brume
 * crème, révélées par un masque sur le chemin recouvert, dans un repère au rapport de l'image ;
 * un liseré de fils dorés dessous, un anneau doré au front. Jamais une forme, jamais une teinte
 * sombre, jamais un mot de plus.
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
const reste = (container, classe = '.gl-voile-masque-chemin') =>
  Number(container.querySelector(classe).style.getPropertyValue('--gl-voile-reste'));
const cible = (el, attr) => el.getAttribute(attr).match(/url\(#(.+)\)/)[1];
const SOMBRE = /#(?:[0-5][0-9a-f]){3}\b|black|#000/i;

describe('GLVoileLayer — table de jeu : le voile pâlit et efface la peinture', () => {
  test('position −1 : rien', () => {
    const { container } = render(voile({ position: -1 }));
    expect(container.innerHTML).toBe('');
  });

  test('repère non déformé : le rapport de l’image (1376 × 768 par défaut), cases converties', () => {
    const { container } = render(voile());
    const layer = screen.getByRole('img', { name: 'le voile' });
    expect(layer).toHaveAttribute('data-position', '1');
    expect(layer).toHaveAttribute('data-mode', 'palir');
    expect(layer).toHaveAttribute('viewBox', '0 0 1376 768');
    const masque = container.querySelector('mask');
    const chemin = masque.querySelector('.gl-voile-masque-chemin');
    // x en % de 1376, y en % de 768.
    expect(chemin).toHaveAttribute('points', '137.6,384 412.8,384 688,384 963.2,384');
    // Trait de 20 unités de la largeur : 275,2 px, le même dans les deux directions.
    expect(VOILE_TRAIT).toBe(20);
    expect(chemin).toHaveAttribute('stroke-width', '275.2');
    expect(chemin).toHaveAttribute('pathLength', '100');
    expect(reste(container)).toBeCloseTo(66.667, 2);
    // La case de départ est toujours sous le voile dès qu'il est sur le plateau.
    const depart = masque.querySelector('.gl-voile-masque-case');
    expect(depart).toHaveAttribute('cx', '137.6');
    expect(depart).toHaveAttribute('cy', '384');
    expect(depart).toHaveAttribute('r', '137.6');
  });

  test('une image d’un autre format : le repère suit son rapport, les valeurs suivent sa largeur', () => {
    const { container } = render(voile({ imageTaille: { largeur: 1600, hauteur: 1000 } }));
    const layer = screen.getByRole('img', { name: 'le voile' });
    expect(layer).toHaveAttribute('viewBox', '0 0 1600 1000');
    expect(container.querySelector('.gl-voile-masque-chemin')).toHaveAttribute(
      'stroke-width',
      '320',
    );
    expect(container.querySelector('image.gl-voile-palir')).toHaveAttribute('width', '1600');
    expect(container.querySelector('image.gl-voile-palir')).toHaveAttribute('height', '1000');
    const k = 1600 / 1376;
    expect(Number(container.querySelector('.gl-voile-anneau-trait').getAttribute('r'))).toBeCloseTo(
      44 * k,
      2,
    );
  });

  test('couche pâlie : la même image, floutée, toute grise, éclaircie (pente 0,62, décalage 0,34)', () => {
    const { container } = render(voile());
    const image = container.querySelector('image.gl-voile-palir');
    expect(image).toHaveAttribute('href', IMAGE);
    expect(image).toHaveAttribute('preserveAspectRatio', 'none');
    expect(image).toHaveAttribute('width', '1376');
    expect(image).toHaveAttribute('height', '768');
    const filtre = container.querySelector(`filter[id="${cible(image, 'filter')}"]`);
    const etapes = [...filtre.children].map((e) => e.tagName.toLowerCase());
    expect(etapes).toEqual(['fegaussianblur', 'fecolormatrix', 'fecomponenttransfer']);
    expect(filtre.querySelector('feGaussianBlur')).toHaveAttribute('stdDeviation', '4');
    const gris = filtre.querySelector('feColorMatrix');
    expect(gris).toHaveAttribute('type', 'saturate');
    expect(gris).toHaveAttribute('values', '0');
    for (const canal of ['feFuncR', 'feFuncG', 'feFuncB']) {
      const f = filtre.querySelector(canal);
      expect(f).toHaveAttribute('type', 'linear');
      expect(f).toHaveAttribute('slope', '0.62');
      expect(f).toHaveAttribute('intercept', '0.34');
    }
    // Le blanc reste blanc à peu près (0,96), le noir est relevé à 0,34 : jamais assombrir.
    expect(0.62 * 1 + 0.34).toBeGreaterThan(0.95);
    expect(container.querySelector(`mask[id="${cible(image, 'mask')}"]`)).not.toBeNull();
    // Bord du masque fibreux et flou.
    const bord = container.querySelector(
      `filter[id="${cible(container.querySelector('mask g[filter]'), 'filter')}"]`,
    );
    expect(bord.querySelector('feTurbulence')).not.toBeNull();
    expect(bord.querySelector('feDisplacementMap')).not.toBeNull();
    expect(bord.querySelector('feGaussianBlur')).not.toBeNull();
  });

  test('brume crème à 30 % et liseré de fils dorés, sous le même chemin, sous la couche pâlie', () => {
    const { container } = render(voile());
    const svg = container.querySelector('svg');
    const image = svg.querySelector('image.gl-voile-palir');
    const brume = svg.querySelector('rect.gl-voile-brume');
    expect(brume).toHaveAttribute('fill', VOILE_BRUME.couleur);
    expect(VOILE_BRUME.couleur).toBe('#f6efe0');
    expect(brume).toHaveAttribute('fill-opacity', '0.3');
    expect(brume.getAttribute('mask')).toBe(image.getAttribute('mask'));
    const lisere = svg.querySelector('.gl-voile-lisere');
    const filsId = cible(lisere, 'filter');
    const fils = svg.querySelector(`filter[id="${filsId}"]`);
    expect(fils.querySelector('feTurbulence')).not.toBeNull();
    expect(fils.querySelector('feGaussianBlur')).toHaveAttribute('stdDeviation', '3');
    const chemin = lisere.querySelector('.gl-voile-lisere-chemin');
    expect(chemin).toHaveAttribute('stroke', VOILE_LISERE.couleur);
    expect(VOILE_LISERE.couleur).toBe('#d4a93a');
    expect(chemin).toHaveAttribute('points', '137.6,384 412.8,384 688,384 963.2,384');
    // Trait élargi de 16 px.
    expect(chemin).toHaveAttribute('stroke-width', '291.2');
    expect(reste(container, '.gl-voile-lisere-chemin')).toBeCloseTo(66.667, 2);
    expect(lisere.querySelector('.gl-voile-lisere-case')).toHaveAttribute('r', '145.6');
    // Ordre de dessin : liseré, puis couche pâlie, puis brume, puis anneau.
    const ordre = [...svg.children].map((e) => e.getAttribute('class')).filter(Boolean);
    expect(ordre).toEqual([
      'gl-voile-lisere',
      'gl-voile-palir',
      'gl-voile-brume',
      'gl-voile-anneau-fils',
    ]);
  });

  test('anneau doré en pointillé autour de la case du voile, fibreux ; plus de fils au front', () => {
    const { container } = render(voile());
    const anneau = container.querySelector('.gl-voile-anneau');
    expect(anneau.style.getPropertyValue('--gl-voile-x')).toBe('412.8');
    expect(anneau.style.getPropertyValue('--gl-voile-y')).toBe('384');
    const trait = anneau.querySelector('.gl-voile-anneau-trait');
    expect(trait).toHaveAttribute('stroke', VOILE_ANNEAU.couleur);
    expect(VOILE_ANNEAU.couleur).toBe('#c9a227');
    expect(trait).toHaveAttribute('r', '44');
    expect(trait).toHaveAttribute('stroke-width', '6');
    expect(trait).toHaveAttribute('stroke-dasharray', '14 9');
    expect(trait).toHaveAttribute('fill', 'none');
    expect(container.querySelector('.gl-voile-anneau-fils')).toHaveAttribute('filter');
    expect(container.querySelector('.gl-voile-fils, .gl-voile-fil')).toBeNull();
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

  test('aucune couleur sombre, aucune icône ; le masque ne fait que révéler', () => {
    const { container } = render(voile());
    // Pas d'image hors de la peinture du plateau (l'icône du voile n'accompagne que des mots).
    expect(container.querySelectorAll('image')).toHaveLength(1);
    expect(container.querySelector('img')).toBeNull();
    // Dans le masque, du blanc seulement : il révèle, il n'assombrit pas.
    const remplis = [...container.querySelectorAll('mask [fill], mask [stroke]')].flatMap((n) =>
      [n.getAttribute('fill'), n.getAttribute('stroke')].filter((v) => v && v !== 'none'),
    );
    expect(new Set(remplis)).toEqual(new Set(['white']));
    // Hors du masque : de l'or et de la crème, jamais une teinte sombre.
    const couleurs = [
      ...container.querySelectorAll(
        'svg > *:not(defs) [fill], svg > *:not(defs) [stroke], svg > [fill]',
      ),
    ]
      .flatMap((n) => [n.getAttribute('fill'), n.getAttribute('stroke')])
      .filter((v) => v && v !== 'none');
    expect(couleurs.length).toBeGreaterThan(0);
    for (const c of couleurs) expect(c).not.toMatch(SOMBRE);
  });

  test('pions hors du masque : le calque ne contient que la peinture, l’or et la brume', () => {
    const { container } = render(voile());
    // Les pions, fanions, empreintes et contours sont des calques frères, posés au-dessus :
    // rien d'eux n'est dans le voile.
    expect(
      container.querySelector(
        '.gl-board-marker, .gl-board-mascot, .gl-chasse-layer, [data-team-id]',
      ),
    ).toBeNull();
    const masque = container.querySelector('mask');
    expect(masque.querySelectorAll('image, foreignObject, use')).toHaveLength(0);
  });

  test('une page pâlie garde son cercle (rayon 6 unités de la largeur), avec le même rendu', () => {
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
    // Centre public en fraction de l'image : 0,4 × 1376 et 0,3 × 768 ; rayon 6 % de 1376.
    expect(palies[0]).toHaveAttribute('cx', '550.4');
    expect(palies[0]).toHaveAttribute('cy', '230.4');
    expect(palies[0]).toHaveAttribute('r', '82.56');
    // Le liseré l'entoure aussi, plus large de 16 px (rayon + 8).
    const lisere = container.querySelectorAll('.gl-voile-lisere .gl-voile-lisere-page');
    expect(lisere).toHaveLength(1);
    expect(lisere[0]).toHaveAttribute('cx', '550.4');
    expect(lisere[0]).toHaveAttribute('r', '90.56');
  });

  test('le voile avance : bande, liseré et anneau glissent ensemble (transitions CSS)', () => {
    const { container, rerender } = render(voile({ position: 1 }));
    const anneauX = () =>
      container.querySelector('.gl-voile-anneau').style.getPropertyValue('--gl-voile-x');
    expect(reste(container)).toBeCloseTo(66.667, 2);
    expect(anneauX()).toBe('412.8');
    rerender(voile({ position: 2 }));
    expect(reste(container)).toBeCloseTo(33.333, 2);
    expect(reste(container, '.gl-voile-lisere-chemin')).toBeCloseTo(33.333, 2);
    expect(anneauX()).toBe('688');
    rerender(voile({ position: 3 }));
    expect(reste(container)).toBe(0);
    expect(reste(container, '.gl-voile-lisere-chemin')).toBe(0);
    expect(anneauX()).toBe('963.2');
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

  test('partRecouverte : les longueurs se mesurent dans le repère au rapport de l’image', () => {
    const coude = [
      { x_pct: 0, y_pct: 0 },
      { x_pct: 30, y_pct: 0 },
      { x_pct: 30, y_pct: 30 },
    ];
    // Repère carré : deux segments égaux. Image deux fois plus large que haute : l'horizontal
    // compte double.
    expect(partRecouverte(coude, 1)).toBeCloseTo(50, 5);
    expect(partRecouverte(coude, 1, 2)).toBeCloseTo((60 / 90) * 100, 5);
  });

  test('repereVoile : 1376 × 768 par défaut, sinon la taille donnée ; échelle et unité', () => {
    expect(VOILE_IMAGE_DEFAUT).toEqual({ largeur: 1376, hauteur: 768 });
    expect(repereVoile(null)).toEqual({ largeur: 1376, hauteur: 768, echelle: 1, unite: 13.76 });
    expect(repereVoile({ largeur: 0, hauteur: 5 })).toMatchObject({ largeur: 1376, hauteur: 768 });
    const r = repereVoile({ largeur: 2752, hauteur: 1536 });
    expect(r).toEqual({ largeur: 2752, hauteur: 1536, echelle: 2, unite: 27.52 });
  });
});
