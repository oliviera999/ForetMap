import { useCallback, useEffect, useRef, useState } from 'react';
import { useDebouncedAutoSave } from './useDebouncedAutoSave.js';
import { useLatestRequest } from './useLatestRequest.js';

/**
 * Squelette CRUD partagé des panneaux d'édition admin (ForetMap **et** GL) :
 * chargement de liste, ouverture d'une fiche, préparation d'une nouvelle fiche
 * via « next-code », persistance (POST/PUT) avec enregistrement automatique
 * débouncé, et états loading / error / info. Le rendu des champs et les filtres
 * restent dans chaque panneau.
 *
 * Extrait de `src/gl/hooks/useGlAdminCrud.js` (éprouvé sur les panneaux GL
 * espèces / sorts / glossaire). La **seule** spécificité produit était le
 * transport HTTP : elle est désormais injectée via `request`, ce qui rend le
 * hook utilisable côté ForetMap (`api`) comme côté GL (`apiGL`). Aucune autre
 * différence de comportement.
 *
 * Conventions API attendues : liste `{ items: [...] }` sur `listPath`, fiche
 * `{ [entityKey]: {...} }` sur `basePath/:code`, prochain code
 * `{ [codeField]: '...' }` sur `basePath/next-code`.
 *
 * @param {object} options
 * @param {(path: string, method?: string, body?: object) => Promise<object>} options.request — transport HTTP du produit (`api` / `apiGL`)
 * @param {string|null} options.listPath — URL complète de la liste (falsy → liste vidée)
 * @param {string} options.basePath — URL de base de la collection (POST création, `/:code`, `/next-code`)
 * @param {string} options.codeField — clé du code métier (ex. `species_code`)
 * @param {string} options.entityKey — clé de l'entité dans les réponses API (ex. `species`)
 * @param {object} options.emptyForm — formulaire vierge
 * @param {(entity: object|undefined) => object} options.toForm — entité API → formulaire
 * @param {(form: object) => object} options.toPayload — formulaire → payload (contexte inclus par l'appelant)
 * @param {object} [options.newFormExtra] — champs additionnels d'un nouveau formulaire (ex. `{ biome_slug }`)
 * @param {(entity: object|undefined) => void} [options.onItemLoaded] — synchronisation après chargement d'une fiche
 * @param {(entity: object|undefined) => void} [options.onSaved] — synchronisation après un enregistrement (POST/PUT)
 * @param {(form: object) => boolean} [options.isAutoSaveReady] — condition d'activation de l'autosave (défaut : activé)
 * @param {(form: object) => boolean|string} [options.canSave] — validation bloquante (`false` ou message d'erreur)
 * @param {(current: object, sent: object, serverForm: object) => object} [options.mergeServerForm] —
 *   réconciliation après enregistrement. Par défaut, la version serveur remplace le formulaire ;
 *   fournir cette fonction pour **préserver les frappes saisies pendant la requête en vol**
 *   (sinon elles sont écrasées par la réponse serveur, puis rebaselinées comme « enregistrées »
 *   — la saisie est perdue sans que l'utilisateur en soit averti).
 * @param {{ updated: string, created: string, startNewError: string }} options.messages — libellés d'info/erreur
 */
