/**
 * Flèches, Début et Fin dans une liste d'onglets (`role="tablist"`) : le focus passe d'un onglet à
 * l'autre, Entrée ou Espace l'ouvre. L'ouverture reste un geste : certains onglets chargent un écran.
 * Patron « Tabs with Manual Activation » du guide ARIA du W3C
 * (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).
 *
 * @param {import('react').KeyboardEvent<HTMLElement>} event `onKeyDown` d'un onglet
 */
export function flechesDansLesOnglets(event) {
  const liste = event.currentTarget.closest('[role="tablist"]');
  const onglets = [...(liste?.querySelectorAll('[role="tab"]:not(:disabled)') || [])];
  const ici = onglets.indexOf(event.currentTarget);
  if (ici < 0) return;
  const n = onglets.length;
  const vers = {
    ArrowRight: (ici + 1) % n,
    ArrowLeft: (ici - 1 + n) % n,
    Home: 0,
    End: n - 1,
  }[event.key];
  if (vers == null) return;
  event.preventDefault();
  onglets[vers].focus();
}
