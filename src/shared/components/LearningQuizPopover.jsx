import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { DepartContext } from './departContext.js';
import { useDialogA11y } from '../platform/useDialogA11y';
import { IconClose } from '../icons.jsx';

/**
 * Popover du contrôle de compréhension — COMMUN aux deux applications.
 *
 * Même interface que `DialogShell` : il s'y substitue par simple injection, sans que le
 * bouton d'accusé partagé ait à connaître l'un ou l'autre.
 *
 * Pourquoi un popover plutôt qu'une modale pleine largeur : la question surgit par-dessus
 * le contenu qu'on vient de lire, sans le masquer entièrement ni donner l'impression d'un
 * examen. Le vocabulaire visuel est celui du popover de glossaire, déjà familier.
 *
 * Les classes gardent le préfixe `fm-` — c'est la convention du dépôt pour une coque
 * partagée (cf. `fm-modal-*`) : Gnomes & Licornes la rehabille par variables CSS dans
 * `gl-theme.css` au lieu de dupliquer le composant.
 *
 * Accessibilité : portail sous `body` (aucun rognage par un parent), `role="dialog"`
 * + `aria-modal`, piège et restauration du focus, fermeture par Échap et par
 * l'arrière-plan — tout cela vient de `useDialogA11y`, comme la modale.
 */
export function LearningQuizPopover({
  open = true,
  onClose,
  overlayClassName = 'fm-quiz-popover',
  dialogClassName = 'fm-quiz-popover__panel animate-pop',
  dialogStyle,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  closeButtonLabel = 'Fermer',
  showCloseButton = true,
  closeButtonClassName = 'fm-quiz-popover__close',
  closeButtonDisabled = false,
  closeOnOverlay = true,
  dialogRef: externalDialogRef = null,
  children,
}) {
  // `active` : la surcouche peut rester montée alors qu'elle est fermée — sans lui,
  // l'accessibilité clavier ne s'arme jamais (`docs/AUDIT_UI_2026-09-16.md` B1).
  const internalDialogRef = useDialogA11y(
    () => {
      onClose?.();
    },
    { active: open },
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
        className={dialogClassName}
        style={dialogStyle}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Liseré de tête : même repère visuel que le popover de glossaire. */}
        <div className="fm-quiz-popover__strip" aria-hidden="true" />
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
        <div className="fm-quiz-popover__body">{children}</div>
        {Depart ? <Depart /> : null}
      </div>
    </div>,
    document.body,
  );
}
