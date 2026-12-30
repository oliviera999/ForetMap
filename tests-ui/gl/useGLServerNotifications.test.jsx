import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';

const serveur = vi.hoisted(() => ({ items: [], panne: false, appels: [] }));
const socket = vi.hoisted(() => {
  const ecoutes = new Map();
  return {
    on: (nom, fn) => ecoutes.set(nom, fn),
    off: (nom) => ecoutes.delete(nom),
    emettre: (nom) => ecoutes.get(nom)?.({}),
    ecoutes,
  };
});

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn(async (path, method = 'GET') => {
    serveur.appels.push(`${method} ${path.split('?')[0]}`);
    if (serveur.panne) throw new Error('hors ligne');
    if (method === 'GET') return { items: serveur.items };
    return { ok: true };
  }),
}));
vi.mock('../../src/gl/realtime/glSocketClient.js', () => ({
  acquireGlSocket: () => ({ socket, release() {} }),
}));
vi.mock('../../src/shared/realtime/realtimeRefreshDelay.js', () => ({
  jitteredRefreshDelay: () => 0,
}));

const { useGLNotificationCenter } = await import('../../src/gl/hooks/useGLNotificationCenter.js');

let centre = null;
function Ecran({ compte = 'gl_player:1', token = 'jeton' }) {
  centre = useGLNotificationCenter(compte, token);
  return null;
}
const avis = (id, extra = {}) => ({
  id: String(id),
  key: null,
  kind: 'badge',
  title: `Avis ${id}`,
  body: '',
  read: false,
  created_at: new Date(1_000_000 * id).toISOString(),
  ...extra,
});

describe('centre G&L : notifications gardées par le serveur', () => {
  beforeEach(() => {
    localStorage.clear();
    serveur.items = [avis(2), avis(1, { kind: 'forum', read: true })];
    serveur.panne = false;
    serveur.appels = [];
    socket.ecoutes.clear();
  });
  afterEach(() => {
    centre = null;
  });

  test('serveur et direct dans une seule liste, triée par date', async () => {
    render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    await act(async () => {
      centre.push({ id: 'narration-1', category: 'narration', title: 'Récit', ts: 1_500_000 });
    });
    expect(centre.items.map((n) => n.title)).toEqual(['Avis 2', 'Récit', 'Avis 1']);
    expect(centre.items.map((n) => n.category)).toEqual(['badge', 'narration', 'prof']);
    expect(centre.unreadCount).toBe(2);
    expect(localStorage.getItem('gl_notifications:gl_player:1')).not.toContain('Avis');
  });

  test('un avis local et sa version du serveur ne font qu’un', async () => {
    serveur.items = [avis(3, { key: 'badge:k' })];
    render(<Ecran />);
    await act(async () => {
      centre.push({ id: 'badge:k', category: 'badge', title: 'Version locale', ts: 1 });
    });
    await waitFor(() => expect(centre.items.map((n) => n.title)).toEqual(['Avis 3']));
    expect(centre.unreadCount).toBe(1);
  });

  test('le signal du serveur fait relire la liste', async () => {
    render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    serveur.items = [avis(4), ...serveur.items];
    await act(async () => {
      socket.emettre('gl:notifications:new');
    });
    await waitFor(() => expect(centre.items).toHaveLength(3));
  });

  test('« Tout marquer lu » et « Vider » vont au serveur', async () => {
    render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    await act(async () => centre.markAllRead());
    expect(centre.unreadCount).toBe(0);
    await act(async () => centre.clear());
    expect(centre.items).toEqual([]);
    expect(serveur.appels).toEqual([
      'GET /api/gl/notifications',
      'POST /api/gl/notifications/read-all',
      'DELETE /api/gl/notifications',
    ]);
  });

  test('ouvrir un avis le marque lu, lui seul ; un avis local ne va pas au serveur', async () => {
    serveur.items = [avis(2, { cible: 'seuil#badges' }), avis(1)];
    render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    expect(centre.items.map((n) => n.cible)).toEqual(['seuil#badges', null]);
    await act(async () => centre.markRead(centre.items[0].id));
    expect(centre.items.map((n) => n.read)).toEqual([true, false]);
    expect(centre.unreadCount).toBe(1);
    await act(async () => centre.markRead('narration-1'));
    expect(serveur.appels).toEqual([
      'GET /api/gl/notifications',
      'POST /api/gl/notifications/2/read',
    ]);
  });

  test('« Vider » sans réseau : la liste du serveur revient, rien n’est caché', async () => {
    render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    serveur.panne = true;
    await act(async () => centre.clear());
    serveur.panne = false;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(centre.items).toHaveLength(2));
  });

  test('prof, invité, module éteint : aucun appel au serveur', async () => {
    render(<Ecran compte="gl_admin:3" />);
    render(<Ecran compte={null} />);
    render(<Ecran token={null} />);
    await act(async () => {});
    expect(serveur.appels).toEqual([]);
    expect(socket.ecoutes.size).toBe(0);
  });

  test('changement de compte : la liste du précédent n’est jamais rendue', async () => {
    const { rerender } = render(<Ecran />);
    await waitFor(() => expect(centre.items).toHaveLength(2));
    serveur.items = [];
    rerender(<Ecran compte="gl_player:2" token="autre" />);
    expect(centre.items).toEqual([]);
    await act(async () => {});
    expect(centre.items).toEqual([]);
  });
});