export function useAdminCrud({
  request,
  listPath,
  basePath,
  codeField,
  entityKey,
  emptyForm,
  toForm,
  toPayload,
  newFormExtra,
  onItemLoaded,
  onSaved,
  isAutoSaveReady,
  canSave,
  mergeServerForm,
  messages,
}) {
  const [items, setItems] = useState([]);
  const [selectedCode, setSelectedCode] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  /**
   * Clé de réinitialisation de l'autosave — état **explicite**, délibérément
   * découplé de `selectedCode`.
   *
   * Elle ne change qu'aux moments où l'utilisateur change de fiche :
   * ouverture (`loadItem`), nouveau brouillon (`startNew`) et fermeture (`closeItem`). Surtout, elle **ne
   * change pas** quand `persist()` crée l'enregistrement : sinon la création
   * ferait muter la clé, `useDebouncedAutoSave` rebaselinerait sur la valeur
   * courante, et une frappe saisie pendant le POST en vol ne serait jamais
   * réenregistrée — elle serait silencieusement perdue. Après un enregistrement,
   * c'est `markSaved(valeur retournée)` qui fait autorité sur la baseline.
   *
   * Le numéro de brouillon évite un second écueil : deux « nouvelles fiches »
   * consécutives renvoyant le **même** code par `next-code` produiraient une clé
   * identique, donc pas de réarmement pour le second brouillon.
   */
  const draftSeqRef = useRef(0);
  const [autoSaveResetKey, setAutoSaveResetKey] = useState('empty');

  const { updated: updatedMessage, created: createdMessage } = messages;

  const itemPath = useCallback((code) => `${basePath}/${encodeURIComponent(code)}`, [basePath]);

  /**
   * « Dernière réponse gagne » (audit 2026-11-30, E22) : quand le filtre change pendant un
   * chargement en vol, la réponse la plus ancienne peut arriver en dernier ; elle est ignorée.
   * Une erreur périmée est ignorée de même (elle n'est pas relancée).
   */
  const latestList = useLatestRequest();

  const loadList = useCallback(async () => {
    const isCurrent = latestList();
    if (!listPath) {
      setItems([]);
      return;
    }
    let data;
    try {
      data = await request(listPath);
    } catch (err) {
      if (!isCurrent()) return;
      throw err;
    }
    if (!isCurrent()) return;
    setItems(Array.isArray(data?.items) ? data.items : []);
  }, [listPath, request, latestList]);

  useEffect(() => {
    loadList().catch((err) => setError(err.message || 'Chargement impossible'));
  }, [loadList]);

  async function loadItem(code) {
    if (!code) return;
    setLoading(true);
    setError('');
    try {
      const data = await request(itemPath(code));
      const entity = data?.[entityKey];
      setForm(toForm(entity));
      setSelectedCode(code);
      setAutoSaveResetKey(`item:${code}`);
      onItemLoaded?.(entity);
    } catch (err) {
      setError(err.message || 'Fiche introuvable');
    } finally {
      setLoading(false);
    }
  }

  async function startNew() {
    setLoading(true);
    setError('');
    setInfo('');
    draftSeqRef.current += 1;
    try {
      const data = await request(`${basePath}/next-code`);
      const code = data?.[codeField] || '';
      setSelectedCode(null);
      setForm({ ...emptyForm, [codeField]: code, ...(newFormExtra || {}) });
      setAutoSaveResetKey(`new:${code}:${draftSeqRef.current}`);
    } catch (err) {
      setError(err.message || messages.startNewError);
      setSelectedCode(null);
      setForm({ ...emptyForm, ...(newFormExtra || {}) });
      setAutoSaveResetKey(`new::${draftSeqRef.current}`);
    } finally {
      setLoading(false);
    }
  }

  /**
   * Ferme la fiche ouverte sans rien enregistrer (audit 2026-11-30, E15) : à appeler quand un
   * sélecteur de contexte (catégorie, biome) change. Sans elle, le formulaire de la fiche
   * restait affiché avec `selectedCode` à `null`, et la frappe suivante partait en POST du code
   * existant (409 en boucle). La clé de réinitialisation change : la baseline repart du
   * formulaire vierge, aucun enregistrement n'est déclenché.
   * @param {object} [extra] — champs du nouveau formulaire vierge (ex. `{ biome_slug }`)
   */
  const closeItem = useCallback(
    (extra) => {
      draftSeqRef.current += 1;
      setSelectedCode(null);
      setForm({ ...emptyForm, ...(extra || {}) });
      setAutoSaveResetKey(`closed:${draftSeqRef.current}`);
    },
    [emptyForm],
  );

  const persist = useCallback(async () => {
    const payload = toPayload(form);
    const isEdit = Boolean(selectedCode);
    const path = isEdit ? itemPath(selectedCode) : basePath;
    const method = isEdit ? 'PUT' : 'POST';
    const data = await request(path, method, payload);
    const entity = data?.[entityKey];
    const code = entity?.[codeField] || form[codeField];
    setSelectedCode(code);
    const nextForm = toForm(entity);
    if (mergeServerForm) {
      setForm((current) => mergeServerForm(current, form, nextForm));
    } else {
      setForm(nextForm);
    }
    setInfo(isEdit ? updatedMessage : createdMessage);
    onSaved?.(entity);
    await loadList();
    return { code, form: nextForm };
  }, [
    request,
    form,
    selectedCode,
    itemPath,
    basePath,
    entityKey,
    codeField,
    toForm,
    toPayload,
    mergeServerForm,
    onSaved,
    updatedMessage,
    createdMessage,
    loadList,
  ]);

  const { status: saveStatus, error: saveError } = useDebouncedAutoSave({
    value: form,
    resetKey: autoSaveResetKey,
    enabled: isAutoSaveReady ? isAutoSaveReady(form) : true,
    canSave: canSave ? () => canSave(form) : undefined,
    // `useDebouncedAutoSave` rebaseline sur la valeur retournée : on lui rend le
    // formulaire seul, `persist` exposant en plus le code pour les appelants.
    onSave: useCallback(async () => (await persist()).form, [persist]),
  });

  /** Enveloppe une action (archivage, suppression…) avec loading + gestion d'erreur. */
  const runAction = useCallback(async (action, fallbackError) => {
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message || fallbackError);
    } finally {
      setLoading(false);
    }
  }, []);

  const setField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  return {
    items,
    selectedCode,
    setSelectedCode,
    form,
    setForm,
    setField,
    loading,
    error,
    info,
    setInfo,
    saveStatus,
    saveError,
    itemPath,
    loadList,
    loadItem,
    startNew,
    closeItem,
    runAction,
    /** Enregistre le formulaire courant (POST/PUT) → `{ code, form }`. Pour une soumission manuelle. */
    persist,
  };
}
