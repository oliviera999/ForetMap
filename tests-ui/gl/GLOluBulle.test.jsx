import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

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
  OLU_MEDAILLON,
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
    // 72 px au moins, plus grand sur une tablette.
    expect(screen.getByTestId('gl-olu-portrait').style.getPropertyValue('--gl-olu-medaillon')).toBe(
      OLU_MEDAILLON,
    );
    expect(OLU_MEDAILLON).toMatch(/^clamp\(72px,/);
  });

  test('sans image : le portrait de repli dans son cercle, une fois la médiathèque lue', async () => {
    render(<GLOluBulle line={line} table />);
    const medaillon = screen.getByTestId('gl-olu-medaillon');
    // Le temps de lire l'index : la place, vide ; jamais un autre renard avant le bon.
    expect(medaillon).toHaveAttribute('data-attente', 'true');
    expect(medaillon).toBeEmptyDOMElement();
    await waitFor(() => expect(medaillon).toHaveAttribute('data-repli', 'true'));
    expect(medaillon).not.toHaveAttribute('data-attente');
    expect(medaillon).toHaveClass('gl-olu-medaillon--repli');
    expect(medaillon.querySelector('.gl-olu-medaillon__mascotte')).not.toBeNull();
  });

  test('image qui ne s’ouvre pas : le portrait de repli, pas une image cassée', () => {
    imgMock.mockImplementation((cle) => (cle === GL_OLU_PORTRAIT ? '/uploads/olu.webp' : null));
    render(<GLOluBulle line={line} table />);
    const medaillon = screen.getByTestId('gl-olu-medaillon');
    fireEvent.error(medaillon.querySelector('img'));
    expect(medaillon).toHaveAttribute('data-repli', 'true');
    expect(medaillon.querySelector('img[src="/uploads/olu.webp"]')).toBeNull();
  });

  test('en projection : la forme de la bande', () => {
    render(<GLOluBulle line={line} table surface="projection" />);
    expect(screen.getByTestId('gl-olu-portrait')).toHaveClass('gl-olu-portrait--projection');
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
    expect(bulle.textContent).toBe('Olu\u00a0: On fouille.');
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

  test('l’équipe désignée : sa ligne suit la phrase, espaces insécables comprises', () => {
    const trouvee = 'Gnomes A a trouvé : Ce ne sont pas des plantes.';
    render(<GLOluBulle line={{ ...betise, trouvee }} />);
    const lignes = [...screen.getByTestId('gl-olu-bulle').querySelectorAll('p')].map(
      (p) => p.textContent,
    );
    expect(lignes).toEqual([
      'La bêtise du jour',
      'Les champignons sont des plantes.',
      'Gnomes A a trouvé\u00a0: Ce ne sont pas des plantes.',
    ]);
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
 * DEC-196 — un seul médaillon dans tous les mondes : la médiathèque garde les images `_p1` à `_p4`,
 * la bulle ne les demande jamais, même si un écran lui passait encore un plateau.
 */
describe('GLOluBulle — un seul médaillon (DEC-196)', () => {
  const lignes = [
    ['la ligne', line],
    ['la bêtise', { id: 'e', moment: 'erreur', texte: 'Une bêtise.' }],
    ['la bulle repliée', { id: 'r', moment: 'repliee', texte: '' }],
  ];
  const srcDu = () =>
    screen.getByTestId('gl-olu-medaillon').querySelector('img')?.getAttribute('src');

  beforeEach(() => {
    imgMock.mockReset();
    imgMock.mockImplementation((cle) =>
      String(cle).startsWith(GL_OLU_PORTRAIT) ? `/uploads/${cle}.webp` : null,
    );
    setReducedMotion(false);
  });

  test.each(lignes)('%s : la même image avec ou sans plateau', (_nom, ligne) => {
    const { rerender } = render(<GLOluBulle line={ligne} table />);
    expect(srcDu()).toBe('/uploads/GL_olu_portrait.webp');
    for (const plateau of [1, 2, 3, 4]) {
      rerender(<GLOluBulle line={ligne} table plateau={plateau} />);
      expect(srcDu()).toBe('/uploads/GL_olu_portrait.webp');
    }
    expect(new Set(imgMock.mock.calls.map(([cle]) => cle))).toEqual(new Set([GL_OLU_PORTRAIT]));
  });

  test.each(lignes)('%s, aucune image : le portrait actuel en repli', async (_nom, ligne) => {
    imgMock.mockImplementation(() => null);
    render(<GLOluBulle line={ligne} table />);
    await waitFor(() =>
      expect(screen.getByTestId('gl-olu-medaillon')).toHaveAttribute('data-repli', 'true'),
    );
  });
});
