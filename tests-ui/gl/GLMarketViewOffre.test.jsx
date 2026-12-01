// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * E14 (audit G&L 2026-11-30, lot 12) — un `gl:market:trade-changed` d'un autre échange de la
 * classe recharge l'échange actif dans un NOUVEL objet, aux mêmes valeurs. La saisie en cours
 * (montant tapé, pas encore envoyé : l'envoi part à la sortie du champ) ne doit pas être
 * remise à la valeur du serveur. Elle ne se resynchronise que si le serveur change vraiment.
 */

let marketState;
vi.mock('../../src/gl/hooks/useGLMarketTrade.js', () => ({
  useGLMarketTrade: () => marketState,
}));
vi.mock('../../src/gl/hooks/useGLMarketPlace.js', () => ({
  useGLMarketPlace: () => ({ blocked: null, error: '' }),
}));

const { GLMarketView } = await import('../../src/gl/components/GLMarketView.jsx');

function makeTrade({ offerPower = 0, feuillets = [] } = {}) {
  return {
    id: 7,
    status: 'negotiating',
    frozen: false,
    sides: [
      {
        playerId: 1,
        pseudo: 'Moi',
        offerHealth: 0,
        offerPower,
        offerFeuillets: feuillets.map((code) => ({ feuilletCode: code })),
        accepted: false,
      },
      {
        playerId: 2,
        pseudo: 'Camarade',
        offerHealth: 0,
        offerPower: 0,
        offerFeuillets: [],
        accepted: false,
      },
    ],
  };
}

function makeMarket(trade) {
  return {
    activeTrade: trade,
    activeTradeId: trade?.id ?? null,
    trades: trade ? [trade] : [],
    classmates: [],
    ownFeuillets: [],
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

function renderView() {
  return render(<GLMarketView token="t" classId={3} playerId={1} marketPlaceEnabled={false} />);
}

describe('GLMarketView — saisie de l’offre (E14)', () => {
  beforeEach(() => {
    marketState = makeMarket(makeTrade());
  });

  test('un rechargement aux mêmes valeurs (nouvel objet) garde le montant tapé', () => {
    const { rerender } = renderView();
    const input = screen.getByLabelText(/Gemmes/);
    fireEvent.change(input, { target: { value: '5' } });
    expect(input).toHaveValue(5);

    // Un autre échange de la classe bouge : l'échange actif est relu, mêmes valeurs serveur.
    marketState = makeMarket(makeTrade());
    rerender(<GLMarketView token="t" classId={3} playerId={1} marketPlaceEnabled={false} />);

    expect(screen.getByLabelText(/Gemmes/)).toHaveValue(5);
  });

  test('une valeur serveur qui change vraiment resynchronise la saisie', () => {
    const { rerender } = renderView();
    fireEvent.change(screen.getByLabelText(/Gemmes/), { target: { value: '5' } });

    marketState = makeMarket(makeTrade({ offerPower: 3 }));
    rerender(<GLMarketView token="t" classId={3} playerId={1} marketPlaceEnabled={false} />);

    expect(screen.getByLabelText(/Gemmes/)).toHaveValue(3);
  });
});
