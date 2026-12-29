/**
 * Borne : retient un lien qui ferait quitter l'écran (nouvel onglet, autre page). La remise à
 * zéro ne concerne que cet onglet : une borne partie sur Wikipédia y restait (audit G&L du
 * 28/12/2026, D5). À poser en capture, pour atteindre aussi les fenêtres rendues par un portail.
 * @param {{ target: EventTarget, preventDefault: () => void }} event
 * @param {{ memeRecherche?: boolean }} [options] retenir aussi un lien vers la même page avec
 *   d'autres paramètres : il perdrait `?kiosque=1`
 */
export function retenirLienDeSortie(event, { memeRecherche = false } = {}) {
  const lien = event?.target?.closest?.('a[href]');
  if (!lien) return;
  const ici = window.location;
  const memePage =
    lien.target !== '_blank' &&
    lien.origin === ici.origin &&
    lien.pathname === ici.pathname &&
    (!memeRecherche || lien.search === ici.search);
  if (!memePage) event.preventDefault();
}
