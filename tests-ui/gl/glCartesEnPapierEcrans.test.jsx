import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

// La médiathèque de test : les cartes en papier y sont quand `images.cartes` est vrai.
const images = vi.hoisted(() => ({ cartes: true }));
vi.mock('../../src/gl/assets/index.js', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    img: (cle) =>
      images.cartes && /^GL_carte_/.test(String(cle))
        ? `/uploads/media-library/${cle}.webp`
        : reel.GL_ASSET_PLACEHOLDER_URL,
  };
});

import { GLTenirMoment } from '../../src/gl/components/tenir/GLTenirMoment.jsx';
import { GLTeamSpiritPanel } from '../../src/gl/components/mj/GLTeamSpiritPanel.jsx';
import { GLProjectionLumiere } from '../../src/gl/components/tenir/projection/GLProjectionLumiere.jsx';
import { momentDeLEquipe } from '../../src/gl/utils/glTenirMoment.js';
import { maintenantVousPouvez } from '../../src/shared/glSortMomentsCore.js';
import { createGlOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { LUMIERE_MOMENT_MS } from '../../src/gl/utils/glCartesEnPapier.js';

/**
 * Chantier G&L « projection », lot cartes-1 : les cartes en papier à l'écran. La carte Job à côté
 * de la plaque du rôle (`DEC-156`), le bilan Team Spirit en vignettes (`DEC-157`), et le moment
 * Lumière de la projection (`DEC-158`).
 */

const TOUT = { jeter: true, lancer: true, repondre: true, fouiller: true, lire: true, tenir: true };
const gestes = (extra = {}) =>
  maintenantVousPouvez({ perms: TOUT, phase: 'jeu', fouillesRestantes: 2, ...extra });
const membres = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `É${i + 1}` }));

describe('Tablette : la carte Job à gauche de la plaque (DEC-156)', () => {
  beforeEach(() => {
    images.cartes = true;
  });

  test('« Lancer les dés » : la carte Gestionnaire du peuple, la plaque garde son texte', async () => {
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    render(<GLTenirMoment moment={moment} gameId={7} table peuple="gnome" membres={membres(5)} />);
    const carte = await screen.findByTestId('gl-tenir-carte-role');
    expect(carte).toHaveAttribute('data-carte', 'GL_carte_job_gnome_gestionnaire');
    expect(carte).toHaveAttribute('alt', 'Gestionnaire');
    expect(screen.getByTestId('gl-tenir-plaque-role').textContent).toBe('Gestionnaire, à toi');
    // La ligne du rôle tient la place de la plaque, en tête de la carte : la vignette, puis la plaque.
    const ligne = screen.getByTestId('gl-tenir-role-ligne');
    expect([...ligne.children].map((el) => el.getAttribute('data-testid'))).toEqual([
      'gl-tenir-carte-role',
      'gl-tenir-plaque-role',
    ]);
    expect(ligne.parentElement.firstElementChild).toBe(ligne);
  });

  test('à quatre, la question de case appelle la carte de l’Assistante ou de l’Assistant', async () => {
    const moment = momentDeLEquipe({
      maintenant: gestes({ questionDue: true, effectif: 4 }),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} peuple="licorne" membres={membres(4)} />);
    const carte = await screen.findByTestId('gl-tenir-carte-role');
    expect(carte).toHaveAttribute('data-carte', 'GL_carte_job_licorne_assistant');
    expect(carte).toHaveAttribute('alt', 'Assistante ou Assistant');
  });

  test('sans image, ou sans peuple : la plaque seule, comme avant', () => {
    images.cartes = false;
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    const { rerender } = render(
      <GLTenirMoment moment={moment} gameId={7} peuple="gnome" membres={membres(5)} />,
    );
    expect(screen.queryByTestId('gl-tenir-carte-role')).toBeNull();
    expect(screen.getByTestId('gl-tenir-plaque-role')).toBeInTheDocument();
    images.cartes = true;
    rerender(<GLTenirMoment moment={moment} gameId={7} membres={membres(5)} />);
    expect(screen.queryByTestId('gl-tenir-carte-role')).toBeNull();
  });

  test('« Toute l’équipe » : pas de vignette', () => {
    const moment = momentDeLEquipe({
      maintenant: [{ geste: 'lancer', role: null, texte: 'lancer les dés' }],
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} peuple="gnome" membres={membres(5)} />);
    expect(screen.getByTestId('gl-tenir-plaque-role').textContent).toBe('Toute l’équipe');
    expect(screen.queryByTestId('gl-tenir-carte-role')).toBeNull();
  });
});

