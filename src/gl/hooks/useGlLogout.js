import { useCallback, useRef } from 'react';
import { clearAccountQueues, countAccountQueues } from '../../shared/accountQueues.js';
import { emitAppStatus } from '../../shared/appStatusEvents.js';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import {
  GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY,
  connectedPlayerId,
} from '../services/joueurConnecte.js';

/** Temps laissé aux articles écrits sans réseau pour partir : au-delà, on demande à l'élève. */
export const ENVOI_AVANT_DECONNEXION_MS = 3000;

const STATUS_ID = 'gl-logout';
const QUEUES = [GL_JOURNAL_DRAFT_QUEUE_STORAGE_KEY];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Envoie les articles en attente, sans jamais retenir la déconnexion au-delà du délai. */
async function envoyerLesArticles() {
  emitAppStatus({ id: STATUS_ID, kind: 'saving', message: 'Envoi de ton journal…' });
  // Chargé à la demande : « Mon journal » n'a pas forcément été ouvert.
  const envoi = import('../services/playerJournalOfflineAdapter.js').then((m) =>
    m.createPlayerJournalOfflineAdapter({ getGame: () => null }).flushDrafts(),
  );
  await Promise.race([envoi.catch(() => null), wait(ENVOI_AVANT_DECONNEXION_MS)]);
  emitAppStatus({ id: STATUS_ID, kind: 'clear' });
}

const message = (n) =>
  `${
    n === 1
      ? '1 article de ton journal n’a pas encore été envoyé. Si tu te déconnectes maintenant, il sera effacé'
      : `${n} articles de ton journal n’ont pas encore été envoyés. Si tu te déconnectes maintenant, ils seront effacés`
  } de cet appareil. Veux-tu te déconnecter quand même ?`;

/**
 * Déconnexion **volontaire** (tablettes partagées), comme dans ForêtMap (`useAppSession.js`) :
 * les articles du joueur écrits sans réseau partent s'ils le peuvent ; sinon l'élève confirme
 * avant qu'ils soient effacés de l'appareil. Une déconnexion subie (session expirée, compte
 * désactivé) ne passe pas ici : les articles attendent leur auteur.
 *
 * @param {object} options
 * @param {boolean} options.clearLocalData réglage `privacy.clear_local_data_on_logout`
 * @param {() => void} options.onLeave ferme la session et remet l'écran à zéro
 * @returns {() => Promise<void>}
 */
export function useGlLogout({ clearLocalData, onLeave }) {
  const { confirm } = useAppDialogs();
  const latestRef = useRef(null);
  latestRef.current = { clearLocalData, onLeave, confirm };
  const busyRef = useRef(false);

  return useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const playerId = latestRef.current.clearLocalData ? connectedPlayerId() : '';
      if (countAccountQueues(QUEUES, playerId) > 0) await envoyerLesArticles();
      // Session fermée par le serveur pendant l'envoi : déconnexion subie, rien n'est effacé.
      if (playerId && connectedPlayerId() === playerId) {
        const pending = countAccountQueues(QUEUES, playerId);
        if (pending > 0) {
          const ok = await latestRef.current.confirm({
            message: message(pending),
            confirmLabel: 'Se déconnecter',
            danger: true,
          });
          if (!ok) return;
        }
        clearAccountQueues(QUEUES, playerId);
      }
      latestRef.current.onLeave();
    } finally {
      busyRef.current = false;
    }
  }, []);
}
