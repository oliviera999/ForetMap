import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { emitAppStatus } from '../appStatusEvents.js';

export const DEFAULT_AUTO_SAVE_DEBOUNCE_MS = 800;
const SAVED_CLEAR_MS = 2000;

let autoSaveStatusSeq = 0;

/** Message de repli quand la fiche quittée n'a pas de nom (audit G&L du 03/12, E41). */
export const LEFT_ENTRY_ERROR_FALLBACK =
  'La fiche précédente n’a pas été enregistrée. Rouvrez-la pour vérifier.';

/** Message de l'échec d'une fiche quittée, qui la nomme quand c'est possible (E41). */
export function leftEntryErrorMessage(label) {
  const name = typeof label === 'string' ? label.trim() : '';
  if (!name) return LEFT_ENTRY_ERROR_FALLBACK;
  return `La fiche « ${name} » n’a pas été enregistrée. Rouvrez-la pour vérifier.`;
}

/** Sérialise une valeur pour comparaison de snapshot (JSON stable). */
export function serializeAutoSaveValue(value) {
  return JSON.stringify(value);
}

/**
 * Enregistre automatiquement après debounce lorsque `value` diffère du dernier état persisté.
 *
 * @param {object} options
 * @param {*} options.value — snapshot surveillé
 * @param {string|number|null|undefined} [options.resetKey] — réinitialise la baseline sans sauvegarder
 * @param {boolean} [options.enabled=true]
 * @param {number} [options.debounceMs=800]
 * @param {() => Promise<*|void>} options.onSave — persistance ; peut retourner le snapshot enregistré
 * @param {() => boolean|string|null|undefined} [options.canSave] — false ou message d'erreur pour bloquer
 * @param {(a: *, b: *) => boolean} [options.isEqual] — comparaison custom (sinon JSON.stringify)
 * @param {boolean} [options.keepQueuedOnReset=false] — garde, quand `resetKey` change, la saisie
 *   mise en file pendant un envoi en vol : elle part ensuite pour la fiche quittée, avec l'`onSave`
 *   de son rendu. **Exige un `onSave` sans état** : tout ce qu'il envoie (identifiant, corps) doit
 *   venir de sa fermeture, jamais d'une ref ou d'un état relu au moment de l'envoi, sinon la
 *   fiche quittée reçoit le contenu de la suivante. Sans l'option, la file est vidée au changement
 *   de clé (la dernière frappe d'une fiche quittée pendant un envoi en vol est perdue, mais ne
 *   part jamais sous une autre fiche) ; audit G&L du 02/12, E31.
 * @param {string} [options.entryLabel] — nom de la fiche ouverte (titre, nom) : il nomme la fiche
 *   dans le message d'échec si elle est quittée pendant son envoi (audit G&L du 03/12, E41).
 * @param {() => void} [options.onReopen] — rouvre la fiche ouverte ; figé avec l'envoi, il sert
 *   au bouton « Rouvrir » du message d'échec d'une fiche quittée (E41).
 *
 * Retour : `{ status, error, flush, isDirty, markSaved, resetBaseline, leftError }`. `error` et
 * `status` ne parlent que de la fiche ouverte. `leftError` vaut `null`, ou
 * `{ label, message, cause, reopen?, dismiss }` quand l'envoi d'une fiche quittée a échoué ; il
 * est aussi publié sur la pastille d'état sous un identifiant propre, avec une action
 * « Rouvrir » (`action: { label, onClick }`) quand `onReopen` est fourni. Il disparaît à la
 * réouverture de cette fiche (par « Rouvrir » ou en revenant à sa clé), par `dismiss` ou au
 * démontage.
 */
