import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useRef } from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { GLCompteur } from '../../src/gl/components/GLCompteur.jsx';
import {
  GLPeripetieOverlay,
  PERIPETIE_SANS_DECOR_MS,
} from '../../src/gl/components/tenir/GLPeripetieOverlay.jsx';
import { GLTenirMoment } from '../../src/gl/components/tenir/GLTenirMoment.jsx';
import { GLTenirTiroir } from '../../src/gl/components/tenir/GLTenirTiroir.jsx';
import {
  DES_RESULTAT_MS,
  DES_ROULEMENT_MS,
  GLProjectionDes,
} from '../../src/gl/components/tenir/projection/GLProjectionDes.jsx';
import { GLProjectionLumiere } from '../../src/gl/components/tenir/projection/GLProjectionLumiere.jsx';
import {
  DONNE_MAX_MS,
  DONNE_POSE_MS,
  GLProjectionRolesDuJour,
  donneDesRoles,
} from '../../src/gl/components/tenir/projection/GLProjectionRolesDuJour.jsx';
import { GLProjectionVerdict } from '../../src/gl/components/tenir/projection/GLProjectionVerdict.jsx';
import { PARCHEMIN_FERME_MS, PARCHEMIN_PAGE_MS } from '../../src/gl/hooks/useGlParchemin.js';
import { SORTIE_MS, useCompteur, useMainQuiPasse } from '../../src/gl/hooks/useGlTransitions.js';
import { createGlOverlayQueue, glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { brancherLesAnimations } from './animationsDeTest.js';

vi.mock('../../src/gl/services/apiGL.js', () => ({ apiGL: vi.fn(async () => ({})) }));

let animations;
beforeEach(() => {
  vi.useFakeTimers();
  animations = brancherLesAnimations();
});
afterEach(() => {
  animations.debrancher();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const passer = (ms) => act(() => vi.advanceTimersByTime(ms));
const mouvementReduit = () =>
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));

describe('Dés et verdict à la projection : ils sortent en douceur', () => {
  const VERDICT = { id: 1, correct: true, retour: 'Le calao avale les figues.' };
  const verdict = (queue, v) => <GLProjectionVerdict verdict={v} equipe="Gnomes A" queue={queue} />;

  test('le verdict s’en va avec son texte, puis disparaît', () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(verdict(queue, VERDICT));
    rerender(verdict(queue, null));
    const v = screen.getByTestId('gl-projection-verdict');
    expect(v).toHaveClass('is-sortie');
    expect(v).toHaveAttribute('aria-hidden', 'true');
    expect(v).toHaveTextContent('Le calao avale les figues.');
    // La place est déjà rendue au jeu.
    expect(queue.activeKind()).toBeNull();
    passer(SORTIE_MS);
    expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
  });

  test('une question qui s’ouvre pendant la sortie le retire d’un coup', () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(verdict(queue, VERDICT));
    rerender(verdict(queue, null));
    act(() => {
      queue.request('question');
    });
    expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
  });

  test('une question qui le ferme d’office ne le laisse pas traîner', () => {
    const queue = createGlOverlayQueue();
    render(verdict(queue, VERDICT));
    act(() => {
      queue.request('question');
    });
    expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
  });

  test('mouvement réduit : aucune sortie', () => {
    mouvementReduit();
    const queue = createGlOverlayQueue();
    const { rerender } = render(verdict(queue, VERDICT));
    rerender(verdict(queue, null));
    expect(screen.queryByTestId('gl-projection-verdict')).toBeNull();
  });

  test('les dés disent « fini » avant de sortir : le pion ne les attend pas', () => {
    const queue = createGlOverlayQueue();
    const onFini = vi.fn();
    const jet = { id: 41, teamId: 7, faces: [5, 3], total: 8, mode: 'serveur', unDe: false };
    const { rerender } = render(<GLProjectionDes jet={jet} onFini={onFini} queue={queue} />);
    passer(DES_ROULEMENT_MS);
    passer(DES_RESULTAT_MS);
    expect(onFini).toHaveBeenCalledTimes(1);
    rerender(<GLProjectionDes jet={null} onFini={onFini} queue={queue} />);
    const des = screen.getByTestId('gl-projection-des');
    expect(des).toHaveClass('is-sortie');
    expect(screen.getAllByTestId('gl-dice-cube').map((c) => c.dataset.value)).toEqual(['5', '3']);
    passer(SORTIE_MS);
    expect(screen.queryByTestId('gl-projection-des')).toBeNull();
    expect(onFini).toHaveBeenCalledTimes(1);
  });
});

