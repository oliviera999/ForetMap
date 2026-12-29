import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedAutoSave } from './useDebouncedAutoSave.js';
import { useLatestRequest } from './useLatestRequest.js';
import { useEditConflictConfirm } from './useEditConflictConfirm.js';
import { createEditRevisionSession, withExpectedRevision } from '../editRevision.js';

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
 * Modifications concurrentes : si la fiche et ses enregistrements portent `edit_revision`, chaque
 * PUT envoie `expected_revision` ; un 409 `edit_conflict` demande au prof s'il écrase l'autre
 * version (`src/shared/editRevision.js`). Une API qui n'en porte pas n'est pas contrôlée.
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
 * @param {(form: object) => string} [options.entryLabel] — nom de la fiche affiché si son envoi
 *   échoue après qu'elle a été quittée (défaut : son code) ; audit G&L du 03/12, E41.
 *
 * Retour : en plus du CRUD, `saveLeftError` (échec de l'envoi d'une fiche quittée, avec son nom,
 * `reopen` pour la rouvrir et `dismiss`) — jamais mêlé à `saveError`, qui ne parle que de la
 * fiche ouverte. `saveWithRevision(send)` : autre écriture sur la fiche ouverte (archivage…), dans
 * la même file et avec le même contrôle ; `send(expected)` reçoit la révision attendue.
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
  entryLabel,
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
   * Elle porte le numéro de fiche : deux « nouvelles fiches » consécutives au **même** code
   * (`next-code`), ou la réouverture de la fiche déjà ouverte, réarment bien l'autosave.
   */
  const [autoSaveResetKey, setAutoSaveResetKey] = useState('empty');
  /**
   * Numéro de la fiche affichée (audit G&L du 01/12, E23), incrémenté chaque fois qu'une autre
   * fiche est posée. `persist` retient celui de son rendu ; s'il a changé à la réponse, la fiche
   * a été quittée pendant l'envoi et rien n'est appliqué (ni code, ni formulaire, ni message,
   * ni `onSaved`). La ref sert à la comparaison, l'état à la capture par `persist`.
   */
  const ficheSeqRef = useRef(0);
  const [ficheSeq, setFicheSeq] = useState(0);
  /** Création aboutie pour une fiche `{ seq, code }` : un envoi suivant de cette fiche passe en PUT. */
  const createdRef = useRef({ seq: -1, code: null });
  /** Ouverture de fiche en cours : le dernier clic gagne. */
  const loadSeqRef = useRef(0);
  /** `flush` de l'autosave, déclarée plus bas (elle dépend de `persist`). */
  const flushRef = useRef(null);
  /**
   * Révision de la fiche ouverte : une session par fiche, comme `ficheSeq`. `persist` garde celle
   * de son rendu, la ref dit si la fiche affichée a refusé un conflit.
   */
  const confirmOverwrite = useEditConflictConfirm();
  const [revisionSession, setRevisionSession] = useState(() => createEditRevisionSession(null));
  const revisionSessionRef = useRef(revisionSession);
  revisionSessionRef.current = revisionSession;
  const ouvrirRevision = useCallback(
    (revision, label) =>
      setRevisionSession(
        createEditRevisionSession(revision, { confirmOverwrite: () => confirmOverwrite(label) }),
      ),
    [confirmOverwrite],
  );
  /** Envoie la saisie en attente, sauf après un conflit refusé : le prof sait qu'elle ne part pas. */
  const envoyerAttente = useCallback(() => {
    if (!revisionSessionRef.current.declined) void flushRef.current?.();
  }, []);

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

  /** Dernier `loadList` : un envoi en vol recharge la liste du filtre courant (E26). */
  const loadListRef = useRef(loadList);
  loadListRef.current = loadList;

  useEffect(() => {
    loadList().catch((err) => setError(err.message || 'Chargement impossible'));
  }, [loadList]);

  /**
   * Quitte la fiche affichée (audit G&L du 01/12, E23, E25) : la saisie en attente part tout de
   * suite pour l'ancienne fiche (sans l'attendre, comme E17), puis le numéro de fiche change. Si
   * un envoi est en vol, elle attend son tour dans la file de l'enregistrement automatique et
   * part ensuite, même une fois la fiche suivante ouverte : le hook est appelé avec
   * `keepQueuedOnReset`, ce que permet `persist`, sans état (audit G&L du 02/12, E31, E32).
   * @param {{ flush?: boolean }} [options] — `flush: false` jette la saisie en attente
   * @returns {number} numéro de la nouvelle fiche
   */
  const quitterFiche = useCallback(
    ({ flush = true } = {}) => {
      if (flush) envoyerAttente();
      ficheSeqRef.current += 1;
      setFicheSeq(ficheSeqRef.current);
      return ficheSeqRef.current;
    },
    [envoyerAttente],
  );

  async function loadItem(code) {
    if (!code) return;
    // La saisie en attente de la fiche quittée part au clic ; la fiche change à la réponse.
    envoyerAttente();
    loadSeqRef.current += 1;
    const loadSeq = loadSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await request(itemPath(code));
      if (loadSeq !== loadSeqRef.current) return;
      const entity = data?.[entityKey];
      const seq = quitterFiche();
      setForm(toForm(entity));
      setSelectedCode(code);
      ouvrirRevision(data?.edit_revision, code);
      setAutoSaveResetKey(`item:${code}:${seq}`);
      onItemLoaded?.(entity);
    } catch (err) {
      if (loadSeq !== loadSeqRef.current) return;
      setError(err.message || 'Fiche introuvable');
    } finally {
      if (loadSeq === loadSeqRef.current) setLoading(false);
    }
  }

  async function startNew() {
    envoyerAttente();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const data = await request(`${basePath}/next-code`);
      const code = data?.[codeField] || '';
      const seq = quitterFiche();
      setSelectedCode(null);
      setForm({ ...emptyForm, [codeField]: code, ...(newFormExtra || {}) });
      ouvrirRevision(null, code);
      setAutoSaveResetKey(`new:${code}:${seq}`);
    } catch (err) {
      setError(err.message || messages.startNewError);
      const seq = quitterFiche();
      setSelectedCode(null);
      setForm({ ...emptyForm, ...(newFormExtra || {}) });
      ouvrirRevision(null);
      setAutoSaveResetKey(`new::${seq}`);
    } finally {
      setLoading(false);
    }
  }

  /**
   * Ferme la fiche ouverte (audit 2026-11-30, E15) : à appeler quand un sélecteur de contexte
   * (catégorie, biome) change. Sans elle, le formulaire de la fiche restait affiché avec
   * `selectedCode` à `null`, et la frappe suivante partait en POST du code existant (409 en
   * boucle). La saisie en attente part d'abord pour la fiche quittée (audit G&L du 01/12, E25) ;
   * un envoi déjà en vol n'est plus appliqué au formulaire vierge (E23).
   * @param {object} [extra] — champs du nouveau formulaire vierge (ex. `{ biome_slug }`)
   * @param {{ discard?: boolean }} [options] — `discard: true` jette la saisie en attente
   *   (fiche supprimée, par exemple)
   */
  const closeItem = useCallback(
    (extra, { discard = false } = {}) => {
      const seq = quitterFiche({ flush: !discard });
      setSelectedCode(null);
      setForm({ ...emptyForm, ...(extra || {}) });
      ouvrirRevision(null);
      setAutoSaveResetKey(`closed:${seq}`);
    },
    [emptyForm, quitterFiche, ouvrirRevision],
  );

  const persist = useCallback(async () => {
    const seqAuDepart = ficheSeq;
    const payload = toPayload(form);
    const created = createdRef.current;
    const codeEnBase = selectedCode || (created.seq === seqAuDepart ? created.code : null);
    const isEdit = Boolean(codeEnBase);
    const path = isEdit ? itemPath(codeEnBase) : basePath;
    const method = isEdit ? 'PUT' : 'POST';
    const data = await revisionSession.save((expected) =>
      request(path, method, withExpectedRevision(payload, expected)),
    );
    const entity = data?.[entityKey];
    const code = entity?.[codeField] || form[codeField];
    if (!isEdit) createdRef.current = { seq: seqAuDepart, code };
    const nextForm = toForm(entity);
    if (seqAuDepart !== ficheSeqRef.current) {
      // Fiche quittée pendant l'envoi (E23) : la réponse ne touche pas la fiche affichée.
      await loadListRef.current();
      return { code, form: nextForm, stale: true };
    }
    setSelectedCode(code);
    if (mergeServerForm) {
      setForm((current) => mergeServerForm(current, form, nextForm));
    } else {
      setForm(nextForm);
    }
    setInfo(isEdit ? updatedMessage : createdMessage);
    onSaved?.(entity);
    await loadListRef.current();
    return { code, form: nextForm };
  }, [
    ficheSeq,
    revisionSession,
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
  ]);

  /**
   * E41 (audit G&L du 03/12) — nom et réouverture de la fiche ouverte, figés par l'autosave avec
   * chaque envoi : si l'envoi échoue une fois la fiche quittée, le message la nomme et « Rouvrir »
   * y revient. Une fiche neuve sans code n'a rien à rouvrir. `loadItem` est relue par ref : celle
   * du rendu de l'envoi verrait un état périmé.
   */
  const loadItemRef = useRef(loadItem);
  loadItemRef.current = loadItem;
  const labelDeFiche = entryLabel ? entryLabel(form) : form?.[codeField];
  const onReopen = useMemo(
    () => (selectedCode ? () => void loadItemRef.current(selectedCode) : undefined),
    [selectedCode],
  );

  const {
    status: saveStatus,
    error: saveError,
    flush,
    leftError: saveLeftError,
  } = useDebouncedAutoSave({
    value: form,
    resetKey: autoSaveResetKey,
    enabled: isAutoSaveReady ? isAutoSaveReady(form) : true,
    canSave: canSave ? () => canSave(form) : undefined,
    // `useDebouncedAutoSave` rebaseline sur la valeur retournée : on lui rend le
    // formulaire seul, `persist` exposant en plus le code pour les appelants.
    onSave: useCallback(async () => (await persist()).form, [persist]),
    // `persist` est sans état : formulaire, code et numéro de fiche viennent de sa fermeture,
    // et `createdRef` est propre à chaque numéro de fiche. La saisie en file d'une fiche quittée
    // part donc bien pour elle (audit G&L du 02/12, E31).
    keepQueuedOnReset: true,
    entryLabel: typeof labelDeFiche === 'string' ? labelDeFiche : String(labelDeFiche ?? ''),
    onReopen,
  });
  flushRef.current = flush;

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
    saveLeftError,
    itemPath,
    loadList,
    loadItem,
    startNew,
    closeItem,
    runAction,
    saveWithRevision: revisionSession.save,
    /**
     * Enregistre le formulaire courant (POST/PUT) → `{ code, form }`, plus `stale: true` si la
     * fiche a été quittée pendant l'envoi (rien n'est alors appliqué). Pour une soumission manuelle.
     */
    persist,
  };
}
