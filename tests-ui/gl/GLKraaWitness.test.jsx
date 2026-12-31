import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
  GLKraaWitness,
  KRAA_ETATS_DU_PACK,
  KRAA_VOL_MS,
} from '../../src/gl/components/tenir/GLKraaWitness.jsx';
import { TROUVAILLE_CREUSE_MS } from '../../src/gl/utils/glTrouvaille.js';
import { isOluFrozen, resetOluFreeze } from '../../src/gl/utils/glOluFreeze.js';
import {
  arcDuVol,
  entreeDuTemoin,
  imagesDuVol,
  sensDuVol,
} from '../../src/gl/utils/glOiseauTemoin.js';

// Le sprite du pack : un repère, sans charger le moteur de rendu des mascottes.
vi.mock('../../src/gl/components/GLMascotRenderer.jsx', () => ({
  GLMascotRenderer: ({ mascotId, mascotState, extraCatalogEntries }) => (
    <span
      data-testid="kraa-sprite"
      data-mascot={mascotId}
      data-state={mascotState}
      data-images={(extraCatalogEntries[0].spriteCut.stateFrames[mascotState]?.srcs || []).join(
        ' ',
      )}
    />
  ),
}));

const serie = (etat, n) =>
  Array.from({ length: n }, (_, i) => `/assets/kraavoleur_${etat}_0${i}.png`);
