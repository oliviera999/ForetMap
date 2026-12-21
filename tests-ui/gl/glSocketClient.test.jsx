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
import { getSocketIoClientOptions } from '../../src/shared/realtime/socketIoClientOptions.js';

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

  /**
   * Audit G&L du 02/12, A26 : le serveur accuse un abonnement accepté (`gl:game:subscribed`,
   * `gl:class:subscribed`). Après un refus, l'accusé (ou un évènement de la salle) efface le refus
   * et prévient les abonnés (`onRetour`) ; sans refus, rien. `onRefused` reçoit `reessayer()`.
   */
  it('A26 : accusé après un refus → onRetour, la partie n’est plus refusée', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    expect(onRetour).not.toHaveBeenCalled();
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    expect(onRetour).toHaveBeenCalledWith({ gameId: '12' });
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(false);
    // Plus de réabonnement différé : le minuteur du refus est tombé.
    const n = gameSubscribes(fakeSocket, 12);
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n);
    // Un second accusé, sans refus : rien.
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('J32 : accusé déjà reçu, sans refus préalable → rien de plus', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const onRefused = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour, onRefused });
    // Premier accusé : l'abonné en attente relit une fois (J32).
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    // Accusés et évènements suivants, sans refus : rien.
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    fire(fakeSocket, 'gl:game:event', { gameId: 12, eventType: 'tour' });
    expect(onRetour).toHaveBeenCalledTimes(1);
    expect(onRefused).not.toHaveBeenCalled();
    unsub();
  });

  it('A26 : un évènement de la partie après un refus vaut retour', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    fire(fakeSocket, 'gl:game:event', { gameId: 12, eventType: 'tour' });
    expect(onRetour).toHaveBeenCalledTimes(1);
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(false);
    unsub();
  });

  it('A26 : un abonné désinscrit n’est plus prévenu ; un accusé pour une autre partie ne compte pas', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const autre = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    const unsubAutre = subscribeGlGame('tok', 12, { onRetour: autre });
    unsubAutre();
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 13 });
    expect(onRetour).not.toHaveBeenCalled();
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(true);
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    expect(autre).not.toHaveBeenCalled();
    unsub();
  });

  it('A26 : reessayer() réabonne tout de suite, une fois, au premier refus d’une série seulement', () => {
    acquireGlSocket('tok');
    const onRefused = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRefused });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    const premier = onRefused.mock.calls.at(-1)[0];
    expect(typeof premier.reessayer).toBe('function');
    const n = gameSubscribes(fakeSocket, 12);
    expect(premier.reessayer()).toBe(true);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    // Une seconde fois : rien (le délai en cours reste annulé, aucune boucle).
    expect(premier.reessayer()).toBe(false);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    // Nouveau refus de la même série : reessayer() n'agit plus, le délai de 30 s s'applique.
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    const second = onRefused.mock.calls.at(-1)[0];
    expect(second.retryInMs).toBe(30_000);
    expect(second.reessayer()).toBe(false);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    vi.advanceTimersByTime(30_000);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 2);
    // Après un retour, une nouvelle série rouvre reessayer().
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    expect(onRefused.mock.calls.at(-1)[0].reessayer()).toBe(true);
    unsub();
  });

  it('A26 : reconnexion — la partie reste refusée jusqu’à l’accusé, qui prévient les abonnés', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    const n = gameSubscribes(fakeSocket, 12);
    fire(fakeSocket, 'connect');
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    expect(isGlGameSubscriptionRefused('tok', 12)).toBe(true);
    // Le minuteur d'avant la reconnexion ne survit pas.
    vi.advanceTimersByTime(600_000);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('A26 : salle de classe — accusé ou évènement du Marché après refus → onRetour ; reessayer()', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const onRefused = vi.fn();
    const unsub = subscribeGlClass('tok', 5, { onRetour, onRefused });
    fire(fakeSocket, 'gl:market:trade-changed', { classId: 5 });
    fire(fakeSocket, 'gl:class:subscribed', { classId: 5 });
    expect(onRetour).not.toHaveBeenCalled();
    fire(fakeSocket, 'gl:class:subscription-refused', { classId: 5 });
    const n = classSubscribes(fakeSocket, 5);
    expect(onRefused.mock.calls.at(-1)[0].reessayer()).toBe(true);
    expect(classSubscribes(fakeSocket, 5)).toBe(n + 1);
    fire(fakeSocket, 'gl:class:subscribed', { classId: 5 });
    expect(onRetour).toHaveBeenCalledWith({ classId: '5' });
    fire(fakeSocket, 'gl:class:subscription-refused', { classId: 5 });
    fire(fakeSocket, 'gl:market:trade-changed', { classId: 5 });
    expect(onRetour).toHaveBeenCalledTimes(2);
    unsub();
  });

  /**
   * Audit G&L du 03/12, J31 : un abonné qui arrive pendant un refus (assistant de sort, Marché…
   * ouvert pendant le délai) n'était jamais prévenu. Il reçoit tout de suite le dernier détail du
   * refus, avec la même fermeture `reessayer()`.
   */
  it('J31 : second abonné pendant un refus de partie → onRefused une fois, avec le détail', () => {
    acquireGlSocket('tok');
    const premier = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRefused: premier });
    fire(fakeSocket, 'gl:game:subscription-refused', {
      gameId: 12,
      error: 'Accès refusé à cette partie',
    });
    const detailInitial = premier.mock.calls.at(-1)[0];
    const second = vi.fn();
    const unsub2 = subscribeGlGame('tok', 12, { onRefused: second });
    expect(second).toHaveBeenCalledTimes(1);
    const recu = second.mock.calls[0][0];
    expect(recu).toEqual(
      expect.objectContaining({
        gameId: '12',
        error: 'Accès refusé à cette partie',
        attempts: 1,
        retryInMs: 15_000,
      }),
    );
    // Même fermeture : un seul réabonnement immédiat pour la série, quel que soit l'abonné.
    expect(recu.reessayer).toBe(detailInitial.reessayer);
    const n = gameSubscribes(fakeSocket, 12);
    expect(recu.reessayer()).toBe(true);
    expect(detailInitial.reessayer()).toBe(false);
    expect(gameSubscribes(fakeSocket, 12)).toBe(n + 1);
    // Le premier abonné n'est pas reprévenu ; rien d'autre ensuite.
    expect(premier).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    expect(second).toHaveBeenCalledTimes(1);
    unsub2();
    unsub();
  });

  it('J31 : second abonné pendant un refus de classe → onRefused une fois, avec le détail', () => {
    acquireGlSocket('tok');
    const unsub = subscribeGlClass('tok', 5);
    fire(fakeSocket, 'gl:class:subscription-refused', { classId: 5, error: 'Classe fermée' });
    const second = vi.fn();
    const unsub2 = subscribeGlClass('tok', 5, { onRefused: second });
    expect(second).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith(
      expect.objectContaining({ classId: '5', error: 'Classe fermée', retryInMs: 15_000 }),
    );
    vi.advanceTimersByTime(5_000);
    expect(second).toHaveBeenCalledTimes(1);
    unsub2();
    unsub();
  });

  it('J31 : abonné défaillant pendant un refus → l’abonnement tient ; salle non refusée → rien', () => {
    acquireGlSocket('tok');
    const unsubLibre = subscribeGlGame('tok', 13, { onRefused: vi.fn() });
    const unsub = subscribeGlGame('tok', 12);
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    let unsub2;
    expect(() => {
      unsub2 = subscribeGlGame('tok', 12, {
        onRefused: () => {
          throw new Error('boum');
        },
      });
    }).not.toThrow();
    expect(typeof unsub2).toBe('function');
    const tardif = vi.fn();
    const unsub3 = subscribeGlGame('tok', 13, { onRefused: tardif });
    expect(tardif).not.toHaveBeenCalled();
    unsub3();
    unsub2();
    unsub();
    unsubLibre();
  });

  /**
   * Audit G&L du 03/12, J32 : un évènement émis entre la première lecture d'un écran et son entrée
   * dans la salle était perdu. Au premier accusé de sa salle, chaque abonné relit (`onRetour`), une
   * fois ; les accusés suivants (réémis à chaque nouvel abonnement) ne le préviennent plus.
   */
  it('J32 : premier accusé → onRetour une fois par abonné en attente', () => {
    acquireGlSocket('tok');
    const a = vi.fn();
    const b = vi.fn();
    const unsubA = subscribeGlGame('tok', 12, { onRetour: a });
    const unsubB = subscribeGlGame('tok', 12, { onRetour: b });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith({ gameId: '12' });
    expect(b).toHaveBeenCalledTimes(1);
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    unsubB();
    unsubA();
  });

  it('J32 : second abonnement → seul le nouvel abonné relit à l’accusé', () => {
    acquireGlSocket('tok');
    const ancien = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour: ancien });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(ancien).toHaveBeenCalledTimes(1);
    const nouveau = vi.fn();
    const unsubNouveau = subscribeGlGame('tok', 12, { onRetour: nouveau });
    // Le nouvel abonnement réémet toutes les salles : le serveur accuse de nouveau.
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(nouveau).toHaveBeenCalledTimes(1);
    expect(ancien).toHaveBeenCalledTimes(1);
    // Un abonné d'une autre salle n'est pas concerné par cet accusé.
    const classe = vi.fn();
    const unsubClasse = subscribeGlClass('tok', 12, { onRetour: classe });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(classe).not.toHaveBeenCalled();
    fire(fakeSocket, 'gl:class:subscribed', { classId: 12 });
    expect(classe).toHaveBeenCalledTimes(1);
    expect(nouveau).toHaveBeenCalledTimes(1);
    unsubClasse();
    unsubNouveau();
    unsub();
  });

  it('J32 : évènement reçu avant l’accusé → pas d’onRetour, ni à l’accusé suivant', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:event', { gameId: 12, eventType: 'tour' });
    expect(onRetour).not.toHaveBeenCalled();
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).not.toHaveBeenCalled();
    const marche = vi.fn();
    const unsubMarche = subscribeGlClass('tok', 5, { onRetour: marche });
    fire(fakeSocket, 'gl:market:trade-changed', { classId: 5 });
    fire(fakeSocket, 'gl:class:subscribed', { classId: 5 });
    expect(marche).not.toHaveBeenCalled();
    unsubMarche();
    unsub();
  });

  it('J32 : refus avant le premier accusé → un seul onRetour au retour', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:subscription-refused', { gameId: 12 });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('J32 : reconnexion sans refus → l’indicateur n’est pas réarmé', () => {
    acquireGlSocket('tok');
    const onRetour = vi.fn();
    const unsub = subscribeGlGame('tok', 12, { onRetour });
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    fire(fakeSocket, 'connect');
    fire(fakeSocket, 'gl:game:subscribed', { gameId: 12 });
    expect(onRetour).toHaveBeenCalledTimes(1);
    unsub();
  });
});