export function useDebouncedAutoSave({
  value,
  resetKey,
  enabled = true,
  debounceMs = DEFAULT_AUTO_SAVE_DEBOUNCE_MS,
  onSave,
  canSave,
  isEqual,
  keepQueuedOnReset = false,
  entryLabel,
  onReopen,
}) {
  const useJson = !isEqual;
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  /** Échec de l'envoi d'une fiche quittée (E41) : `{ label, message, cause, resetKey, reopen? }`. */
  const [leftFailure, setLeftFailure] = useState(null);
  const statusIdRef = useRef('');
  if (!statusIdRef.current) statusIdRef.current = `autosave-${++autoSaveStatusSeq}`;
  const baselineRef = useRef(null);
  const resetKeyRef = useRef(resetKey);
  const valueRef = useRef(value);
  const timerRef = useRef(null);
  const savingRef = useRef(false);
  /**
   * Instantanés en attente, un par époque (`Map` époque → instantané, dans l'ordre d'arrivée) :
   * un enregistrement a été demandé pendant qu'un autre était encore en vol. Sans file,
   * `executeSave` sortait tout de suite et le minuteur déjà consommé n'était jamais reposé : la
   * valeur la plus récente restait en mémoire, marquée à tort comme devant partir, jusqu'au
   * prochain changement (sur une fresque, le geste était perdu si l'écran s'éteignait
   * entre-temps). L'instantané garde sa valeur, son `onSave` et son époque.
   *
   * Par défaut, un changement de `resetKey` vide la file : l'`onSave` figé d'une fiche quittée
   * peut relire l'état de la suivante (audit G&L du 02/12, E31). Avec `keepQueuedOnReset`, un
   * `flush` fait en quittant une fiche part pour cette fiche, même si la clé a changé depuis
   * (audit G&L du 01/12, E25), et la frappe de la fiche suivante ne prend pas sa place : chaque
   * époque a la sienne (E32).
   */
  const queuedSnapshotsRef = useRef(new Map());
  /**
   * Époque de la ligne de base, incrémentée à chaque changement de `resetKey` (audit G&L du
   * 01/12, E23, E27) : la réponse d'un envoi parti sous une autre époque ne touche pas la ligne
   * de base de la fiche suivante.
   */
  const epochRef = useRef(0);
  /** Dernier envoi réussi `{ epoch, sent, saved }` (valeurs stockées), pour sauter un doublon. */
  const lastSentRef = useRef(null);
  const mountedRef = useRef(true);
  const onSaveRef = useRef(onSave);
  const executeSaveRef = useRef(async () => {});
  const canSaveRef = useRef(canSave);
  const enabledRef = useRef(enabled);
  const keepQueuedOnResetRef = useRef(keepQueuedOnReset);
  const entryLabelRef = useRef(entryLabel);
  const onReopenRef = useRef(onReopen);
  const savedClearTimerRef = useRef(null);

  valueRef.current = value;
  onSaveRef.current = onSave;
  canSaveRef.current = canSave;
  enabledRef.current = enabled;
  keepQueuedOnResetRef.current = keepQueuedOnReset;
  entryLabelRef.current = entryLabel;
  onReopenRef.current = onReopen;

  const toStored = useCallback((v) => (useJson ? serializeAutoSaveValue(v) : v), [useJson]);

  /** Compare une valeur à une valeur stockée (ligne de base, dernier envoi) ; `null` = rien à comparer. */
  const sameAsStored = useCallback(
    (next, stored) => {
      if (stored === null) return true;
      if (isEqual) return isEqual(next, stored);
      return serializeAutoSaveValue(next) === stored;
    },
    [isEqual],
  );

  /** Fige ce qui partirait maintenant : valeur, `onSave`, validation, époque. */
  const takeSnapshot = useCallback(
    () => ({
      value: valueRef.current,
      onSave: onSaveRef.current,
      canSave: canSaveRef.current,
      enabled: enabledRef.current,
      epoch: epochRef.current,
      baseline: baselineRef.current,
      resetKey: resetKeyRef.current,
      entryLabel: entryLabelRef.current,
      onReopen: onReopenRef.current,
    }),
    [],
  );

  const equalsBaseline = useCallback(
    (next) => sameAsStored(next, baselineRef.current),
    [sameAsStored],
  );

  /** Affiche « enregistré » sans toucher à la ligne de base. */
  const showSaved = useCallback(() => {
    if (savedClearTimerRef.current) clearTimeout(savedClearTimerRef.current);
    setStatus('saved');
    setError('');
    savedClearTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setStatus('idle');
    }, SAVED_CLEAR_MS);
  }, []);

  const markSaved = useCallback(
    (savedValue) => {
      const next = savedValue !== undefined ? savedValue : valueRef.current;
      baselineRef.current = toStored(next);
      showSaved();
    },
    [toStored, showSaved],
  );

  const resetBaseline = useCallback(
    (nextValue) => {
      const v = nextValue !== undefined ? nextValue : valueRef.current;
      baselineRef.current = useJson ? serializeAutoSaveValue(v) : v;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setStatus('idle');
      setError('');
    },
    [useJson],
  );

  // Avant la peinture : un geste fait dès que la fiche paraît (la refermer, en ouvrir une autre)
  // la comparait sinon à la fiche précédente, et l'enregistrait sans que rien ait été saisi.
  useLayoutEffect(() => {
    if (resetKeyRef.current !== resetKey) {
      resetKeyRef.current = resetKey;
      epochRef.current += 1;
      // Sans l'option, la saisie en file de la fiche quittée ne part pas (E31).
      if (!keepQueuedOnResetRef.current) queuedSnapshotsRef.current.clear();
      resetBaseline(value);
      // Retour à la fiche dont l'envoi a échoué : elle est rouverte, le message n'a plus lieu.
      setLeftFailure((prev) => (prev && prev.resetKey === resetKey ? null : prev));
    }
  }, [resetKey, value, resetBaseline]);

  useEffect(() => {
    if (baselineRef.current === null) {
      resetBaseline(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Relaie l'état vers la pastille sticky globale (AppStatusSticky) : l'indicateur
  // inline peut sortir de l'écran au scroll, la pastille reste toujours visible.
  useEffect(() => {
    const id = statusIdRef.current;
    if (status === 'saving' || status === 'pending') {
      emitAppStatus({ id, kind: 'saving', message: 'Enregistrement…' });
    } else if (status === 'saved') {
      emitAppStatus({ id, kind: 'saved', message: 'Enregistré ✓' });
    } else if (status === 'error') {
      emitAppStatus({ id, kind: 'error', message: error || 'Enregistrement impossible' });
    } else {
      emitAppStatus({ id, kind: 'clear' });
    }
  }, [status, error]);

  useEffect(() => {
    const id = statusIdRef.current;
    return () => {
      emitAppStatus({ id, kind: 'clear' });
      emitAppStatus({ id: `${id}-quittee`, kind: 'clear' });
    };
  }, []);

  const dismissLeftError = useCallback(() => setLeftFailure(null), []);

  const leftError = useMemo(() => {
    if (!leftFailure) return null;
    const out = {
      label: leftFailure.label,
      message: leftFailure.message,
      cause: leftFailure.cause,
      dismiss: dismissLeftError,
    };
    if (leftFailure.reopen) {
      const reopen = leftFailure.reopen;
      out.reopen = () => {
        setLeftFailure(null);
        reopen();
      };
    }
    return out;
  }, [leftFailure, dismissLeftError]);

  // Échec d'une fiche quittée (E41) : entrée à part sur la pastille, jamais l'erreur de la fiche
  // ouverte ; l'action « Rouvrir » y revient.
  useEffect(() => {
    const id = `${statusIdRef.current}-quittee`;
    if (!leftError) {
      emitAppStatus({ id, kind: 'clear' });
      return;
    }
    const detail = { id, kind: 'error', message: leftError.message, entryLabel: leftError.label };
    if (leftError.reopen) detail.action = { label: 'Rouvrir', onClick: leftError.reopen };
    emitAppStatus(detail);
  }, [leftError]);

  /**
   * L'instantané n'a rien à envoyer. Même époque : comparaison à la ligne de base. Autre époque
   * (fiche quittée) : comparaison au dernier envoi de cette époque, sinon à la ligne de base
   * qu'elle avait quand l'instantané a été pris.
   */
  const isSnapshotUnchanged = useCallback(
    (snapshot) => {
      if (snapshot.epoch === epochRef.current) return equalsBaseline(snapshot.value);
      const last = lastSentRef.current;
      if (last && last.epoch === snapshot.epoch) {
        return sameAsStored(snapshot.value, last.sent) || sameAsStored(snapshot.value, last.saved);
      }
      return sameAsStored(snapshot.value, snapshot.baseline);
    },
    [equalsBaseline, sameAsStored],
  );

  /**
   * Lance le premier instantané de la file (ordre d'arrivée), un envoi à la fois : celui-ci
   * repasse par `executeSave`, qui rappelle cette fonction à la fin de l'envoi, ou tout de
   * suite s'il n'avait rien à envoyer (sinon la suite de la file resterait bloquée).
   */
  const drainQueue = useCallback(() => {
    const queue = queuedSnapshotsRef.current;
    if (queue.size === 0) return;
    const next = queue.values().next().value;
    queue.delete(next.epoch);
    queueMicrotask(() => {
      void executeSaveRef.current(next);
    });
  }, []);

  const executeSave = useCallback(
    async (queued) => {
      // Sortie sans envoi d'un instantané tiré de la file : la suite de la file part.
      const skip = () => {
        if (queued && !savingRef.current) drainQueue();
      };
      const otherEpoch = Boolean(queued) && queued.epoch !== epochRef.current;
      // Instantané d'une fiche quittée : il ne part qu'avec l'option (E31).
      if (otherEpoch && !keepQueuedOnResetRef.current) return skip();
      // Même époque : la valeur et l'`onSave` les plus récents font foi (ils contiennent, par
      // exemple, le code attribué par une création qui vient d'aboutir).
      const snapshot = otherEpoch ? queued : takeSnapshot();
      if (!snapshot.enabled) return skip();
      if (savingRef.current) {
        // Une place par époque : la plus récente remplace la précédente de la même fiche, sans
        // déloger celle d'une autre (E32). La position dans la file reste celle de la première.
        queuedSnapshotsRef.current.set(snapshot.epoch, snapshot);
        return;
      }
      const validation = snapshot.canSave?.();
      if (validation === false) return skip();
      if (typeof validation === 'string' && validation.trim()) {
        if (snapshot.epoch !== epochRef.current) return skip();
        setStatus('error');
        setError(validation.trim());
        return skip();
      }
      if (isSnapshotUnchanged(snapshot)) return skip();

      savingRef.current = true;
      // Ce qui part remplace ce qui attendait pour la même fiche.
      queuedSnapshotsRef.current.delete(snapshot.epoch);
      if (mountedRef.current) {
        setStatus('saving');
        setError('');
      }
      try {
        const savedValue = await snapshot.onSave();
        // La réponse ne fait autorité que sur ce qui est parti (`snapshot.value`) : une frappe
        // faite pendant le vol reste à envoyer, même si `onSave` ne rend rien (E27 b′).
        const saved = savedValue !== undefined ? savedValue : snapshot.value;
        lastSentRef.current = {
          epoch: snapshot.epoch,
          sent: toStored(snapshot.value),
          saved: toStored(saved),
        };
        const sameEpoch = snapshot.epoch === epochRef.current;
        if (!mountedRef.current) {
          // L'écran est déjà parti. On retient ce qui vient d'être écrit pour que le
          // rattrapage ne reparte que si la saisie a encore changé.
          if (sameEpoch) baselineRef.current = toStored(saved);
          return;
        }
        // Fiche quittée pendant le vol : la ligne de base est celle de la fiche suivante, on n'y
        // touche pas (E23, E27 b) ; seul le statut dit que l'envoi a abouti.
        if (sameEpoch) markSaved(saved);
        else showSaved();
      } catch (err) {
        // Pas de relance sur erreur tant que l'écran est là : un 409 ou un 400 referait la
        // même requête en boucle. Après démontage, le rattrapage unique reste dû. Seule la
        // fiche en échec perd sa place : l'attente de la fiche suivante part, avec ou sans
        // l'option (E32 ; audit G&L du 03/12, E41).
        if (!mountedRef.current) return;
        queuedSnapshotsRef.current.delete(snapshot.epoch);
        const cause = err?.message || 'Enregistrement impossible';
        // La fiche en échec est celle qui est ouverte (même époque, ou rouverte entre-temps) :
        // c'est son erreur.
        if (snapshot.epoch === epochRef.current || snapshot.resetKey === resetKeyRef.current) {
          setStatus('error');
          setError(cause);
          return;
        }
        // Fiche quittée : message distinct qui la nomme, jamais l'erreur de la fiche ouverte
        // (E41). Le statut de la fiche ouverte n'est pas touché par cet envoi.
        setStatus((prev) => {
          if (prev !== 'saving') return prev;
          return equalsBaseline(valueRef.current) ? 'idle' : 'pending';
        });
        setLeftFailure({
          label: typeof snapshot.entryLabel === 'string' ? snapshot.entryLabel.trim() : '',
          message: leftEntryErrorMessage(snapshot.entryLabel),
          cause,
          resetKey: snapshot.resetKey,
          reopen: typeof snapshot.onReopen === 'function' ? snapshot.onReopen : undefined,
        });
      } finally {
        savingRef.current = false;
        // Après démontage aussi : le PUT déjà parti porte une saisie antérieure. Le suivant
        // ne part qu'une fois celui-ci terminé, sinon le serveur (validation puis UPDATE)
        // peut enregistrer l'ancien texte en dernier. Après un échec, le `catch` a déjà
        // retiré ce qui ne doit pas repartir.
        drainQueue();
      }
    },
    [takeSnapshot, isSnapshotUnchanged, toStored, markSaved, showSaved, drainQueue, equalsBaseline],
  );
  executeSaveRef.current = executeSave;

  /**
   * Envoie tout de suite la saisie en attente. Si un envoi est en vol, l'instantané est mis en
   * file et part à la fin de cet envoi, sans être attendu ici.
   */
  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    await executeSave();
  }, [executeSave]);

  useEffect(() => {
    if (baselineRef.current === null) return undefined;
    if (!enabled || equalsBaseline(value)) {
      // Saisie annulée avant l'envoi : plus rien n'attend, « Enregistrement… » s'efface.
      setStatus((prev) => (prev === 'pending' ? 'idle' : prev));
      return undefined;
    }

    setStatus((prev) => (prev === 'saving' ? 'saving' : 'pending'));

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void executeSave();
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [value, enabled, debounceMs, equalsBaseline, executeSave]);

  // Sauvegarde « de démontage » isolée dans un effet à dépendances vides (audit ForetMap du
  // 19/11, F5) : quand ses dépendances incluaient `enabled`, son nettoyage partait aussi au
  // passage d'`enabled` à faux — effacer le titre d'une tâche en édition envoyait aussitôt un
  // PUT au titre vide. `enabled` et la comparaison sont relus par ref au vrai démontage.
  const equalsBaselineRef = useRef(equalsBaseline);
  equalsBaselineRef.current = equalsBaseline;

  useEffect(() => {
    mountedRef.current = true;
    // La file est une seule `Map`, jamais remplacée : on la retient pour le démontage.
    const queue = queuedSnapshotsRef.current;
    return () => {
      mountedRef.current = false;
      if (savedClearTimerRef.current) clearTimeout(savedClearTimerRef.current);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (!enabledRef.current || baselineRef.current === null) return;
      if (equalsBaselineRef.current(valueRef.current)) return;
      const validation = canSaveRef.current?.();
      if (validation === false) return;
      if (typeof validation === 'string' && validation.trim()) return;
      // Un enregistrement est déjà en vol. Un second PUT maintenant se croise avec lui :
      // « Terminer » pendant la frappe perdait la fin du texte (le premier UPDATE, encore
      // en validation, s'écrivait après). On laisse finir, puis `executeSave` envoie la
      // saisie courante.
      if (savingRef.current) {
        const snapshot = takeSnapshot();
        queue.set(snapshot.epoch, snapshot);
        return;
      }
      // Best-effort après démontage : plus aucun état à mettre à jour, un échec
      // ne doit pas remonter en rejet non géré.
      Promise.resolve()
        .then(() => onSaveRef.current())
        .catch(() => {});
    };
  }, [takeSnapshot]);

  const isDirty = baselineRef.current !== null && !equalsBaseline(value);

  return { status, error, flush, isDirty, markSaved, resetBaseline, leftError };
}