describe('Bilan Team Spirit en cartes (DEC-157)', () => {
  beforeEach(() => {
    images.cartes = true;
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ items: [] });
  });

  test('six vignettes du peuple, dans l’ordre des règles ; un toucher grise, l’enregistrement garde les numéros', async () => {
    const onSave = vi.fn();
    render(
      <GLTeamSpiritPanel teams={[{ id: 1, name: 'Gnomes A', type: 'gnome' }]} onSave={onSave} />,
    );
    const vignettes = await screen.findAllByTestId('gl-team-spirit-vignette');
    expect(vignettes.map((v) => v.getAttribute('src'))).toEqual([
      '/uploads/media-library/GL_carte_ts_gnome_question.webp',
      '/uploads/media-library/GL_carte_ts_gnome_question.webp',
      '/uploads/media-library/GL_carte_ts_gnome_ecoute.webp',
      '/uploads/media-library/GL_carte_ts_gnome_orga.webp',
      '/uploads/media-library/GL_carte_ts_gnome_regles.webp',
      '/uploads/media-library/GL_carte_ts_gnome_equipe.webp',
    ]);
    const carte3 = screen.getByRole('button', { name: 'Carte 3 retirée — Gnomes A' });
    expect(carte3).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(carte3);
    expect(carte3).toHaveAttribute('aria-pressed', 'true');
    expect(carte3.className).toContain('is-retiree');
    expect(carte3.getAttribute('title')).toBe('Écoute · retirée');
    fireEvent.click(screen.getByRole('button', { name: 'Carte 6 retirée — Gnomes A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le bilan' }));
    expect(onSave).toHaveBeenCalledWith([
      { teamId: 1, cartesGardees: 4, cartes: [3, 6], note: null },
    ]);
    // Un second toucher rend la carte.
    fireEvent.click(carte3);
    expect(carte3).toHaveAttribute('aria-pressed', 'false');
  });

  test('équipe licorne (`unicorn`) : ses cartes ; sans image, les numéros comme avant', async () => {
    const { unmount } = render(
      <GLTeamSpiritPanel teams={[{ id: 2, name: 'Licornes A', type: 'unicorn' }]} />,
    );
    const v = await screen.findAllByTestId('gl-team-spirit-vignette');
    expect(v[5].getAttribute('src')).toContain('GL_carte_ts_licorne_equipe');
    unmount();
    images.cartes = false;
    render(<GLTeamSpiritPanel teams={[{ id: 2, name: 'Licornes A', type: 'unicorn' }]} />);
    expect(screen.queryByTestId('gl-team-spirit-vignette')).toBeNull();
    expect(screen.getByRole('button', { name: 'Carte 4 retirée — Licornes A' }).textContent).toBe(
      '4',
    );
  });
});

describe('Projection : le moment Lumière (DEC-158)', () => {
  beforeEach(() => {
    images.cartes = true;
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const bilan = (id, cartesGardees, seance = 2) => ({
    id,
    eventType: 'lumiere_bilan',
    payload: { cartesGardees, seance },
  });

  test('la première lecture ne montre rien ; un bilan nouveau joue 6 s, puis s’efface', async () => {
    const queue = createGlOverlayQueue();
    const lumiere = { active: true, total: 40, palier: 100 };
    const { rerender } = render(
      <GLProjectionLumiere pret events={[bilan(5, 18, 1)]} lumiere={lumiere} queue={queue} />,
    );
    expect(screen.queryByTestId('gl-projection-lumiere-moment')).toBeNull();
    rerender(
      <GLProjectionLumiere
        pret
        events={[bilan(5, 18, 1), bilan(9, 18)]}
        lumiere={lumiere}
        queue={queue}
      />,
    );
    const moment = await screen.findByTestId('gl-projection-lumiere-moment');
    expect(moment).toHaveAttribute('data-cartes', '18');
    expect(screen.getByTestId('gl-projection-lumiere-texte').textContent).toBe(
      'La caravane garde 18 cartes : la Lumière grandit.',
    );
    expect(screen.getByTestId('gl-projection-lumiere-jauge')).toBeInTheDocument();
    // Au plus 12 vignettes, aucune avec un nom d'équipe.
    expect(screen.getAllByTestId('gl-projection-lumiere-vignette')).toHaveLength(12);
    expect(moment.textContent).not.toMatch(/Gnomes|Licornes/);
    act(() => {
      vi.advanceTimersByTime(LUMIERE_MOMENT_MS + 50);
    });
    await waitFor(() => expect(screen.queryByTestId('gl-projection-lumiere-moment')).toBeNull());
  });

  test('jauge cachée (séances 1 à 3) : la phrase sans la Lumière ; un second bilan de la séance ne rejoue pas', async () => {
    const queue = createGlOverlayQueue();
    const lumiere = { active: false, total: 0, palier: 100 };
    const { rerender } = render(
      <GLProjectionLumiere pret events={[]} lumiere={lumiere} queue={queue} />,
    );
    rerender(
      <GLProjectionLumiere pret events={[bilan(3, 5, 1)]} lumiere={lumiere} queue={queue} />,
    );
    await screen.findByTestId('gl-projection-lumiere-moment');
    expect(screen.getByTestId('gl-projection-lumiere-texte').textContent).toBe(
      'La caravane garde 5 cartes.',
    );
    expect(screen.queryByTestId('gl-projection-lumiere-jauge')).toBeNull();
    expect(screen.getAllByTestId('gl-projection-lumiere-vignette')).toHaveLength(5);
    act(() => {
      vi.advanceTimersByTime(LUMIERE_MOMENT_MS + 50);
    });
    await waitFor(() => expect(screen.queryByTestId('gl-projection-lumiere-moment')).toBeNull());
    rerender(
      <GLProjectionLumiere
        pret
        events={[bilan(3, 5, 1), bilan(4, 6, 1)]}
        lumiere={lumiere}
        queue={queue}
      />,
    );
    expect(screen.queryByTestId('gl-projection-lumiere-moment')).toBeNull();
  });
});
