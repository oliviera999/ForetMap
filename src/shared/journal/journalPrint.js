/**
 * Impression du livre : `window.print()` fige la page telle qu'elle est ; une image encore en
 * route (jeton, chargement différé) sortirait en blanc sur le papier.
 */
const POLL_MS = 100;
/** Au-delà, on imprime sans l'image : une photo introuvable ne bloque jamais l'impression. */
const TIMEOUT_MS = 15_000;

/** Une image du livre reste-t-elle à charger ? Une image en échec n'est plus attendue. */
export function hasPendingJournalImages(root) {
  if (root.querySelector('.authed-image-placeholder:not(.is-failed), img[data-authed-src]')) {
    return true;
  }
  return [...root.querySelectorAll('img[src]')].some((img) => !img.complete);
}

/** Attend les images du livre, `timeoutMs` au plus. */
export async function waitForJournalImages(root, { timeoutMs = TIMEOUT_MS } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (hasPendingJournalImages(root) && Date.now() < deadline) {
    // Hors de l'écran, une image différée ne se chargerait jamais.
    for (const img of root.querySelectorAll('img[loading="lazy"]')) {
      img.setAttribute('loading', 'eager');
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
