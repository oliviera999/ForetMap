import { vi } from 'vitest';

/**
 * jsdom n'a ni l'API Web Animations, ni mise en page : ici, `Element.animate` note ce qu'on lui
 * demande et tout élément mesure 400 px de haut. Rend les animations jouées, et de quoi défaire.
 */
export function brancherLesAnimations({ hauteur = 400 } = {}) {
  const jouees = [];
  const avant = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  Element.prototype.animate = vi.fn(function animate(images, options) {
    const animation = { el: this, images, options, cancel: vi.fn() };
    jouees.push(animation);
    return animation;
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => hauteur,
  });
  return {
    jouees,
    debrancher() {
      delete Element.prototype.animate;
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', avant);
    },
  };
}
