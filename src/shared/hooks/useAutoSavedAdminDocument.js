import { useCallback, useEffect, useState } from 'react';
import { useAppDialogs } from '../components/AppDialogsProvider.jsx';
import { useDebouncedAutoSave } from './useDebouncedAutoSave.js';

const LOAD_ERROR = 'Chargement impossible';

/**
 * Document unique d'un panneau d'administration (bulles d'aide, narrateur, introduction) : chargé,
 * enregistré automatiquement, réinitialisable (audit du 20/12/2026, E4).
 *
 * `draft` reste `null` tant que le chargement n'a pas abouti — et non un brouillon vide : après
 * un GET en échec, l'enregistrement automatique écrirait ce brouillon par-dessus le document en
 * base dès la première frappe. Le panneau n'affiche pas de formulaire avant.
 *
 * Tout document venu du serveur (chargement, réinitialisation) devient la référence de
 * l'enregistrement automatique : il n'est jamais renvoyé tel quel.
 *
 * @param {object} options
 * @param {(path: string, method?: string, body?: object) => Promise<object>} options.request
 *   transport HTTP du produit (`api` / `apiGL`)
 * @param {string} options.path GET et PUT ; la réinitialisation est un POST sur `path/reset`
 * @param {(data: object) => object} [options.parse] réponse du serveur → brouillon
 * @param {boolean} [options.savedFromReply=false] la réponse du PUT (passée par `parse`) fait foi,
 *   plutôt que le brouillon envoyé
 * @param {boolean} [options.reloadAfterReset=false] relit le document après la réinitialisation,
 *   au lieu de prendre la réponse du POST
 * @param {(draft: object) => void} [options.onLoaded] après chaque lecture du document
 * @param {() => void} [options.onChanged] après chaque écriture (vidage d'un cache client)
 * @param {{ saved?: string, reset: string, confirmReset: () => string }} options.messages
 */
export function useAutoSavedAdminDocument({
  request,
  path,
  parse = (data) => data,
  savedFromReply = false,
  reloadAfterReset = false,
  onLoaded,
  onChanged,
  messages,
}) {
  const { confirm } = useAppDialogs();
  const [draft, setDraft] = useState(null);
  /** Référence de l'enregistrement automatique : avance avec chaque document venu du serveur. */
  const [loadRevision, setLoadRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  function applyServerDocument(data) {
    const next = parse(data);
    setDraft(next);
    setLoadRevision((value) => value + 1);
    return next;
  }

  async function load() {
    setError('');
    const next = applyServerDocument(await request(path));
    onLoaded?.(next);
  }

  /** Chargement dont l'échec s'affiche (montage, bouton « Réessayer »). */
  function reload() {
    load().catch((err) => setError(err.message || LOAD_ERROR));
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback(async () => {
    const reply = await request(path, 'PUT', draft);
    onChanged?.();
    if (messages.saved) setInfo(messages.saved);
    return savedFromReply ? parse(reply) : draft;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const { status: saveStatus, error: saveError } = useDebouncedAutoSave({
    value: draft,
    resetKey: loadRevision,
    // Aucune écriture tant que le document n'a pas été lu avec succès.
    enabled: draft != null,
    onSave: persist,
  });

  async function resetDefaults() {
    const confirmed = await confirm({
      message: messages.confirmReset(),
      confirmLabel: 'Réinitialiser',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      const data = await request(`${path}/reset`, 'POST');
      onChanged?.();
      if (!reloadAfterReset) applyServerDocument(data);
      setInfo(messages.reset);
      if (reloadAfterReset) await load();
    } catch (err) {
      setError(err.message || 'Réinitialisation impossible');
    } finally {
      setBusy(false);
    }
  }

  return {
    draft,
    setDraft,
    busy,
    setBusy,
    error,
    setError,
    info,
    setInfo,
    saveStatus,
    saveError,
    reload,
    resetDefaults,
  };
}
