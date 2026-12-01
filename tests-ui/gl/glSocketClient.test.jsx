// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

function createFakeSocket() {
  return {
    connected: false,
    disconnect: vi.fn(),
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  };
}

let fakeSocket;

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => fakeSocket),
}));

import { io } from 'socket.io-client';
import {
  acquireGlSocket,
  subscribeGlGame,
  subscribeGlClass,
  resubscribeGlGame,
  isGlGameSubscriptionRefused,
  resetGlSocketClientForTests,
  glSocketClientOpenCount,
} from '../../src/gl/realtime/glSocketClient.js';
import { getSocketIoClientOptions } from '../../src/utils/socketIoClientOptions.js';

describe('glSocketClient', () => {
  beforeEach(() => {
    fakeSocket = createFakeSocket();
    io.mockClear();
  });

  afterEach(() => {
    resetGlSocketClientForTests();
  });

  it('n’ouvre qu’un io() par jeton et le ferme au dernier release', () => {
    const a = acquireGlSocket('tok');
    const b = acquireGlSocket('tok');
    expect(io).toHaveBeenCalledTimes(1);
    expect(io.mock.calls[0][1]).toEqual(
      expect.objectContaining(getSocketIoClientOptions({ allowWebsocket: false })),
    );
    expect(glSocketClientOpenCount()).toBe(1);
    expect(a.socket).toBe(b.socket);
    a.release();
    expect(fakeSocket.disconnect).not.toHaveBeenCalled();
    expect(glSocketClientOpenCount()).toBe(1);
    b.release();
    expect(fakeSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(glSocketClientOpenCount()).toBe(0);
  });

  it('réémet subscribe:gl-game pour chaque abonnement actif', () => {
    fakeSocket.connected = true;
    acquireGlSocket('tok');
    const unsub = subscribeGlGame('tok', 12);
    expect(fakeSocket.emit).toHaveBeenCalledWith('subscribe:gl-game', { gameId: '12' });
    unsub();
  });
});

/**
 * Audit G&L du 01/12, A18 : la revérification serveur sort une socket de sa salle et émet
 * `gl:game:subscription-refused` / `gl:class:subscription-refused`. Le client n'écoutait pas ce
 * refus : un élève remis dans son équipe ne recevait plus rien jusqu'au rechargement.
 */
describe('glSocketClient — refus d’abonnement (A18)', () => {
  /** Écouteurs posés par le client sur la fausse socket, par nom d'évènement. */
  function handlers(socket, name) {
    return socket.on.mock.calls.filter(([n]) => n === name).map(([, fn]) => fn);
  }
  function fire(socket, name, payload) {
    const list = handlers(socket, name);
    expect(list.length, `écouteur « ${name} » posé`).toBeGreaterThan(0);
    for (const fn of list) fn(payload);
  }
  function gameSubscribes(socket, gameId) {
    return socket.emit.mock.calls.filter(
      ([n, p]) => n === 'subscribe:gl-game' && String(p?.gameId) === String(gameId),
    ).length;
  }
  function classSubscribes(socket, classId) {
    return socket.emit.mock.calls.filter(
      ([n, p]) => n === 'subscribe:gl-class' && String(p?.classId) === String(classId),
    ).length;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    fakeSocket = createFakeSocket();
    fakeSocket.connected = true;
    io.mockClear();
  });

  afterEach(() => {
    resetGlSocketClientForTests();
    vi.useRealTimers();
  });

  it('refus → réabonnement différé, sans perdre le compteur de la salle', () => {
    acquireGlSocket('tok');
    const onRefused = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRefused });
    const unsub2 = subscribeGlGame('tok', 12);
    const avant = gameSubscribes(fakeSocket, 12);

    fire(fakeSocket, 'gl:game:subscription-refused', {
      gameId: 12,
      error: 'Accès refusé à cette partie',
    });
    expect(onRefused).toHaveBeenCalledTimes(1);
    expect(onRefused).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: '12', retryInMs: 15_000 }),
    );
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(true);

    vi.advanceTimersByTime(14_999);
    expect(gameSubscribes(fakeSocket, 12)).toBe(avant);
    vi.advanceTimersByTime(1);
    expect(gameSubscribes(fakeSocket, 12)).toBe(avant + 1);

    // Un des deux abonnés part : la salle reste suivie (compteur conservé).
    unsub2();
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: '12' });
    const n = gameSubscribes(fakeSocket, 12);
    vi.advanceTimersByTime(30_000);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    unsub();
  });

  it('refus répétés → délai croissant (15 s, 30 s, puis 60 s au plus), sans boucle', () => {
    acquireGlSocket('tok');
    const onRefused = vi.fn();
    const unsub = subscribeGlGame('tok', 7, { onRefused });
    const delais = [];
    for (let i = 0; i < 5; i += 1) {
      fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 7 });
      delais.push(onRefused.mock.calls.at(-1)[0].retryInMs);
      const n = gameSubscribes(fakeSocket, 7);
      vi.advanceTimersByTime(delais[i] - 1);
      expect(gameSubscribes(fakeSocket, 7), `pas de réémission avant ${delais[i]} ms`).toBe(n);
      vi.advanceTimersByTime(1);
      expect(gameSubscribes(fakeSocket, 7)).toBe(n + 1);
      // Sans nouveau refus, aucune autre réémission.
      vi.advanceTimersByTime(600_000);
      expect(gameSubscribes(fakeSocket, 7)).toBe(n + 1);
    }
    expect(delais).toEqual([15_000, 30_000, 60_000, 60_000, 60_000]);
    unsub();
  });

  it('un autre abonnement ne contourne pas le délai d’une salle refusée', () => {
    acquireGlSocket('tok');
    const unsub = subscribeGlGame('tok', 7);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 7 });
    const n = gameSubscribes(fakeSocket, 7);
    const unsubClasse = subscribeGlClass('tok', 3);
    expect(gameSubscribes(fakeSocket, 7)).toBe(n);
    unsubClasse();
    unsub();
  });

  it('salle libérée → plus rien', () => {
    acquireGlSocket('tok');
    const unsub = subscribeGlGame('tok', 9);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 9 });
    unsub();
    const n = gameSubscribes(fakeSocket, 9);
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 9)).toBe(n);
    expect(isGlGameSubscriptionRefused('tok', 9)).toBe(false);
    // Un refus tardif pour une salle quittée est ignoré.
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 9 });
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 9)).toBe(n);
  });

  it('socket relâchée → aucun minuteur ne survit', () => {
    const { release } = acquireGlSocket('tok');
    subscribeGlGame('tok', 4);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 4 });
    release();
    const n = gameSubscribes(fakeSocket, 4);
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 4)).toBe(n);
  });

  it('salle de classe refusée → même réabonnement différé', () => {
    acquireGlSocket('tok');
    const onRefused = vi.fn();
    const unsub = subscribeGlClass('tok', 5, { onRefused });
    fire(fakeSocket, 'gl:class:subscription-refused', { classId: 5 });
    expect(onRefused).toHaveBeenCalledWith(
      expect.objectContaining({ classId: '5', retryInMs: 15_000 }),
    );
    const n = classSubscribes(fakeSocket, 5);
    vi.advanceTimersByTime(15_000);
    expect(classSubscribes(fakeSocket, 5)).toBe(n + 1);
    unsub();
  });

  it('resubscribeGlGame réabonne tout de suite et annule le délai en cours', () => {
    acquireGlSocket('tok');
    const unsub = subscribeGlGame('tok', 12);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    const n = gameSubscribes(fakeSocket, 12);
    expect(resubscribeGlGame('tok', 12)).toBe(true);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    // Salle non suivie : rien.
    expect(resubscribeGlGame('tok', 99)).toBe(false);
    unsub();
  });

  it('un évènement reçu de la partie remet le délai à 15 s', () => {
    acquireGlSocket('tok');
    const onRefused = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRefused });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    vi.advanceTimersByTime(15_000);
    fire(fakeSocket, 'gl:game:event', { gameId: 12, eventType: 'tour' });
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(false);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    expect(onRefused.mock.calls.at(-1)[0].retryInMs).toBe(15_000);
    unsub();
  });
});
