import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GLTenirMoment } from '../../src/gl/components/tenir/GLTenirMoment.jsx';
import { GLTenirBandeau } from '../../src/gl/components/tenir/GLTenirBandeau.jsx';
import { bandeauxDuMoment, momentDeLEquipe } from '../../src/gl/utils/glTenirMoment.js';
import { maintenantVousPouvez } from '../../src/shared/glSortMomentsCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import { plaqueDeRole } from '../../src/gl/utils/glTableDeJeu.js';

/**
 * Lot ecrans-7, étape 2 — la tablette d'équipe dans la matière de son peuple : la plaque de rôle
 * (« …, à toi », table allumée ; le rôle seul, table éteinte) et le pictogramme peint du voile,
 * décoratif, à côté du texte qui nomme le voile — jamais à sa place.
 */

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

// La médiathèque de test : `GL_icone_voile` y est seulement quand `images.voile` est vrai.
const images = vi.hoisted(() => ({ voile: false }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.voile && cle === 'GL_icone_voile'
        ? '/uploads/media-library/icone_voile.webp'
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

const TOUT = { jeter: true, lancer: true, repondre: true, fouiller: true, lire: true, tenir: true };
const gestes = (extra = {}) =>
  maintenantVousPouvez({ perms: TOUT, phase: 'jeu', fouillesRestantes: 2, ...extra });

describe('La table de jeu — la carte du moment', () => {
  beforeEach(() => {
    images.voile = false;
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ defis: [], moments: [], chimeres: [], ceQuiChange: null });
  });

  test('plaqueDeRole : « …, à toi » table allumée, le rôle seul éteinte, « Toute l’équipe » sans rôle', () => {
    expect(plaqueDeRole('Éclaireuse ou Éclaireur')).toBe('Éclaireuse ou Éclaireur, à toi');
    expect(plaqueDeRole('Opératrice ou Opérateur', true)).toBe('Opératrice ou Opérateur, à toi');
    expect(plaqueDeRole('Gestionnaire', false)).toBe('Gestionnaire');
    expect(plaqueDeRole(null, true)).toBe('Toute l’équipe');
    expect(plaqueDeRole('', false)).toBe('Toute l’équipe');
    for (const role of [
      'Gestionnaire',
      'Secrétaire',
      'Assistante ou Assistant',
      'Éclaireuse ou Éclaireur',
      'Opératrice ou Opérateur',
    ]) {
      expect(findForbiddenString(plaqueDeRole(role))).toBeNull();
      expect(plaqueDeRole(role)).not.toMatch(/·/);
    }
  });

  test('état « geste » : la plaque du rôle appelé, tutoyée quand la table est allumée', () => {
    const moment = momentDeLEquipe({ maintenant: gestes({ questionDue: true }), phase: 'jeu' });
    const { rerender } = render(<GLTenirMoment moment={moment} gameId={7} table />);
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Opératrice ou Opérateur, à toi',
    );
    // Table éteinte : le texte d'avant.
    rerender(<GLTenirMoment moment={moment} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-plaque-role').textContent).toBe('Opératrice ou Opérateur');
  });

  test('l’Éclaireuse ou l’Éclaireur est appelé pour fouiller', () => {
    const moment = momentDeLEquipe({
      maintenant: gestes({ aLance: true }).filter((m) => m.geste === 'fouiller'),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} table />);
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Éclaireuse ou Éclaireur, à toi',
    );
  });

  test('état « sonde » : la plaque de l’Opératrice ou l’Opérateur au-dessus de la consigne', () => {
    const moment = momentDeLEquipe({
      maintenant: gestes({ aLance: true, sondesRestantes: 1 }),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} table />);
    expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'sonde');
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Opératrice ou Opérateur, à toi',
    );
    expect(screen.getByTestId('gl-tenir-moment-sonde')).toHaveTextContent(
      'Sondez le paysage : touchez un dessin.',
    );
  });

  test('état « souffle », table allumée, sans image : le texte seul, sans émoji', () => {
    render(<GLTenirMoment moment={momentDeLEquipe({ phase: 'souffle' })} gameId={7} table />);
    const etat = screen.getByTestId('gl-tenir-moment-souffle');
    expect(etat).toHaveTextContent('Le voile avance.');
    expect(etat.textContent).not.toContain('🌫️');
    expect(etat.querySelector('.empty-state-icon')).toBeNull();
  });

  test('état « souffle », table allumée, avec l’image : l’icône est décorative, le texte reste', () => {
    images.voile = true;
    render(<GLTenirMoment moment={momentDeLEquipe({ phase: 'souffle' })} gameId={7} table />);
    const etat = screen.getByTestId('gl-tenir-moment-souffle');
    expect(etat).toHaveTextContent('Le voile avance.');
    expect(etat.textContent).not.toContain('🌫️');
    const icone = screen.getByTestId('gl-tenir-icone-voile');
    expect(icone).toHaveAttribute('alt', '');
    expect(icone.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  test('état « souffle », table éteinte : l’émoji d’avant', () => {
    images.voile = true;
    render(<GLTenirMoment moment={momentDeLEquipe({ phase: 'souffle' })} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-moment-souffle').textContent).toContain('🌫️');
    expect(screen.queryByTestId('gl-tenir-icone-voile')).toBeNull();
  });

  test('« Votre mascotte est sous le voile. » : l’icône à côté du texte, table allumée', () => {
    images.voile = true;
    const lignes = bandeauxDuMoment({ sousVoile: true });
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    const { rerender } = render(<GLTenirMoment moment={moment} lignes={lignes} gameId={7} table />);
    const ligne = screen.getByTestId('gl-tenir-sous-voile');
    expect(ligne).toHaveTextContent('Votre mascotte est sous le voile.');
    const icone = ligne.querySelector('img.gl-icone-voile');
    expect(icone).toHaveAttribute('alt', '');
    expect(icone).toHaveAttribute('aria-hidden', 'true');
    rerender(<GLTenirMoment moment={moment} lignes={lignes} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-sous-voile').querySelector('img')).toBeNull();
  });
});

describe('La table de jeu — le bandeau', () => {
  const team = { id: 2, name: 'Licornes A', type: 'unicorn' };
  beforeEach(() => {
    images.voile = true;
  });

  test('phase « Le voile avance » : l’icône décorative à côté du texte, table allumée', () => {
    const round = { number: 3, phase: 'souffle' };
    const { rerender } = render(<GLTenirBandeau team={team} round={round} table />);
    const phase = screen.getByTestId('gl-tenir-phase');
    expect(phase).toHaveTextContent('Tour 3 — Le voile avance');
    expect(phase.querySelector('img')).toHaveAttribute('alt', '');
    rerender(<GLTenirBandeau team={team} round={round} />);
    expect(screen.getByTestId('gl-tenir-phase').querySelector('img')).toBeNull();
  });

  test('une autre phase : aucune icône du voile', () => {
    render(<GLTenirBandeau team={team} round={{ number: 3, phase: 'jeu' }} table />);
    expect(screen.getByTestId('gl-tenir-phase').querySelector('img')).toBeNull();
  });
});
