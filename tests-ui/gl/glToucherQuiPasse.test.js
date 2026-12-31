import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { neTouchePasLaSuite } from '../../src/gl/utils/glToucherQuiPasse.js';

describe('neTouchePasLaSuite — le toucher qui passe une scène', () => {
  let carte;
  let fermer;
  let surFermer;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<section><p>Énoncé</p><button>Fermer</button></section>';
    carte = document.querySelector('section');
    fermer = document.querySelector('button');
    surFermer = vi.fn();
    fermer.addEventListener('click', surFermer);
    window.addEventListener('pointerdown', neTouchePasLaSuite, { once: true });
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  test('ne presse pas le bouton découvert sous le doigt ; le toucher suivant, si', () => {
    fireEvent.pointerDown(carte);
    fireEvent.pointerUp(fermer);
    fireEvent.click(fermer, { detail: 1 });
    expect(surFermer).not.toHaveBeenCalled();
    fireEvent.pointerDown(fermer);
    fireEvent.pointerUp(fermer);
    fireEvent.click(fermer, { detail: 1 });
    expect(surFermer).toHaveBeenCalledTimes(1);
  });

  test('un bouton déjà visible (celui du prof) marche du premier coup', () => {
    fireEvent.pointerDown(fermer);
    fireEvent.pointerUp(fermer);
    fireEvent.click(fermer, { detail: 1 });
    expect(surFermer).toHaveBeenCalledTimes(1);
  });

  test('un clic du clavier ou d’une aide technique passe toujours', () => {
    fireEvent.pointerDown(carte);
    fireEvent.click(fermer, { detail: 0 });
    expect(surFermer).toHaveBeenCalledTimes(1);
  });

  test('un toucher sans clic ne retient rien ensuite', () => {
    fireEvent.pointerDown(carte);
    fireEvent.pointerUp(carte);
    vi.advanceTimersByTime(600);
    fireEvent.click(fermer, { detail: 1 });
    expect(surFermer).toHaveBeenCalledTimes(1);
  });
});