describe('Péripétie : le décor, puis le texte', () => {
  const PERIPETIE = { id: 'per-1', texte: 'Une mangouste a volé le dé.' };
  const ecran = (props) => <GLPeripetieOverlay peripetie={null} onPasser={vi.fn()} {...props} />;
  const classes = () => screen.getByTestId('gl-peripetie-overlay').classList;

  test('elle arrive : le fondu, puis la carte se déroule', () => {
    const { rerender } = render(ecran());
    rerender(ecran({ peripetie: PERIPETIE }));
    expect(classes()).toContain('is-decor');
    expect(animations.jouees).toHaveLength(0);
    passer(PERIPETIE_SANS_DECOR_MS);
    expect(classes()).not.toContain('is-decor');
    const [page] = animations.jouees;
    expect(page.el).toHaveAttribute('data-parchemin', 'page');
    expect(page.options.duration).toBe(PARCHEMIN_PAGE_MS);
    // Le compte à rebours n'a pas attendu la scène.
    passer(1000);
    expect(screen.getByText('29 s')).toBeInTheDocument();
  });

  test('un toucher montre tout de suite le texte, sans presser « On passe »', () => {
    const onPasser = vi.fn();
    const { rerender } = render(ecran({ onPasser }));
    rerender(ecran({ onPasser, peripetie: PERIPETIE }));
    fireEvent.pointerDown(screen.getByTestId('gl-peripetie-overlay'));
    expect(classes()).not.toContain('is-decor');
    expect(animations.jouees).toHaveLength(0);
    // Le doigt se lève sur l'écran changé : le clic tombe sur « On passe ».
    const bouton = screen.getByRole('button', { name: 'On passe' });
    fireEvent.click(bouton, { detail: 1 });
    expect(onPasser).not.toHaveBeenCalled();
    fireEvent.pointerDown(bouton);
    fireEvent.click(bouton, { detail: 1 });
    expect(onPasser).toHaveBeenCalledTimes(1);
  });

  test('déjà là à la première lecture : rien ne se rejoue', () => {
    const { rerender } = render(ecran({ pret: false }));
    rerender(ecran({ pret: true, peripetie: PERIPETIE }));
    expect(classes()).not.toContain('is-en-scene');
    expect(classes()).not.toContain('is-decor');
    passer(PERIPETIE_SANS_DECOR_MS);
    expect(animations.jouees).toHaveLength(0);
  });

  test('passée, elle se renroule ; elle ne reste pas devant une question', () => {
    const { rerender } = render(ecran({ peripetie: PERIPETIE }));
    rerender(ecran());
    const overlay = screen.getByTestId('gl-peripetie-overlay');
    expect(overlay).toHaveClass('is-sortie');
    expect(overlay).not.toHaveAttribute('aria-modal');
    expect(overlay).toHaveTextContent('Une mangouste a volé le dé.');
    expect(animations.jouees[0].options.duration).toBe(PARCHEMIN_FERME_MS);
    let id;
    act(() => {
      id = glOverlayQueue.request('question');
    });
    expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
    act(() => glOverlayQueue.release(id));
    expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
  });

  test('mouvement réduit : le texte tout de suite, puis plus rien', () => {
    mouvementReduit();
    const { rerender } = render(ecran());
    rerender(ecran({ peripetie: PERIPETIE }));
    expect(classes()).not.toContain('is-decor');
    rerender(ecran());
    expect(screen.queryByTestId('gl-peripetie-overlay')).toBeNull();
  });
});

