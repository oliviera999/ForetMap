import { useRef } from 'react';
import { describe, test, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  basculerMenuSeance,
  declarerModeSeance,
  useDeclarerModeSeance,
  useFocusDuMenuSeance,
  useGlModeSeance,
} from '../../src/gl/utils/glModeSeance.js';
import { GLTopBar } from '../../src/gl/components/GLTopBar.jsx';

const TABS = [
  { id: 'maps', label: 'Le chemin', icon: '🗺️' },
  { id: 'mj', label: 'Console du prof', icon: '🎲' },
];

/** La barre telle qu'`AppGL` la monte : elle lit le mode séance déclaré par l'écran du tour. */
function Barre(props) {
  const seance = useGlModeSeance();
  return (
    <GLTopBar
      tabs={TABS}
      activeTab="mj"
      onTabChange={() => {}}
      auth={{ displayName: 'Prof Test', userType: 'gl_admin' }}
      onLogout={() => {}}
      onOpenProfile={() => {}}
      seance={seance}
      {...props}
    />
  );
}

/** Le bandeau de `GLTourScreen`, réduit à ce qui regarde le mode séance. */
function EcranDuTour({ partie = 'Sixième B', tour = 'Tour 2 · À vous de jouer', actif = true }) {
  useDeclarerModeSeance({ actif, partie, tour });
  const seance = useGlModeSeance();
  const ref = useRef(null);
  useFocusDuMenuSeance(ref, !!seance?.menu);
  return (
    <header>
      <p data-testid="titre">{seance?.tour}</p>
      {seance && !seance.menu ? (
        <button ref={ref} type="button" onClick={() => basculerMenuSeance(true)}>
          Menu
        </button>
      ) : null}
    </header>
  );
}

describe('mode séance de la console (K7)', () => {
  afterEach(() => cleanup());

  test('hors séance : la barre garde ses onglets et son compte', () => {
    render(<Barre />);
    expect(screen.getByRole('tab', { name: 'Console du prof' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  test('écran du tour monté : la barre laisse la place à son bandeau ; ni onglets ni compte', () => {
    render(
      <>
        <Barre />
        <EcranDuTour />
      </>,
    );
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Déconnexion' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
  });

  test('« Menu » redéplie les onglets ; « Réduire le menu » les range', () => {
    render(
      <>
        <Barre />
        <EcranDuTour />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.getByRole('tab', { name: 'Le chemin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument();
    const replier = screen.getByRole('button', { name: 'Réduire le menu' });
    expect(replier).toHaveAttribute('aria-expanded', 'true');
    // Le bouton touché a disparu : le focus est passé à celui qui le remplace.
    expect(replier).toHaveFocus();
    fireEvent.click(replier);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus();
  });

  test('le titre du tour suit la phase sans quitter le mode séance', () => {
    const { rerender } = render(
      <>
        <Barre />
        <EcranDuTour tour="Tour 2 · À vous de jouer" />
      </>,
    );
    rerender(
      <>
        <Barre />
        <EcranDuTour tour="Tour 2 · Le voile avance" />
      </>,
    );
    expect(screen.getByTestId('titre')).toHaveTextContent('Tour 2 · Le voile avance');
  });

  test('en quittant l’écran du tour, la barre revient ; le menu déplié ne survit pas à la séance', () => {
    const { rerender } = render(
      <>
        <Barre />
        <EcranDuTour />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    rerender(
      <>
        <Barre />
      </>,
    );
    expect(screen.queryByRole('button', { name: 'Réduire le menu' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Console du prof' })).toBeInTheDocument();
    // Séance suivante : menu replié.
    rerender(
      <>
        <Barre />
        <EcranDuTour />
      </>,
    );
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
  });

  test('une partie qui ne joue pas « Tenir à deux » ne déclare rien', () => {
    render(
      <>
        <Barre />
        <EcranDuTour actif={false} />
      </>,
    );
    expect(screen.getByRole('tab', { name: 'Console du prof' })).toBeInTheDocument();
  });

  test('une fermeture tardive ne referme pas la déclaration suivante', () => {
    const vu = vi.fn();
    function Temoin() {
      vu(useGlModeSeance());
      return null;
    }
    render(<Temoin />);
    let fermerA;
    let fermerB;
    act(() => {
      fermerA = declarerModeSeance({ partie: 'A', tour: 'Tour 1' });
    });
    act(() => {
      fermerB = declarerModeSeance({ partie: 'B', tour: 'Tour 1' });
    });
    act(() => fermerA());
    expect(vu.mock.lastCall[0]).toMatchObject({ partie: 'B' });
    act(() => fermerB());
    expect(vu.mock.lastCall[0]).toBeNull();
  });
});
