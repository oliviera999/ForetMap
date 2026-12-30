import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const apiGL = vi.fn();
let session = null;
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => session,
  getGlToken: () => session?.token || null,
}));

import {
  BADGES_PROCHES,
  GLSeuilBadges,
  badgesLesPlusProches,
} from '../../src/gl/components/GLSeuilBadges.jsx';
import { invalidateGlNarratorCache } from '../../src/gl/hooks/useGlNarrator.js';
import { resetCelebratedRewards } from '../../src/shared/rewards/useRewardsCelebration.js';

const NARRATOR = { enabled: true, speakerName: 'OLU', fallbackSilhouette: 'olu', portraits: {} };
const TIERS = [
  { n: 1, emoji: '🧵', label: 'Fil' },
  { n: 2, emoji: '🪢', label: 'Nœud' },
  { n: 3, emoji: '🧶', label: 'Étoffe' },
];
const paliers = (seuils) => TIERS.map((t, i) => ({ ...t, threshold: seuils[i] }));

/** Un badge à paliers du catalogue. */
function badge(key, title, emoji, unit, seuils = [1, 4, 10]) {
  return {
    key,
    family: 'chasse',
    emoji,
    title,
    description: `${title}, avec ton équipe.`,
    unit,
    source: 'auto',
    tiers: paliers(seuils),
  };
}

/** Sa progression servie. */
function pas(key, value, nextTier, nextThreshold) {
  return {
    key,
    family: 'chasse',
    value,
    tier: nextTier - 1,
    nextTier,
    nextThreshold,
    remaining: nextThreshold - value,
  };
}

function makeMe({ seen = true } = {}) {
  const trouveur = badge('chasse.pages', 'Trouveur', '📜', 'page trouvée');
  const lecteur = badge('chasse.lues', 'Lecteur', '📖', 'page lue');
  const curieux = badge('nature.especes', 'Curieux', '🦋', 'espèce étudiée');
  const conteur = badge('journal.articles', 'Conteur', '✍️', 'article écrit');
  const fini = badge('chasse.fini', 'Arpenteur', '🥾', 'case franchie');
  return {
    enabled: true,
    tiers: TIERS,
    families: [
      { key: 'chasse', label: 'La chasse' },
      { key: 'manuel', label: 'Badges décernés' },
    ],
    catalogue: [
      conteur,
      trouveur,
      fini,
      lecteur,
      curieux,
      {
        key: 'manuel.esprit_equipe',
        family: 'manuel',
        emoji: '🃏',
        title: 'Esprit d’équipe',
        description: 'Décerné par le prof, avec un mot.',
        source: 'manual',
        tiers: null,
      },
    ],
    rewards: [
      {
        ...trouveur,
        key: 'chasse.pages.1',
        baseKey: 'chasse.pages',
        tier: 1,
        occurrence: null,
        awardedAt: '2026-11-06T10:00:00.000Z',
        note: null,
        seen,
      },
    ],
    progress: [
      // Conteur : 4 pas à faire (le plus loin des quatre).
      pas('journal.articles', 0, 1, 4),
      // Trouveur : 1 pas, 3 faits sur 4.
      pas('chasse.pages', 3, 2, 4),
      // Arpenteur : au bout de ses paliers, plus rien à faire.
      {
        key: 'chasse.fini',
        family: 'chasse',
        value: 12,
        tier: 3,
        nextTier: null,
        nextThreshold: null,
        remaining: null,
      },
      // Lecteur : 1 pas, 0 fait sur 1 (même distance que Trouveur, moins avancé).
      pas('chasse.lues', 0, 1, 1),
      // Curieux : 2 pas.
      pas('nature.especes', 2, 2, 4),
    ],
  };
}

function routeApi(me) {
  apiGL.mockImplementation((path, method = 'GET') => {
    if (path === '/api/gl/content/narrator') return Promise.resolve(NARRATOR);
    if (path === '/api/gl/rewards/me' && method === 'GET') return Promise.resolve(me);
    if (path === '/api/gl/rewards/me/seen') return Promise.resolve({ seen: 1 });
    return Promise.resolve({});
  });
}

const allOn = { rewardsEnabled: true };

beforeEach(() => {
  apiGL.mockReset();
  invalidateGlNarratorCache();
  resetCelebratedRewards();
  session = { token: 'jeton', auth: { userType: 'gl_player', userId: '10' } };
});