describe('Les rôles du jour : distribués équipe par équipe', () => {
  const ROUND = { number: 4, phase: 'ouverture', ordre: [5, 6] };
  const eleve = (playerId, role) => ({ playerId, role, prenom: `joueur-${playerId}` });
  const EQUIPES = [
    {
      id: 5,
      name: 'Licornes A',
      type: 'unicorn',
      rolesDuJour: [eleve(1, 'gestionnaire'), eleve(2, 'eclaireur')],
    },
    { id: 6, name: 'Gnomes B', type: 'gnome', rolesDuJour: [eleve(3, 'gestionnaire')] },
  ];
  const { duree } = donneDesRoles([2, 1]);
  const roles = (queue, props = {}) => (
    <GLProjectionRolesDuJour
      round={ROUND}
      equipesDuTour={EQUIPES}
      teams={[]}
      queue={queue}
      {...props}
    />
  );
  /** La projection regardait déjà quand le tour s'ouvre. */
  function ouvrir(props = {}) {
    const queue = createGlOverlayQueue();
    const vue = render(roles(queue, { ...props, round: null }));
    vue.rerender(roles(queue, props));
    return { ...vue, queue };
  }
  const panneau = () => screen.getByTestId('gl-projection-roles');
  const departs = () =>
    screen
      .getAllByTestId('gl-projection-roles-role')
      .map((li) => parseInt(li.style.getPropertyValue('--gl-donne'), 10));

  test('donneDesRoles : une équipe après l’autre ; une classe entière tient dans le temps', () => {
    const { departs: d } = donneDesRoles([2, 1]);
    expect(d[0][0]).toBeLessThan(d[0][1]);
    expect(d[1][0] - d[0][1]).toBeGreaterThan(d[0][1] - d[0][0]);
    const classe = donneDesRoles([8, 8, 8, 8]);
    expect(classe.departs.flat()).toEqual([...classe.departs.flat()].sort((a, b) => a - b));
    expect(classe.duree).toBeLessThanOrEqual(DONNE_MAX_MS + DONNE_POSE_MS);
    expect(donneDesRoles([]).departs).toEqual([]);
  });

  test('le tour s’ouvre : les cartes partent dans l’ordre, puis restent posées', () => {
    ouvrir();
    expect(panneau()).toHaveClass('is-donne');
    expect(departs()).toEqual([...departs()].sort((a, b) => a - b));
    passer(duree);
    expect(panneau()).not.toHaveClass('is-donne');
    expect(screen.getAllByTestId('gl-projection-roles-role')).toHaveLength(3);
  });

  test('projection rechargée pendant l’ouverture : les cartes sont déjà posées', () => {
    const queue = createGlOverlayQueue();
    const { rerender } = render(roles(queue, { pret: false, round: null }));
    rerender(roles(queue));
    expect(panneau()).not.toHaveClass('is-donne');
  });

  test('le récit passe d’abord : la donne se joue une fois, après lui', () => {
    const { rerender, queue } = ouvrir({ suspendu: true });
    passer(duree);
    rerender(roles(queue));
    expect(panneau()).toHaveClass('is-donne');
    passer(duree);
    rerender(roles(queue, { suspendu: true }));
    rerender(roles(queue));
    expect(panneau()).not.toHaveClass('is-donne');
  });

  test('en pilotée, le premier toucher pose toutes les cartes, le suivant ferme', () => {
    ouvrir({ fermable: true });
    const toucher = () => {
      fireEvent.pointerDown(panneau());
      fireEvent.click(panneau());
    };
    toucher();
    expect(panneau()).not.toHaveClass('is-donne');
    expect(panneau()).not.toHaveClass('is-sortie');
    toucher();
    // Il s'en va, et ne retient déjà plus le toucher : le geste du prof est dessous.
    expect(panneau()).toHaveClass('is-sortie');
    expect(panneau()).not.toHaveClass('is-fermable');
    passer(SORTIE_MS);
    expect(screen.queryByTestId('gl-projection-roles')).toBeNull();
  });

  test('au clavier aussi', () => {
    ouvrir({ fermable: true });
    fireEvent.keyDown(panneau(), { key: 'Enter' });
    expect(panneau()).not.toHaveClass('is-donne');
    fireEvent.keyDown(panneau(), { key: 'Enter' });
    expect(panneau()).toHaveClass('is-sortie');
  });
});

describe('Tablette', () => {
  test('le tiroir « L’équipe » sort en gardant sa page, hors d’atteinte', () => {
    const tiroir = (ouvert, section = 'equipe') => (
      <GLTenirTiroir ouvert={ouvert} section={section} gameId={7} onFermer={vi.fn()} />
    );
    const { rerender } = render(tiroir(true));
    rerender(tiroir(false));
    const panneau = screen.getByTestId('gl-tenir-tiroir');
    expect(panneau).toHaveClass('is-sortie');
    expect(panneau).toHaveAttribute('aria-hidden', 'true');
    expect(panneau).toHaveAttribute('inert');
    passer(SORTIE_MS);
    expect(screen.queryByTestId('gl-tenir-tiroir')).toBeNull();
  });

  test('la carte du moment change d’état en fondu ; ni au premier affichage, ni sans changement', () => {
    const carte = (moment) => (
      <GLTenirMoment moment={{ puces: [], ...moment }} gameId={7} membres={[]} />
    );
    const { rerender } = render(carte({ etat: 'geste', geste: 'lancer', libelle: 'Lancer' }));
    expect(animations.jouees).toHaveLength(0);
    rerender(carte({ etat: 'geste', geste: 'lancer', libelle: 'Lancer' }));
    expect(animations.jouees).toHaveLength(0);
    rerender(carte({ etat: 'geste', geste: 'lire', libelle: 'Lire' }));
    expect(animations.jouees.length).toBeGreaterThan(0);
    // Le papier ne bouge pas : seul ce qui est écrit dessus paraît.
    const papier = document.querySelector('.gl-tenir-moment__carte');
    for (const { el } of animations.jouees) expect(el.parentElement).toBe(papier);
  });

  test('mouvement réduit : la carte change d’un coup', () => {
    mouvementReduit();
    const carte = (geste) => (
      <GLTenirMoment
        moment={{ puces: [], etat: 'geste', geste, libelle: geste }}
        gameId={7}
        membres={[]}
      />
    );
    const { rerender } = render(carte('lancer'));
    rerender(carte('lire'));
    expect(animations.jouees).toHaveLength(0);
  });
});

