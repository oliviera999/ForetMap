import { describe, test, expect, vi, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GLLanterne,
  GLRefletDore,
  LANTERNE_HALO,
  LANTERNE_OMBRE,
  LANTERNE_POSEE_MS,
  REFLET_MS,
} from '../../src/gl/components/tenir/GLLanterne.jsx';

const css = readFileSync(join(process.cwd(), 'src/gl/styles/gl-tenir.css'), 'utf8');

/** Le cadre du plateau (cible des mouvements du pointeur) et la boîte mesurée du calque. */
function monter(props = {}) {
  const cible = document.createElement('div');
  document.body.appendChild(cible);
  const cibleRef = { current: cible };
  const vue = render(<GLLanterne cibleRef={cibleRef} {...props} />);
  const lanterne = () => screen.queryByTestId('gl-lanterne');
  const mesurer = () => {
    const el = lanterne();
    if (el) {
      el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 400, height: 300 });
    }
  };
  mesurer();
  const pointer = (type, clientX, clientY, pointerType = 'touch') => {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { clientX, clientY, pointerType });
    act(() => {
      cible.dispatchEvent(event);
    });
  };
  return { ...vue, cible, cibleRef, lanterne, mesurer, pointer };
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('GLLanterne — la lanterne de la fouille (lot ecrans-10)', () => {
  test('montée seulement quand la fouille (ou la sonde) est armée', () => {
    const { lanterne, rerender, cibleRef } = monter({ actif: false });
    expect(lanterne()).toBeNull();
    rerender(<GLLanterne cibleRef={cibleRef} actif />);
    expect(lanterne()).not.toBeNull();
    expect(lanterne()).toHaveAttribute('aria-hidden', 'true');
    expect(lanterne()).toHaveAttribute('data-halo', 'false');
    rerender(<GLLanterne cibleRef={cibleRef} actif={false} />);
    expect(lanterne()).toBeNull();
  });

  test('le calque ne prend aucun toucher : le clic passe au plateau', () => {
    expect(css).toMatch(/\.gl-lanterne \{[^}]*pointer-events: none;/);
    expect(css).toMatch(/\.gl-lanterne \{[^}]*background: var\(--gl-lanterne-ombre\);/);
    const { lanterne } = monter({ actif: true });
    expect(lanterne().style.getPropertyValue('--gl-lanterne-ombre')).toBe(LANTERNE_OMBRE);
    expect(lanterne().style.getPropertyValue('--gl-lanterne-halo')).toBe(LANTERNE_HALO);
    expect(LANTERNE_OMBRE).toBe('rgba(10, 8, 5, 0.28)');
    expect(LANTERNE_HALO).toBe('rgba(255, 214, 140, 0.18)');
  });

  test('le halo suit le pointeur ; au toucher, il naît au contact ; rayon 9 % de la largeur', () => {
    const { lanterne, pointer } = monter({ actif: true });
    pointer('pointerdown', 200, 125);
    expect(lanterne()).toHaveAttribute('data-halo', 'true');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-x')).toBe('25%');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-y')).toBe('25%');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-r')).toBe('36px');
    pointer('pointermove', 400, 200, 'mouse');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-x')).toBe('75%');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-y')).toBe('50%');
    // Une souris qui sort du plateau éteint le halo ; l'ombre reste tant que la fouille est armée.
    pointer('pointerleave', 0, 0, 'mouse');
    expect(lanterne()).toHaveAttribute('data-halo', 'false');
  });

  test('après le toucher qui fouille, elle reste posée une seconde là où on a touché', () => {
    vi.useFakeTimers();
    const { lanterne, rerender, cibleRef } = monter({ actif: true });
    rerender(<GLLanterne cibleRef={cibleRef} actif posee={{ x: 40, y: 60, cle: 1 }} />);
    // La fouille partie, le plateau n'attend plus de toucher : la lanterne reste quand même.
    rerender(<GLLanterne cibleRef={cibleRef} actif={false} posee={{ x: 40, y: 60, cle: 1 }} />);
    expect(lanterne()).toHaveAttribute('data-posee', 'true');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-x')).toBe('40%');
    expect(lanterne().style.getPropertyValue('--gl-lanterne-y')).toBe('60%');
    act(() => {
      vi.advanceTimersByTime(LANTERNE_POSEE_MS - 10);
    });
    expect(lanterne()).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(lanterne()).toBeNull();
  });
});

describe('GLRefletDore — le reflet de la fouille armée', () => {
  test('passe une fois, 0,8 s, puis s’efface ; rien en mouvement réduit', () => {
    vi.useFakeTimers();
    const { rerender } = render(<GLRefletDore actif />);
    expect(screen.getByTestId('gl-reflet-dore')).toHaveAttribute('aria-hidden', 'true');
    act(() => {
      vi.advanceTimersByTime(REFLET_MS + 10);
    });
    expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
    rerender(<GLRefletDore actif />);
    expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
    rerender(<GLRefletDore actif={false} />);
    rerender(<GLRefletDore actif prefersReducedMotion />);
    expect(screen.queryByTestId('gl-reflet-dore')).toBeNull();
    expect(css).toMatch(/animation: gl-reflet-dore 0\.8s/);
  });
});
