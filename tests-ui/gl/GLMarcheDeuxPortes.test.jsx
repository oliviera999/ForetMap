// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

/**
 * Le Marché à deux portes (`DEC-109`, lot compte-4) : dans une classe qui joue « Tenir à deux »,
 * « La caravane → Le Marché » montre deux grandes cartes, « Donner » et « Le Comptoir », pas
 * d'onglets ni de formulaire d'annonce. Le lien « Les annonces » n'existe que si le serveur dit
 * la place et l'échange à deux ouverts (`gameplay.tenir_marche_annonces`).
 */

let marketState;
let placeState;
vi.mock('../../src/gl/hooks/useGLMarketTrade.js', () => ({
  useGLMarketTrade: () => marketState,
}));
vi.mock('../../src/gl/hooks/useGLMarketPlace.js', () => ({
  useGLMarketPlace: () => placeState,
}));

const { GLMarketView } = await import('../../src/gl/components/GLMarketView.jsx');

function makeMarket() {
  return {
    activeTrade: null,
    activeTradeId: null,
    trades: [],
    classmates: [
      { id: 2, pseudo: 'eleve-b', teamName: 'Les Fougères', powerPoints: null },
      { id: 3, pseudo: 'eleve-c', teamName: 'Les Lichens', powerPoints: null },
    ],
    ownFeuillets: [{ feuilletCode: 'F001', titre: 'Une page' }],
    error: '',
    busy: false,
    updateOffer: vi.fn(),
    setAccepted: vi.fn(),
    cancelTrade: vi.fn(),
    startTrade: vi.fn(),
    selectTrade: vi.fn(),
    refreshAll: vi.fn(async () => {}),
  };
}

function makePlace(extra = {}) {
  return {
    annonces: [],
    annoncesOuvertes: false,
    parures: {
      catalogue: [
        {
          code: 'P1',
          nom: 'Écharpe',
          prix: 2,
          description: 'Une écharpe.',
          disponible: true,
          acquise: false,
        },
      ],
      portees: [],
    },
    blocked: null,
    error: '',
    notice: null,
    busy: false,
    createAnnonce: vi.fn(),
    deleteAnnonce: vi.fn(),
    repondreAnnonce: vi.fn(),
    donner: vi.fn(async () => ({ ok: true })),
    acheterParure: vi.fn(),
    ...extra,
  };
}

function renderTenir(props = {}) {
  return render(<GLMarketView token="t" classId={3} playerId={1} gemmesSeules {...props} />);
}

beforeEach(() => {
  marketState = makeMarket();
  placeState = makePlace();
});