const etats = {
  idle: { srcs: serie('idle', 4), fps: 3 },
  running: { srcs: serie('running', 8), fps: 12 },
  happy_jump: { srcs: serie('happy_jump', 4), fps: 7 },
  dig: { srcs: serie('dig', 6), fps: 5 },
  sad: { srcs: serie('sad', 4), fps: 3 },
};
const pack = { id: 'srv-oiseau', label: 'Pack témoin' };
const entrees = [
  { id: 'srv-oiseau', renderer: 'sprite_cut', spriteCut: { frameWidth: 256, stateFrames: etats } },
];
const EN_VOL = [2, 3, 5, 6].map((i) => `/assets/kraavoleur_running_0${i}.png`);
const kraa = (etat, at, x = 0.3, y = 0.4) => ({ x, y, etat, at });
const oiseau = () => screen.getByTestId('gl-kraa');
const avancer = (ms) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/** Images factices : `reponse(src)` dit si l'image vient. */
function images(reponse) {
  vi.stubGlobal(
    'Image',
    class {
      set src(v) {
        const venue = reponse(v);
        if (venue !== null) queueMicrotask(() => (venue ? this.onload?.() : this.onerror?.()));
      }
    },
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  images(() => true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetOluFreeze();
});

describe('GLKraaWitness — table de jeu : l’oiseau vole et se pose', () => {
  test('sans pack : la silhouette ; il vole 0,9 s, joue le verdict 1,6 s, puis reste perché', async () => {
    const { rerender } = render(<GLKraaWitness kraa={kraa('froid', 'a')} table />);
    // Premier rendu : déjà posé, rien ne rejoue.
    expect(oiseau()).toHaveAttribute('data-phase', 'perche');
    expect(oiseau()).toHaveAttribute('data-rendu', 'silhouette');
    rerender(<GLKraaWitness kraa={kraa('chaud', 'b', 0.6)} table />);
    expect(oiseau()).toHaveAttribute('data-phase', 'vol');
    expect(oiseau()).toHaveClass('is-vol', 'is-monte');
    expect(oiseau().style.getPropertyValue('--gl-kraa-x')).toBe('60%');
    expect(isOluFrozen()).toBe(true);
    await avancer(KRAA_VOL_MS / 2);
    expect(oiseau()).toHaveClass('is-vol');
    expect(oiseau()).not.toHaveClass('is-monte');
    await avancer(KRAA_VOL_MS / 2);
    expect(oiseau()).toHaveAttribute('data-phase', 'pose');
    expect(oiseau()).toHaveClass('is-playing');
    await avancer(1600);
    expect(oiseau()).toHaveAttribute('data-phase', 'perche');
    expect(oiseau().querySelector('svg.gl-kraa__svg')).not.toBeNull();
    expect(oiseau().textContent).toBe('');
  });

  test('avec le pack : le même personnage en vol, au verdict et au repos, jamais la silhouette', async () => {
    const vue = (k) => <GLKraaWitness kraa={k} table pack={pack} packEntries={entrees} />;
    const { rerender } = render(vue(kraa('froid', 'a')));
    await avancer(0);
    const sprite = () => screen.getByTestId('kraa-sprite');
    const premier = sprite();
    const verifier = (phase, etat) => {
      expect(oiseau()).toHaveAttribute('data-phase', phase);
      expect(oiseau()).toHaveAttribute('data-rendu', 'pack');
      expect(oiseau()).toHaveAttribute('data-etat-pack', etat);
      expect(oiseau()).not.toHaveClass('is-attente');
      expect(oiseau().querySelector('svg')).toBeNull();
      // Le même élément du début à la fin : aucun remontage, donc aucun clignotement.
      expect(sprite()).toBe(premier);
      expect(premier).toHaveAttribute('data-state', etat);
    };
    verifier('perche', 'idle');
    rerender(vue(kraa('zone', 'b', 0.7)));
    verifier('vol', 'vol');
    expect(premier).toHaveAttribute('data-images', EN_VOL.join(' '));
    await avancer(KRAA_VOL_MS);
    // Une page dort ici : il creuse, puis saute de joie.
    verifier('pose', 'dig');
    await avancer(TROUVAILLE_CREUSE_MS);
    verifier('pose', 'happy_jump');
    await avancer(1600 - TROUVAILLE_CREUSE_MS);
    verifier('perche', 'idle');
    // La page de la zone où il est posé : il brandit sa trouvaille sans revoler.
    rerender(vue(kraa('page_trouvee', 'c', 0.7)));
    verifier('pose', 'treasure');
    await avancer(1600);
    verifier('perche', 'idle');
    expect(oiseau()).toHaveAttribute('aria-hidden', 'true');
  });

  test('il regarde où il va, et garde ce regard une fois posé', async () => {
    const vue = (k) => <GLKraaWitness kraa={k} table pack={pack} packEntries={entrees} />;
    const { rerender } = render(vue(kraa('froid', 'a', 0.5)));
    expect(oiseau()).toHaveAttribute('data-sens', 'droite');
    rerender(vue(kraa('froid', 'b', 0.2)));
    expect(oiseau()).toHaveAttribute('data-sens', 'gauche');
    expect(oiseau()).toHaveClass('gl-kraa--gauche');
    await avancer(KRAA_VOL_MS + 1600);
    expect(oiseau()).toHaveAttribute('data-sens', 'gauche');
    // Tout droit vers le haut : il ne se retourne pas.
    rerender(vue(kraa('froid', 'c', 0.2, 0.9)));
    expect(oiseau()).toHaveAttribute('data-sens', 'gauche');
    rerender(vue(kraa('froid', 'd', 0.8)));
    expect(oiseau()).toHaveAttribute('data-sens', 'droite');
  });

  test('première fouille de la partie : il arrive du bord ; les vols suivants partent du perchoir', async () => {
    const vue = (k) => <GLKraaWitness kraa={k} table pack={pack} packEntries={entrees} />;
    const { rerender } = render(vue(null));
    // En coulisse : monté pour préparer ses images, invisible.
    expect(screen.queryByTestId('gl-kraa')).toBeNull();
    expect(screen.getByTestId('gl-kraa-coulisse')).toHaveClass('is-attente');
    const sprite = screen.getByTestId('kraa-sprite');
    await avancer(0);
    rerender(vue(kraa('froid', 'a')));
    expect(oiseau()).toHaveClass('is-vol', 'is-entree');
    expect(oiseau()).not.toHaveClass('is-attente');
    expect(screen.getByTestId('kraa-sprite')).toBe(sprite);
    await avancer(KRAA_VOL_MS);
    expect(oiseau()).not.toHaveClass('is-entree');
    rerender(vue(kraa('froid', 'b', 0.8)));
    expect(oiseau()).toHaveClass('is-vol');
    expect(oiseau()).not.toHaveClass('is-entree');
  });

  test('deux verdicts rapprochés : le second vol repart entier, le premier ne le coupe pas', async () => {
    const vue = (k) => <GLKraaWitness kraa={k} table pack={pack} packEntries={entrees} />;
    const { rerender } = render(vue(kraa('froid', 'a')));
    await avancer(0);
    rerender(vue(kraa('zone', 'b', 0.8)));
    await avancer(600);
    rerender(vue(kraa('froid', 'c', 0.1)));
    expect(oiseau()).toHaveAttribute('data-phase', 'vol');
    expect(oiseau()).toHaveClass('is-monte');
    await avancer(KRAA_VOL_MS - 1);
    expect(oiseau()).toHaveAttribute('data-phase', 'vol');
    await avancer(1);
    expect(oiseau()).toHaveAttribute('data-phase', 'pose');
    expect(oiseau()).toHaveAttribute('data-etat', 'froid');
  });

  test('pendant le chargement : rien à l’écran, ni silhouette ni dessin de repli', async () => {
    images(() => null);
    // Le catalogue n'est pas lu : l'oiseau n'a pas encore de pack.
    const { rerender } = render(<GLKraaWitness kraa={kraa('froid', 'a')} table attente />);
    expect(oiseau()).toHaveClass('is-attente');
    // Le pack arrive, ses images pas encore.
    rerender(<GLKraaWitness kraa={kraa('froid', 'a')} table pack={pack} packEntries={entrees} />);
    await avancer(5000);
    expect(oiseau()).toHaveAttribute('data-images', 'attente');
    expect(oiseau()).toHaveClass('is-attente');
    expect(oiseau().querySelector('svg')).toBeNull();
    // Le catalogue est lu, sans pack : la silhouette.
    rerender(<GLKraaWitness kraa={kraa('froid', 'a')} table />);
    expect(oiseau()).not.toHaveClass('is-attente');
    expect(oiseau()).toHaveAttribute('data-rendu', 'silhouette');
  });

  test('images introuvables : trois demandes, puis la silhouette ; une coupure ne suffit pas', async () => {
    const demandes = new Map();
    let coupure = 1;
    images((src) => {
      demandes.set(src, (demandes.get(src) || 0) + 1);
      return demandes.get(src) > coupure;
    });
    const vue = <GLKraaWitness kraa={kraa('froid', 'a')} table pack={pack} packEntries={entrees} />;
    const { unmount } = render(vue);
    await avancer(2100);
    expect(oiseau()).toHaveAttribute('data-images', 'pret');
    expect(demandes.get(etats.idle.srcs[0])).toBe(2);
    unmount();

    demandes.clear();
    coupure = 99;
    render(vue);
    await avancer(10_000);
    expect(demandes.get(etats.idle.srcs[0])).toBe(3);
    expect(oiseau()).toHaveAttribute('data-rendu', 'silhouette');
    expect(oiseau()).not.toHaveClass('is-attente');
  });

  test('la table verdict → état du pack', () => {
    expect(KRAA_ETATS_DU_PACK).toEqual({
      froid: 'idle_side',
      tiede: 'search',
      chaud: 'happy_jump',
      zone: 'dig',
      page_trouvee: 'treasure',
      page_tenue: 'celebrate',
      deja_trouvee: 'sleep',
    });
  });

  test('mouvement réduit : posé, sans vol ni état animé', () => {
    const vue = (k) => (
      <GLKraaWitness kraa={k} table prefersReducedMotion pack={pack} packEntries={entrees} />
    );
    const { rerender } = render(vue(kraa('froid', 'a')));
    rerender(vue(kraa('chaud', 'b', 0.7)));
    expect(oiseau()).toHaveAttribute('data-phase', 'perche');
    expect(oiseau()).toHaveClass('gl-kraa--reduced');
    expect(oiseau()).toHaveAttribute('data-etat-pack', 'idle');
    expect(oiseau().style.getPropertyValue('--gl-kraa-x')).toBe('70%');
  });
});

describe('glOiseauTemoin — les images et la trajectoire', () => {
  test('les images du vol : ailes ouvertes de la course, sinon l’état le plus proche', () => {
    expect(imagesDuVol(etats)).toEqual({ srcs: EN_VOL, fps: 12 });
    // Un état fait pour le vol passe devant.
    const propre = { srcs: ['/v0.png'], fps: 10 };
    expect(imagesDuVol({ ...etats, vol: propre })).toBe(propre);
    // Un autre pack : sa course entière, puis son saut, puis ce qu'il a.
    const course = { srcs: ['/r_02.png', '/r_03.png', '/r_05.png', '/r_06.png'], fps: 8 };
    expect(imagesDuVol({ ...etats, running: course })).toBe(course);
    expect(imagesDuVol({ idle: etats.idle, happy_jump: etats.happy_jump })).toBe(etats.happy_jump);
    expect(imagesDuVol({ idle: etats.idle })).toBe(etats.idle);
    expect(imagesDuVol({})).toBeNull();
    expect(imagesDuVol(null)).toBeNull();
  });

  test('l’entrée de rendu ne garde que les états joués', () => {
    const entree = entreeDuTemoin(entrees, 'srv-oiseau', ['dig', 'treasure']);
    expect(Object.keys(entree.spriteCut.stateFrames).sort()).toEqual(['dig', 'idle', 'vol']);
    expect(entree.spriteCut.frameWidth).toBe(256);
    expect(entrees[0].spriteCut.stateFrames).toBe(etats);
    expect(entreeDuTemoin(entrees, 'autre', [])).toBeNull();
    expect(entreeDuTemoin(null, 'srv-oiseau', [])).toBeNull();
    expect(entreeDuTemoin(entrees, null, [])).toBeNull();
  });

  test('le sens et l’arc', () => {
    expect(sensDuVol({ x: 0.2 }, { x: 0.8 }, -1)).toBe(1);
    expect(sensDuVol({ x: 0.8 }, { x: 0.2 })).toBe(-1);
    expect(sensDuVol({ x: 0.5 }, { x: 0.505 }, -1)).toBe(-1);
    expect(sensDuVol(null, { x: 0.5 })).toBe(1);
    const bas = { x: 0.1, y: 0.8 };
    expect(arcDuVol(bas, { x: 0.9, y: 0.8 })).toBe(110);
    expect(arcDuVol(bas, { x: 0.2, y: 0.8 })).toBe(50);
    // En haut du plateau, l'arc se tasse au lieu de sortir du cadre.
    expect(arcDuVol({ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.2 })).toBe(15);
    // La bordure de pierre est hors du cadre : la place se compte sous elle.
    expect(arcDuVol({ x: 0.1, y: 0.4 }, { x: 0.9, y: 0.4 }, 0.1)).toBe(67);
    expect(arcDuVol({ x: 0.1, y: 0.02 }, { x: 0.9, y: 0.02 }, 0.1)).toBe(15);
  });
});