describe('badgesLesPlusProches', () => {
  test('le moins de pas d’abord, puis la plus grande part faite, puis l’ordre du catalogue', () => {
    const proches = badgesLesPlusProches(makeMe());
    expect(BADGES_PROCHES).toBe(3);
    expect(proches.map((b) => b.entry.title)).toEqual(['Trouveur', 'Lecteur', 'Curieux']);
    expect(proches[0].progress.remaining).toBe(1);
  });

  test('ni badge au bout de ses paliers, ni badge décerné par le prof', () => {
    const tous = badgesLesPlusProches(makeMe(), 10).map((b) => b.entry.title);
    expect(tous).toEqual(['Trouveur', 'Lecteur', 'Curieux', 'Conteur']);
    expect(tous).not.toContain('Arpenteur');
    expect(tous).not.toContain('Esprit d’équipe');
  });

  test('réponse vide ou absente : aucune ligne, aucune erreur', () => {
    expect(badgesLesPlusProches(null)).toEqual([]);
    expect(badgesLesPlusProches({ catalogue: [], progress: [] })).toEqual([]);
    expect(badgesLesPlusProches(makeMe(), 0)).toEqual([]);
  });
});

describe('GLSeuilBadges (« Mes badges » en une ligne, DEC-108)', () => {
  test('repliée : « Mes badges : k sur n », rien d’autre, aucun verrou', async () => {
    routeApi(makeMe());
    render(<GLSeuilBadges modules={allOn} />);
    const ligne = await screen.findByTestId('gl-seuil-badges-ligne');
    expect(ligne).toHaveTextContent('Mes badges : 1 sur 6');
    expect(ligne).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('gl-seuil-badges-proches')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gl-rewards-panel')).not.toBeInTheDocument();
    expect(screen.queryByText('Trouveur')).not.toBeInTheDocument();
    expect(screen.getByTestId('gl-rewards').textContent).not.toContain('🔒');
  });

  test('ouverte depuis la cloche : dépliée dès que les badges sont lus, une fois', async () => {
    routeApi(makeMe());
    const onOuvert = vi.fn();
    render(<GLSeuilBadges modules={allOn} ouvrir onOuvert={onOuvert} />);
    expect(onOuvert).not.toHaveBeenCalled();
    const ligne = await screen.findByTestId('gl-seuil-badges-ligne');
    await waitFor(() => expect(ligne).toHaveAttribute('aria-expanded', 'true'));
    expect(onOuvert).toHaveBeenCalledTimes(1);
  });

  test('dépliée : les trois badges les plus proches de leur palier, puis « Voir tous mes badges »', async () => {
    const user = userEvent.setup();
    routeApi(makeMe());
    render(<GLSeuilBadges modules={allOn} />);
    const ligne = await screen.findByTestId('gl-seuil-badges-ligne');
    await user.click(ligne);
    expect(ligne).toHaveAttribute('aria-expanded', 'true');
    const corps = screen.getByTestId('gl-seuil-badges-proches');
    expect(corps.id).toBe(ligne.getAttribute('aria-controls'));
    const badges = corps.querySelectorAll('.gl-seuil-proche');
    expect(Array.from(badges).map((b) => b.dataset.reward)).toEqual([
      'chasse.pages',
      'chasse.lues',
      'nature.especes',
    ]);
    // Ce qu'il reste à faire, et la part faite en jauge.
    expect(within(badges[0]).getByText('encore 1 page trouvée pour 🪢 Nœud')).toBeInTheDocument();
    const jauge = within(badges[0]).getByRole('progressbar');
    expect(jauge).toHaveAttribute('aria-valuenow', '3');
    expect(jauge).toHaveAttribute('aria-valuemax', '4');
    expect(jauge.style.getPropertyValue('--gl-seuil-jauge')).toBe('75%');
    // Aucun verrou sur l'écran : un badge à venir se montre par son dessin.
    expect(corps.textContent).not.toContain('🔒');
    expect(screen.getByRole('button', { name: 'Voir tous mes badges' })).toBeInTheDocument();

    // Replier : la liste s'en va.
    await user.click(ligne);
    expect(screen.queryByTestId('gl-seuil-badges-proches')).not.toBeInTheDocument();
  });

  test('« Voir tous mes badges » ouvre la vitrine complète dans une feuille', async () => {
    const user = userEvent.setup();
    routeApi(makeMe());
    render(<GLSeuilBadges modules={allOn} />);
    await user.click(await screen.findByTestId('gl-seuil-badges-ligne'));
    expect(screen.queryByTestId('gl-rewards-panel')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voir tous mes badges' }));
    const feuille = await screen.findByRole('dialog', { name: 'Mes badges' });
    const vitrine = within(feuille).getByTestId('gl-rewards-panel');
    // Toute la vitrine : les familles, les badges décernés, les paliers.
    expect(within(vitrine).getByText('La chasse')).toBeInTheDocument();
    expect(within(vitrine).getByText('Esprit d’équipe')).toBeInTheDocument();
    expect(within(vitrine).getByText('Conteur')).toBeInTheDocument();
    // Aucun cadenas : un badge à obtenir montre son dessin.
    expect(vitrine.textContent).not.toContain('🔒');
    const conteur = vitrine.querySelector('[data-reward="journal.articles"]');
    expect(conteur).toHaveAttribute('data-earned', 'false');
    expect(conteur.querySelector('.reward-card__emoji')).toHaveTextContent('✍️');
    // La feuille se ferme : on revient à la ligne.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('gl-rewards-panel')).not.toBeInTheDocument());
    expect(screen.getByTestId('gl-seuil-badges-ligne')).toBeInTheDocument();
  });

  test('un badge pas encore vu se fête, ligne repliée ; « vu » à la fermeture', async () => {
    const user = userEvent.setup();
    routeApi(makeMe({ seen: false }));
    render(<GLSeuilBadges modules={allOn} />);
    await screen.findByTestId('gl-seuil-badges-ligne');
    const celebration = await screen.findByTestId('reward-celebration');
    expect(celebration).toHaveTextContent('📜 Trouveur — 🧵 Fil');
    expect(screen.queryByTestId('gl-seuil-badges-proches')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Super !' }));
    await waitFor(() => expect(apiGL).toHaveBeenCalledWith('/api/gl/rewards/me/seen', 'POST'));
    expect(screen.queryByTestId('reward-celebration')).toBeNull();
  });

  test('tous les badges au bout de leurs paliers : la ligne dépliée garde « Voir tous mes badges », sans liste vide', async () => {
    const user = userEvent.setup();
    const me = makeMe();
    me.progress = me.progress.map((p) => ({
      ...p,
      nextTier: null,
      nextThreshold: null,
      remaining: null,
    }));
    routeApi(me);
    render(<GLSeuilBadges modules={allOn} />);
    await user.click(await screen.findByTestId('gl-seuil-badges-ligne'));
    const corps = screen.getByTestId('gl-seuil-badges-proches');
    expect(corps.querySelector('ul')).toBeNull();
    expect(screen.getByRole('button', { name: 'Voir tous mes badges' })).toBeInTheDocument();
  });

  test('projection, module éteint, compte staff ou catalogue vide : rien n’est rendu', async () => {
    session = {
      token: 'jeton-projection',
      auth: { userType: 'gl_guest', projection: { gameId: 42 } },
    };
    routeApi(makeMe());
    const projection = render(<GLSeuilBadges modules={allOn} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('gl-rewards')).toBeNull();
    expect(apiGL.mock.calls.some((c) => String(c[0]).startsWith('/api/gl/rewards'))).toBe(false);
    projection.unmount();

    session = { token: 'jeton', auth: { userType: 'gl_player', userId: '10' } };
    const eteint = render(<GLSeuilBadges modules={{ rewardsEnabled: false }} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('gl-rewards')).toBeNull();
    eteint.unmount();

    const err = new Error('Réservé aux joueurs');
    err.status = 403;
    apiGL.mockImplementation((path) =>
      path === '/api/gl/rewards/me' ? Promise.reject(err) : Promise.resolve({}),
    );
    const staff = render(<GLSeuilBadges modules={allOn} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('gl-rewards')).toBeNull();
    staff.unmount();

    routeApi({ ...makeMe(), catalogue: [] });
    render(<GLSeuilBadges modules={allOn} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('gl-rewards')).toBeNull();
  });
});
