import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const catalog = { mascots: [] };
vi.mock('../../src/gl/context/GLMascotCatalogContext.jsx', () => ({
  useGLMascotCatalog: () => ({ mascots: catalog.mascots, extraCatalogEntries: [] }),
}));

const { GLMascotAvatar, firstMascotPackFrame } =
  await import('../../src/gl/components/GLMascotAvatar.jsx');

const PACK = {
  id: 'srv-licorne-marine',
  label: 'Licorne marine',
  type: 'unicorn',
  renderer: 'sprite_cut',
  spriteCut: {
    pixelated: true,
    stateFrames: {
      walking: { srcs: ['/uploads/p/walk_0.png'], fps: 8 },
      idle: { srcs: ['/uploads/p/idle_0.png', '/uploads/p/idle_1.png'], fps: 8 },
    },
  },
};

describe('GLMascotAvatar', () => {
  beforeEach(() => {
    catalog.mascots = [PACK];
  });

  test('pack publié du catalogue : première image idle', () => {
    const { container } = render(<GLMascotAvatar mascotId={PACK.id} fallbackType="gnome" />);
    const node = container.querySelector('.gl-mascot-avatar');
    expect(node).toHaveAttribute('data-gl-mascot-id', PACK.id);
    expect(node).toHaveAttribute('data-gl-mascot-type', 'unicorn');
    expect(node).toHaveAttribute('data-gl-mascot-render', 'pack');
    expect(screen.getByAltText('Licorne marine')).toHaveAttribute('src', '/uploads/p/idle_0.png');
  });

  test('dessin peint : lissé, sauf si le pack se dit en pixels', () => {
    const { rerender } = render(<GLMascotAvatar mascotId={PACK.id} />);
    expect(screen.getByAltText('Licorne marine').style.imageRendering).toBe('pixelated');
    catalog.mascots = [{ ...PACK, spriteCut: { ...PACK.spriteCut, pixelated: false } }];
    rerender(<GLMascotAvatar mascotId={PACK.id} size={96} />);
    expect(screen.getByAltText('Licorne marine').style.imageRendering).toBe('auto');
  });

  test('hors catalogue (lien de classe, image servie avec l’équipe) : lissé aussi', () => {
    catalog.mascots = [];
    const { container } = render(<GLMascotAvatar mascotId="srv-x" imageSrc="/i/idle_0.png" />);
    expect(container.querySelector('img').style.imageRendering).toBe('auto');
  });

  test('image en erreur : repli SVG sans exception', () => {
    const { container } = render(<GLMascotAvatar mascotId={PACK.id} />);
    fireEvent.error(screen.getByAltText('Licorne marine'));
    expect(container.querySelector('.gl-mascot-avatar')).toHaveAttribute(
      'data-gl-mascot-render',
      'fallback',
    );
    expect(container.querySelector('.gl-mascot-svg')).toBeTruthy();
  });

  test('pack dépublié / ancien id : repli SVG au type de l’équipe', () => {
    const { container } = render(
      <GLMascotAvatar mascotId="srv-retire" fallbackType="unicorn" fallbackLabel="Licorne test" />,
    );
    expect(screen.getByLabelText('Licorne test')).toBeInTheDocument();
    const node = container.querySelector('.gl-mascot-avatar');
    expect(node).toHaveAttribute('data-gl-mascot-render', 'fallback');
    expect(node).toHaveAttribute('data-gl-mascot-type', 'unicorn');
  });

  test('firstMascotPackFrame : idle, sinon premier état illustré, sinon null', () => {
    expect(firstMascotPackFrame(PACK)).toBe('/uploads/p/idle_0.png');
    expect(
      firstMascotPackFrame({ spriteCut: { stateFrames: { talking: { srcs: ['/t.png'] } } } }),
    ).toBe('/t.png');
    expect(firstMascotPackFrame({ spriteCut: { stateFrames: {} } })).toBeNull();
    expect(firstMascotPackFrame(null)).toBeNull();
  });

  // Lot `mascottes-2` : un écran sans catalogue (lien de classe, « Mon sac ») reçoit l'image.
  test('imageSrc : peinte sans catalogue, la silhouette ne reste qu’en repli d’une erreur', () => {
    catalog.mascots = [];
    const { container } = render(
      <GLMascotAvatar
        mascotId="srv-gnome"
        fallbackType="gnome"
        fallbackLabel="Gnomes A"
        imageSrc="/api/visit/mascot-packs/p/assets/idle_0.png"
      />,
    );
    const node = container.querySelector('.gl-mascot-avatar');
    expect(node).toHaveAttribute('data-gl-mascot-render', 'pack');
    const img = screen.getByAltText('Gnomes A');
    expect(img).toHaveAttribute('src', '/api/visit/mascot-packs/p/assets/idle_0.png');
    fireEvent.error(img);
    expect(node).toHaveAttribute('data-gl-mascot-render', 'fallback');
    expect(container.querySelector('.gl-mascot-svg')).toBeTruthy();
  });

  test('imageSrc : le pack du catalogue passe devant', () => {
    render(<GLMascotAvatar mascotId={PACK.id} imageSrc="/autre.png" />);
    expect(screen.getByAltText('Licorne marine')).toHaveAttribute('src', '/uploads/p/idle_0.png');
  });

  // Corrections visuelles, étape 11 : le serveur sert les deux fenêtres du dessin.
  describe('cadrage', () => {
    const cadre = {
      largeur: 256,
      hauteur: 256,
      entier: { x: 16, y: 32, cote: 200 },
      buste: { x: 48, y: 32, cote: 128 },
    };

    test('« entier » par défaut, « buste » à la demande : la fenêtre remplit la boîte', () => {
      catalog.mascots = [{ ...PACK, cadre }];
      const { container, rerender } = render(<GLMascotAvatar mascotId={PACK.id} size={40} />);
      const node = container.querySelector('.gl-mascot-avatar');
      expect(node).toHaveClass('gl-mascot-avatar--entier');
      expect(node.style.getPropertyValue('--gl-mascot-size')).toBe('40px');
      expect(node.style.getPropertyValue('--gl-cadre-l')).toBe('128%');
      expect(node.style.getPropertyValue('--gl-cadre-x')).toBe('-8%');
      expect(node.style.getPropertyValue('--gl-cadre-y')).toBe('-16%');
      rerender(<GLMascotAvatar mascotId={PACK.id} size={40} cadrage="buste" />);
      expect(node).toHaveClass('gl-mascot-avatar--buste');
      expect(node.style.getPropertyValue('--gl-cadre-l')).toBe('200%');
      expect(node.style.getPropertyValue('--gl-cadre-x')).toBe('-37.5%');
    });

    test('sans cadre, ou image en erreur : le rendu d’avant', () => {
      const { container } = render(<GLMascotAvatar mascotId={PACK.id} cadrage="buste" />);
      const node = container.querySelector('.gl-mascot-avatar');
      expect(node.className).toBe('gl-mascot-avatar');
      expect(screen.getByAltText('Licorne marine')).toHaveStyle({ objectFit: 'contain' });
    });

    test('hors catalogue, `imageCadre` suit `imageSrc`', () => {
      catalog.mascots = [];
      const { container } = render(
        <GLMascotAvatar mascotId="srv-gnome" imageSrc="/i.png" imageCadre={cadre} />,
      );
      expect(container.querySelector('.gl-mascot-avatar--entier')).not.toBeNull();
      fireEvent.error(container.querySelector('img'));
      expect(container.querySelector('.gl-mascot-avatar--entier')).toBeNull();
    });
  });
});
