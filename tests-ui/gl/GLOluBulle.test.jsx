import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const imgMock = vi.fn(() => null);
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    img: (cle) => imgMock(cle) || original.GL_ASSET_PLACEHOLDER_URL,
  };
});
vi.mock('../../src/gl/hooks/useGlNarrator.js', () => ({
  useGlNarrator: () => ({
    narrator: { enabled: true, speakerName: 'OLU', fallbackSilhouette: 'olu', portraits: {} },
  }),
}));

import {
  GLOluBulle,
  GL_OLU_PORTRAIT,
  OLU_MEDAILLON_PX,
  cleOluPortrait,
} from '../../src/gl/components/tenir/GLOluBulle.jsx';

/**
 * Lot ecrans-11, étape 2 — Olu en portrait : sur la table, un médaillon peint dans un coin et
 * une note épinglée ; la ligne d'Olu, mot pour mot ; à la console, le paragraphe d'avant.
 */

const line = { moment: 'fouille', expression: 'curieux', texte: 'On fouille.' };

function setReducedMotion(reduit) {
  window.matchMedia = vi.fn(() => ({
    matches: reduit,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
}

describe('GLOluBulle — Olu en portrait', () => {
  beforeEach(() => {
    imgMock.mockReset();
    imgMock.mockImplementation(() => null);
    setReducedMotion(false);
  });

  test('table : le médaillon avec son image peinte, la note épinglée, la ligne mot pour mot', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    render(<GLOluBulle line={line} table />);
    const medaillon = screen.getByTestId('gl-olu-medaillon');
    expect(medaillon.querySelector('img')).toHaveAttribute('src', '/uploads/olu.webp');
    expect(medaillon).not.toHaveAttribute('data-repli');
    const bulle = screen.getByTestId('gl-olu-bulle');
    expect(bulle).toHaveClass('gl-olu-note');
    expect(bulle).toHaveAttribute('data-moment', 'fouille');
    expect(bulle.querySelector('.gl-olu-note__punaise')).not.toBeNull();
    // Avec le médaillon, la phrase seule (lot coherence-1) : le portrait dit qui parle.
    expect(bulle.textContent).toBe('On fouille.');
    // 72 px sur la tablette.
    expect(screen.getByTestId('gl-olu-portrait').style.getPropertyValue('--gl-olu-medaillon')).toBe(
      `${OLU_MEDAILLON_PX.tablette}px`,
    );
  });

  test('sans image : le portrait de repli dans son cercle', () => {
    render(<GLOluBulle line={line} table />);
    const medaillon = screen.getByTestId('gl-olu-medaillon');
    expect(medaillon).toHaveAttribute('data-repli', 'true');
    expect(medaillon).toHaveClass('gl-olu-medaillon--repli');
    expect(medaillon.querySelector('.gl-olu-medaillon__mascotte')).not.toBeNull();
  });

  test('en projection : 112 px', () => {
    render(<GLOluBulle line={line} table surface="projection" />);
    const portrait = screen.getByTestId('gl-olu-portrait');
    expect(portrait).toHaveClass('gl-olu-portrait--projection');
    expect(portrait.style.getPropertyValue('--gl-olu-medaillon')).toBe('112px');
  });

  test('Olu figé : rien, ni médaillon ni note', () => {
    const { container } = render(<GLOluBulle line={line} table frozen />);
    expect(container).toBeEmptyDOMElement();
  });

  test('console du prof (sans table) : le paragraphe d’avant, sans médaillon', () => {
    render(<GLOluBulle line={line} />);
    const bulle = screen.getByTestId('gl-olu-bulle');
    expect(bulle.tagName).toBe('P');
    expect(bulle).not.toHaveClass('gl-olu-note');
    // Sans médaillon : « Olu : », jamais « OLU : » (lot coherence-1).
    expect(bulle.textContent).toBe('Olu : On fouille.');
    expect(screen.queryByTestId('gl-olu-medaillon')).toBeNull();
    expect(imgMock).not.toHaveBeenCalled();
  });

  test('mouvement réduit : pas de rotation animée', () => {
    setReducedMotion(true);
    render(<GLOluBulle line={line} table />);
    expect(screen.getByTestId('gl-olu-portrait')).toHaveClass('is-reduit');
  });
});

/**
 * DEC-107 — la bêtise du jour dans une bulle à part, sous son étiquette ; pendant qu'on réfléchit,
 * la bulle repliée sur la tête d'Olu, sans texte.
 */
describe('GLOluBulle — la bêtise du jour et la bulle repliée (DEC-107)', () => {
  const betise = {
    id: 'erreur-2',
    moment: 'erreur',
    expression: 'pensif',
    texte: 'Les champignons sont des plantes.',
    trouvee: null,
  };
  const repliee = { id: 'r', moment: 'repliee', texte: '' };

  beforeEach(() => {
    imgMock.mockReset();
    imgMock.mockImplementation(() => null);
    setReducedMotion(false);
  });

  test('la bêtise : « La bêtise du jour » en tête, puis la phrase ; pas la note du guide', () => {
    render(<GLOluBulle line={betise} table />);
    const bulle = screen.getByTestId('gl-olu-bulle');
    expect(bulle).toHaveClass('gl-olu-betise');
    expect(bulle).not.toHaveClass('gl-olu-note');
    expect(bulle).toHaveAttribute('data-moment', 'erreur');
    expect(bulle.querySelector('.gl-olu-note__punaise')).toBeNull();
    const lignes = [...bulle.querySelectorAll('p')].map((p) => p.textContent);
    expect(lignes).toEqual(['La bêtise du jour', 'Les champignons sont des plantes.']);
    // Le médaillon d'Olu reste dans son coin : c'est lui qui la dit.
    expect(screen.getByTestId('gl-olu-medaillon')).toBeInTheDocument();
  });

  test('l’équipe désignée : sa ligne suit la phrase, inchangée', () => {
    const trouvee = 'Gnomes A a trouvé : Ce ne sont pas des plantes.';
    render(<GLOluBulle line={{ ...betise, trouvee }} />);
    const lignes = [...screen.getByTestId('gl-olu-bulle').querySelectorAll('p')].map(
      (p) => p.textContent,
    );
    expect(lignes).toEqual(['La bêtise du jour', 'Les champignons sont des plantes.', trouvee]);
  });

  test('repliée : la tête d’Olu, aucun texte, aucune bulle', () => {
    const { container, rerender } = render(<GLOluBulle line={repliee} table />);
    expect(screen.getByTestId('gl-olu-repliee')).toBeInTheDocument();
    expect(screen.getByTestId('gl-olu-medaillon')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-olu-bulle')).toBeNull();
    expect(container.textContent).toBe('');
    rerender(<GLOluBulle line={repliee} />);
    expect(screen.getByTestId('gl-olu-repliee')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('gl-olu-bulle')).toBeNull();
    expect(container.textContent).toBe('');
  });
});

/**
 * DEC-139, DEC-142, DEC-145 — un médaillon par monde : otocyon, fennec, renard roux, renard
 * polaire ; repli sur le médaillon commun, puis sur le portrait actuel.
 */
describe('GLOluBulle — le médaillon du monde (DEC-142)', () => {
  const portraits = {
    GL_olu_portrait: '/uploads/olu.webp',
    GL_olu_portrait_p1: '/uploads/olu-p1.webp',
    GL_olu_portrait_p2: '/uploads/olu-p2.webp',
    GL_olu_portrait_p3: '/uploads/olu-p3.webp',
    GL_olu_portrait_p4: '/uploads/olu-p4.webp',
  };
  const srcDu = () =>
    screen.getByTestId('gl-olu-medaillon').querySelector('img')?.getAttribute('src');

  beforeEach(() => {
    imgMock.mockReset();
    imgMock.mockImplementation((cle) => portraits[cle] || null);
    setReducedMotion(false);
  });

  test('cleOluPortrait : une clé par plateau 1 à 4, rien ailleurs', () => {
    expect([1, 2, 3, 4].map(cleOluPortrait)).toEqual([
      'GL_olu_portrait_p1',
      'GL_olu_portrait_p2',
      'GL_olu_portrait_p3',
      'GL_olu_portrait_p4',
    ]);
    expect(cleOluPortrait('2')).toBe('GL_olu_portrait_p2');
    expect(cleOluPortrait(null)).toBeNull();
    expect(cleOluPortrait(5)).toBeNull();
  });

  test.each([1, 2, 3, 4])('plateau %i : son médaillon', (plateau) => {
    render(<GLOluBulle line={line} table plateau={plateau} />);
    expect(srcDu()).toBe(`/uploads/olu-p${plateau}.webp`);
  });

  test('la bêtise du jour et la bulle repliée portent aussi le médaillon du monde', () => {
    const { rerender } = render(
      <GLOluBulle line={{ id: 'e', moment: 'erreur', texte: 'Une bêtise.' }} table plateau={2} />,
    );
    expect(srcDu()).toBe('/uploads/olu-p2.webp');
    rerender(<GLOluBulle line={{ id: 'r', moment: 'repliee', texte: '' }} table plateau={4} />);
    expect(srcDu()).toBe('/uploads/olu-p4.webp');
  });

  test('clé du monde absente de la médiathèque : le médaillon commun', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    render(<GLOluBulle line={line} table plateau={4} />);
    expect(srcDu()).toBe('/uploads/olu.webp');
  });

  test('sans plateau : le médaillon commun, comme avant', () => {
    render(<GLOluBulle line={line} table />);
    expect(srcDu()).toBe('/uploads/olu.webp');
  });

  test('aucune image : le portrait actuel en repli', () => {
    imgMock.mockImplementation(() => null);
    render(<GLOluBulle line={line} table plateau={1} />);
    expect(screen.getByTestId('gl-olu-medaillon')).toHaveAttribute('data-repli', 'true');
  });
});
