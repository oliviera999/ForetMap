// Déconnexion volontaire d'un joueur : ses articles écrits sans réseau partent, sinon l'élève
// choisit entre les perdre et rester. Vraie fenêtre de confirmation ; seule l'API est bouchonnée.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppDialogsProvider } from '../../src/shared/components/AppDialogsProvider.jsx';

const apiGL = vi.fn();
let session;
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGL(...args),
  getGlSession: () => session,
}));

const { useGlLogout, ENVOI_AVANT_DECONNEXION_MS } =
  await import('../../src/gl/hooks/useGlLogout.js');

const KEY = 'gl_player_journal_draft_queue';
const FORET_KEY = 'foretmap_journal_draft_queue';
const brouillon = (id, userId = '12', extra = {}) => ({
  user_id: userId,
  client_uuid: `draft-${id}`,
  title: '',
  bodyMarkdown: `Texte ${id}`,
  ...extra,
});
const poser = (key, rows) => localStorage.setItem(key, JSON.stringify(rows));
const auteurs = (key) => JSON.parse(localStorage.getItem(key) || '[]').map((d) => d.user_id);
const panne = () => Object.assign(new Error('Serveur injoignable'), { network: true });

function Barre({ onLeave, clearLocalData = true }) {
  const seDeconnecter = useGlLogout({ clearLocalData, onLeave });
  return (
    <button type="button" onClick={seDeconnecter}>
      Déconnexion
    </button>
  );
}

function monter(props = {}) {
  const onLeave = vi.fn();
  render(
    <AppDialogsProvider>
      <Barre onLeave={onLeave} {...props} />
    </AppDialogsProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Déconnexion' }));
  return onLeave;
}

beforeEach(() => {
  localStorage.clear();
  apiGL.mockReset();
  apiGL.mockRejectedValue(panne());
  session = { token: 't', auth: { userType: 'gl_player', userId: 12 } };
});
afterEach(() => vi.useRealTimers());

describe('déconnexion d’un joueur', () => {
  test('rien en attente : déconnexion sans question ni envoi', async () => {
    const onLeave = monter();
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(apiGL).not.toHaveBeenCalled();
  });

  test('le réseau répond : les articles partent, sans question', async () => {
    poser(KEY, [brouillon('aaaa'), brouillon('bbbb')]);
    apiGL.mockResolvedValue({ article: { id: 3 } });
    const onLeave = monter();
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(apiGL).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(auteurs(KEY)).toEqual([]);
  });

  test('pas de réseau : annuler garde tout et reste au jeu', async () => {
    poser(KEY, [brouillon('aaaa')]);
    const onLeave = monter();
    expect(
      await screen.findByText(
        '1 article de ton journal n’a pas encore été envoyé. Si tu te déconnectes maintenant, il sera effacé de cet appareil. Veux-tu te déconnecter quand même ?',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onLeave).not.toHaveBeenCalled();
    expect(auteurs(KEY)).toEqual(['12']);
    // Le bouton sert de nouveau.
    fireEvent.click(screen.getByRole('button', { name: 'Déconnexion' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  test('confirmer efface ses articles, jamais ceux d’un autre ni une clé ForêtMap', async () => {
    poser(KEY, [brouillon('aaaa'), brouillon('bbbb', '99'), brouillon('cccc')]);
    poser(FORET_KEY, [brouillon('dddd')]);
    const onLeave = monter();
    expect(
      await screen.findByText(/^2 articles de ton journal n’ont pas encore été envoyés\./),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(auteurs(KEY)).toEqual(['99']);
    expect(auteurs(FORET_KEY)).toEqual(['12']);
  });

  test('un article refusé par le serveur compte aussi : c’est un texte écrit', async () => {
    poser(KEY, [brouillon('aaaa', '12', { refused: true, error: 'Texte trop long' })]);
    monter();
    expect(await screen.findByText(/^1 article de ton journal/)).toBeInTheDocument();
  });

  test('serveur muet : la question vient au bout du délai', async () => {
    vi.useFakeTimers();
    poser(KEY, [brouillon('aaaa')]);
    let abandonner;
    apiGL.mockReturnValue(
      new Promise((_resolve, reject) => {
        abandonner = () => reject(panne());
      }),
    );
    monter();
    await act(() => vi.advanceTimersByTimeAsync(ENVOI_AVANT_DECONNEXION_MS - 100));
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // Fin de l'envoi : la file est la même pour toute la page.
    await act(async () => abandonner());
  });

  test('session expirée pendant l’envoi : déconnexion subie, les articles restent', async () => {
    poser(KEY, [brouillon('aaaa')]);
    apiGL.mockImplementation(async () => {
      session = null;
      throw Object.assign(new Error('Session expirée'), { status: 401, sessionExpired: true });
    });
    const onLeave = monter();
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(auteurs(KEY)).toEqual(['12']);
  });

  test('réglage à faux : aucune question, tout est gardé', async () => {
    poser(KEY, [brouillon('aaaa')]);
    const onLeave = monter({ clearLocalData: false });
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(auteurs(KEY)).toEqual(['12']);
  });

  test('un prof se déconnecte sans toucher aux articles des élèves', async () => {
    poser(KEY, [brouillon('aaaa')]);
    session = { token: 't', auth: { userType: 'gl_admin', userId: 12 } };
    const onLeave = monter();
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(auteurs(KEY)).toEqual(['12']);
  });
});
