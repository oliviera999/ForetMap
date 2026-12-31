import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { useDialogA11y } from '../platform/useDialogA11y';
import { IconClose } from '../icons.jsx';
import { joinClassNames } from '../utils/classNames.js';
import { DepartContext } from './departContext.js';

/**
 * Shell unifié pour modales ForetMap et GL.
 * - portal sous body (évite les problèmes de clipping parent)
 * - fermeture overlay + Escape
 * - focus trap / restauration du focus via useDialogA11y
 * - fermeture en douceur quand l'application la donne (`DepartContext`)
 * - bouton « retour » navigateur / smartphone = fermeture (`historyBack`, actif par défaut)
 *
 * `open` est transmis à `useDialogA11y` (`active`) : la coque reste souvent montée pendant que
 * la modale est fermée, et sans cela l'accessibilité clavier ne s'armait jamais à l'ouverture
 * (`docs/AUDIT_UI_2026-09-16.md` B1).
 */
export function DialogShell({
  open = true,
  onClose,
  overlayClassName = 'modal-overlay',
  dialogClassName = 'log-modal fade-in',
  dialogStyle,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  closeButtonLabel = 'Fermer',
  showCloseButton = false,
  closeButtonClassName = 'modal-close',
  closeButtonDisabled = false,
  closeOnOverlay = true,
  historyBack = true,
  dialogRef: externalDialogRef = null,
  children,
}) {
  const internalDialogRef = useDialogA11y(
    () => {
      onClose?.();
    },
    { active: open, historyBack },
  );
  const dialogRef = externalDialogRef || internalDialogRef;
  const Depart = useContext(DepartContext);

  if (!open || typeof document === 'undefined' || !document.body) return null;

  return createPortal(
    <div
      className={overlayClassName}
      role="presentation"
      onClick={(e) => {
        if (!closeOnOverlay) return;
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={joinClassNames(dialogClassName)}
        style={dialogStyle}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {showCloseButton ? (
          <button
            type="button"
            className={closeButtonClassName}
            onClick={onClose}
            aria-label={closeButtonLabel}
            disabled={closeButtonDisabled}
          >
            <IconClose size={16} />
          </button>
        ) : null}
        {children}
        {Depart ? <Depart /> : null}
      </div>
    </div>,
    document.body,
  );
}
