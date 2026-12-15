/**
 * Relecture de secours quand le temps réel est coupé (chantier G&L « recette », lot reseau-1,
 * DEC-128).
 *
 * Le 15/12, sur le Wi-Fi du lycée, le long-polling a décroché une vingtaine de fois en douze
 * minutes : pendant chaque coupure, aucun évènement n'arrivait et les écrans restaient sur le
 * dernier état connu. Désormais, si la socket reste coupée plus de `coupureMs` (10 s), l'écran
 * relit son état tout de suite, puis toutes les `periodeMs` (5 s), jusqu'au retour de la
 * connexion — où il relit une dernière fois (les évènements manqués ne sont rejoués que pendant
 * deux minutes, `connectionStateRecovery` du serveur). Aucun message de plus : le bandeau
 * existant de l'application dit déjà les coupures.
 *
 * Une coupure courte (moins de 10 s) ne relit rien : la reconnexion de Socket.IO la rattrape.
 */

/** Coupure tolérée avant la première relecture (ms). */
export const GL_COUPURE_AVANT_RELECTURE_MS = 10_000;
/** Période des relectures tant que la coupure dure (ms). */
export const GL_RELECTURE_PERIODE_MS = 5_000;

/**
 * @param {{ connected?: boolean, on: Function, off: Function } | null} socket
 * @param {() => unknown} relire relecture de l'état (une erreur ou un rejet est ignoré)
 * @param {{ coupureMs?: number, periodeMs?: number }} [options]
 * @returns {() => void} arrêt (minuteurs et écouteurs)
 */
export function relireSansTempsReel(
  socket,
  relire,
  { coupureMs = GL_COUPURE_AVANT_RELECTURE_MS, periodeMs = GL_RELECTURE_PERIODE_MS } = {},
) {
  if (!socket || typeof socket.on !== 'function' || typeof relire !== 'function') {
    return () => {};
  }
  let attente = null;
  let periode = null;
  const lire = () => {
    try {
      const promesse = relire();
      if (promesse && typeof promesse.catch === 'function') promesse.catch(() => {});
    } catch {
      /* une relecture en échec n'arrête pas les suivantes */
    }
  };
  const arreter = () => {
    if (attente) clearTimeout(attente);
    if (periode) clearInterval(periode);
    attente = null;
    periode = null;
  };
  const surCoupure = () => {
    if (attente || periode) return;
    attente = setTimeout(() => {
      attente = null;
      lire();
      periode = setInterval(lire, periodeMs);
    }, coupureMs);
  };
  const surRetour = () => {
    const relisait = periode != null;
    arreter();
    if (relisait) lire();
  };
  socket.on('disconnect', surCoupure);
  socket.on('connect_error', surCoupure);
  socket.on('connect', surRetour);
  // Socket encore en train de se connecter (ou qui n'y arrive pas) : même règle.
  if (!socket.connected) surCoupure();
  return () => {
    arreter();
    socket.off('disconnect', surCoupure);
    socket.off('connect_error', surCoupure);
    socket.off('connect', surRetour);
  };
}
