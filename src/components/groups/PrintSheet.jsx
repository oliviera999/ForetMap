import { createPortal } from 'react-dom';
import './group-sheets.css';

/**
 * Feuille imprimable : invisible à l'écran, seule sur le papier (`group-sheets.css` masque tout
 * le reste de la page à l'impression). Posée directement sous `<body>`, elle peut couvrir
 * plusieurs pages, ce que ne permet pas une fenêtre modale.
 */
export function PrintSheet({ children, testId }) {
  return createPortal(
    <div className="fm-print-sheet" aria-hidden="true" data-testid={testId}>
      {children}
    </div>,
    document.body,
  );
}
