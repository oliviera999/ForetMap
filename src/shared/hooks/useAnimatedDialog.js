import { useCallback, useEffect, useRef, useState } from 'react';
import { useBodyScrollLock } from '../platform/bodyScrollLock.js';
import { useDialogA11y } from '../platform/useDialogA11y.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';

/** Durée (ms) de la fermeture animée, alignée sur les règles `.is-closing` des popovers. */
export const DIALOG_CLOSE_MS = 200;

/**
 * Coque commune des popovers de fiche (glossaire ForetMap et G&L, sorts) : accessibilité
 * clavier, fermeture animée et verrou de défilement (audit du 20/12/2026, E1).
 *
 * - `requestClose` joue l'animation puis appelle `onClose` ; en mouvement réduit, il l'appelle
 *   tout de suite. Une seconde demande pendant l'animation est ignorée.
 * - La page reste bloquée et le focus reste dans la fiche jusqu'à la fin de l'animation. Un
 *   démontage en cours de route rend les deux et annule l'appel à `onClose`.
 * - La fiche rouverte pendant sa fermeture (`open` ou `resetKey` change) reste ouverte.
 *
 * `useExitAnimation` couvre les surcouches fermées par la fin de leur animation CSS ; celui-ci
 * garde la durée fixe et la réouverture dont ces fiches ont besoin.
 *
 * @param {{ open: boolean, onClose?: () => void, resetKey?: unknown }} options
 *   `resetKey` : contenu demandé (code du terme, du sort).
 * @returns {{ dialogRef: { current: HTMLElement|null }, isClosing: boolean, visible: boolean,
 *   requestClose: () => void, prefersReducedMotion: boolean }}
 */
export function useAnimatedDialog({ open, onClose, resetKey }) {
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const visible = open || isClosing;

  const cancelTimer = useCallback(() => {
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }, []);

  const requestClose = useCallback(() => {
    if (closeTimerRef.current) return;
    if (prefersReducedMotion) {
      onClose?.();
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosing(false);
      onClose?.();
    }, DIALOG_CLOSE_MS);
  }, [onClose, prefersReducedMotion]);

  // `active` : la fiche peut rester montée alors qu'elle est fermée — sans lui, l'accessibilité
  // clavier ne s'armerait jamais (`docs/AUDIT_UI_2026-09-16.md` B1).
  const dialogRef = useDialogA11y(requestClose, { active: open });
  useBodyScrollLock(visible);

  useEffect(() => {
    if (!open) return;
    cancelTimer();
    setIsClosing(false);
  }, [open, resetKey, cancelTimer]);

  useEffect(() => cancelTimer, [cancelTimer]);

  return { dialogRef, isClosing, visible, requestClose, prefersReducedMotion };
}
