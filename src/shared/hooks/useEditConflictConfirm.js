import { useCallback } from 'react';
import { useAppDialogs } from '../components/AppDialogsProvider.jsx';
import { EDIT_CONFLICT_CONFIRM_OPTIONS } from '../editRevision.js';

/**
 * Question posée au prof quand la fiche qu'il enregistre a été modifiée ailleurs entre-temps
 * (`createEditRevisionSession`, option `confirmOverwrite`).
 * @returns {(label?: string) => Promise<boolean>} vrai s'il choisit d'écraser l'autre version ;
 *   `label` nomme la fiche, quand une autre peut être affichée au moment de la question
 */
export function useEditConflictConfirm() {
  const { confirm } = useAppDialogs();
  return useCallback(
    (label) => {
      const options = EDIT_CONFLICT_CONFIRM_OPTIONS;
      if (typeof label !== 'string' || !label.trim()) return confirm(options);
      return confirm({ ...options, message: `Fiche « ${label.trim()} ». ${options.message}` });
    },
    [confirm],
  );
}