describe('Le Marché à deux portes (DEC-109)', () => {
  test('réglage éteint : deux cartes, mot pour mot, ni onglet ni formulaire « Type »', () => {
    renderTenir();
    const portes = screen.getByTestId('gl-marche-portes');
    const cartes = within(portes).getAllByRole('button');
    expect(cartes.map((b) => b.textContent)).toEqual(['Donner', 'Le Comptoir']);
    for (const carte of cartes) expect(carte).toHaveAttribute('aria-pressed', 'false');

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByLabelText('Type')).toBeNull();
    expect(screen.queryByText('Publier une annonce')).toBeNull();
    expect(screen.queryByTestId('gl-market-place')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Proposer un échange' })).toBeNull();
    expect(screen.queryByText('Les annonces')).toBeNull();
  });

  test('l’encart se réduit à deux phrases, une par porte', () => {
    renderTenir();
    const note = screen.getByRole('note', { name: 'Règles du marché' });
    expect(within(note).getByText('Comment fonctionne le marché ?')).toBeInTheDocument();
    const phrases = [...note.querySelectorAll('p')].map((p) => p.textContent);
    expect(phrases).toEqual([
      'Donner : ce que tu donnes part tout de suite.',
      'Le Comptoir : une parure achetée est à toi toute l’année.',
    ]);
    expect(note.querySelectorAll('li')).toHaveLength(0);
    expect(note.textContent).not.toMatch(/c[œo]eur/i);
  });

  test('« Donner » ouvre le don existant : les camarades, sans « Proposer un échange »', async () => {
    renderTenir();
    fireEvent.click(screen.getByRole('button', { name: 'Donner' }));
    expect(screen.getByRole('button', { name: 'Donner' })).toHaveAttribute('aria-pressed', 'true');
    const panneau = screen.getByTestId('gl-marche-donner');
    expect(within(panneau).getByText('eleve-b')).toBeInTheDocument();
    expect(within(panneau).getByText('eleve-c')).toBeInTheDocument();
    expect(within(panneau).queryByRole('button', { name: 'Proposer un échange' })).toBeNull();

    // Le don d'avant : des gemmes ou une page, à un membre de la caravane.
    fireEvent.click(within(panneau).getAllByRole('button', { name: 'Don' })[0]);
    const nature = within(panneau).getByLabelText('Nature du don');
    expect([...nature.querySelectorAll('option')].map((o) => o.value)).toEqual(['gemmes', 'page']);
    fireEvent.submit(nature.closest('form'));
    expect(placeState.donner).toHaveBeenCalledWith({ receveurId: 2, gemmes: 1 });
  });

  test('« Le Comptoir » ouvre les parures ; retoucher la carte referme la porte', () => {
    renderTenir();
    fireEvent.click(screen.getByRole('button', { name: 'Le Comptoir' }));
    expect(screen.getByTestId('gl-market-comptoir')).toBeInTheDocument();
    expect(screen.getByText('Écharpe')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-marche-donner')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Le Comptoir' }));
    expect(screen.queryByTestId('gl-market-comptoir')).toBeNull();
    expect(screen.getByRole('button', { name: 'Le Comptoir' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  test('parures coupées : la carte « Le Comptoir » est absente, jamais grisée', () => {
    renderTenir({ paruresEnabled: false });
    const cartes = within(screen.getByTestId('gl-marche-portes')).getAllByRole('button');
    expect(cartes.map((b) => b.textContent)).toEqual(['Donner']);
    const note = screen.getByRole('note', { name: 'Règles du marché' });
    expect(note.textContent).not.toMatch(/Comptoir/);
  });

  test('réglage allumé : le lien « Les annonces » rouvre la place et les échanges', () => {
    placeState = makePlace({ annoncesOuvertes: true });
    renderTenir();
    // Les deux portes restent l'écran d'arrivée.
    expect(screen.queryByTestId('gl-market-place')).toBeNull();
    const lien = screen.getByRole('button', { name: 'Les annonces' });
    expect(lien).toHaveAttribute('aria-expanded', 'false');
    // Le rang discret de la charte (`DEC-162`) : `GLButton` « ghost ».
    expect(lien).toHaveClass('gl-btn', 'gl-btn--ghost', 'gl-marche-lien');

    fireEvent.click(lien);
    expect(lien).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('gl-market-place')).toBeInTheDocument();
    expect(screen.getByLabelText('Type')).toBeInTheDocument();
    // La place et les échanges ; le Comptoir garde sa carte, pas d'onglet en double.
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['La place', 'Échanges']);
    // Un seul encart « Règles du marché » à la fois (celui de La place).
    expect(screen.getAllByRole('note', { name: 'Règles du marché' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Échanges' }));
    expect(screen.getAllByRole('button', { name: 'Proposer un échange' })).toHaveLength(2);

    // Une porte referme les annonces.
    fireEvent.click(screen.getByRole('button', { name: 'Donner' }));
    expect(screen.queryByTestId('gl-market-place')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByTestId('gl-marche-donner')).toBeInTheDocument();
  });

  test('le réglage s’éteint pendant que les annonces sont ouvertes : l’écran revient aux deux portes', () => {
    placeState = makePlace({ annoncesOuvertes: true });
    const { rerender } = renderTenir();
    fireEvent.click(screen.getByRole('button', { name: 'Les annonces' }));
    expect(screen.getByTestId('gl-market-place')).toBeInTheDocument();

    placeState = makePlace({ annoncesOuvertes: false });
    rerender(<GLMarketView token="t" classId={3} playerId={1} gemmesSeules />);
    expect(screen.queryByTestId('gl-market-place')).toBeNull();
    expect(screen.queryByText('Les annonces')).toBeNull();
    expect(screen.getByRole('note', { name: 'Règles du marché' })).toBeInTheDocument();
  });

  test('le refus du serveur se lit sur l’écran à deux portes', () => {
    placeState = makePlace({ error: 'Le Marché se fait au Comptoir et par des dons.' });
    renderTenir();
    expect(screen.getByText('Le Marché se fait au Comptoir et par des dons.')).toBeInTheDocument();
  });

  test('élève en retrait : l’écran neutre d’avant, aucune porte', () => {
    placeState = makePlace({ blocked: 'MARCHE_RETRAIT' });
    renderTenir();
    expect(screen.getByTestId('gl-market-blocked')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-marche-portes')).toBeNull();
  });

  test('jeu classique (classe sans partie « Tenir ») : l’écran d’avant, ses trois onglets', () => {
    render(<GLMarketView token="t" classId={3} playerId={1} />);
    expect(screen.queryByTestId('gl-marche-portes')).toBeNull();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'La place',
      'Échanges',
      'Comptoir',
    ]);
    expect(screen.getByLabelText('Type')).toBeInTheDocument();
  });
});
