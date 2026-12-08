// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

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

/**
 * J23 (audit G&L 2026-12-01) — depuis E14, la saisie n'était remise aux valeurs du serveur que
 * si celles-ci changeaient. Un envoi refusé (409 `TRADE_FROZEN`…) laissait donc le montant tapé
 * à l'écran alors que le serveur gardait l'ancien, et un gel reçu avant la sortie du champ
 * grisait le champ sur la valeur tapée, jamais envoyée.
 */
describe('GLMarketView — offre refusée ou gelée (J23)', () => {
  beforeEach(() => {
    marketState = makeMarket(makeTrade());
  });

  test('un envoi refusé à la sortie du champ remet les valeurs du serveur', async () => {
    marketState.updateOffer = vi.fn(() => Promise.reject(new Error('TRADE_FROZEN')));
    renderView();
    const input = screen.getByLabelText(/Gemmes/);
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input);
    expect(marketState.updateOffer).toHaveBeenCalledWith(0, 5, []);
    await waitFor(() => expect(screen.getByLabelText(/Gemmes/)).toHaveValue(0));
  });

  test('une page cochée puis refusée par le serveur est décochée', async () => {
    marketState.ownFeuillets = [{ feuilletCode: 'F1', titre: 'Page du chêne' }];
    marketState.updateOffer = vi.fn(() => Promise.reject(new Error('TRADE_FROZEN')));
    renderView();
    const box = screen.getByRole('checkbox', { name: /Page du chêne/ });
    fireEvent.click(box);
    expect(marketState.updateOffer).toHaveBeenCalledWith(0, 0, ['F1']);
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: /Page du chêne/ })).not.toBeChecked(),
    );
  });

  test('un gel reçu avant la sortie du champ remet les valeurs du serveur', () => {
    const { rerender } = renderView();
    fireEvent.change(screen.getByLabelText(/Gemmes/), { target: { value: '5' } });

    // Le camarade coche « J’accepte » : l'échange est relu gelé, aux mêmes valeurs serveur.
    marketState = makeMarket({ ...makeTrade(), frozen: true });
    rerender(<GLMarketView token="t" classId={3} playerId={1} marketPlaceEnabled={false} />);

    const input = screen.getByLabelText(/Gemmes/);
    expect(input).toBeDisabled();
    expect(input).toHaveValue(0);
  });
});
