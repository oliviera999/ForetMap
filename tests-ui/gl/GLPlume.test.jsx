import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GLPlume,
  PLUME_IMAGES,
  PLUME_OR,
  eventailDesPlumes,
} from '../../src/gl/components/tenir/GLPlume.jsx';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const css = readFileSync(join(process.cwd(), 'src/gl/styles/gl-tenir.css'), 'utf8');

const plume = (props) => {
  render(<GLPlume x={40} y={60} couleur="#3366cc" {...props} />);
  return screen.getByTestId('gl-plume');
};

describe('GLPlume — une plume de l’oiseau par fouille (lot ecrans-10)', () => {
  test('une posture par verdict, et le mot du verdict en titre', () => {
    const cas = [
      ['froid', 'couchee', '90deg', 'froid'],
      ['tiede', 'penchee', '35deg', 'tiède'],
      ['chaud', 'droite', '0deg', 'chaud'],
      ['zone', 'doree', '0deg', 'une page'],
      ['deja_trouvee', 'couchee', '90deg', 'déjà trouvée'],
    ];
    for (const [verdict, posture, angle, titre] of cas) {
      const el = plume({ verdict });
      expect(el).toHaveAttribute('data-verdict', verdict);
      expect(el).toHaveAttribute('data-posture', posture);
      expect(el.style.getPropertyValue('--gl-plume-angle')).toBe(angle);
      expect(el.querySelector('title').textContent).toBe(titre);
      expect(findForbiddenString(el.textContent)).toBeNull();
      el.parentElement.remove();
    }
  });

  test('froid et déjà trouvée : pâle (gris ardoise, opacité 0,6) ; chaud : pointe dorée ; une page : dorée, un éclat', () => {
    expect(plume({ verdict: 'froid' })).toHaveClass('gl-plume--pale');
    document.body.innerHTML = '';
    expect(plume({ verdict: 'deja_trouvee' })).toHaveClass('gl-plume--pale');
    document.body.innerHTML = '';
    const chaud = plume({ verdict: 'chaud' });
    expect(chaud.querySelector('.gl-plume__pointe')).not.toBeNull();
    expect(chaud).not.toHaveClass('gl-plume--pale');
    document.body.innerHTML = '';
    const page = plume({ verdict: 'zone' });
    expect(page).toHaveClass('gl-plume--doree');
    expect(page.querySelector('.gl-plume__eclat')).not.toBeNull();
    expect(page.style.getPropertyValue('--gl-plume-or')).toBe(PLUME_OR);
    expect(css).toMatch(/\.gl-plume--pale \{\s*opacity: 0\.6;/);
    expect(css).toMatch(/animation: gl-plume-eclat 0\.9s ease-out 1;/);
  });

  test('le ruban noué au pied prend la couleur de l’équipe ; le pied est au point touché', () => {
    const el = plume({ verdict: 'tiede', teamId: 7 });
    expect(el.style.getPropertyValue('--gl-team-color')).toBe('#3366cc');
    expect(el.style.getPropertyValue('--gl-plume-x')).toBe('40%');
    expect(el.style.getPropertyValue('--gl-plume-y')).toBe('60%');
    expect(el).toHaveAttribute('data-team-id', '7');
    expect(el.querySelector('.gl-plume__ruban')).not.toBeNull();
    expect(css).toMatch(
      /\.gl-plume__ruban,\s*\.gl-plume__noeud \{\s*fill: var\(--gl-team-color\);/,
    );
    // Le pied (bas, milieu) est posé sur le point ; la plume tourne autour de lui.
    expect(css).toMatch(
      /transform: translate\(-50%, -100%\) rotate\(var\(--gl-plume-angle, 0deg\)\);/,
    );
    expect(css).toMatch(/transform-origin: 50% 100%;/);
  });

  test('avec image : la plume peinte, sans rotation (elle porte sa posture) ; sans image : le dessin', () => {
    const peinte = plume({ verdict: 'tiede', image: '/media/plume-tiede.png' });
    expect(peinte).toHaveClass('gl-plume--peinte');
    expect(peinte.querySelector('img')).toHaveAttribute('src', '/media/plume-tiede.png');
    expect(peinte.querySelector('img')).toHaveAttribute('alt', '');
    expect(peinte.querySelector('.gl-plume__barbes')).toBeNull();
    expect(peinte.style.getPropertyValue('--gl-plume-angle')).toBe('0deg');
    expect(peinte.querySelector('title').textContent).toBe('tiède');
    document.body.innerHTML = '';
    const dessinee = plume({ verdict: 'tiede' });
    expect(dessinee.querySelector('img')).toBeNull();
    expect(dessinee.querySelector('.gl-plume__barbes')).not.toBeNull();
    expect(dessinee.querySelector('.gl-plume__rachis')).not.toBeNull();
    expect(PLUME_IMAGES).toMatchObject({
      froid: 'GL_plume_froid',
      tiede: 'GL_plume_tiede',
      chaud: 'GL_plume_chaud',
      zone: 'GL_plume_page',
      deja_trouvee: 'GL_plume_froid',
    });
  });

  test('l’éventail : deux plumes à moins de 1,5 % s’écartent de ± 12°, une plume seule reste droite', () => {
    const ecarts = eventailDesPlumes([
      { id: 1, x: 10, y: 10 },
      { id: 2, x: 11, y: 10.5 },
      { id: 3, x: 50, y: 50 },
    ]);
    expect(ecarts.get('1')).toBe(-12);
    expect(ecarts.get('2')).toBe(12);
    expect(ecarts.get('3')).toBe(0);
    // L'écart s'ajoute à la posture.
    const el = plume({ verdict: 'tiede', eventail: 12 });
    expect(el.style.getPropertyValue('--gl-plume-angle')).toBe('47deg');
  });

  test('sous le voile, la plume pâlit ; reprise par l’oiseau, elle s’envole', () => {
    const el = plume({ verdict: 'chaud', sousVoile: true, envol: true, sonde: true });
    expect(el).toHaveClass('is-sous-voile');
    expect(el).toHaveClass('is-envol');
    expect(el).toHaveAttribute('data-sonde', 'true');
    expect(css).toMatch(
      /\.gl-plume\.is-sous-voile \{\s*filter: grayscale\(0\.85\) brightness\(1\.1\);/,
    );
    expect(css).toMatch(/animation: gl-plume-envol 1s ease-in forwards;/);
  });
});