describe('Compteurs', () => {
  test('les gemmes défilent une à une jusqu’au bon nombre', () => {
    const { container, rerender } = render(<GLCompteur valeur={2} />);
    const nombre = () => container.querySelector('.gl-compteur__nombre');
    expect(container).toHaveTextContent('2');
    expect(nombre().className).toBe('gl-compteur__nombre');
    rerender(<GLCompteur valeur={5} />);
    const vus = new Set();
    for (let t = 0; t < 1000; t += 16) {
      passer(16);
      vus.add(nombre().dataset.vu);
      // Un lecteur d'écran n'entend que le bon nombre.
      expect(container.textContent).toBe('5');
    }
    expect([...vus]).toEqual(['2', '3', '4', '5']);
    expect(nombre()).toHaveClass('is-monte');
    expect(nombre()).toHaveAttribute('data-quitte', '4');
    rerender(<GLCompteur valeur={4} />);
    passer(1000);
    expect(container).toHaveTextContent('4');
    expect(nombre()).toHaveClass('is-descend');
  });

  test('au palier, la jauge repart de zéro sans se vider devant la classe', () => {
    const { result, rerender } = renderHook(
      ({ valeur }) => useCompteur(valeur, { ms: 1200, descend: false }),
      { initialProps: { valeur: 95 } },
    );
    rerender({ valeur: 0 });
    expect(result.current).toBe(0);
    passer(400);
    expect(result.current).toBe(0);
    passer(1200);
    rerender({ valeur: 10 });
    passer(400);
    expect(result.current).toBeGreaterThan(0);
    expect(result.current).toBeLessThan(10);
    passer(1200);
    expect(result.current).toBe(10);
  });

  test('mouvement réduit : le nombre seul, tout de suite', () => {
    mouvementReduit();
    const { container, rerender } = render(<GLCompteur valeur={2} />);
    rerender(<GLCompteur valeur={9} />);
    expect(container.innerHTML).toBe('9');
  });

  test('le moment Lumière : la jauge part de l’ancien total et rejoint le nouveau', () => {
    const queue = createGlOverlayQueue();
    const lumiere = (total) => ({ active: true, total, palier: 100 });
    const bilan = { id: 9, eventType: 'lumiere_bilan', payload: { cartesGardees: 12, seance: 4 } };
    const vue = (props) => <GLProjectionLumiere queue={queue} pret {...props} />;
    const { rerender } = render(vue({ events: [], lumiere: lumiere(20) }));
    rerender(vue({ events: [bilan], lumiere: lumiere(32) }));
    const jauge = screen.getByTestId('gl-projection-lumiere-jauge').querySelector('progress');
    expect(jauge.value).toBe(20);
    passer(2500);
    expect(jauge.value).toBeGreaterThan(20);
    expect(jauge.value).toBeLessThan(32);
    passer(1500);
    expect(jauge.value).toBe(32);
  });
});

describe('La main passe au tableau', () => {
  const Consigne = ({ equipe, mouvement, sauf }) => {
    const ref = useRef(null);
    useMainQuiPasse(ref, equipe, { mouvement, sauf });
    return equipe == null ? null : <p ref={ref}>Équipe {equipe}</p>;
  };
  const combien = () => animations.jouees.length;

  test('elle glisse d’une équipe à l’autre, jamais au premier affichage ni pour la même équipe', () => {
    const { rerender } = render(<Consigne equipe={null} />);
    rerender(<Consigne equipe={3} />);
    expect(combien()).toBe(0);
    rerender(<Consigne equipe={5} />);
    expect(combien()).toBe(1);
    rerender(<Consigne equipe={5} />);
    rerender(<Consigne equipe={null} />);
    rerender(<Consigne equipe={5} />);
    expect(combien()).toBe(1);
    // La première équipe reprend la main au tour suivant : elle glisse aussi.
    rerender(<Consigne equipe={3} />);
    expect(combien()).toBe(2);
  });

  test('le fanion se soulève quand il prend la main, pas quand il la rend', () => {
    const fanion = (active) => (
      <Consigne equipe={active ? 'active' : 'repos'} mouvement="souleve" sauf={!active} />
    );
    const { rerender } = render(fanion(true));
    rerender(fanion(false));
    expect(combien()).toBe(0);
    rerender(fanion(true));
    expect(combien()).toBe(1);
    expect(animations.jouees[0].images[1].transform).toContain('translateY(-');
  });

  test('mouvement réduit : rien ne bouge', () => {
    mouvementReduit();
    const { rerender } = render(<Consigne equipe={3} />);
    rerender(<Consigne equipe={5} />);
    expect(combien()).toBe(0);
  });
});
